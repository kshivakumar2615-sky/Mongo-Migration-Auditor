from __future__ import annotations

import io
import json
import zipfile
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient

from migration_auditor.api import MAX_FILE_BYTES, _origin_regex, _origins, _policy_failed, app
from migration_auditor.config import AuditorConfig, InputConfig, PolicyConfig
from migration_auditor.models import Confidence, Finding, Severity
from migration_auditor.product_store import ProductStore

client = TestClient(app)


def manifest(operations: list[dict[str, object]]) -> bytes:
    return json.dumps({"version": 1, "collection": "users", "operations": operations}).encode()


def test_health() -> None:
    assert client.get("/health").json()["status"] == "ok"


def test_policy_failure_uses_configured_threshold() -> None:
    finding = Finding.create(
        rule_id="MONGO-INDEX-002",
        title="High-write index",
        severity=Severity.MEDIUM,
        confidence=Confidence.HIGH,
        explanation="Test finding.",
        evidence=("test evidence",),
        remediation="Test remediation.",
        documentation_url=None,
        suppressible=True,
    )
    critical_policy = AuditorConfig(
        inputs=InputConfig(migration_paths=(Path("manifest.migration.json"),)),
        policy=PolicyConfig(fail_on=Severity.CRITICAL),
    )

    class Report:
        findings = (finding,)
        has_unanalyzable_input = False

    assert _policy_failed(critical_policy, Report()) is False


def test_audit_returns_real_analyzer_finding() -> None:
    response = client.post(
        "/api/audits",
        files={"files": ("risk.migration.json", manifest([{"op": "drop_collection"}]), "application/json")},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["policy_failed"] is True
    assert body["findings"][0]["rule_id"] == "MONGO-DATA-002"


def test_malformed_manifest_is_reported_as_invalid_input() -> None:
    response = client.post("/api/audits", files={"files": ("bad.migration.json", b"{", "application/json")})
    assert response.status_code == 422
    assert "invalid JSON manifest" in response.json()["errors"][0]


def test_invalid_upload_is_rejected() -> None:
    response = client.post("/api/audits", files={"files": ("script.py", b"print(1)", "text/plain")})
    assert response.status_code == 400


def test_oversized_upload_is_rejected() -> None:
    response = client.post("/api/audits", files={"files": ("large.migration.json", b"x" * (MAX_FILE_BYTES + 1))})
    assert response.status_code == 413


def test_zip_path_traversal_is_rejected() -> None:
    content = io.BytesIO()
    with zipfile.ZipFile(content, "w") as archive:
        archive.writestr("../escape.migration.json", manifest([]))
    response = client.post("/api/audits", files={"files": ("uploads.zip", content.getvalue(), "application/zip")})
    assert response.status_code == 400


def test_zip_manifests_are_analyzed() -> None:
    content = io.BytesIO()
    with zipfile.ZipFile(content, "w") as archive:
        archive.writestr("nested/risk.migration.json", manifest([{"op": "increment", "field": "count", "idempotent": False}]))
    response = client.post("/api/audits", files={"files": ("uploads.zip", content.getvalue(), "application/zip")})
    assert response.status_code == 200
    assert response.json()["findings"][0]["rule_id"] == "MONGO-EXEC-001"


def test_common_mongo_aliases_reach_the_real_rule_engine() -> None:
    payload = manifest([{"op": "createIndex", "keys": {"email": 1}, "options": {"unique": True}}, {"op": "backfill", "field": "normalized_email"}])
    response = client.post("/api/audits", files={"files": ("migration.migration.json", payload, "application/json")})
    assert response.status_code == 200
    assert [item["rule_id"] for item in response.json()["findings"]] == ["MONGO-INDEX-001", "MONGO-DATA-001"]
    assert response.json()["findings"][0]["location"]["file"] == "upload-1-migration.migration.json"


def test_product_api_scopes_audits_and_rejects_member_admin_access(monkeypatch, tmp_path) -> None:
    import migration_auditor.api as api_module

    monkeypatch.setattr(api_module, "store", ProductStore(str(tmp_path / "product.sqlite3")))
    first_response = client.post("/api/auth/signup", json={"email": "first@example.com", "password": "secure password", "display_name": "First", "organization_name": "First Org"})
    second_response = client.post("/api/auth/signup", json={"email": "second@example.com", "password": "another password", "display_name": "Second", "organization_name": "Second Org"})
    first_headers = {"Cookie": f"auditor_session={first_response.cookies['auditor_session']}"}
    second_headers = {"Cookie": f"auditor_session={second_response.cookies['auditor_session']}"}
    first_org = client.get("/api/me", headers=first_headers).json()["organizations"][0]["id"]
    created = client.post(f"/api/product/audits?organization_id={first_org}", headers=first_headers, files={"files": ("risk.migration.json", manifest([{"op": "drop_collection"}]), "application/json")})

    assert created.status_code == 200
    assert len(client.get("/api/product/audits", headers=first_headers).json()) == 1
    assert client.get("/api/product/audits", headers=second_headers).json() == []
    assert client.get("/api/admin/users", headers=first_headers).status_code == 403


def test_logout_invalidates_admin_session_and_protected_api_access(monkeypatch, tmp_path) -> None:
    import migration_auditor.api as api_module

    store = ProductStore(str(tmp_path / "logout.sqlite3"))
    monkeypatch.setattr(api_module, "store", store)
    logout_client = TestClient(api_module.app)
    signup = logout_client.post(
        "/api/auth/signup",
        json={
            "email": "logout-admin@example.com",
            "password": "a sufficiently long password",
            "display_name": "Admin",
            "organization_name": "Admin Workspace",
        },
    )
    assert signup.status_code == 200
    user_id = signup.json()["user"]["id"]
    with store._connect() as db:
        db.execute("UPDATE users SET role='admin' WHERE id=?", (user_id,))

    assert logout_client.get("/api/me").json()["user"]["role"] == "admin"
    assert logout_client.get("/api/admin/users").status_code == 200
    logout = logout_client.post("/api/auth/logout")

    assert logout.status_code == 200
    assert logout.json() == {"status": "ok"}
    assert logout_client.get("/api/me").status_code == 401
    assert logout_client.get("/api/admin/users").status_code == 401


def test_project_creation_reuses_organization_and_scopes_membership(monkeypatch, tmp_path) -> None:
    import migration_auditor.api as api_module

    monkeypatch.setattr(api_module, "store", ProductStore(str(tmp_path / "projects.sqlite3")))
    project_client = TestClient(api_module.app)
    assert project_client.post("/api/product/organizations", json={"name": "Unauthorized"}).status_code == 401
    first = project_client.post("/api/auth/signup", json={"email": "project-first@example.com", "password": "secure password", "display_name": "First", "organization_name": "Initial Workspace"})
    second = project_client.post("/api/auth/signup", json={"email": "project-second@example.com", "password": "another password", "display_name": "Second", "organization_name": "Second Workspace"})
    first_headers = {"Cookie": f"auditor_session={first.cookies['auditor_session']}"}
    second_headers = {"Cookie": f"auditor_session={second.cookies['auditor_session']}"}

    created = project_client.post("/api/product/organizations", headers=first_headers, json={"name": "Billing Migration"})
    assert created.status_code == 201
    project = created.json()
    assert project["name"] == "Billing Migration"
    assert project["membership_role"] == "owner"

    first_workspaces = project_client.get("/api/me", headers=first_headers).json()["organizations"]
    second_workspaces = project_client.get("/api/me", headers=second_headers).json()["organizations"]
    assert project["id"] in {workspace["id"] for workspace in first_workspaces}
    assert project["id"] not in {workspace["id"] for workspace in second_workspaces}
    assert project_client.post(
        f"/api/product/audits?organization_id={project['id']}",
        headers=second_headers,
        files={"files": ("risk.migration.json", manifest([{"op": "drop_collection"}]), "application/json")},
    ).status_code == 403


def test_local_cors_defaults_include_port_3000_and_existing_5173(monkeypatch) -> None:
    monkeypatch.delenv("ALLOWED_ORIGINS", raising=False)
    origins = _origins()

    assert "http://localhost:3000" in origins
    assert "http://127.0.0.1:3000" in origins
    assert "http://localhost:5173" in origins
    assert "http://127.0.0.1:5173" in origins


def test_saved_audit_report_retrieval_is_membership_scoped(monkeypatch, tmp_path) -> None:
    import migration_auditor.api as api_module

    monkeypatch.setattr(api_module, "store", ProductStore(str(tmp_path / "reports.sqlite3")))
    report_client = TestClient(api_module.app)
    first = report_client.post("/api/auth/signup", json={"email": "report-first@example.com", "password": "secure password", "display_name": "First", "organization_name": "First Workspace"})
    second = report_client.post("/api/auth/signup", json={"email": "report-second@example.com", "password": "another password", "display_name": "Second", "organization_name": "Second Workspace"})
    first_headers = {"Cookie": f"auditor_session={first.cookies['auditor_session']}"}
    second_headers = {"Cookie": f"auditor_session={second.cookies['auditor_session']}"}
    organization_id = report_client.get("/api/me", headers=first_headers).json()["organizations"][0]["id"]
    created = report_client.post(
        f"/api/product/audits?organization_id={organization_id}",
        headers=first_headers,
        files={"files": ("risk.migration.json", manifest([{"op": "drop_collection"}]), "application/json")},
    )
    run_id = created.json()["run_id"]

    retrieved = report_client.get(f"/api/product/audits/{run_id}", headers=first_headers)
    assert retrieved.status_code == 200
    assert retrieved.json()["run_id"] == run_id
    assert retrieved.json()["organization_id"] == organization_id
    assert retrieved.json()["report"]["findings"][0]["rule_id"] == "MONGO-DATA-002"
    assert report_client.get(f"/api/product/audits/{run_id}", headers=second_headers).status_code == 404
    assert report_client.get("/api/product/audits/not-a-run", headers=first_headers).status_code == 404
    assert TestClient(api_module.app).get(f"/api/product/audits/{run_id}").status_code == 401


def test_admin_security_events_are_real_and_admin_only(monkeypatch, tmp_path) -> None:
    import migration_auditor.api as api_module

    test_store = ProductStore(str(tmp_path / "security-events.sqlite3"))
    monkeypatch.setattr(api_module, "store", test_store)
    security_client = TestClient(api_module.app)
    admin_session = test_store.signup("event-admin@example.com", "secure password", "Admin", "Admin Workspace")
    with test_store._connect() as db:
        db.execute("UPDATE users SET role='admin' WHERE id=?", (admin_session["user"]["id"],))
    member_session = test_store.signup("event-member@example.com", "another password", "Member", "Member Workspace")
    test_store.event(admin_session["user"]["id"], "integration_check", "security_feed", "success")
    admin_headers = {"Cookie": f"auditor_session={admin_session['token']}"}
    member_headers = {"Cookie": f"auditor_session={member_session['token']}"}

    events = security_client.get("/api/admin/security-events", headers=admin_headers)
    assert events.status_code == 200
    assert any(event["action"] == "integration_check" and event["resource"] == "security_feed" for event in events.json())
    assert security_client.get("/api/admin/security-events", headers=member_headers).status_code == 403


def test_simple_admin_mode_exposes_only_sanitized_in_memory_summary(monkeypatch) -> None:
    monkeypatch.setenv("SIMPLE_ADMIN_MODE", "true")
    response = client.post(
        "/api/audits",
        files={"files": ("risk.migration.json", manifest([{"op": "drop_collection"}]), "application/json")},
    )
    summary = client.get("/api/simple-admin/summary")

    assert response.status_code == 200
    assert summary.status_code == 401


def test_cors_accepts_both_vercel_origins_and_returns_headers_on_unauthorized_error(monkeypatch) -> None:
    primary = "https://mongo-migration-auditor-frontend.vercel.app"
    secondary = "https://mongo-migration-auditor-frontend-6xpdebs9h.vercel.app"
    monkeypatch.setenv("ALLOWED_ORIGINS", f" {primary}/, {secondary} ")
    cors_app = FastAPI()
    cors_app.add_middleware(
        CORSMiddleware,
        allow_origins=_origins(),
        allow_origin_regex=_origin_regex(),
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", "Authorization"],
        allow_credentials=True,
    )

    @cors_app.post("/api/auth/login")
    def cors_login() -> None:
        return None

    @cors_app.get("/api/me")
    def cors_me() -> None:
        from fastapi import HTTPException

        raise HTTPException(status_code=401, detail="Authentication required")

    cors_client = TestClient(cors_app)
    for origin in (primary, secondary):
        preflight = cors_client.options(
            "/api/auth/login",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        )
        error = cors_client.get("/api/me", headers={"Origin": origin})
        assert preflight.status_code == 200
        assert preflight.headers["access-control-allow-origin"] == origin
        assert preflight.headers["access-control-allow-credentials"] == "true"
        assert error.status_code == 401
        assert error.headers["access-control-allow-origin"] == origin

    rejected = cors_client.options(
        "/api/auth/login",
        headers={
            "Origin": "https://untrusted.example",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert rejected.status_code == 400
    assert "access-control-allow-origin" not in rejected.headers


def test_origins_reject_malformed_values(monkeypatch) -> None:
    monkeypatch.setenv("ALLOWED_ORIGINS", "https://example.com/not-an-origin")
    with pytest.raises(ValueError, match="ALLOWED_ORIGINS"):
        _origins()


def test_preview_origin_regex_is_opt_in_and_project_scoped(monkeypatch) -> None:
    monkeypatch.setenv(
        "ALLOWED_ORIGIN_REGEX",
        r"^https://mongo-migration-auditor-frontend(?:-[a-z0-9-]+)?\.vercel\.app$",
    )
    cors_app = FastAPI()
    cors_app.add_middleware(
        CORSMiddleware,
        allow_origins=[],
        allow_origin_regex=_origin_regex(),
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
        allow_credentials=True,
    )

    @cors_app.post("/api/auth/login")
    def preview_login() -> None:
        return None

    cors_client = TestClient(cors_app)
    allowed = cors_client.options(
        "/api/auth/login",
        headers={
            "Origin": "https://mongo-migration-auditor-frontend-g5hbbb.vercel.app",
            "Access-Control-Request-Method": "POST",
        },
    )
    rejected = cors_client.options(
        "/api/auth/login",
        headers={
            "Origin": "https://mongo-migration-auditor-frontend-evil.example",
            "Access-Control-Request-Method": "POST",
        },
    )

    assert allowed.status_code == 200
    assert allowed.headers["access-control-allow-origin"] == "https://mongo-migration-auditor-frontend-g5hbbb.vercel.app"
    assert rejected.status_code == 400


def test_login_session_cookie_is_secure_and_continues_to_me(monkeypatch, tmp_path) -> None:
    import migration_auditor.api as api_module

    monkeypatch.setattr(api_module, "store", ProductStore(str(tmp_path / "product.sqlite3")))
    monkeypatch.setenv("SESSION_COOKIE_SECURE", "true")
    isolated_client = TestClient(app, base_url="https://testserver")
    signup_response = isolated_client.post(
        "/api/auth/signup",
        json={
            "email": "member@example.com",
            "password": "a sufficiently long password",
            "display_name": "Member",
            "organization_name": "Member Org",
        },
    )

    assert signup_response.status_code == 200
    assert "HttpOnly" in signup_response.headers["set-cookie"]
    assert "SameSite=none" in signup_response.headers["set-cookie"]
    assert "Secure" in signup_response.headers["set-cookie"]
    assert isolated_client.get("/api/me").json()["user"]["email"] == "member@example.com"

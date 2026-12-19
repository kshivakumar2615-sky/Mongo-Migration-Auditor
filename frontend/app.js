const API_URL = (window.AUDITOR_API_URL || `${window.location.protocol}//${window.location.hostname}:8000`).replace(/\/+$/, "");

const filesInput = document.querySelector("#files");
const selected = document.querySelector("#selected-files");
const message = document.querySelector("#message");
const dashboardShell = document.querySelector("#dashboard-shell");
const menuToggle = document.querySelector("#menu-toggle");
const sidebarBackdrop = document.querySelector("#sidebar-backdrop");
const topbarViewTitle = document.querySelector("#topbar-view-title");
const downloadBtn = document.querySelector("#download");

let report = null;
let sessionUser = null;
let userOrganizations = [];
let savedAudits = [];
let projectFilterQuery = "";
let selectedOrganizationId = "";
let historyLoadError = "";

const VIEW_TITLES = {
  home: "Dashboard",
  projects: "Projects",
  analysis: "Analysis",
  reports: "Reports",
  history: "History",
  drafts: "Drafts",
  libraries: "Libraries",
  about: "About Me",
  settings: "Settings",
  help: "Help & Support",
};

function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = value ?? "";
  return div.innerHTML;
}

function formatDate(isoString) {
  if (!isoString) return "—";
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function setMessage(text, error = false) {
  if (!message) return;
  message.textContent = text;
  message.className = error ? "status-message error" : "status-message";
}

function showFiles(files) {
  if (selected) {
    selected.innerHTML = [...files]
      .map((f) => `<li>${escapeHtml(f.name)} (${Math.ceil(f.size / 1024)} KB)</li>`)
      .join("");
  }
  renderDrafts();
}

/* ============================================================= */
/* Sidebar & View Navigation                                     */
/* ============================================================= */
function toggleSidebar() {
  if (!dashboardShell || !menuToggle) return;
  const isMobile = window.matchMedia("(max-width: 960px)").matches;
  if (isMobile) {
    const isOpen = dashboardShell.classList.toggle("sidebar-mobile-open");
    menuToggle.setAttribute("aria-expanded", String(isOpen));
  } else {
    const isCollapsed = dashboardShell.classList.toggle("sidebar-collapsed");
    menuToggle.setAttribute("aria-expanded", String(!isCollapsed));
  }
}

function closeMobileSidebar() {
  if (!dashboardShell) return;
  dashboardShell.classList.remove("sidebar-mobile-open");
  if (window.matchMedia("(max-width: 960px)").matches && menuToggle) {
    menuToggle.setAttribute("aria-expanded", "false");
  }
}

function switchView(viewId) {
  const targetId = VIEW_TITLES[viewId] ? viewId : "home";
  document.querySelectorAll(".view-section").forEach((section) => {
    const isMatch = section.id === `view-${targetId}`;
    section.hidden = !isMatch;
    section.classList.toggle("active", isMatch);
  });

  document.querySelectorAll(".sidebar-nav .nav-item").forEach((btn) => {
    const isMatch = btn.dataset.view === targetId;
    btn.classList.toggle("active", isMatch);
    if (isMatch) {
      btn.setAttribute("aria-current", "page");
    } else {
      btn.removeAttribute("aria-current");
    }
  });

  if (topbarViewTitle) {
    topbarViewTitle.textContent = VIEW_TITLES[targetId];
  }

  closeMobileSidebar();
}

function openAnalysisWorkflow(orgId = null) {
  switchView("analysis");
  if (orgId) {
    selectedOrganizationId = orgId;
    const orgSelect = document.querySelector("#organization");
    if (orgSelect) orgSelect.value = orgId;
  }
  const panel = document.querySelector("#analysis-panel");
  if (panel) {
    panel.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  if (filesInput) {
    filesInput.focus({ preventScroll: true });
  }
}

if (menuToggle) menuToggle.addEventListener("click", toggleSidebar);
if (sidebarBackdrop) sidebarBackdrop.addEventListener("click", closeMobileSidebar);

document.querySelectorAll("[data-view]").forEach((btn) => {
  btn.addEventListener("click", () => switchView(btn.dataset.view));
});

document.querySelectorAll("[data-nav]").forEach((el) => {
  el.addEventListener("click", (e) => {
    e.preventDefault();
    switchView(el.dataset.nav);
  });
});

document.querySelectorAll("[data-goto]").forEach((el) => {
  el.addEventListener("click", () => switchView(el.dataset.goto));
});

const createProjectBtn = document.querySelector("#create-project-btn");
if (createProjectBtn) {
  createProjectBtn.addEventListener("click", openProjectDialog);
}

const projectsCreateBtn = document.querySelector("#projects-create-btn");
if (projectsCreateBtn) {
  projectsCreateBtn.addEventListener("click", openProjectDialog);
}

const projectDialog = document.querySelector("#project-dialog");
const projectForm = document.querySelector("#project-form");
const projectNameInput = document.querySelector("#project-name");
const projectDialogMessage = document.querySelector("#project-dialog-message");
const projectSubmitButton = document.querySelector("#project-submit");

function openProjectDialog() {
  if (!sessionUser) {
    location.href = "auth.html#signup";
    return;
  }
  if (!projectDialog || !projectForm) return;
  projectForm.reset();
  if (projectDialogMessage) projectDialogMessage.textContent = "";
  projectDialog.showModal();
  projectNameInput?.focus();
}

document.querySelector("#project-cancel")?.addEventListener("click", () => projectDialog?.close());
projectForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = projectNameInput?.value.trim() || "";
  if (!name) {
    if (projectDialogMessage) projectDialogMessage.textContent = "Enter a project name.";
    projectNameInput?.focus();
    return;
  }

  if (projectSubmitButton) {
    projectSubmitButton.disabled = true;
    projectSubmitButton.textContent = "Creating…";
  }
  if (projectDialogMessage) projectDialogMessage.textContent = "Saving project workspace…";

  try {
    const response = await fetch(`${API_URL}/api/product/organizations`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.detail || "Could not create this project.");

    userOrganizations = [...userOrganizations.filter((org) => org.id !== body.id), body];
    selectedOrganizationId = body.id;
    populateOrganizationPicker(body.id);
    renderProjects();
    renderOverviewStats();
    projectDialog?.close();
    switchView("projects");
  } catch (error) {
    if (projectDialogMessage) projectDialogMessage.textContent = error.message || "Could not reach the API.";
  } finally {
    if (projectSubmitButton) {
      projectSubmitButton.disabled = false;
      projectSubmitButton.textContent = "Create project";
    }
  }
});

// Sidebar quick-find filter
const sidebarFindInput = document.querySelector("#sidebar-find-input");
if (sidebarFindInput) {
  sidebarFindInput.addEventListener("input", () => {
    const query = sidebarFindInput.value.trim().toLowerCase();
    document.querySelectorAll(".sidebar-nav .nav-item").forEach((btn) => {
      const label = btn.textContent.trim().toLowerCase();
      btn.hidden = Boolean(query) && !label.includes(query);
    });
  });
}

// Project search filters
function handleProjectSearch(value) {
  projectFilterQuery = value.trim().toLowerCase();
  const homeSearch = document.querySelector("#project-search-input");
  const projSearch = document.querySelector("#projects-filter-input");
  if (homeSearch && homeSearch.value !== value) homeSearch.value = value;
  if (projSearch && projSearch.value !== value) projSearch.value = value;
  renderProjects();
}

document.querySelector("#project-search-input")?.addEventListener("input", (e) => handleProjectSearch(e.target.value));
document.querySelector("#projects-filter-input")?.addEventListener("input", (e) => handleProjectSearch(e.target.value));

/* ============================================================= */
/* Overview Stats, Visualizations, Projects, Drafts & Settings   */
/* ============================================================= */
function computeSuccessRate() {
  if (savedAudits.length > 0) {
    const passed = savedAudits.filter((a) => a.status === "completed" && a.policy_status === "passed").length;
    return {
      pct: Math.round((passed / savedAudits.length) * 100),
      passed,
      total: savedAudits.length,
    };
  }
  if (report) {
    const isPass = !report.policy_failed && !(report.errors || []).length;
    return { pct: isPass ? 100 : 0, passed: isPass ? 1 : 0, total: 1 };
  }
  return null;
}

function renderOverviewStats() {
  const projCountEl = document.querySelector("#stat-projects-count");
  const projMetaEl = document.querySelector("#stat-projects-meta");
  const auditsCountEl = document.querySelector("#stat-audits-count");
  const auditsMetaEl = document.querySelector("#stat-audits-meta");
  const findingsCountEl = document.querySelector("#stat-findings-count");
  const findingsMetaEl = document.querySelector("#stat-findings-meta");
  const successRateEl = document.querySelector("#stat-success-rate");
  const successMetaEl = document.querySelector("#stat-success-meta");

  if (projCountEl) projCountEl.textContent = sessionUser ? String(userOrganizations.length) : "—";
  if (projMetaEl) {
    projMetaEl.textContent = sessionUser
      ? `${userOrganizations.length} workspace${userOrganizations.length === 1 ? "" : "s"}`
      : "Sign in to sync";
  }

  if (auditsCountEl) auditsCountEl.textContent = sessionUser && !historyLoadError ? String(savedAudits.length) : "—";
  if (auditsMetaEl) auditsMetaEl.textContent = !sessionUser ? "Requires sign in" : historyLoadError ? "History unavailable" : "Persisted runs";

  if (findingsCountEl && findingsMetaEl) {
    if (report && Array.isArray(report.findings)) {
      findingsCountEl.textContent = String(report.findings.length);
      findingsMetaEl.textContent = `Active report (${report.status || "completed"})`;
    } else if (savedAudits.length > 0) {
      findingsCountEl.textContent = String(savedAudits[0].findings_count ?? 0);
      findingsMetaEl.textContent = `Latest: ${savedAudits[0].organization || "workspace"}`;
    } else {
      findingsCountEl.textContent = "—";
      findingsMetaEl.textContent = "No runs yet";
    }
  }

  const rate = computeSuccessRate();
  if (successRateEl && successMetaEl) {
    if (rate) {
      successRateEl.textContent = `${rate.pct}%`;
      successMetaEl.textContent = `${rate.passed} of ${rate.total} passed policy`;
    } else {
      successRateEl.textContent = "—";
      successMetaEl.textContent = "Policy pass ratio";
    }
  }

  // Recent Activity Highlight Card
  const recentHighlight = document.querySelector("#home-recent-highlight");
  if (recentHighlight) {
    if (report) {
      const count = (report.findings || []).length;
      recentHighlight.innerHTML = `
        <div class="preview-item-main">
          <span class="preview-item-title">Active Analysis (${escapeHtml(report.status || "completed")})</span>
          <span class="preview-item-meta">${escapeHtml(String(report.files_analyzed || 0))} file(s) · ${count} finding(s)</span>
        </div>
        <button type="button" class="btn-secondary" data-goto-report="1">Open Report</button>`;
      recentHighlight.querySelector("[data-goto-report]")?.addEventListener("click", () => switchView("reports"));
    } else if (savedAudits.length > 0) {
      const latest = savedAudits[0];
      recentHighlight.innerHTML = `
        <div class="preview-item-main">
          <span class="preview-item-title">${escapeHtml(latest.organization)}</span>
          <span class="preview-item-meta">${escapeHtml(formatDate(latest.created_at))} · ${escapeHtml(String(latest.findings_count))} finding(s)</span>
        </div>
        <span class="status-pill ${latest.policy_status === "passed" ? "ok" : "warn"}">${escapeHtml(latest.policy_status)}</span>`;
    } else if (historyLoadError) {
      recentHighlight.innerHTML = `<span class="empty-inline">Saved audit history is currently unavailable.</span>`;
    } else {
      recentHighlight.innerHTML = `<span class="empty-inline">No recent runs yet. Start a schema analysis to inspect results.</span>`;
    }
  }

  renderVisualizations();
}

function renderVisualizations() {
  const rate = computeSuccessRate();
  const badgeEl = document.querySelector("#viz-success-badge");
  const barEl = document.querySelector("#viz-success-bar");
  const legendEl = document.querySelector("#viz-success-legend");

  if (badgeEl && barEl && legendEl) {
    if (rate) {
      badgeEl.textContent = `${rate.pct}%`;
      barEl.style.width = `${rate.pct}%`;
      legendEl.innerHTML = `<span>Passed: ${rate.passed}</span><span>Total evaluated: ${rate.total}</span>`;
    } else {
      badgeEl.textContent = "—";
      barEl.style.width = "0%";
      legendEl.innerHTML = `<span>Run an audit or sign in to compute live pass/fail ratios.</span>`;
    }
  }

  const riskBarsEl = document.querySelector("#viz-risk-bars");
  const riskTotalEl = document.querySelector("#viz-risk-total");
  if (riskBarsEl && riskTotalEl) {
    if (!report || !Array.isArray(report.findings)) {
      riskTotalEl.textContent = "0 findings";
      riskBarsEl.innerHTML = `<p class="empty-inline">Analyze a manifest to view severity distribution.</p>`;
      return;
    }
    const findings = report.findings;
    riskTotalEl.textContent = `${findings.length} finding${findings.length === 1 ? "" : "s"}`;
    const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    findings.forEach((f) => {
      const key = (f.severity || "info").toLowerCase();
      counts[key] = (counts[key] || 0) + 1;
    });
    const maxCount = Math.max(1, ...Object.values(counts));
    riskBarsEl.innerHTML = Object.entries(counts)
      .map(([sev, count]) => {
        const width = Math.round((count / maxCount) * 100);
        return `
          <div class="risk-bar-row">
            <span>${escapeHtml(sev)}</span>
            <div class="risk-bar-track"><div class="risk-bar-fill ${escapeHtml(sev)}" style="width: ${width}%;"></div></div>
            <span>${count}</span>
          </div>`;
      })
      .join("");
  }
}

function latestAuditForOrganization(organization) {
  return savedAudits.find((audit) => audit.organization_id === organization.id) ||
    savedAudits.find((audit) => audit.organization === organization.name);
}

function renderProjects() {
  const container = document.querySelector("#projects-container");
  const homePreview = document.querySelector("#home-projects-preview");

  if (!sessionUser) {
    const guestHtml = `
      <div class="card empty-state-card" style="grid-column: 1 / -1;">
        <h3>Sign in to manage projects</h3>
        <p>Workspaces and saved audit histories are linked to your Schema Auditor account. You can still run immediate in-memory manifest analyses.</p>
        <div class="actions">
          <a class="login-button" href="auth.html">Sign in or Create Workspace</a>
          <button type="button" class="btn-secondary" id="guest-analyze-btn">Run In-Memory Audit</button>
        </div>
      </div>`;
    if (container) {
      container.innerHTML = guestHtml;
      container.querySelector("#guest-analyze-btn")?.addEventListener("click", () => openAnalysisWorkflow());
    }
    if (homePreview) {
      homePreview.innerHTML = `<p class="empty-inline">Sign in to view your workspaces, or run an immediate in-memory audit.</p>`;
    }
    return;
  }

  const filteredOrgs = projectFilterQuery
    ? userOrganizations.filter((o) => (o.name || "").toLowerCase().includes(projectFilterQuery) || (o.slug || "").toLowerCase().includes(projectFilterQuery))
    : userOrganizations;

  if (!filteredOrgs.length) {
    const emptyMsg = projectFilterQuery ? `No projects match "${escapeHtml(projectFilterQuery)}".` : "No workspaces linked to this account yet.";
    if (container) {
      container.innerHTML = `
        <div class="card empty-state-card" style="grid-column: 1 / -1;">
          <h3>No projects found</h3>
          <p>${emptyMsg}</p>
          <button type="button" class="btn-primary" id="empty-start-audit">+ Create New Project</button>
        </div>`;
      container.querySelector("#empty-start-audit")?.addEventListener("click", openProjectDialog);
    }
    if (homePreview) {
      homePreview.innerHTML = `<p class="empty-inline">${emptyMsg}</p>`;
    }
    return;
  }

  if (homePreview) {
    homePreview.innerHTML = filteredOrgs
      .slice(0, 4)
      .map((org) => {
        const latest = latestAuditForOrganization(org);
        const statusText = latest ? `${latest.status} · ${latest.findings_count} finding(s)` : historyLoadError ? "Audit history unavailable" : "No audits yet";
        return `
          <div class="preview-item">
            <div class="preview-item-main">
              <span class="preview-item-title">${escapeHtml(org.name)}</span>
              <span class="preview-item-meta">${escapeHtml(org.membership_role || "member")} · ${escapeHtml(statusText)}</span>
            </div>
            <button type="button" class="btn-secondary open-project-btn" data-org-id="${escapeHtml(org.id)}">Open</button>
          </div>`;
      })
      .join("");
  }

  if (container) {
    container.innerHTML = filteredOrgs
      .map((org) => {
        const latest = latestAuditForOrganization(org);
        const statusClass = latest
          ? latest.policy_status === "passed" && latest.status === "completed"
            ? "ok"
            : "warn"
          : "neutral";
        const statusLabel = latest ? `${latest.status} / ${latest.policy_status}` : historyLoadError ? "History unavailable" : "No runs yet";
        const summaryText = latest
          ? `${latest.findings_count} finding(s) · ${latest.engine_version || "v1"}`
          : historyLoadError ? "Could not load saved audit summaries" : "Ready for manifest upload";

        return `
          <article class="project-card">
            <div class="project-card-top">
              <div>
                <h3>${escapeHtml(org.name)}</h3>
                <span class="preview-item-meta">${escapeHtml(org.slug || org.id)}</span>
              </div>
              <span class="status-pill ${statusClass}">${escapeHtml(statusLabel)}</span>
            </div>
            <div class="project-meta-list">
              <div class="project-meta-row">
                <span>Schema format</span>
                <span>MongoDB .migration.json</span>
              </div>
              <div class="project-meta-row">
                <span>Role</span>
                <span>${escapeHtml(org.membership_role || "member")}</span>
              </div>
              <div class="project-meta-row">
                <span>Created</span>
                <span>${escapeHtml(formatDate(org.created_at))}</span>
              </div>
              <div class="project-meta-row">
                <span>Latest summary</span>
                <span>${escapeHtml(summaryText)}</span>
              </div>
            </div>
            <button type="button" class="btn-primary open-project-btn" data-org-id="${escapeHtml(org.id)}">
              Open Project
            </button>
          </article>`;
      })
      .join("");
  }

  document.querySelectorAll(".open-project-btn").forEach((btn) => {
    btn.addEventListener("click", () => openAnalysisWorkflow(btn.dataset.orgId));
  });
}

function renderDrafts() {
  const draftsContainer = document.querySelector("#drafts-container");
  if (!draftsContainer || !filesInput) return;
  const files = [...(filesInput.files || [])];
  if (!files.length) {
    draftsContainer.innerHTML = `<p class="empty-inline">No manifest files are currently staged. Select files in Analysis or load the risk sample.</p>`;
    return;
  }
  draftsContainer.innerHTML = `
    <div class="preview-list">
      ${files
        .map(
          (f) => `
        <div class="preview-item">
          <div class="preview-item-main">
            <span class="preview-item-title">${escapeHtml(f.name)}</span>
            <span class="preview-item-meta">${Math.ceil(f.size / 1024)} KB · ${escapeHtml(f.type || "application/json")}</span>
          </div>
          <button type="button" class="btn-primary" data-goto-analysis="1">Analyze</button>
        </div>`
        )
        .join("")}
    </div>`;
  draftsContainer.querySelectorAll("[data-goto-analysis]").forEach((btn) => {
    btn.addEventListener("click", () => openAnalysisWorkflow());
  });
}

function applyTheme(theme) {
  const normalized = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = normalized;
  try {
    localStorage.setItem("schema_auditor_theme", normalized);
  } catch (_) {}
  window.dispatchEvent(new CustomEvent("schema-auditor:theme-change", { detail: { theme: normalized } }));
}

(() => {
  let savedTheme = "dark";
  try {
    savedTheme = localStorage.getItem("schema_auditor_theme") || "dark";
  } catch (_) {}
  applyTheme(savedTheme);
})();

function renderSettings() {
  const container = document.querySelector("#settings-content");
  if (!container) return;

  const currentTheme = document.documentElement.dataset.theme === "light" ? "light" : "dark";
  const appearanceCard = `
    <article class="card info-card">
      <h2>Appearance</h2>
      <p>Switch between the Deep Forest dark theme and Honeydew light theme.</p>
      <div class="actions" style="margin-top: 16px;">
        <button type="button" class="${currentTheme === "dark" ? "btn-primary" : "btn-secondary"}" data-set-theme="dark">Dark Forest</button>
        <button type="button" class="${currentTheme === "light" ? "btn-primary" : "btn-secondary"}" data-set-theme="light">Light Honeydew</button>
      </div>
    </article>`;

  if (!sessionUser) {
    container.innerHTML = `
      <article class="card info-card">
        <h2>Session</h2>
        <p>You are currently using Schema Auditor in anonymous in-memory mode. Sign in to persist audit summaries to your workspace.</p>
        <div class="actions" style="margin-top: 16px;">
          <a class="login-button" href="auth.html">Sign in</a>
          <a class="btn-secondary" href="auth.html#signup" style="text-decoration:none;">Create Workspace</a>
        </div>
      </article>
      ${appearanceCard}`;
  } else {
    container.innerHTML = `
      <article class="card info-card">
        <h2>Account Profile</h2>
        <div class="project-meta-list" style="margin-top: 12px;">
          <div class="project-meta-row"><span>Display Name</span><span>${escapeHtml(sessionUser.display_name || "—")}</span></div>
          <div class="project-meta-row"><span>Email</span><span>${escapeHtml(sessionUser.email)}</span></div>
          <div class="project-meta-row"><span>Role</span><span>${escapeHtml(sessionUser.role || "member")}</span></div>
          <div class="project-meta-row"><span>Account Status</span><span>${escapeHtml(sessionUser.status || "active")}</span></div>
        </div>
      </article>
      <article class="card info-card">
        <h2>Session Management</h2>
        <p>End your current authenticated session on this browser.</p>
        <div class="actions" style="margin-top: 16px;">
          <button type="button" class="btn-secondary" id="settings-logout-btn">Sign out</button>
        </div>
      </article>
      ${appearanceCard}`;

    document.querySelector("#settings-logout-btn")?.addEventListener("click", handleLogout);
  }

  container.querySelectorAll("[data-set-theme]").forEach((btn) => {
    btn.addEventListener("click", () => {
      applyTheme(btn.dataset.setTheme);
      renderSettings();
    });
  });
}

/* ============================================================= */
/* Report Rendering & Filtering                                  */
/* ============================================================= */
function render() {
  if (!report) return;
  const resultsSection = document.querySelector("#results");
  const emptyState = document.querySelector("#reports-empty-state");
  if (resultsSection) resultsSection.hidden = false;
  if (emptyState) emptyState.hidden = true;
  if (downloadBtn) downloadBtn.disabled = false;

  const findings = report.findings || [];
  const counts = ["files_analyzed", "unsupported_operations_count", "malformed_operations_count"].map((k) => [
    k.replaceAll("_", " "),
    report[k] || 0,
  ]);
  counts.unshift(["findings", findings.length], ["status", report.status || "completed"]);

  const summaryEl = document.querySelector("#summary");
  if (summaryEl) {
    summaryEl.innerHTML = counts
      .map(([k, v]) => `<div class="stat"><strong>${escapeHtml(String(v))}</strong>${escapeHtml(k)}</div>`)
      .join("");
  }

  const sevCounts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  findings.forEach((f) => {
    const key = (f.severity || "info").toLowerCase();
    sevCounts[key] = (sevCounts[key] || 0) + 1;
  });

  const breakdownEl = document.querySelector("#severity-breakdown");
  if (breakdownEl) {
    breakdownEl.innerHTML = Object.entries(sevCounts)
      .map(([sev, count]) => `<span class="sev-pill ${escapeHtml(sev)}">${escapeHtml(sev)}: ${count}</span>`)
      .join("");
  }

  const errorsEl = document.querySelector("#errors");
  if (errorsEl) {
    errorsEl.innerHTML = (report.errors || []).map((e) => `<p class="errors">${escapeHtml(e)}</p>`).join("");
  }

  const rules = [...new Set(findings.map((f) => f.rule_id))];
  const ruleSelect = document.querySelector("#rule");
  if (ruleSelect) {
    ruleSelect.innerHTML = '<option value="">All rules</option>' + rules.map((r) => `<option>${escapeHtml(r)}</option>`).join("");
  }

  renderFindings();
  renderOverviewStats();
}

function renderFindings() {
  if (!report) return;
  const severity = document.querySelector("#severity")?.value || "";
  const rule = document.querySelector("#rule")?.value || "";
  const findings = report.findings || [];
  const shown = findings.filter((f) => (!severity || f.severity === severity) && (!rule || f.rule_id === rule));

  const findingsEl = document.querySelector("#findings");
  if (!findingsEl) return;

  findingsEl.innerHTML = shown.length
    ? shown
        .map(
          (f, index) => `
      <details class="finding ${escapeHtml(f.severity)}" ${index === 0 ? "open" : ""}>
        <summary class="finding-summary">
          <div>
            <h3>${escapeHtml(f.rule_id)} · ${escapeHtml(f.title)}</h3>
            <p class="meta">${escapeHtml(f.severity)} severity · ${escapeHtml(f.location?.file || "unknown file")} ${escapeHtml(f.location?.operation || "")}</p>
          </div>
          <span class="sev-pill ${escapeHtml(f.severity)}">${escapeHtml(f.severity)}</span>
        </summary>
        <div class="finding-body">
          <p>${escapeHtml(f.explanation)}</p>
          <p><strong>Risk evidence:</strong> ${escapeHtml((f.evidence || []).join("; "))}</p>
          <p><strong>Remediation:</strong> ${escapeHtml(f.remediation)}</p>
        </div>
      </details>`
        )
        .join("")
    : `<p class="empty-inline">No findings match the selected filters.</p>`;
}

/* ============================================================= */
/* Event Listeners: Upload, Sample, Filters, Download            */
/* ============================================================= */
if (filesInput) {
  filesInput.addEventListener("change", () => showFiles(filesInput.files));
}

const analyzeBtn = document.querySelector("#analyze");
function setAnalyzingState(isBusy) {
  if (!analyzeBtn) return;
  analyzeBtn.disabled = isBusy;
  analyzeBtn.textContent = isBusy ? "Analyzing…" : "Run audit";
}

if (analyzeBtn) {
  analyzeBtn.addEventListener("click", async () => {
    if (!filesInput.files.length) return setMessage("Choose at least one supported file.", true);
    const form = new FormData();
    [...filesInput.files].forEach((f) => form.append("files", f));
    setMessage("Analyzing uploaded manifests…");
    setAnalyzingState(true);
    try {
      const response = await fetch(`${API_URL}/api/audits`, { method: "POST", body: form });
      report = await response.json();
      if (!response.ok) throw new Error(report.detail || (report.errors || ["Analysis failed"])[0]);
      render();
      setMessage(`Audit completed: ${report.findings.length} finding(s).`);
      switchView("reports");
    } catch (err) {
      setMessage(err.message || "Could not reach the API.", true);
    } finally {
      setAnalyzingState(false);
    }
  });

  analyzeBtn.addEventListener(
    "click",
    async (event) => {
      if (!sessionUser) return;
      event.stopImmediatePropagation();
      if (!filesInput.files.length) return setMessage("Choose at least one supported file.", true);
      const org = document.querySelector("#organization")?.value;
      if (!org) return setMessage("Choose a workspace.", true);
      const form = new FormData();
      [...filesInput.files].forEach((f) => form.append("files", f));
      setMessage("Analyzing uploaded manifests…");
      setAnalyzingState(true);
      try {
        const response = await fetch(`${API_URL}/api/product/audits?organization_id=${encodeURIComponent(org)}`, {
          method: "POST",
          body: form,
          credentials: "include",
        });
        const body = await response.json();
        report = body.report || body;
        if (!response.ok) throw new Error(report.detail || (report.errors || ["Analysis failed"])[0]);
        render();
        setMessage(`Audit completed: ${report.findings.length} finding(s).`);
        await loadHistory();
        switchView("reports");
      } catch (error) {
        setMessage(error.message || "Could not reach the API.", true);
      } finally {
        setAnalyzingState(false);
      }
    },
    true
  );
}

function loadRiskSample() {
  const sample = {
    version: 1,
    collection: "users",
    operations: [
      { op: "create_index", keys: { email: 1 }, unique: true, build_context: "high_write" },
      { op: "backfill", field: "status", batched: false, checkpointed: false, throttled: false },
    ],
  };
  const file = new File([JSON.stringify(sample, null, 2)], "sample-risks.migration.json", {
    type: "application/json",
  });
  const transfer = new DataTransfer();
  transfer.items.add(file);
  filesInput.files = transfer.files;
  showFiles(filesInput.files);
  setMessage("Sample loaded. Run audit to analyze it with the backend.");
}

document.querySelector("#sample")?.addEventListener("click", loadRiskSample);
document.querySelector("#help-load-sample-btn")?.addEventListener("click", () => {
  loadRiskSample();
  openAnalysisWorkflow();
});
document.querySelector("#drafts-stage-sample-btn")?.addEventListener("click", () => {
  loadRiskSample();
});

document.querySelector("#severity")?.addEventListener("change", renderFindings);
document.querySelector("#rule")?.addEventListener("change", renderFindings);

if (downloadBtn) {
  downloadBtn.addEventListener("click", () => {
    if (!report) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
    link.download = "migration-audit-report.json";
    link.click();
    URL.revokeObjectURL(link.href);
  });
}

/* ============================================================= */
/* Authentication & History APIs                                 */
/* ============================================================= */
async function handleLogout(event) {
  if (event) event.preventDefault();
  await fetch(`${API_URL}/api/auth/logout`, { method: "POST", credentials: "include" });
  location.reload();
}

async function loadHistory() {
  const historyMessage = document.querySelector("#history-message");
  if (historyMessage) historyMessage.textContent = "Loading saved audit history…";
  try {
    const response = await fetch(`${API_URL}/api/product/audits`, { credentials: "include" });
    const body = await response.json();
    if (!response.ok) throw new Error(body.detail || "Audit history is unavailable.");
    savedAudits = body;
    historyLoadError = "";
    if (historyMessage) historyMessage.textContent = "";
  } catch (error) {
    savedAudits = [];
    historyLoadError = error.message || "Could not reach the API.";
    if (historyMessage) historyMessage.textContent = `Could not load audit history: ${historyLoadError}`;
  }

  const historySection = document.querySelector("#history");
  const historyList = document.querySelector("#history-list");
  if (historySection) historySection.hidden = false;
  if (historyList) {
    historyList.innerHTML = savedAudits.length
      ? savedAudits
          .slice(0, 5)
          .map(
            (a) => `
        <div class="history-row">
          <div class="preview-item-main">
            <span class="preview-item-title">${escapeHtml(a.organization)}</span>
            <span class="preview-item-meta"><code>${escapeHtml(a.id)}</code> · ${escapeHtml(formatDate(a.created_at))}</span>
          </div>
          <div class="history-row-actions">
            <span class="status-pill ${a.policy_status === "passed" ? "ok" : "warn"}">${escapeHtml(a.status)} / ${escapeHtml(a.policy_status)} (${escapeHtml(a.findings_count)})</span>
            <button type="button" class="btn-secondary" data-open-report="${escapeHtml(a.id)}">Open</button>
          </div>
        </div>`
          )
          .join("")
      : `<p class="empty-inline">${historyLoadError ? "Saved audit history is unavailable." : "No saved audits yet."}</p>`;
  }

  const reportsHistoryWrap = document.querySelector("#reports-history-table-wrap");
  if (reportsHistoryWrap) {
    reportsHistoryWrap.innerHTML = savedAudits.length
      ? `
        <table class="data-table">
          <thead>
            <tr>
              <th>Run ID</th>
              <th>Workspace</th>
              <th>Status</th>
              <th>Policy</th>
              <th>Findings</th>
              <th>Engine</th>
              <th>Date</th>
              <th>Report</th>
            </tr>
          </thead>
          <tbody>
            ${savedAudits
              .map(
                (a) => `
              <tr>
                <td><code>${escapeHtml(a.id)}</code></td>
                <td>${escapeHtml(a.organization)}</td>
                <td>${escapeHtml(a.status)}</td>
                <td><span class="status-pill ${a.policy_status === "passed" ? "ok" : "warn"}">${escapeHtml(a.policy_status)}</span></td>
                <td>${escapeHtml(a.findings_count)}</td>
                <td><code>${escapeHtml(a.engine_version || "—")}</code></td>
                <td>${escapeHtml(formatDate(a.created_at))}</td>
                <td><button type="button" class="btn-secondary" data-open-report="${escapeHtml(a.id)}">Open report</button></td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>`
      : `<p class="empty-inline">${historyLoadError ? "Saved audit history is unavailable." : "No saved audit runs yet."}</p>`;
  }

  [historyList, reportsHistoryWrap].filter(Boolean).forEach((container) => {
    container.querySelectorAll("[data-open-report]").forEach((button) => {
      button.addEventListener("click", () => openSavedReport(button.dataset.openReport));
    });
  });

  renderOverviewStats();
  renderProjects();
}

async function openSavedReport(runId) {
  const historyMessage = document.querySelector("#history-message");
  if (historyMessage) historyMessage.textContent = "Loading saved report…";
  try {
    const response = await fetch(`${API_URL}/api/product/audits/${encodeURIComponent(runId)}`, {
      credentials: "include",
    });
    const body = await response.json();
    if (!response.ok) {
      if (response.status === 404) throw new Error("This report is unavailable or you no longer have access to its workspace.");
      throw new Error(body.detail || "Could not load this saved report.");
    }
    report = body.report;
    render();
    if (historyMessage) historyMessage.textContent = "";
    switchView("reports");
  } catch (error) {
    if (historyMessage) historyMessage.textContent = error.message || "Could not reach the API.";
  }
}

function populateOrganizationPicker(preferredId = selectedOrganizationId) {
  const orgPicker = document.querySelector("#organization-picker");
  const orgSelect = document.querySelector("#organization");
  if (!orgPicker || !orgSelect || !sessionUser) return;
  orgPicker.hidden = false;
  orgSelect.innerHTML = userOrganizations
    .map((organization) => `<option value="${escapeHtml(organization.id)}">${escapeHtml(organization.name)}</option>`)
    .join("");
  const hasPreferred = userOrganizations.some((organization) => organization.id === preferredId);
  selectedOrganizationId = hasPreferred ? preferredId : (userOrganizations[0]?.id || "");
  orgSelect.value = selectedOrganizationId;
}

document.querySelector("#organization")?.addEventListener("change", (event) => {
  selectedOrganizationId = event.target.value;
});

async function loadAccount() {
  try {
    const response = await fetch(`${API_URL}/api/me`, { credentials: "include" });
    if (!response.ok) {
      renderOverviewStats();
      renderProjects();
      renderSettings();
      return;
    }
    const data = await response.json();
    sessionUser = data.user;
    userOrganizations = data.organizations || [];

    const displayLabel = sessionUser.display_name || sessionUser.email;
    const welcomeSub = document.querySelector("#home-welcome-sub");
    if (welcomeSub) {
      welcomeSub.textContent = `Welcome back, ${displayLabel}. Inspect declarative MongoDB migration manifests for lock hazards and policy violations.`;
    }

    const accountEl = document.querySelector("#account");
    if (accountEl) {
      const adminConsoleLink = sessionUser.role === "admin"
        ? '<a class="logout-link" href="admin.html">Admin console</a>'
        : "";
      accountEl.innerHTML = `
        <span class="account-user-pill">Signed in as <strong>${escapeHtml(displayLabel)}</strong></span>
        ${adminConsoleLink}
        <a id="logout" class="logout-link" href="#">Sign out</a>`;
      document.querySelector("#logout").onclick = handleLogout;
    }

    const orgPicker = document.querySelector("#organization-picker");
    if (orgPicker) orgPicker.hidden = false;
    populateOrganizationPicker();

    renderSettings();
    await loadHistory();
  } catch (_) {
    renderOverviewStats();
    renderProjects();
    renderSettings();
  }
}

loadAccount();

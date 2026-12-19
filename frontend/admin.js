const adminApi = (window.AUDITOR_API_URL || `${window.location.protocol}//${window.location.hostname}:8000`).replace(/\/+$/, "");

let users = [];
let organizations = [];
let auditRuns = [];
let currentAdmin = null;

function escapeHtml(value) {
  const node = document.createElement("span");
  node.textContent = value ?? "";
  return node.innerHTML;
}

function safeStatusClass(value) {
  return String(value || "unknown").toLowerCase().replace(/[^a-z0-9_-]/g, "");
}

function badge(value) {
  return `<b class="badge ${safeStatusClass(value)}">${escapeHtml(value)}</b>`;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? escapeHtml(value) : escapeHtml(date.toLocaleString());
}

function show(viewId) {
  document.querySelectorAll(".view").forEach((view) => {
    view.classList.toggle("active", view.id === viewId);
  });
  document.querySelectorAll("nav button[data-view]").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === viewId);
  });
  const activeButton = document.querySelector(`nav button[data-view="${viewId}"]`);
  const title = document.querySelector("#title");
  if (title && activeButton) title.textContent = activeButton.textContent.trim().replace(/^[^A-Za-z]+\s*/, "");
}

document.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => show(button.dataset.view));
});
document.querySelectorAll("[data-go]").forEach((button) => {
  button.addEventListener("click", () => show(button.dataset.go));
});

function setAdminName(name) {
  const profile = document.querySelector(".profile");
  if (!profile) return;
  profile.querySelector("b").textContent = name.slice(0, 2).toUpperCase();
  profile.querySelector("strong").textContent = name;
}

function renderRows(selector, rows, renderRow, emptyText, columnCount) {
  const tableBody = document.querySelector(selector);
  if (!tableBody) return;
  tableBody.innerHTML = rows.length
    ? rows.map(renderRow).join("")
    : `<tr><td colspan="${columnCount}" class="table-empty">${escapeHtml(emptyText)}</td></tr>`;
}

function updateChart(records) {
  const buckets = Array(7).fill(0);
  const today = new Date();
  records.forEach((record) => {
    const days = Math.floor((today - new Date(record.created_at)) / 86400000);
    if (days >= 0 && days < 7) buckets[(today.getDay() + 6 - days) % 7] += 1;
  });
  const bars = [...document.querySelectorAll(".chart i")];
  const largest = Math.max(1, ...buckets);
  bars.forEach((bar, index) => {
    bar.style.height = `${buckets[index] ? Math.max(4, Math.round((buckets[index] / largest) * 91)) : 0}%`;
    bar.title = `${buckets[index]} audit(s)`;
  });
}

function renderTables() {
  renderRows(
    "#users-table",
    users,
    (user) => `<tr><td><strong>${escapeHtml(user.email)}</strong></td><td>${escapeHtml(user.role)}</td><td>${badge(user.status)}</td><td>Not included in user API</td><td>${formatDate(user.last_activity_at)}</td><td><button disabled>Manage</button></td></tr>`,
    "No user accounts found.",
    6,
  );
  renderRows(
    "#organizations-table",
    organizations,
    (organization) => `<tr><td><strong>${escapeHtml(organization.name)}</strong></td><td>${escapeHtml(organization.owner)}</td><td>${escapeHtml(organization.members)}</td><td>${badge(organization.status)}</td></tr>`,
    "No project workspaces found.",
    4,
  );
  renderRows(
    "#audits-table",
    auditRuns,
    (run) => `<tr><td><code>${escapeHtml(run.id)}</code></td><td>${escapeHtml(run.organization)}</td><td>${escapeHtml(run.requested_by)}</td><td>${badge(run.status)}</td><td>${badge(run.policy_status)}</td><td>${escapeHtml(run.findings_count)}</td><td>${escapeHtml(run.engine_version)}</td></tr>`,
    "No saved audit runs found.",
    7,
  );
  renderRows(
    "#recent",
    auditRuns.slice(0, 3),
    (run) => `<tr><td><code>${escapeHtml(run.id)}</code></td><td>${escapeHtml(run.organization)}</td><td>${escapeHtml(run.requested_by)}</td><td>${badge(run.status)}</td><td>${badge(run.policy_status)}</td><td>${formatDate(run.created_at)}</td></tr>`,
    "No recent audit runs.",
    6,
  );
}

function renderMetrics(metrics) {
  const values = document.querySelectorAll("[data-admin-metric]");
  const total = Number(metrics.audits || 0);
  const failures = Number(metrics.execution_failures || 0);
  const rate = total > 0 ? `${Math.round(((total - failures) / total) * 100)}%` : "—";
  const result = {
    audits: String(total),
    organizations: String(metrics.organizations ?? "—"),
    success: rate,
    policyFailures: String(metrics.policy_failures ?? "—"),
  };
  values.forEach((element) => {
    element.textContent = result[element.dataset.adminMetric] ?? "—";
  });
  const notes = {
    audits: "Persisted audit runs",
    organizations: "Active project workspaces",
    success: total > 0 ? `${total - failures} completed of ${total} saved runs` : "No saved runs to evaluate",
    policyFailures: "Persisted runs that failed policy",
  };
  document.querySelectorAll("[data-admin-metric-note]").forEach((element) => {
    element.textContent = notes[element.dataset.adminMetricNote] || "";
  });
}

function renderSecurityEvents(events) {
  const list = document.querySelector("#activity-list");
  const title = document.querySelector("#activity-title");
  const description = document.querySelector("#activity-description");
  if (!list || !title || !description) return;
  if (!events.length) {
    title.textContent = "No security events recorded";
    description.textContent = "Authentication and administrator activity will appear here when recorded by the API.";
    list.innerHTML = "";
    return;
  }
  title.textContent = "Recent security events";
  description.textContent = `Showing ${events.length} most recent server-recorded events.`;
  list.innerHTML = `
    <div class="table">
      <table>
        <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Resource</th><th>Outcome</th></tr></thead>
        <tbody>${events.map((event) => `<tr>
          <td>${formatDate(event.created_at)}</td>
          <td>${escapeHtml(event.actor || "System")}</td>
          <td>${escapeHtml(event.action)}</td>
          <td>${escapeHtml(event.resource)}</td>
          <td>${badge(event.outcome)}</td>
        </tr>`).join("")}</tbody>
      </table>
    </div>`;
}

function renderHealth(health) {
  const badgeElement = document.querySelector("#service-health-badge");
  const secondaryBadge = document.querySelector("#service-health-badge-secondary");
  const apiStatus = document.querySelector("#health-api");
  const engineStatus = document.querySelector("#health-engine");
  const queueStatus = document.querySelector("#health-queue");
  const storageStatus = document.querySelector("#health-storage");
  if (badgeElement) {
    badgeElement.textContent = health.status === "ok" ? "API available" : "API unavailable";
    badgeElement.className = `badge ${health.status === "ok" ? "good" : "failed"}`;
  }
  if (secondaryBadge) {
    secondaryBadge.textContent = health.status === "ok" ? "API available" : "API unavailable";
    secondaryBadge.className = `badge ${health.status === "ok" ? "good" : "failed"}`;
  }
  if (apiStatus) apiStatus.textContent = health.status === "ok" ? `Healthy · version ${health.version}` : "Unavailable";
  if (engineStatus) engineStatus.textContent = health.status === "ok" ? `Available · version ${health.version}` : "Unavailable";
  if (queueStatus) queueStatus.textContent = "Not configured · audits run synchronously";
  if (storageStatus) storageStatus.textContent = "Not configured · uploads are temporary";
  const secondaryStatus = {
    "#health-api-secondary": apiStatus?.textContent || "Unavailable",
    "#health-engine-secondary": engineStatus?.textContent || "Unavailable",
    "#health-queue-secondary": queueStatus?.textContent || "Unavailable",
    "#health-storage-secondary": storageStatus?.textContent || "Unavailable",
  };
  Object.entries(secondaryStatus).forEach(([selector, value]) => {
    const element = document.querySelector(selector);
    if (element) element.textContent = value;
  });
}

function applyFilters() {
  const userQuery = (document.querySelector("#user-search")?.value || "").trim().toLowerCase();
  const userStatus = (document.querySelector("#user-status")?.value || "").toLowerCase();
  document.querySelectorAll("#users-table tr").forEach((row) => {
    const text = row.textContent.toLowerCase();
    row.hidden = Boolean(userQuery && !text.includes(userQuery)) || Boolean(userStatus && !text.includes(userStatus));
  });

  const auditQuery = (document.querySelector("#audit-search")?.value || "").trim().toLowerCase();
  const auditStatus = (document.querySelector("#audit-status")?.value || "").toLowerCase();
  const policyStatus = (document.querySelector("#policy-status")?.value || "").toLowerCase();
  document.querySelectorAll("#audits-table tr").forEach((row) => {
    const cells = [...row.cells].map((cell) => cell.textContent.toLowerCase());
    const rowStatus = cells[3] || "";
    const rowPolicy = cells[4] || "";
    row.hidden = Boolean(auditQuery && !cells.join(" ").includes(auditQuery)) ||
      Boolean(auditStatus && rowStatus !== auditStatus) ||
      Boolean(policyStatus && rowPolicy !== policyStatus);
  });
}

["#user-search", "#audit-search"].forEach((selector) => {
  document.querySelector(selector)?.addEventListener("input", applyFilters);
});
["#user-status", "#audit-status", "#policy-status"].forEach((selector) => {
  document.querySelector(selector)?.addEventListener("change", applyFilters);
});

function setNotice(message, error = false) {
  const notice = document.querySelector(".notice span");
  if (!notice) return;
  notice.textContent = message;
  notice.parentElement.classList.toggle("is-error", error);
}

async function getJson(path) {
  const response = await fetch(`${adminApi}${path}`, { credentials: "include", cache: "no-store" });
  let body = {};
  try {
    body = await response.json();
  } catch (_) {}
  if (!response.ok) throw new Error(body.detail || `Request failed (${response.status})`);
  return body;
}

document.querySelector("#admin-logout")?.addEventListener("click", async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  button.textContent = "Signing out…";
  try {
    const response = await fetch(`${adminApi}/api/auth/logout`, {
      method: "POST",
      credentials: "include",
    });
    let body = {};
    try {
      body = await response.json();
    } catch (_) {}
    if (!response.ok) throw new Error(body.detail || "Could not end this session.");

    currentAdmin = null;
    users = [];
    organizations = [];
    auditRuns = [];
    document.querySelectorAll("#users-table, #organizations-table, #audits-table, #recent")
      .forEach((table) => { table.replaceChildren(); });
    location.replace("auth.html");
  } catch (error) {
    button.disabled = false;
    button.textContent = "Sign out";
    setNotice(error.message || "Could not end this session. Please try again.", true);
  }
});

let loadingDashboard = false;
async function loadDashboard() {
  if (loadingDashboard) return;
  loadingDashboard = true;
  try {
    const identity = await getJson("/api/me");
    const redirect = window.SchemaAuditorNavigation.adminPageRedirect(identity.user);
    if (redirect) {
      location.replace(redirect);
      return;
    }
    currentAdmin = identity.user;
    setAdminName(currentAdmin.display_name || "Admin");

    const [userResult, organizationResult, auditsResult, metricsResult, eventsResult, healthResult] = await Promise.allSettled([
      getJson("/api/admin/users"),
      getJson("/api/admin/organizations"),
      getJson("/api/admin/audits"),
      getJson("/api/admin/metrics"),
      getJson("/api/admin/security-events"),
      getJson("/health"),
    ]);

    if (userResult.status === "fulfilled") users = userResult.value;
    else users = [];
    if (organizationResult.status === "fulfilled") organizations = organizationResult.value;
    else organizations = [];
    if (auditsResult.status === "fulfilled") auditRuns = auditsResult.value;
    else auditRuns = [];

    renderTables();
    updateChart(auditRuns);
    if (metricsResult.status === "fulfilled") renderMetrics(metricsResult.value);
    else renderMetrics({});
    if (eventsResult.status === "fulfilled") renderSecurityEvents(eventsResult.value);
    else {
      const title = document.querySelector("#activity-title");
      const description = document.querySelector("#activity-description");
      if (title) title.textContent = "Security activity could not be loaded";
      if (description) description.textContent = eventsResult.reason?.message || "Check the API connection and try again.";
    }
    if (healthResult.status === "fulfilled") renderHealth(healthResult.value);
    else renderHealth({ status: "unavailable", version: "—" });

    const failed = [userResult, organizationResult, auditsResult, metricsResult].some((result) => result.status === "rejected");
    setNotice(failed ? "Some administrator data could not be loaded. Reload to retry." : "Live account, project, audit, metric, and security-event data loaded from the API.", failed);
  } catch (error) {
    if (error.message === "Authentication required" || error.message.includes("session")) {
      location.replace("auth.html");
      return;
    }
    setNotice(error.message || "Could not connect to the API.", true);
    renderSecurityEvents([]);
    const title = document.querySelector("#activity-title");
    const description = document.querySelector("#activity-description");
    if (title) title.textContent = "Security activity could not be loaded";
    if (description) description.textContent = error.message || "Check the API connection and reload.";
  } finally {
    loadingDashboard = false;
  }
}

loadDashboard();

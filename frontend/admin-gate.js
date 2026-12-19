async function checkAdminAccess() {
  document.body.style.visibility = "hidden";
  const api = window.AUDITOR_API_URL || "http://localhost:8000";
  try {
    const response = await fetch(`${api}/api/me`, {
      credentials: "include",
      cache: "no-store",
    });
    const data = response.ok ? await response.json() : null;
    const redirect = window.SchemaAuditorNavigation.adminPageRedirect(data?.user);
    if (redirect) {
      location.replace(redirect);
      return;
    }
    document.body.style.visibility = "visible";
  } catch (_) {
    location.replace("auth.html");
  }
}

void checkAdminAccess();
window.addEventListener("pageshow", (event) => {
  if (event.persisted) void checkAdminAccess();
});

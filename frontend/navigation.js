window.SchemaAuditorNavigation = Object.freeze({
  loginDestination(user) {
    return user?.role === "admin" ? "admin.html" : "index.html";
  },
  adminPageRedirect(user) {
    if (!user) return "auth.html";
    return user.role === "admin" ? null : "index.html#home";
  },
});

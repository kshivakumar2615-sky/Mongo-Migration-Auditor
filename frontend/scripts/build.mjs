import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";

execFileSync(process.execPath, ["--check", "app.js"], { stdio: "inherit" });
execFileSync(process.execPath, ["--check", "admin.js"], { stdio: "inherit" });
execFileSync(process.execPath, ["--check", "admin-gate.js"], { stdio: "inherit" });
execFileSync(process.execPath, ["--check", "auth.js"], { stdio: "inherit" });
execFileSync(process.execPath, ["--check", "navigation.js"], { stdio: "inherit" });
execFileSync(process.execPath, ["--check", "ambient-bg.js"], { stdio: "inherit" });
execFileSync(process.execPath, ["scripts/check-navigation.mjs"], { stdio: "inherit" });
await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
await cp("index.html", "dist/index.html");
await cp("app.js", "dist/app.js");
await cp("ambient-bg.css", "dist/ambient-bg.css");
await cp("ambient-bg.js", "dist/ambient-bg.js");
await cp("styles.css", "dist/styles.css");
await cp("home.css", "dist/home.css");
await cp("admin.html", "dist/admin.html");
await cp("admin.js", "dist/admin.js");
await cp("admin.css", "dist/admin.css");
await cp("admin-theme.css", "dist/admin-theme.css");
await cp("admin-gate.css", "dist/admin-gate.css");
await cp("admin-gate.js", "dist/admin-gate.js");
await cp("navigation.js", "dist/navigation.js");
await cp("auth.html", "dist/auth.html");
await cp("auth.js", "dist/auth.js");
await cp("auth.css", "dist/auth.css");
await cp("Assets", "dist/Assets", { recursive: true });
const configuredApiUrl = process.env.AUDITOR_API_URL?.trim();
if (process.env.VERCEL === "1" && !configuredApiUrl) {
  throw new Error("AUDITOR_API_URL must be set in Vercel for every deployment environment.");
}

let apiUrl;
if (configuredApiUrl) {
  let parsedApiUrl;
  try {
    parsedApiUrl = new URL(configuredApiUrl);
  } catch {
    throw new Error("AUDITOR_API_URL must be an absolute HTTPS URL.");
  }
  if (
    parsedApiUrl.protocol !== "https:" ||
    parsedApiUrl.username ||
    parsedApiUrl.password ||
    (parsedApiUrl.pathname !== "/" && parsedApiUrl.pathname !== "") ||
    parsedApiUrl.search ||
    parsedApiUrl.hash
  ) {
    throw new Error("AUDITOR_API_URL must be an HTTPS service origin without credentials, path, query, or fragment.");
  }
  apiUrl = parsedApiUrl.origin;
}

await writeFile(
  "dist/config.js",
  apiUrl
    ? `window.AUDITOR_API_URL=${JSON.stringify(apiUrl)};\n`
    : "window.AUDITOR_API_URL=`${window.location.protocol}//${window.location.hostname}:8000`;\n",
);

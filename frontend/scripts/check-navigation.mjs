import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const navigationSource = await readFile("navigation.js", "utf8");
const context = { window: {} };
vm.runInNewContext(navigationSource, context, { filename: "navigation.js" });

const navigation = context.window.SchemaAuditorNavigation;
assert.equal(navigation.loginDestination({ role: "admin" }), "admin.html");
assert.equal(navigation.loginDestination({ role: "member" }), "index.html");
assert.equal(navigation.adminPageRedirect({ role: "admin" }), null);
assert.equal(navigation.adminPageRedirect({ role: "member" }), "index.html#home");
assert.equal(navigation.adminPageRedirect(null), "auth.html");

const adminHtml = await readFile("admin.html", "utf8");
const adminGate = await readFile("admin-gate.js", "utf8");
const appSource = await readFile("app.js", "utf8");
assert.match(adminHtml, /<html[^>]+data-theme="dark"/);
assert.match(adminHtml, /href="admin-theme\.css"/);
assert.match(adminHtml, /href="admin-gate\.css"/);
assert.match(adminHtml, /src="admin-gate\.js"/);
assert.match(adminHtml, /id="admin-logout"/);
assert.match(adminHtml, /href="index\.html#home"/);
assert.match(adminGate, /credentials:\s*["']include["']/);
assert.match(adminGate, /cache:\s*["']no-store["']/);
assert.match(appSource, /sessionUser\.role\s*===\s*["']admin["']/);
assert.match(appSource, /href="admin\.html">Admin console/);
assert.doesNotMatch(appSource, /sessionUser\.role\s*===\s*["']admin["']\)\s*\{\s*location\.replace\(["']admin\.html/);
console.log("Admin theme, guard, logout control, and member/admin routing checks passed.");

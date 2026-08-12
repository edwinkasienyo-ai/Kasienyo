"use strict";

const fs = require("fs");
const path = require("path");

const routeModuleMap = require("../config/routeModuleMap");
const PREFIXES = Object.keys(routeModuleMap).sort((a, b) => b.length - a.length);

const routesDir = path.join(__dirname, "..", "routes");
const legacyDir = path.join(__dirname, "..", "src", "bootstrap", "legacy");
const files = [
  ...fs.readdirSync(routesDir).filter((f) => f.endsWith(".js")).map((f) => path.join(routesDir, f)),
  ...fs.readdirSync(legacyDir).filter((f) => f.endsWith(".js")).map((f) => path.join(legacyDir, f))
];

const PUBLIC_PATTERNS = [
  /\/api\/public\//,
  /\/health\b/,
  /\/api\/build-info/,
  /\/api\/building-info/,
  /\/api\/csrf-token/,
  /\/api\/auth\//,
  /\/api\/otp\//
];

/** Intentionally public or role-only bootstrap endpoints (reviewed allowlist). */
const EXPLICIT_PUBLIC_ROUTES = new Set([
  "/api/central-sms-gateway/health",
  "/api/central-sms-gateway/webhook",
  "/api/system/module-access",
  "/api/users/module-access",
  "/api/metrics",
  "/api/exam-engine/registry/manifest",
  "/api/lan-access",
  "/api/meta"
]);

const PROTECTION_RE =
  /enforceModuleAccess|enforceAnyModuleAccess|requireExamRole|enforceRole\??\.?\(|enforceAccessControlActors|enforcePublicSecurity/;

const SPREAD_GUARD_RE = /\.\.\.\w*[Gg]uard/;

function normalizeRoutePath(raw = "") {
  return String(raw || "")
    .replace(/\\\(\\d\\\+\\\)/g, ":id")
    .replace(/:\w+/g, ":id")
    .split("?")[0];
}

function isPublicRoute(routePath, line) {
  if (EXPLICIT_PUBLIC_ROUTES.has(routePath)) return true;
  if (routePath.startsWith("/api/verify/")) return true;
  if (/,\s*auth,/.test(line) && (routePath.startsWith("/api/portal/") || routePath.startsWith("/api/profile"))) return true;
  return PUBLIC_PATTERNS.some((re) => re.test(line) || re.test(routePath));
}

function isPrefixGuarded(routePath) {
  if (!routePath.startsWith("/api/")) return false;
  return PREFIXES.some((prefix) => routePath === prefix || routePath.startsWith(`${prefix}/`));
}

function extractGuardVarNames(content) {
  const names = new Set();
  const re = /(?:const|let|var)\s+(\w*[Gg]uard\w*)\s*=\s*\[([\s\S]*?)\];/g;
  let m;
  while ((m = re.exec(content))) {
    const body = m[2];
    if (/auth|enforceModuleAccess|enforceRole|enforceAnyModuleAccess|writeGuard|readGuard|adminGuard|viewGuard|editGuard/.test(body)) {
      names.add(m[1]);
    }
  }
  return names;
}

function fileHasModuleGuard(content) {
  return /enforceModuleAccess\s*\(|enforceAnyModuleAccess\s*\(/.test(content);
}

function lineUsesKnownGuard(line, guardNames) {
  if (!SPREAD_GUARD_RE.test(line)) return false;
  for (const name of guardNames) {
    if (line.includes(`...${name}`)) return true;
  }
  return /\.\.\.(?:write|read|admin|route|api|module|exam|finance|hr|view|edit|guard)\w*/i.test(line);
}

function localContextProtected(content, lineIndex, line, guardNames) {
  const start = Math.max(0, lineIndex - 800);
  const end = Math.min(content.length, lineIndex + line.length + 400);
  const ctx = content.slice(start, end);
  if (PROTECTION_RE.test(line) || PROTECTION_RE.test(ctx)) return true;
  if (lineUsesKnownGuard(line, guardNames)) return true;
  return false;
}

const unprotected = [];

for (const filePath of files) {
  const file = path.relative(path.join(__dirname, ".."), filePath);
  const content = fs.readFileSync(filePath, "utf8");
  const guardNames = extractGuardVarNames(content);
  const routeRe = /(?:app|router)\.(get|post|put|patch|delete)\(\s*(["'`])(\/api\/[\s\S]*?)\2/g;
  let match;
  while ((match = routeRe.exec(content))) {
    const rawPath = match[3].replace(/\s+/g, "");
    const routePath = normalizeRoutePath(rawPath.split(/["']/)[0] || rawPath);
    const lineStart = content.lastIndexOf("\n", match.index) + 1;
    const lineEnd = content.indexOf("\n", match.index);
    const line = content.slice(lineStart, lineEnd > -1 ? lineEnd : undefined).replace(/\s+/g, " ").trim();

    if (isPublicRoute(routePath, line)) continue;
    if (isPrefixGuarded(routePath)) continue;
    if (localContextProtected(content, match.index, line, guardNames)) continue;

    unprotected.push({ file, routePath, line: line.slice(0, 140) });
  }
}

if (unprotected.length) {
  console.error(`❌ ${unprotected.length} route(s) missing module access enforcement:`);
  unprotected.slice(0, 40).forEach((u) => console.error(`   ${u.file} [${u.routePath}]: ${u.line}`));
  if (unprotected.length > 40) console.error(`   ... and ${unprotected.length - 40} more`);
  process.exit(1);
}

console.log("✔ All routes have module access enforcement, global prefix guards, or are explicitly public");
console.log(`   Prefix-guarded modules: ${PREFIXES.length}`);

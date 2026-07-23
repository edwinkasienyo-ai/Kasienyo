/**
 * IMIS SEO & Discoverability API (rev305).
 */
"use strict";

const fs = require("fs");
const path = require("path");
const dns = require("dns").promises;
const tls = require("tls");
const https = require("https");
const http = require("http");

const PUBLIC_DIR = path.join(process.cwd(), "public");
const DATA_DIR = path.join(process.cwd(), "data");
const AUDIT_REPORT_PATH = path.join(DATA_DIR, "seo-audit-latest.json");
const PRIMARY_DOMAIN = "theimis.com";
const WWW_DOMAIN = "www.theimis.com";
const BRAND_KEYWORDS = ["THE-IMIS", "theimis", "IMIS", "www.theimis.com", "Integrated Management Information System", "Basic Learning Institutions"];

const PUBLIC_ROUTES = [
  "/",
  "/index.html",
  "/privacy.html",
  "/terms.html",
  "/compliance.html",
  "/support.html",
  "/about.html",
  "/contact.html",
  "/accessibility.html",
  "/status.html",
  "/cookies.html",
  "/security.html",
  "/robots.txt",
  "/sitemap.xml",
  "/opensearch.xml",
  "/site.webmanifest"
];

function mountSeoDiscoverability(app, deps = {}) {
  const { auth, asyncHandler, enforceRole, ROLES } = deps;
  if (!app || !auth) return;

  const seoRoles = [
    ROLES?.SUPER_SYSTEM_DEVELOPER,
    ROLES?.SYSTEM_DEVELOPER,
    ROLES?.ADMIN,
    ROLES?.HEAD_OF_INSTITUTION
  ].filter(Boolean);

  function scoreFromChecks(checks) {
    const total = checks.length || 1;
    const passed = checks.filter((c) => c.ok).length;
    return Math.round((passed / total) * 100);
  }

  async function dnsLookupHost(host, type) {
    try {
      if (type === "A") return await dns.resolve4(host);
      if (type === "AAAA") return await dns.resolve6(host);
      if (type === "MX") return await dns.resolveMx(host);
      if (type === "TXT") return await dns.resolveTxt(host);
      if (type === "CNAME") return await dns.resolveCname(host);
      if (type === "NS") return await dns.resolveNs(host);
      return [];
    } catch (err) {
      return { error: err.code || err.message };
    }
  }

  async function runDnsAudit() {
    const hosts = [PRIMARY_DOMAIN, WWW_DOMAIN];
    const types = ["A", "AAAA", "MX", "TXT", "CNAME", "NS"];
    const results = {};
    for (const host of hosts) {
      results[host] = {};
      for (const type of types) {
        // eslint-disable-next-line no-await-in-loop
        results[host][type] = await dnsLookupHost(host, type);
      }
    }
    const checks = [
      { id: "root_a", ok: Array.isArray(results[PRIMARY_DOMAIN]?.A) && results[PRIMARY_DOMAIN].A.length > 0, label: "theimis.com A record" },
      { id: "www_resolves", ok: !results[WWW_DOMAIN]?.A?.error || !results[WWW_DOMAIN]?.CNAME?.error, label: "www.theimis.com resolves" },
      { id: "mx", ok: Array.isArray(results[PRIMARY_DOMAIN]?.MX) && results[PRIMARY_DOMAIN].MX.length > 0, label: "MX records present" }
    ];
    return { hosts: results, health_score: scoreFromChecks(checks), checks };
  }

  function fetchSslInfo(host) {
    return new Promise((resolve) => {
      const socket = tls.connect(
        { host, port: 443, servername: host, rejectUnauthorized: false, timeout: 8000 },
        () => {
          const cert = socket.getPeerCertificate();
          socket.end();
          resolve({
            host,
            valid: Boolean(cert?.valid_to),
            subject: cert?.subject,
            issuer: cert?.issuer,
            valid_from: cert?.valid_from,
            valid_to: cert?.valid_to,
            days_remaining: cert?.valid_to
              ? Math.floor((new Date(cert.valid_to).getTime() - Date.now()) / (86400000))
              : null
          });
        }
      );
      socket.on("error", (err) => resolve({ host, error: err.message }));
      socket.on("timeout", () => {
        socket.destroy();
        resolve({ host, error: "timeout" });
      });
    });
  }

  async function runSslAudit() {
    const certs = await Promise.all([fetchSslInfo(PRIMARY_DOMAIN), fetchSslInfo(WWW_DOMAIN)]);
    const checks = certs.map((c) => ({
      id: `ssl_${c.host}`,
      ok: !c.error && (c.days_remaining == null || c.days_remaining > 14),
      label: `SSL ${c.host}`
    }));
    return { certificates: certs, health_score: scoreFromChecks(checks), checks };
  }

  function readPublicFile(relPath) {
    const full = path.join(PUBLIC_DIR, relPath);
    if (!fs.existsSync(full)) return { exists: false, content: null, path: full };
    return { exists: true, content: fs.readFileSync(full, "utf8"), path: full };
  }

  async function runSitemapAudit() {
    const file = readPublicFile("sitemap.xml");
    if (!file.exists) return { health_score: 0, url_count: 0, error: "sitemap.xml missing" };
    const urls = (file.content.match(/<loc>/gi) || []).length;
    const hasTheimis = /theimis\.com/i.test(file.content);
    const checks = [
      { id: "exists", ok: true, label: "sitemap.xml exists" },
      { id: "urls", ok: urls >= 2, label: `${urls} URLs listed` },
      { id: "brand_domain", ok: hasTheimis, label: "theimis.com URLs present" }
    ];
    return { url_count: urls, health_score: scoreFromChecks(checks), checks, sample: file.content.slice(0, 500) };
  }

  async function runRobotsAudit() {
    const file = readPublicFile("robots.txt");
    const hasSitemap = /sitemap:/i.test(file.content || "");
    const allowsAll = /allow:\s*\//i.test(file.content || "");
    const checks = [
      { id: "exists", ok: file.exists, label: "robots.txt exists" },
      { id: "sitemap_ref", ok: hasSitemap, label: "Sitemap reference" },
      { id: "allow", ok: allowsAll, label: "Allow crawl" }
    ];
    return { content: file.content, health_score: scoreFromChecks(checks), checks };
  }

  async function runStructuredDataAudit() {
    const file = readPublicFile("index.html");
    const html = file.content || "";
    const jsonLdBlocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map(
      (m) => m[1]
    );
    const parsed = [];
    jsonLdBlocks.forEach((block, i) => {
      try {
        parsed.push(JSON.parse(block.trim()));
      } catch (_) {
        parsed.push({ parse_error: true, index: i });
      }
    });
    const types = parsed.flatMap((p) => (Array.isArray(p["@graph"]) ? p["@graph"] : [p]).map((n) => n["@type"]).filter(Boolean));
    const ogTags = [...html.matchAll(/<meta\s+property=["']og:([^"']+)["']/gi)].map((m) => m[1]);
    const checks = [
      { id: "jsonld", ok: parsed.length > 0, label: "JSON-LD blocks" },
      { id: "org", ok: types.some((t) => /Organization|EducationalOrganization|WebSite/i.test(String(t))), label: "Schema.org types" },
      { id: "og", ok: ogTags.length >= 3, label: "Open Graph tags" }
    ];
    return { json_ld: parsed, og_tags: ogTags, health_score: scoreFromChecks(checks), checks };
  }

  function fetchUrlStatus(url, redirects = []) {
    return new Promise((resolve) => {
      if (redirects.length > 5) return resolve({ url, error: "redirect_loop", status: 0 });
      const lib = url.startsWith("https") ? https : http;
      const req = lib.get(url, { timeout: 8000 }, (res) => {
        if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location) {
          const next = new URL(res.headers.location, url).href;
          fetchUrlStatus(next, [...redirects, url]).then(resolve);
          return;
        }
        resolve({ url, status: res.statusCode, ok: res.statusCode >= 200 && res.statusCode < 400 });
      });
      req.on("error", (err) => resolve({ url, error: err.message, ok: false }));
      req.on("timeout", () => {
        req.destroy();
        resolve({ url, error: "timeout", ok: false });
      });
    });
  }

  async function runCrawlabilityAudit() {
    const base = `https://${WWW_DOMAIN}`;
    const localChecks = PUBLIC_ROUTES.map((route) => {
      const rel = route.replace(/^\//, "");
      const file = readPublicFile(rel || "index.html");
      return { route, local_exists: route === "/" ? readPublicFile("index.html").exists : file.exists };
    });
    const remoteSample = await Promise.all(
      ["/", "/robots.txt", "/sitemap.xml"].map((r) => fetchUrlStatus(`${base}${r}`))
    );
    const checks = [
      { id: "index", ok: localChecks.find((c) => c.route === "/")?.local_exists, label: "index.html local" },
      { id: "robots", ok: localChecks.find((c) => c.route === "/robots.txt")?.local_exists, label: "robots.txt local" },
      { id: "remote", ok: remoteSample.some((r) => r.ok), label: "Remote HTTPS reachable (or DNS pending)" }
    ];
    return { local_pages: localChecks, remote_probe: remoteSample, health_score: scoreFromChecks(checks), checks };
  }

  async function runBrandingAudit() {
    const file = readPublicFile("index.html");
    const html = (file.content || "").toLowerCase();
    const titleMatch = file.content?.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? titleMatch[1] : "";
    const keywordHits = BRAND_KEYWORDS.map((kw) => ({
      keyword: kw,
      in_title: title.toLowerCase().includes(kw.toLowerCase()),
      in_meta: html.includes(kw.toLowerCase()),
      in_body: html.includes(kw.toLowerCase())
    }));
    const checks = keywordHits.map((k) => ({
      id: k.keyword,
      ok: k.in_title || k.in_meta,
      label: k.keyword
    }));
    return { title, keyword_hits: keywordHits, health_score: scoreFromChecks(checks), checks };
  }

  async function runKeywordReport() {
    const branding = await runBrandingAudit();
    const structured = await runStructuredDataAudit();
    const scores = BRAND_KEYWORDS.map((kw) => {
      const hit = branding.keyword_hits.find((k) => k.keyword === kw);
      let score = 0;
      if (hit?.in_title) score += 40;
      if (hit?.in_meta) score += 35;
      if (hit?.in_body) score += 25;
      return { keyword: kw, score };
    });
    const avg = scores.length ? Math.round(scores.reduce((s, k) => s + k.score, 0) / scores.length) : 0;
    return { scores, average_score: avg, structured_data_types: structured.json_ld?.length || 0 };
  }

  async function runIndexingTroubleshooting() {
    const [dnsAudit, sslAudit, sitemap, robots, structured, crawl, branding] = await Promise.all([
      runDnsAudit(),
      runSslAudit(),
      runSitemapAudit(),
      runRobotsAudit(),
      runStructuredDataAudit(),
      runCrawlabilityAudit(),
      runBrandingAudit()
    ]);
    const rootCauses = [];
    const externalActions = [];
    if (!dnsAudit.checks?.find((c) => c.id === "root_a")?.ok) {
      rootCauses.push("theimis.com has no public A record or DNS not propagated.");
      externalActions.push("Point theimis.com A record to production server IP.");
    }
    if (!dnsAudit.checks?.find((c) => c.id === "www_resolves")?.ok) {
      externalActions.push("Add www CNAME to theimis.com or A record for www.");
    }
    if ((sslAudit.health_score || 0) < 80) {
      rootCauses.push("SSL certificate missing, expiring, or not provisioned for www.");
      externalActions.push("Install valid TLS cert (Let's Encrypt / hosting panel) for theimis.com and www.");
    }
    if ((sitemap.url_count || 0) < 2) {
      rootCauses.push("Sitemap has insufficient URLs.");
      externalActions.push("Regenerate sitemap via POST /api/seo/actions/regenerate-sitemap.");
    }
    const gscMeta = String(process.env.GOOGLE_SITE_VERIFICATION || "").trim();
    if (!gscMeta || gscMeta.includes("placeholder")) {
      rootCauses.push("Google Search Console verification meta not configured.");
      externalActions.push("Register at Google Search Console, add verification meta to GOOGLE_SITE_VERIFICATION env.");
    }
    externalActions.push(
      "Submit sitemap https://www.theimis.com/sitemap.xml in Google Search Console and Bing Webmaster Tools.",
      "Allow 2–6 weeks for indexing after DNS + SSL + verification are complete."
    );
    return {
      generated_at: new Date().toISOString(),
      summary: {
        dns: dnsAudit.health_score,
        ssl: sslAudit.health_score,
        sitemap: sitemap.health_score,
        robots: robots.health_score,
        structured: structured.health_score,
        crawl: crawl.health_score,
        branding: branding.health_score
      },
      root_causes: rootCauses,
      external_actions: externalActions,
      audits: { dns: dnsAudit, ssl: sslAudit, sitemap, robots, structured, crawl, branding }
    };
  }

  async function runSearchConsoleReadiness() {
    const index = readPublicFile("index.html");
    const gsc = String(process.env.GOOGLE_SITE_VERIFICATION || "placeholder-replace-with-search-console-token").trim();
    const bing = String(process.env.BING_SITE_VERIFICATION || "placeholder-replace-with-bing-token").trim();
    const hasGscMeta = index.content?.includes("google-site-verification");
    const hasBingMeta = index.content?.includes("msvalidate.01");
    const sitemapUrl = `https://www.theimis.com/sitemap.xml`;
    return {
      google_verification_meta_ready: hasGscMeta && !gsc.includes("placeholder"),
      bing_verification_meta_ready: hasBingMeta && !bing.includes("placeholder"),
      env_google_token_set: !gsc.includes("placeholder"),
      env_bing_token_set: !bing.includes("placeholder"),
      sitemap_url: sitemapUrl,
      canonical: "https://www.theimis.com/"
    };
  }

  function regenerateSitemap() {
    const base = "https://www.theimis.com";
    const alt = "https://theimis.com";
    const urls = PUBLIC_ROUTES.filter((r) => r !== "/index.html").map((route) => {
      const loc = route === "/" ? `${base}/` : `${base}${route}`;
      return `  <url>\n    <loc>${loc}</loc>\n    <changefreq>${route === "/" ? "daily" : "monthly"}</changefreq>\n    <priority>${route === "/" ? "1.0" : "0.6"}</priority>\n  </url>`;
    });
    urls.unshift(`  <url>\n    <loc>${alt}/</loc>\n    <changefreq>daily</changefreq>\n    <priority>1.0</priority>\n  </url>`);
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
    fs.writeFileSync(path.join(PUBLIC_DIR, "sitemap.xml"), xml);
    return { url_count: urls.length, path: "/sitemap.xml" };
  }

  function regenerateMetadata() {
    const indexPath = path.join(PUBLIC_DIR, "index.html");
    let html = fs.readFileSync(indexPath, "utf8");
    const gsc = String(process.env.GOOGLE_SITE_VERIFICATION || "placeholder-replace-with-search-console-token").trim();
    const bing = String(process.env.BING_SITE_VERIFICATION || "placeholder-replace-with-bing-token").trim();
    if (!html.includes("google-site-verification")) {
      html = html.replace(
        "<meta name=\"application-name\"",
        `<meta name="google-site-verification" content="${gsc}" />\n    <meta name="msvalidate.01" content="${bing}" />\n    <meta name="application-name"`
      );
    }
    if (!html.includes("EducationalOrganization")) {
      const extraLd = `\n    <script type="application/ld+json">\n      {"@context":"https://schema.org","@type":"EducationalOrganization","name":"THE-IMIS","url":"https://www.theimis.com/","description":"Integrated Management Information System for Basic Learning Institutions in Kenya."}\n    </script>`;
      html = html.replace("</head>", `${extraLd}\n  </head>`);
    }
    fs.writeFileSync(indexPath, html);
    return { updated: true, index_path: indexPath };
  }

  async function runFullAudit() {
    const report = await runIndexingTroubleshooting();
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(AUDIT_REPORT_PATH, JSON.stringify(report, null, 2));
    return { saved_to: AUDIT_REPORT_PATH, report };
  }

  app.get(
    "/api/seo/dashboard",
    auth,
    enforceRole?.(seoRoles),
    asyncHandler(async (_req, res) => {
      const [dns, ssl, sitemap, robots, structured, crawl, branding, keywords, gsc] = await Promise.all([
        runDnsAudit(),
        runSslAudit(),
        runSitemapAudit(),
        runRobotsAudit(),
        runStructuredDataAudit(),
        runCrawlabilityAudit(),
        runBrandingAudit(),
        runKeywordReport(),
        runSearchConsoleReadiness()
      ]);
      const kpis = {
        overall_health: Math.round(
          (dns.health_score + ssl.health_score + sitemap.health_score + robots.health_score + structured.health_score + crawl.health_score + branding.health_score) / 7
        ),
        dns: dns.health_score,
        ssl: ssl.health_score,
        sitemap_urls: sitemap.url_count,
        robots: robots.health_score,
        structured: structured.health_score,
        crawl: crawl.health_score,
        branding: branding.health_score,
        keyword_average: keywords.average_score,
        search_console_ready: gsc.google_verification_meta_ready
      };
      res.json({ kpis, gsc, keywords });
    })
  );

  app.get("/api/seo/dns-audit", auth, enforceRole?.(seoRoles), asyncHandler(async (_req, res) => res.json(await runDnsAudit())));
  app.get("/api/seo/ssl-audit", auth, enforceRole?.(seoRoles), asyncHandler(async (_req, res) => res.json(await runSslAudit())));
  app.get("/api/seo/sitemap-audit", auth, enforceRole?.(seoRoles), asyncHandler(async (_req, res) => res.json(await runSitemapAudit())));
  app.get("/api/seo/robots-audit", auth, enforceRole?.(seoRoles), asyncHandler(async (_req, res) => res.json(await runRobotsAudit())));
  app.get("/api/seo/structured-data-audit", auth, enforceRole?.(seoRoles), asyncHandler(async (_req, res) => res.json(await runStructuredDataAudit())));
  app.get("/api/seo/crawlability-audit", auth, enforceRole?.(seoRoles), asyncHandler(async (_req, res) => res.json(await runCrawlabilityAudit())));
  app.get("/api/seo/branding-audit", auth, enforceRole?.(seoRoles), asyncHandler(async (_req, res) => res.json(await runBrandingAudit())));
  app.get("/api/seo/keyword-report", auth, enforceRole?.(seoRoles), asyncHandler(async (_req, res) => res.json(await runKeywordReport())));
  app.get("/api/seo/indexing-troubleshooting", auth, enforceRole?.(seoRoles), asyncHandler(async (_req, res) => res.json(await runIndexingTroubleshooting())));
  app.get("/api/seo/search-console-readiness", auth, enforceRole?.(seoRoles), asyncHandler(async (_req, res) => res.json(await runSearchConsoleReadiness())));

  app.post(
    "/api/seo/actions/regenerate-sitemap",
    auth,
    enforceRole?.(seoRoles),
    asyncHandler(async (_req, res) => res.json({ message: "Sitemap regenerated.", ...regenerateSitemap() }))
  );
  app.post(
    "/api/seo/actions/regenerate-metadata",
    auth,
    enforceRole?.([ROLES?.SUPER_SYSTEM_DEVELOPER, ROLES?.SYSTEM_DEVELOPER].filter(Boolean)),
    asyncHandler(async (_req, res) => res.json({ message: "Index metadata updated.", ...regenerateMetadata() }))
  );
  app.post(
    "/api/seo/actions/run-full-audit",
    auth,
    enforceRole?.(seoRoles),
    asyncHandler(async (_req, res) => {
      const result = await runFullAudit();
      res.json({ message: "Full SEO audit saved.", ...result });
    })
  );
}

module.exports = { mountSeoDiscoverability };

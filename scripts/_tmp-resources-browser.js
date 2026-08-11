const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("http://127.0.0.1:5080/resources.html?v=rev413", { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForTimeout(5000);
  const state = await page.evaluate(() => ({
    status: document.getElementById("resourcesStatus")?.textContent,
    cards: document.querySelectorAll(".resource-card").length,
    gradeOpts: document.getElementById("filterGrade")?.options?.length
  }));
  console.log(JSON.stringify({ state, errors }, null, 2));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });

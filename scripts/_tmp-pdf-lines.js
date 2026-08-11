const fs = require("fs");
const pdf = require("pdf-parse");
(async () => {
  const text = (await pdf(fs.readFileSync("C:/Users/PSC-0013/Downloads/THE Provisional Merit List 26-27-02-ET-SEL-001.pdf"))).text;
  const names = ["STEVE BIKO","BROMICKS","EMMACULATE","GEORGE ORWA","DAVID OCHANDA","BRIGHTON","SHERYL ACHIENG","GODWIN","ELIZABETH AKINYI","IRENE ANYANGO","WAINE ROONEY"];
  for (const n of names) {
    const lines = text.split(/\r?\n/).filter((l) => l.toUpperCase().includes(n.split(" ")[0]));
    console.log("\n===", n, "===");
    lines.slice(0, 5).forEach((l) => console.log(JSON.stringify(l)));
  }
})();

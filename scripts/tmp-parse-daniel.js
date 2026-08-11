const fs = require("fs");
const parse = fs.readFileSync("scripts/parse-g9-zonal-pdf-authority.js", "utf8");
eval(parse.replace("(async () => {", "async function main() {").replace("})().catch", "//").split("require(\"dotenv\")")[0]);
const rest = "45418632467885——989693969393818";
console.log(parseMarksRest(rest));

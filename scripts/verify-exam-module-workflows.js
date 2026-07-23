/**
 * Verifies each module has 20+ workflows in catalog (rev252 UAT helper).
 */
const { MANIFEST } = require("../config/exam-academic-module-manifest");
const { getWorkflowCatalog } = require("../config/exam-module-workflow-catalog");

let pass = 0;
let fail = 0;
MANIFEST.modules.forEach((m) => {
  const cat = getWorkflowCatalog(m.examTab, m.group);
  if (cat.verified) pass++;
  else {
    fail++;
    console.warn(`FAIL ${m.examTab}: only ${cat.total_flows} flows`);
  }
});
console.log(`Workflow UAT: ${pass}/${MANIFEST.modules.length} modules have 20+ flows, ${fail} below threshold`);
process.exit(fail > 0 ? 1 : 0);

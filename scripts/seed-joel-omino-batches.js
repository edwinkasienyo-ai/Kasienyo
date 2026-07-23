"use strict";
const { seedJoelOminoExamBatches } = require("../src/services/joelOminoBatchSeedService");

(async () => {
  const result = await seedJoelOminoExamBatches();
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.error ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

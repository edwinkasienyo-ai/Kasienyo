"use strict";

function registerLegacyRoutesPreCsrf(app) {
  require("./legacy/exam-routes").registerExamLegacyRoutes(app);
  require("./legacy/finance-routes").registerFinanceLegacyRoutes(app);
  require("./legacy/attendance-routes").registerAttendanceLegacyRoutes(app);
  require("./legacy/staff-routes").registerStaffLegacyRoutes(app);
  require("./legacy/learners-routes").registerLearnersLegacyRoutes(app);
  require("./legacy/institution-routes").registerInstitutionLegacyRoutes(app);
  require("./legacy/misc-routes").registerMiscLegacyRoutes(app);
}

module.exports = { registerLegacyRoutesPreCsrf };

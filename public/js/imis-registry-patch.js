/* Registry User Type categories for institution admins */
(function (global) {
  const CATEGORIES = [
    { key: "cat_TEACHER", label: "Teacher" },
    { key: "cat_SENIOR_TEACHER", label: "Senior Teacher" },
    { key: "cat_HEAD_OF_DEPARTMENT", label: "Head of Department" },
    { key: "cat_NON_TEACHING_STAFF", label: "Support Staff" },
    { key: "cat_BOM", label: "BoM" },
    { key: "cat_PERSONAL_ASSISTANT", label: "PA" },
    { key: "cat_SPONSOR", label: "Sponsor" },
    { key: "cat_SERVICE_PROVIDER", label: "Service Providers" },
    { key: "cat_TP_PTC_VL", label: "TP/PTC/VL" },
    { key: "cat_PARENT", label: "Parent/Guardian" },
    { key: "cat_ICT_MANAGER", label: "ICT Manager" },
    { key: "cat_HEAD_OF_INSTITUTION", label: "Principal/HOI" },
    { key: "cat_DEPUTY_HEAD_OF_INSTITUTION", label: "D/Principal/HOI" },
    { key: "cat_LEARNER", label: "Learner" }
  ];

  function patchScopeOptions() {
    if (typeof global.resolveRegistryScopeOptions !== "function") return;
    const original = global.resolveRegistryScopeOptions;
    global.resolveRegistryScopeOptions = function patchedResolveRegistryScopeOptions() {
      const base = original();
      const role = String(global.portalContext?.role || "").toUpperCase();
      if (["ADMIN", "HEAD_OF_INSTITUTION", "ICT_MANAGER", "DEPUTY_HEAD_OF_INSTITUTION"].includes(role)) {
        return [{ key: "user", label: "All Users" }, { key: "institution_users", label: "Users by Institution" }, ...CATEGORIES];
      }
      return base;
    };
  }

  global.addEventListener("load", patchScopeOptions, { once: true });
  global.addEventListener("imis-portal-context-ready", patchScopeOptions);
})(window);

/**
 * IMIS Exam Planning — Client CBC level metadata (shared by Curriculum modules)
 */
(function (global) {
  const LEVEL_COLORS = {
    "senior-secondary": { bg: "#7c2d12", fg: "#fff", border: "#fbbf24" },
    "junior-secondary": { bg: "#b45309", fg: "#fff", border: "#fde68a" },
    "upper-primary": { bg: "#a16207", fg: "#fff", border: "#fef08a" },
    "lower-primary": { bg: "#c2410c", fg: "#fff", border: "#fed7aa" },
    "pre-primary": { bg: "#92400e", fg: "#fff", border: "#fcd34d" }
  };

  const LEVEL_ORDER = ["senior-secondary", "junior-secondary", "upper-primary", "lower-primary", "pre-primary"];

  const CBC_RAW = [
    { key: "pre-primary", label: "Pre-Primary", grades: ["Play Group", "PP1", "PP2"], learningAreas: ["Language Activities", "Mathematical Activities", "Psychomotor Activities", "Creative Activities", "Environmental Activities", "Religious Activities", "Pastoral Instruction Programme"] },
    { key: "lower-primary", label: "Lower Primary", grades: ["Grade 1", "Grade 2", "Grade 3"], learningAreas: ["Indigenous Language Activities", "Kiswahili Language Activities/Kenya Sign Language Activities", "English Language Activities", "Mathematical Activities", "Christian Religious Education Activities", "Environmental Activities", "Creative Activities", "Integrated Learning Activities", "Pastoral Instruction Programme"] },
    { key: "upper-primary", label: "Upper Primary", grades: ["Grade 4", "Grade 5", "Grade 6"], learningAreas: ["English Number", "Kiswahili/Kenya Sign Language", "Mathematics", "Religious Education", "Science & Technology", "Agriculture", "Social Studies", "SSTRE", "Creative Arts", "Pastoral/Religious Instruction Programme"] },
    { key: "junior-secondary", label: "Junior Secondary", grades: ["Grade 7", "Grade 8", "Grade 9"], learningAreas: ["English", "Kiswahili/Kenya Sign Language", "Mathematics", "Religious Education (CRE, HRE, IRE)", "Social Studies", "Integrated Science", "Pre-Technical Studies", "Agriculture", "Creative Arts and Sports", "Pastoral/Religious Instructional Program", "Arabic", "French", "German", "Indigenous Language", "Mandarin"] },
    {
      key: "senior-secondary", label: "Senior Secondary", grades: ["Grade 10", "Grade 11", "Grade 12", "Form 3", "Form 4"],
      learningAreas: ["English", "Kiswahili/KSL", "Mathematics", "Biology", "Chemistry", "Physics", "History & Citizenship", "Geography", "Business Studies", "Agriculture", "Computer Studies", "Religious Education", "Pre-Technical Studies", "French", "German", "Arabic", "Indigenous Languages", "Home Science", "Aviation Technology", "Building and Construction", "Electrical Technology", "Metal Technology", "Wood Technology", "Community Service Learning", "Physical Education"]
    }
  ];

  function buildLevelsPayload() {
    const levels = LEVEL_ORDER.map((key) => {
      const raw = CBC_RAW.find((r) => r.key === key);
      if (!raw) return null;
      return {
        key: raw.key,
        label: raw.label,
        grades: [...(raw.grades || [])],
        learning_areas: [...(raw.learningAreas || [])].sort(),
        colors: LEVEL_COLORS[key] || { bg: "#334155", fg: "#fff", border: "#cbd5e1" }
      };
    }).filter(Boolean);
    return { levels, level_order: LEVEL_ORDER, colors: LEVEL_COLORS };
  }

  function resolveLevelForGrade(grade, formName) {
    const g = String(grade || "").trim();
    const f = String(formName || "").trim();
    for (const raw of CBC_RAW) {
      if (g && (raw.grades || []).includes(g)) return { key: raw.key, label: raw.label };
      if (f && (raw.grades || []).some((gr) => gr.toLowerCase() === f.toLowerCase())) return { key: raw.key, label: raw.label };
    }
    return { key: "", label: "" };
  }

  function applyLevels(state, apiPayload) {
    const fb = buildLevelsPayload();
    const apiLevels = apiPayload?.levels?.length ? apiPayload.levels : null;
    state.levels = apiLevels || fb.levels;
    state.levelOrder = apiPayload?.level_order?.length ? apiPayload.level_order : fb.level_order;
    return state;
  }

  function enrichEntry(entry) {
    if (!entry || entry.level_key) return entry;
    const lv = resolveLevelForGrade(entry.grade, entry.form_name);
    return { ...entry, level_key: lv.key || entry.level_key || "unknown", level_label: lv.label || entry.level_label || "" };
  }

  global.IMIS_EXAM_CURRICULUM_META = {
    NEW: "__new__",
    LEVEL_ORDER,
    COMPREHENSIVE_LEVEL_ORDER: LEVEL_ORDER.filter((k) => k !== "senior-secondary"),
    buildLevelsPayload,
    resolveLevelForGrade,
    applyLevels,
    enrichEntry,
    levelByKey: (levels, key) => (levels || []).find((l) => l.key === key) || null,
    gradesForLevel: (levels, key) => global.IMIS_EXAM_CURRICULUM_META.levelByKey(levels, key)?.grades || [],
    lasForLevel: (levels, key) => global.IMIS_EXAM_CURRICULUM_META.levelByKey(levels, key)?.learning_areas || [],
    levelsForInstitution(levelCode, category) {
      const code = String(levelCode || "").toUpperCase();
      const cat = String(category || "").toLowerCase();
      const isComprehensive = code === "CS" || code === "PJ" || cat.includes("comprehensive");
      if (isComprehensive) return LEVEL_ORDER.filter((k) => k !== "senior-secondary");
      if (code === "JS") return ["junior-secondary"];
      if (code === "SS") return ["senior-secondary"];
      if (code === "P") return ["pre-primary", "lower-primary", "upper-primary"];
      return LEVEL_ORDER;
    },
    instQ(extra) {
      const i = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || 0);
      const base = i ? `institution_id=${i}` : "";
      if (!extra) return base ? `?${base}` : "";
      return base ? `?${base}&${extra}` : `?${extra}`;
    },
    async api(path, opts = {}) {
      const normalized = { ...opts };
      if (typeof normalized.body === "string") {
        try { normalized.body = JSON.parse(normalized.body); } catch (_) { /* keep */ }
      }
      const instId = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || 0);
      if (instId && normalized.body && typeof normalized.body === "object" && !normalized.body.institution_id) {
        normalized.body = { ...normalized.body, institution_id: instId };
      }
      const paths = Array.isArray(path) ? path : [path];
      let lastErr;
      for (const p of paths) {
        try {
          if (typeof global.request === "function") return await global.request(p, normalized);
          const token = String(localStorage.getItem("token") || "").trim();
          const body = normalized.body != null && typeof normalized.body === "object"
            ? JSON.stringify(normalized.body) : normalized.body;
          const res = await fetch(p, {
            ...normalized,
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
              ...(normalized.headers || {})
            },
            body
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || res.statusText || "Request failed");
          return data;
        } catch (err) {
          lastErr = err;
          const msg = String(err.message || "");
          if (/too many requests/i.test(msg)) throw err;
          if (!/not found/i.test(msg)) throw err;
        }
      }
      throw lastErr || new Error("Request failed");
    },
    entryPaths(suffix = "") {
      const q = global.IMIS_EXAM_CURRICULUM_META.instQ();
      return [
        `/api/exam-engine/planning/curriculum${suffix}${q}`,
        `/api/exam-engine/curriculum-design${suffix}${q}`
      ];
    },
    showFlash(host, type, message, autoHideMs = 6000) {
      if (!host || !message) return;
      let box = host.querySelector("[data-curr-flash]");
      if (!box) {
        box = document.createElement("div");
        box.setAttribute("data-curr-flash", "");
        host.insertBefore(box, host.firstChild);
      }
      box.className = `imis-exam-curr-flash imis-exam-curr-flash--${type === "success" ? "success" : "error"}`;
      box.textContent = String(message);
      box.hidden = false;
      if (type === "success" && autoHideMs > 0) {
        clearTimeout(box._currFlashTimer);
        box._currFlashTimer = setTimeout(() => { box.hidden = true; }, autoHideMs);
      }
    },
    clearFlash(host) {
      const box = host?.querySelector?.("[data-curr-flash]");
      if (box) box.hidden = true;
    }
  };
})(typeof window !== "undefined" ? window : globalThis);

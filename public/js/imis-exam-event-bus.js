/**
 * IMIS Examination & Academic Event Bus (rev248).
 * examEventBus ↔ academicEventBus with persistence and cross-engine bridge.
 */
(function (global) {
  const REV = "rev248";
  const MAX_LOCAL = 200;

  function instId() {
    return Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || global.IMIS_EXAM_ACADEMIC_CONTEXT?.institution_id || 0) || 0;
  }

  function instQuery() {
    const id = instId();
    return id ? `?institution_id=${id}` : "";
  }

  async function persistEvent(bus, event) {
    const F = global.IMIS_EXAM_MODULE_FOUNDATION;
    if (!F?.apiFetch || !instId()) return;
    try {
      await F.apiFetch(`/api/exam-engine/event-bus/publish${instQuery()}`, {
        method: "POST",
        body: JSON.stringify({ bus, event })
      });
    } catch (_) { /* offline queue */ }
  }

  function createBus(name) {
    const listeners = new Map();
    const history = [];

    return {
      name,
      subscribe(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
        return () => listeners.get(type)?.delete(fn);
      },
      async publish(type, payload = {}) {
        const event = {
          type,
          bus: name,
          payload,
          institution_id: instId(),
          at: new Date().toISOString()
        };
        history.unshift(event);
        if (history.length > MAX_LOCAL) history.length = MAX_LOCAL;
        (listeners.get(type) || []).forEach((fn) => {
          try { fn(event); } catch (e) { console.warn(`[${name}] listener error`, e); }
        });
        (listeners.get("*") || []).forEach((fn) => {
          try { fn(event); } catch (e) { console.warn(`[${name}] wildcard error`, e); }
        });
        await persistEvent(name, event);
        if (name === "examEventBus") global.academicEventBus?.publish(`EXAM_${type}`, payload);
        if (name === "academicEventBus") global.examEventBus?.publish(`ACADEMIC_${type}`, payload);
        return event;
      },
      getHistory(limit = 50) {
        return history.slice(0, limit);
      },
      async syncFromServer() {
        const F = global.IMIS_EXAM_MODULE_FOUNDATION;
        if (!F?.apiFetch || !instId()) return [];
        try {
          const data = await F.apiFetch(`/api/exam-engine/event-bus/stream${instQuery()}&bus=${encodeURIComponent(name)}&limit=50`);
          (data.events || []).forEach((ev) => history.unshift(ev));
          return data.events || [];
        } catch (_) {
          return [];
        }
      }
    };
  }

  if (!global.examEventBus) global.examEventBus = createBus("examEventBus");
  if (!global.academicEventBus) global.academicEventBus = createBus("academicEventBus");

  global.IMIS_EXAM_EVENT_BUS = {
    REV,
    examEventBus: global.examEventBus,
    academicEventBus: global.academicEventBus,
    CROSS_ENGINE_EVENTS: [
      "EXAM_CONFIG_PUBLISHED",
      "CURRICULUM_MAP_ACTIVATED",
      "EXAM_RESULTS_RELEASED",
      "INTERVENTION_CREATED",
      "ACADEMIC_CALENDAR_PUBLISHED",
      "LEARNER_ENROLLED",
      "LEARNER_PROMOTED"
    ],
    publishExam: (type, payload) => global.examEventBus.publish(type, payload),
    publishAcademic: (type, payload) => global.academicEventBus.publish(type, payload)
  };
})(typeof window !== "undefined" ? window : globalThis);

/**
 * Visibility-aware polling — pauses when tab hidden, prevents duplicate intervals.
 * Circuit breaker: repeated poll failures back off instead of spamming the console.
 */
(function (global) {
  const timers = new Map();
  const debouncers = new Map();
  const inFlight = new Map();
  const failures = new Map();
  const circuitUntil = new Map();

  const MAX_FAILURES = 3;
  const BASE_COOLDOWN_MS = 60000;
  const MAX_COOLDOWN_MS = 900000;

  function minIntervalMs(ms, floorMs = 60000) {
    return Math.max(Number(floorMs) || 60000, Number(ms) || 60000);
  }

  function circuitOpen(key) {
    const until = circuitUntil.get(key);
    if (!until) return false;
    if (Date.now() >= until) {
      circuitUntil.delete(key);
      failures.delete(key);
      return false;
    }
    return true;
  }

  function recordPollFailure(key) {
    const n = (failures.get(key) || 0) + 1;
    failures.set(key, n);
    if (n >= MAX_FAILURES) {
      const cooldown = Math.min(
        MAX_COOLDOWN_MS,
        BASE_COOLDOWN_MS * Math.pow(2, Math.min(6, n - MAX_FAILURES))
      );
      circuitUntil.set(key, Date.now() + cooldown);
    }
  }

  function recordPollSuccess(key) {
    failures.delete(key);
    circuitUntil.delete(key);
  }

  function runPollFn(key, fn) {
    let result;
    try {
      result = fn();
    } catch (_) {
      recordPollFailure(key);
      return;
    }
    if (result && typeof result.then === "function") {
      result.then(() => recordPollSuccess(key)).catch(() => recordPollFailure(key));
    } else {
      recordPollSuccess(key);
    }
  }

  function clear(key) {
    const entry = timers.get(key);
    if (entry) {
      if (entry.type === "interval") clearInterval(entry.handle);
      else clearTimeout(entry.handle);
      timers.delete(key);
    }
    const debounced = debouncers.get(key);
    if (debounced) {
      clearTimeout(debounced);
      debouncers.delete(key);
    }
    failures.delete(key);
    circuitUntil.delete(key);
  }

  function clearAll() {
    Array.from(timers.keys()).forEach(clear);
    debouncers.forEach((handle) => clearTimeout(handle));
    debouncers.clear();
    inFlight.clear();
    failures.clear();
    circuitUntil.clear();
  }

  function setInterval(key, fn, ms, options = {}) {
    const floor = options.serverPoll ? 60000 : options.minMs || 60000;
    const intervalMs = minIntervalMs(ms, floor);
    clear(key);
    const tick = () => {
      if (global.document?.hidden) return;
      if (circuitOpen(key)) return;
      runPollFn(key, fn);
    };
    const handle = global.setInterval(tick, intervalMs);
    timers.set(key, { type: "interval", handle, fn, intervalMs, options });
    if (!global.__imisPollingVisibilityBound) {
      global.__imisPollingVisibilityBound = true;
      global.document?.addEventListener("visibilitychange", () => {
        if (global.document.hidden) return;
        timers.forEach((entry, pollKey) => {
          if (circuitOpen(pollKey)) return;
          runPollFn(pollKey, entry.fn);
        });
      });
    }
    return handle;
  }

  function setTimeoutLoop(key, fn, ms, options = {}) {
    const intervalMs = minIntervalMs(ms, options.minMs || 60000);
    clear(key);
    const schedule = () => {
      const handle = global.setTimeout(() => {
        if (!global.document?.hidden && !circuitOpen(key)) {
          runPollFn(key, fn);
        }
        if (timers.has(key)) schedule();
      }, intervalMs);
      timers.set(key, { type: "timeout", handle, fn, intervalMs, options });
    };
    schedule();
    return null;
  }

  function debounce(key, fn, ms = 300) {
    clear(key);
    const handle = global.setTimeout(() => {
      debouncers.delete(key);
      try {
        fn();
      } catch (_) {
        /* ignore debounce errors */
      }
    }, Math.max(120, Number(ms) || 300));
    debouncers.set(key, handle);
  }

  function dedupeFetch(key, fn) {
    if (inFlight.has(key)) return inFlight.get(key);
    const run = Promise.resolve()
      .then(fn)
      .finally(() => {
        if (inFlight.get(key) === run) inFlight.delete(key);
      });
    inFlight.set(key, run);
    return run;
  }

  global.IMIS_POLL = {
    setInterval,
    setTimeoutLoop,
    clear,
    clearAll,
    minIntervalMs,
    debounce,
    dedupeFetch,
    circuitOpen,
    recordPollFailure,
    recordPollSuccess
  };
})(typeof window !== "undefined" ? window : globalThis);

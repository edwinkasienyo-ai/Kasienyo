/**
 * IMIS Phase 2 — Right panel live data, notification polling, badge counts.
 * Spec: IMIS-MASTER-DASHBOARD-LAYOUT-SPEC.md §6, §10.4–10.6
 */
(function (global) {
  const POLL_MS = 60_000;
  const PENDING_STATUSES = new Set(["PENDING", "SUBMITTED", "UNDER_REVIEW", "NEW"]);
  const APPROVAL_KINDS = new Set(["institution_application", "vacancy_request", "admission_request"]);

  let pollHandle = null;
  let notificationsCache = { items: [], fetchedAt: 0 };
  let panelOpen = false;

  function esc(text) {
    if (typeof escapeHtml === "function") return escapeHtml(text);
    const d = document.createElement("div");
    d.textContent = String(text ?? "");
    return d.innerHTML;
  }

  function fmtDate(value) {
    if (!value) return "—";
    try {
      return new Date(value).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" });
    } catch (_) {
      return String(value);
    }
  }

  function isPendingStatus(status) {
    const s = String(status || "").trim().toUpperCase();
    if (!s) return false;
    if (["APPROVED", "REJECTED", "WITHDRAWN", "CLOSED", "COMPLETED"].includes(s)) return false;
    return PENDING_STATUSES.has(s) || s.includes("PENDING") || s.includes("REVIEW");
  }

  async function apiGet(path) {
    if (typeof request === "function") return request(path);
    const token = String(
      (typeof global.getDashboardAuthToken === "function" ? global.getDashboardAuthToken() : "")
      || global.localStorage?.getItem("token")
      || global.localStorage?.getItem("imis_token")
      || ""
    ).trim();
    const res = await fetch(path, {
      credentials: "same-origin",
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || res.statusText || "Request failed");
    }
    return res.json();
  }

  function moduleForNotification(item) {
    const kind = String(item?.kind || "");
    if (kind === "institution_application") {
      return { module: "enterprise-registration", options: { registrationFocus: "approval-workflow" } };
    }
    if (kind === "vacancy_request") return { module: "hr-recruitment" };
    if (kind === "admission_request") return { module: "admission-processing-centre" };
    return null;
  }

  function openNotificationItem(item) {
    const target = moduleForNotification(item);
    if (target && typeof global.openModule === "function") {
      global.openModule(target.module, target.options || {});
      return;
    }
    if (typeof global.IMIS_PHASE1?.setRightPanelOpen === "function") {
      global.IMIS_PHASE1.setRightPanelOpen(true);
      global.IMIS_PHASE1.activateRightTab("notifications");
    }
  }

  function renderListItems(items, emptyMsg) {
    if (!items.length) {
      return `<p class="imis-right-pane__empty">${esc(emptyMsg)}</p>`;
    }
    return `<ul class="imis-right-list" role="list">
      ${items
        .slice(0, 40)
        .map(
          (row) => `<li class="imis-right-list__item" role="listitem">
            <button type="button" class="imis-right-list__btn" data-imis-notify-id="${esc(row.id)}" data-imis-notify-kind="${esc(row.kind)}">
              <span class="imis-right-list__kind">${esc(String(row.kind || "alert").replace(/_/g, " "))}</span>
              <strong class="imis-right-list__title">${esc(row.title || "Notification")}</strong>
              <span class="imis-right-list__meta">${esc(row.status || "—")} · ${esc(fmtDate(row.created_at))}</span>
            </button>
          </li>`
        )
        .join("")}
    </ul>`;
  }

  function getCalendarHtml() {
    if (typeof global.IMIS_HEADER_UTILS?.renderInteractiveCalendarHtml === "function") {
      return global.IMIS_HEADER_UTILS.renderInteractiveCalendarHtml();
    }
    const now = new Date();
    const monthLabel = now.toLocaleString(undefined, { month: "long", year: "numeric" });
    return `<div class="imis-right-calendar"><p class="imis-right-pane__title">Academic calendar</p><p>${esc(monthLabel)}</p></div>`;
  }

  function getScaffoldPanes() {
    return {
      help: `<p class="imis-right-pane__title">Help &amp; support</p>
        <ul class="imis-right-help-links">
          <li><a href="/support.html" target="_blank" rel="noopener">Support centre</a></li>
          <li><a href="/support-compliance.html" target="_blank" rel="noopener">Compliance help</a></li>
        </ul>`,
      emergency: `<p class="imis-right-pane__title imis-right-pane__title--danger">Emergency</p>
        <p class="imis-right-pane__hint">For immediate safety incidents: alert security, notify administration, and log the event. Do not use for routine IT requests.</p>
        <button type="button" class="imis-right-pane__link-btn imis-right-pane__link-btn--danger" data-imis-open-module="enterprise-security">Security module</button>`
    };
  }

  function ensurePaneShell(tabId, title, innerHtml) {
    let pane = document.querySelector(`[data-imis-right-pane="${tabId}"]`);
    if (!pane && tabId === "notifications") {
      const flyoutBody = document.getElementById("imisNotificationsFlyoutBody");
      if (flyoutBody) {
        flyoutBody.innerHTML = `<p class="imis-right-pane__title">${esc(title)}</p><div class="imis-right-pane__content" data-imis-pane-body="${tabId}">${innerHtml}</div>`;
        return flyoutBody.querySelector(`[data-imis-pane-body="${tabId}"]`);
      }
    }
    if (!pane) return null;
    pane.classList.remove("imis-right-pane--placeholder");
    pane.innerHTML = `<p class="imis-right-pane__title">${esc(title)}</p><div class="imis-right-pane__content" data-imis-pane-body="${tabId}">${innerHtml}</div>`;
    return pane.querySelector(`[data-imis-pane-body="${tabId}"]`);
  }

  function updateBadgeCount(count) {
    const bell = document.getElementById("imisHeaderNotifications");
    if (!bell) return;
    let badge = bell.querySelector(".imis-header__badge");
    if (count > 0) {
      if (!badge) {
        badge = document.createElement("span");
        badge.className = "imis-header__badge";
        badge.setAttribute("aria-label", `${count} pending notifications`);
        bell.appendChild(badge);
      }
      badge.textContent = count > 99 ? "99+" : String(count);
      badge.hidden = false;
    } else if (badge) {
      badge.hidden = true;
    }
    const tabBtn = document.querySelector('[data-imis-right-tab="notifications"]');
    if (tabBtn) {
      let tabBadge = tabBtn.querySelector(".imis-right-panel__tab-badge");
      if (count > 0) {
        if (!tabBadge) {
          tabBadge = document.createElement("span");
          tabBadge.className = "imis-right-panel__tab-badge";
          tabBtn.appendChild(tabBadge);
        }
        tabBadge.textContent = count > 9 ? "9+" : String(count);
      } else if (tabBadge) tabBadge.remove();
    }
  }

  function bindPaneActions(root) {
    root?.querySelectorAll("[data-imis-notify-id]").forEach((btn) => {
      if (btn.dataset.imisWired === "1") return;
      btn.dataset.imisWired = "1";
      btn.addEventListener("click", () => {
        const id = Number(btn.getAttribute("data-imis-notify-id") || 0);
        const kind = btn.getAttribute("data-imis-notify-kind");
        const item = notificationsCache.items.find((r) => r.kind === kind && Number(r.id) === id);
        if (item) openNotificationItem(item);
      });
    });
    root?.querySelectorAll("[data-imis-open-module]").forEach((btn) => {
      if (btn.dataset.imisWired === "1") return;
      btn.dataset.imisWired = "1";
      btn.addEventListener("click", () => {
        const mod = btn.getAttribute("data-imis-open-module");
        if (mod && typeof global.openModule === "function") global.openModule(mod);
      });
    });
  }

  async function fetchNotifications() {
    try {
      const data = await apiGet("/api/notifications/centre");
      const items = Array.isArray(data?.items) ? data.items : [];
      notificationsCache = { items, fetchedAt: Date.now() };
      return items;
    } catch (_) {
      return notificationsCache.items || [];
    }
  }

  async function fetchActivitySlice() {
    const feed = global.dashboardSummaryCache?.data?.dashboard_feed;
    if (Array.isArray(feed) && feed.length) {
      return feed.slice(0, 12).map((row) => ({
        title: row.title || "Activity",
        detail: row.message || row.body || "",
        at: row.created_at || row.posted_at || null
      }));
    }
    try {
      const ops = await apiGet("/api/system/ops/overview");
      const metrics = ops?.metrics || {};
      const recs = Array.isArray(ops?.recommendations) ? ops.recommendations : [];
      const rows = [
        { title: "Failed logins (24h)", detail: String(metrics.failed_login_events_24h ?? "0"), at: null },
        { title: "Queued messages", detail: String(metrics.queued_messages ?? "0"), at: null },
        { title: "Open security incidents", detail: String(metrics.open_security_incidents ?? "0"), at: null }
      ];
      recs.slice(0, 4).forEach((r) => rows.push({ title: "Recommendation", detail: r, at: null }));
      return rows;
    } catch (_) {
      return [];
    }
  }

  async function buildTasks(items) {
    const pendingApprovals = items.filter((r) => APPROVAL_KINDS.has(r.kind) && isPendingStatus(r.status));
    const tasks = pendingApprovals.map((r) => ({
      title: r.title || r.kind,
      detail: `${r.status} · ${fmtDate(r.created_at)}`,
      item: r
    }));
    try {
      const alerts = await apiGet("/api/dashboard/pending-alerts");
      const adm = Number(alerts?.pending_online_admission_requests || 0);
      if (adm > 0) {
        tasks.unshift({
          title: `${adm} pending admission request${adm === 1 ? "" : "s"}`,
          detail: "Review in Admission Processing Centre",
          item: { kind: "admission_request", id: 0, title: "Pending admissions" }
        });
      }
    } catch (_) {
      /* optional */
    }
    return tasks;
  }

  function renderTasksList(tasks) {
    if (!tasks.length) return `<p class="imis-right-pane__empty">No pending tasks. Approvals and admission alerts appear here.</p>`;
    return `<ul class="imis-right-list imis-right-list--tasks" role="list">
      ${tasks
        .map(
          (t, i) => `<li class="imis-right-list__item" role="listitem">
            <button type="button" class="imis-right-list__btn" data-imis-task-idx="${i}">
              <strong class="imis-right-list__title">${esc(t.title)}</strong>
              <span class="imis-right-list__meta">${esc(t.detail)}</span>
            </button>
          </li>`
        )
        .join("")}
    </ul>`;
  }

  function renderActivityList(rows) {
    if (!rows.length) {
      return `<p class="imis-right-pane__empty">Recent audit and system activity will appear here after events are logged.</p>`;
    }
    return `<ul class="imis-right-list imis-right-list--activity" role="list">
      ${rows
        .map(
          (r) => `<li class="imis-right-list__item" role="listitem">
            <div class="imis-right-list__static">
              <strong class="imis-right-list__title">${esc(r.title)}</strong>
              <span class="imis-right-list__meta">${esc(String(r.detail || "").slice(0, 100))}${r.at ? ` · ${esc(fmtDate(r.at))}` : ""}</span>
            </div>
          </li>`
        )
        .join("")}
    </ul>`;
  }

  let lastTasks = [];

  function bindUtilityTaskActions(root) {
    root?.querySelectorAll("[data-imis-task-idx]").forEach((btn) => {
      if (btn.dataset.imisWired === "1") return;
      btn.dataset.imisWired = "1";
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-imis-task-idx") || 0);
        const t = lastTasks[idx];
        if (t?.item) openNotificationItem(t.item);
      });
    });
  }

  async function openUtilityFlyout(kind) {
    const flyout = document.getElementById("imisHeaderUtilityFlyout");
    const titleEl = document.getElementById("imisHeaderUtilityFlyoutTitle");
    const bodyEl = document.getElementById("imisHeaderUtilityFlyoutBody");
    if (!flyout || !bodyEl || !titleEl) return;
    const panelKind = String(kind || "").trim().toLowerCase();
    if (panelKind === "tasks") {
      const items = await fetchNotifications();
      lastTasks = await buildTasks(items);
      titleEl.textContent = "Tasks";
      bodyEl.innerHTML = renderTasksList(lastTasks);
      bindUtilityTaskActions(bodyEl);
    } else if (panelKind === "calendar") {
      if (typeof global.IMIS_HEADER_UTILS?.openCalendarFlyout === "function") {
        global.IMIS_HEADER_UTILS.openCalendarFlyout();
        return;
      }
      titleEl.textContent = "Calendar";
      bodyEl.innerHTML = getCalendarHtml();
      const calRoot = bodyEl.querySelector("[data-imis-cal-root]");
      if (calRoot && typeof global.IMIS_HEADER_UTILS?.wireInteractiveCalendar === "function") {
        global.IMIS_HEADER_UTILS.wireInteractiveCalendar(calRoot);
      }
    } else if (panelKind === "messages") {
      if (typeof global.IMIS_HEADER_UTILS?.openMessagesFlyout === "function") {
        await global.IMIS_HEADER_UTILS.openMessagesFlyout();
        return;
      }
    } else {
      return;
    }
    flyout.hidden = false;
    if (typeof global.IMIS_PHASE1?.setUtilityFlyoutOpen === "function") {
      global.IMIS_PHASE1.setUtilityFlyoutOpen(true);
    }
    const notifFlyout = document.getElementById("imisNotificationsFlyout");
    if (notifFlyout) notifFlyout.hidden = true;
  }

  async function refreshRightPanel() {
    const items = await fetchNotifications();
    const pending = items.filter((r) => isPendingStatus(r.status));
    updateBadgeCount(pending.length);

    const notifListHtml = renderListItems(items.slice(0, 25), "No notifications yet.");
    const flyoutBody = document.getElementById("imisNotificationsFlyoutBody");
    if (flyoutBody) {
      flyoutBody.innerHTML = `<p class="imis-right-pane__title">Alerts &amp; notifications</p><div class="imis-right-pane__content" data-imis-pane-body="notifications">${notifListHtml}</div>`;
      bindPaneActions(flyoutBody);
    }

    const notifBody = ensurePaneShell("notifications", "Alerts & notifications", notifListHtml);
    if (notifBody) bindPaneActions(notifBody);

    const approvalItems = items.filter((r) => APPROVAL_KINDS.has(r.kind) && isPendingStatus(r.status));
    const apprBody = ensurePaneShell("approvals", "Pending approvals", renderListItems(approvalItems, "No pending approvals."));
    if (apprBody) bindPaneActions(apprBody);

    lastTasks = await buildTasks(items);
    const taskBody = ensurePaneShell("tasks", "Tasks", renderTasksList(lastTasks));
    taskBody?.querySelectorAll("[data-imis-task-idx]").forEach((btn) => {
      if (btn.dataset.imisWired === "1") return;
      btn.dataset.imisWired = "1";
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-imis-task-idx") || 0);
        const t = lastTasks[idx];
        if (t?.item) openNotificationItem(t.item);
      });
    });

    const activityRows = await fetchActivitySlice();
    ensurePaneShell("activity", "Recent activity", renderActivityList(activityRows));

    ensurePaneShell("calendar", "Calendar", getCalendarHtml());
    const calPane = document.querySelector('[data-imis-pane-body="calendar"]');
    const calRoot = calPane?.querySelector("[data-imis-cal-root]");
    if (calRoot && typeof global.IMIS_HEADER_UTILS?.wireInteractiveCalendar === "function") {
      global.IMIS_HEADER_UTILS.wireInteractiveCalendar(calRoot);
    }

    if (typeof global.IMIS_HEADER_UTILS?.fetchMessages === "function") {
      global.IMIS_HEADER_UTILS.fetchMessages().then(({ items }) => {
        const html = global.IMIS_HEADER_UTILS.renderMessagesHtml(items);
        const chatBody = ensurePaneShell("chat", "Messages", html);
        bindPaneActions(chatBody?.closest(".imis-right-pane") || chatBody);
      }).catch(() => {
        ensurePaneShell("chat", "Messages", global.IMIS_HEADER_UTILS.renderMessagesHtml([]));
      });
    }

    const scaffolds = getScaffoldPanes();
    Object.entries(scaffolds).forEach(([id, html]) => {
      const body = ensurePaneShell(id, "", html);
      if (body) bindPaneActions(body.closest(".imis-right-pane") || body);
    });
    try {
      global.dispatchEvent(new CustomEvent("imis-notifications-updated"));
    } catch (_) {
      /* ignore */
    }
  }

  function syncPanelOpenState() {
    panelOpen = document.body.classList.contains("imis-right-panel-open");
  }

  function startPoll() {
    stopPoll();
    const tick = () => {
      syncPanelOpenState();
      if (document.hidden) return;
      if (panelOpen) refreshRightPanel().catch(() => {});
      else fetchNotifications().then((items) => updateBadgeCount(items.filter((r) => isPendingStatus(r.status)).length)).catch(() => {});
    };
    if (global.IMIS_POLL) {
      global.IMIS_POLL.setInterval("phase2-right-panel", tick, POLL_MS, { serverPoll: true });
      pollHandle = true;
    } else {
      pollHandle = setInterval(tick, POLL_MS);
    }
  }

  function stopPoll() {
    if (global.IMIS_POLL) {
      global.IMIS_POLL.clear("phase2-right-panel");
    } else if (pollHandle) {
      clearInterval(pollHandle);
    }
    pollHandle = null;
  }

  function wirePanelObservers() {
    const panel = document.getElementById("imisRightPanel");
    const toggle = document.getElementById("imisRightPanelToggle");
    const close = document.getElementById("imisRightPanelClose");
    const observer = new MutationObserver(() => {
      const wasOpen = panelOpen;
      syncPanelOpenState();
      if (panelOpen && !wasOpen) refreshRightPanel().catch(() => {});
    });
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    [toggle, close].forEach((el) => {
      el?.addEventListener("click", () => {
        setTimeout(() => {
          syncPanelOpenState();
          if (panelOpen) refreshRightPanel().catch(() => {});
        }, 50);
      });
    });
    document.querySelectorAll("[data-imis-right-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setTimeout(refreshRightPanel, 80);
      });
    });
  }

  function init() {
    wirePanelObservers();
    global.addEventListener("imis-portal-context-ready", () => {
      refreshRightPanel().catch(() => {});
    });
    global.addEventListener("imis-enterprise-dashboard-refresh", () => {
      refreshRightPanel().catch(() => {});
    });
    refreshRightPanel().catch(() => {});
    startPoll();
    syncPanelOpenState();
    global.IMIS_PHASE2 = {
      refreshRightPanel,
      refreshNotifications: fetchNotifications,
      openUtilityFlyout,
      startPoll,
      stopPoll,
      getPendingCount: () => notificationsCache.items.filter((r) => isPendingStatus(r.status)).length
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})(typeof window !== "undefined" ? window : globalThis);

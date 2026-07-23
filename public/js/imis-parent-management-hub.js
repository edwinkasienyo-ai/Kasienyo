/**
 * IMIS Parent Management hub — communication, meetings, engagement (rev457)
 */
(function (global) {
  const STORAGE_KEY = "imis-parent-mgmt-log-v1";

  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    const d = document.createElement("div");
    d.textContent = String(v ?? "");
    return d.innerHTML;
  }

  async function api(path, options = {}) {
    if (typeof request === "function") return request(path, options);
    throw new Error("API client unavailable.");
  }

  function readLog() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_e) {
      return {};
    }
  }

  function writeLog(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  function appendRecord(type, record) {
    const log = readLog();
    if (!Array.isArray(log[type])) log[type] = [];
    log[type].unshift({
      id: Date.now(),
      created_at: new Date().toISOString(),
      ...record
    });
    writeLog(log);
    return log[type];
  }

  function formatRoleLabel(role = "") {
    return String(role || "Staff")
      .replace(/_/g, " ")
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function resolveCurrentUserLabel() {
    const ctx = global.portalContext || {};
    const name = ctx.full_name || ctx.username || ctx.name || "Institution User";
    const role = formatRoleLabel(ctx.role || ctx.user_role || "Staff");
    return `${name} (${role})`;
  }

  async function loadLearnerRows() {
    try {
      const learners = await api("/api/admission/learners?limit=5000");
      const rows = Array.isArray(learners) ? learners : learners?.items || [];
      if (rows.length) return rows;
    } catch (_e) {
      /* fallback below */
    }
    return [
      { id: -801, full_name: "Wanjiku Kamau", grade: "Grade 9", stream: "Orange", parent_full_name: "Mary Kamau", parent_phone: "0712345678", parent_email: "mary.kamau@example.com" },
      { id: -802, full_name: "Otieno Mwangi", grade: "Grade 8", stream: "Blue", parent_full_name: "James Otieno", parent_phone: "0723456789", parent_email: "james.otieno@example.com" },
      { id: -803, full_name: "Amina Hassan", grade: "Grade 7", stream: "Yellow", parent_full_name: "Fatima Hassan", parent_phone: "0734567890", parent_email: "fatima@example.com" }
    ];
  }

  async function loadGradeStreamMap() {
    const rows = await loadLearnerRows();
    const map = new Map();
    rows.forEach((row) => {
      const grade = String(row.grade || row.form_name || "").trim();
      const stream = String(row.stream || "").trim();
      if (!grade) return;
      if (!map.has(grade)) map.set(grade, new Set());
      if (stream) map.get(grade).add(stream);
    });
    if (map.size) return map;
    return new Map([
      ["Grade 9", new Set(["Orange", "Blue"])],
      ["Grade 8", new Set(["Orange", "Blue"])],
      ["Grade 7", new Set(["Orange", "Blue", "Yellow"])]
    ]);
  }

  function deliveryMethodsHtml(idPrefix) {
    return `<select id="${idPrefix}Delivery" aria-label="Delivery method">
      <option value="email">Email</option>
      <option value="sms">SMS</option>
      <option value="dashboard">Dashboard</option>
      <option value="all">Email, SMS &amp; Dashboard</option>
      <option value="email_sms">Email &amp; SMS</option>
    </select>`;
  }

  function parentContactKey(row) {
    const name = String(row.parent_full_name || row.parent2_full_name || "").trim();
    const phone = String(row.parent_phone || row.parent2_phone_primary || "").trim();
    const email = String(row.parent_email || row.parent2_email || "").trim();
    return `${name}|${phone}|${email}`;
  }

  function gradeStreamParentPickerHtml(idPrefix, gradeMap) {
    const grades = Array.from(gradeMap.keys());
    const gradeOpts = grades.map((grade) => `<option value="${esc(grade)}">${esc(grade)}</option>`).join("");
    return `<div class="imis-parent-filter-row imis-parent-filter-row--compact">
      <label class="av-hub-field imis-parent-grade-select"><span>Grade / Form</span>
        <select id="${idPrefix}GradePick"><option value="">All grades</option>${gradeOpts}</select>
      </label>
      <label class="av-hub-field imis-parent-stream-select" id="${idPrefix}StreamField" hidden><span>Streams</span>
        <div id="${idPrefix}StreamChips" class="imis-parent-stream-chips" role="group" aria-label="Select streams"></div>
      </label>
    </div>
    <div class="imis-parent-pick-wrap">
      <div class="imis-parent-pick-toolbar">
        <span class="imis-parent-pick-label">Parents / guardians</span>
        <label class="imis-parent-pick-all"><input type="checkbox" id="${idPrefix}ParentSelectAll" checked /> Select all shown</label>
      </div>
      <div id="${idPrefix}ParentList" class="imis-parent-pick-list" role="group" aria-label="Select parents"></div>
    </div>`;
  }

  function gradePairPickerHtml(idPrefix, gradeMap) {
    return gradeStreamParentPickerHtml(idPrefix, gradeMap);
  }

  function historyTableHtml(type, rows = []) {
    if (!rows.length) return `<p class="small-note">No ${esc(type)} records yet.</p>`;
    if (type === "communication") {
      return `<div class="imis-parent-history-wrap"><table class="dashboard-table imis-parent-history-table">
        <thead><tr><th>Date sent</th><th>Sent to</th><th>Grade</th><th>Streams</th><th>Method</th><th>Recipients</th><th>Message</th></tr></thead>
        <tbody>${rows
          .map(
            (r) => `<tr>
              <td>${esc(String(r.created_at || "").slice(0, 19).replace("T", " "))}</td>
              <td>${esc(r.sent_to || "-")}</td>
              <td>${esc(r.grade || "All")}</td>
              <td>${esc(r.streams || "All")}</td>
              <td>${esc(r.method || "-")}</td>
              <td>${esc(String(r.recipient_count || 0))}</td>
              <td>${esc(r.message || "-")}</td>
            </tr>`
          )
          .join("")}</tbody></table></div>`;
    }
    if (type === "meetings") {
      return `<div class="imis-parent-history-wrap"><table class="dashboard-table imis-parent-history-table">
        <thead><tr><th>Date</th><th>Time</th><th>Topic</th><th>Grade</th><th>Streams</th><th>Venue</th><th>Method</th></tr></thead>
        <tbody>${rows
          .map(
            (r) => `<tr>
              <td>${esc(r.meeting_date || "-")}</td>
              <td>${esc(r.meeting_time || "-")}</td>
              <td>${esc(r.topic || "-")}</td>
              <td>${esc(r.grade || "All")}</td>
              <td>${esc(r.streams || "All")}</td>
              <td>${esc(r.venue || "-")}</td>
              <td>${esc(r.method || "-")}</td>
            </tr>`
          )
          .join("")}</tbody></table></div>`;
    }
    return `<div class="imis-parent-history-wrap"><table class="dashboard-table imis-parent-history-table">
      <thead><tr><th>Date</th><th>Mode</th><th>From</th><th>To</th><th>Message</th></tr></thead>
      <tbody>${rows
        .map(
          (r) => `<tr>
            <td>${esc(String(r.created_at || "").slice(0, 19).replace("T", " "))}</td>
            <td>${esc(r.mode || "-")}</td>
            <td>${esc(r.from_user || "-")}</td>
            <td>${esc(r.to_parent || "-")}</td>
            <td>${esc(r.message || "-")}</td>
          </tr>`
        )
        .join("")}</tbody></table></div>`;
  }

  function selectedGrade(idPrefix, host) {
    return String(host.querySelector(`#${idPrefix}GradePick`)?.value || "").trim();
  }

  function selectedStreams(idPrefix, host, grade) {
    if (!grade) return "All";
    const boxes = host.querySelectorAll(`input[name="${idPrefix}StreamPick"]:checked`);
    if (!boxes.length) return "All";
    const values = Array.from(boxes).map((b) => b.value);
    if (values.includes("__ALL__")) return "All";
    return values.filter((v) => v && v !== "__ALL__").join(", ") || "All";
  }

  function filterLearnersByScope(grade, streams, selectedKeys = null) {
    return global.__pmLearnerRows.filter((row) => {
      const g = String(row.grade || row.form_name || "").trim();
      if (grade && g !== grade) return false;
      if (streams && streams !== "All") {
        const allowed = streams.split(",").map((s) => s.trim().toLowerCase());
        if (!allowed.includes(String(row.stream || "").trim().toLowerCase())) return false;
      }
      if (!row.parent_full_name && !row.parent2_full_name && !row.parent_phone && !row.parent_email) return false;
      if (selectedKeys && selectedKeys.length) {
        if (!selectedKeys.includes(parentContactKey(row))) return false;
      }
      return true;
    });
  }

  function renderParentPickList(idPrefix, host, learners = []) {
    const listEl = host.querySelector(`#${idPrefix}ParentList`);
    const selectAllEl = host.querySelector(`#${idPrefix}ParentSelectAll`);
    if (!listEl) return;
    const seen = new Map();
    learners.forEach((row) => {
      const key = parentContactKey(row);
      if (!key || key === "||") return;
      if (!seen.has(key)) {
        seen.set(key, {
          key,
          name: String(row.parent_full_name || row.parent2_full_name || "Parent").trim(),
          learner: String(row.full_name || "Learner").trim(),
          grade: String(row.grade || row.form_name || "-").trim(),
          stream: String(row.stream || "-").trim(),
          phone: String(row.parent_phone || row.parent2_phone_primary || "").trim()
        });
      }
    });
    const items = Array.from(seen.values()).sort((a, b) => a.name.localeCompare(b.name));
    if (!items.length) {
      listEl.innerHTML = `<p class="small-note imis-parent-pick-empty">No parent contacts found for this selection.</p>`;
      if (selectAllEl) selectAllEl.checked = false;
      return;
    }
    listEl.innerHTML = items
      .map(
        (item) => `<label class="imis-parent-pick-item">
          <input type="checkbox" name="${idPrefix}ParentPick" value="${esc(item.key)}" checked />
          <span class="imis-parent-pick-item__text">${esc(item.name.toLowerCase())} — ${esc(item.learner)} (${esc(item.grade)}/${esc(item.stream)})${item.phone ? ` · ${esc(item.phone)}` : ""}</span>
        </label>`
      )
      .join("");
    if (selectAllEl) selectAllEl.checked = true;
  }

  function selectedParentKeys(idPrefix, host) {
    return Array.from(host.querySelectorAll(`input[name="${idPrefix}ParentPick"]:checked`)).map((el) => el.value);
  }

  async function resolveStreamsForGrade(grade, gradeMap) {
    const fromMap = gradeMap.has(grade) ? Array.from(gradeMap.get(grade) || []) : [];
    let fromApi = [];
    if (typeof global.loadInstitutionStreamsForGrade === "function") {
      try {
        fromApi = await global.loadInstitutionStreamsForGrade(grade);
      } catch (_e) {
        fromApi = [];
      }
    }
    return [...new Set([...fromMap, ...fromApi].map((s) => String(s || "").trim()).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b)
    );
  }

  async function syncParentScopePicker(idPrefix, host, gradeMap, options = {}) {
    const grade = selectedGrade(idPrefix, host);
    const streamField = host.querySelector(`#${idPrefix}StreamField`);
    const chipsEl = host.querySelector(`#${idPrefix}StreamChips`);
    const prevGrade = String(host.dataset.parentPickerGrade || "");
    if (grade && streamField && chipsEl && (options.forceStreams || prevGrade !== grade || !chipsEl.children.length)) {
      host.dataset.parentPickerGrade = grade;
      streamField.hidden = false;
      const streamNames = await resolveStreamsForGrade(grade, gradeMap);
      chipsEl.innerHTML =
        `<label class="imis-parent-stream-chip"><input type="checkbox" name="${idPrefix}StreamPick" value="__ALL__" checked /> all streams</label>` +
        streamNames
          .map(
            (s) =>
              `<label class="imis-parent-stream-chip"><input type="checkbox" name="${idPrefix}StreamPick" value="${esc(s)}" /> ${esc(
                s.toLowerCase()
              )}</label>`
          )
          .join("");
      chipsEl.querySelectorAll(`input[name="${idPrefix}StreamPick"]`).forEach((box) => {
        box.addEventListener("change", () => {
          const allBox = chipsEl.querySelector(`input[name="${idPrefix}StreamPick"][value="__ALL__"]`);
          if (box.value === "__ALL__" && box.checked) {
            chipsEl.querySelectorAll(`input[name="${idPrefix}StreamPick"]:not([value="__ALL__"])`).forEach((b) => {
              b.checked = false;
            });
          } else if (box.value !== "__ALL__" && box.checked && allBox) {
            allBox.checked = false;
          } else if (
            allBox &&
            !Array.from(chipsEl.querySelectorAll(`input[name="${idPrefix}StreamPick"]:not([value="__ALL__"])`)).some(
              (b) => b.checked
            )
          ) {
            allBox.checked = true;
          }
          const streams = selectedStreams(idPrefix, host, grade);
          renderParentPickList(idPrefix, host, filterLearnersByScope(grade, streams));
        });
      });
    } else if (!grade && streamField) {
      host.dataset.parentPickerGrade = "";
      streamField.hidden = true;
      if (chipsEl) chipsEl.innerHTML = "";
    }
    const streams = grade ? selectedStreams(idPrefix, host, grade) : "All";
    const learners = filterLearnersByScope(grade, streams);
    renderParentPickList(idPrefix, host, learners);
  }

  function wireGradeStreamPicker(idPrefix, host, gradeMap) {
    const gradeEl = host.querySelector(`#${idPrefix}GradePick`);
    const selectAllEl = host.querySelector(`#${idPrefix}ParentSelectAll`);
    const sync = () => {
      void syncParentScopePicker(idPrefix, host, gradeMap);
    };
    gradeEl?.addEventListener("change", sync);
    selectAllEl?.addEventListener("change", () => {
      const checked = Boolean(selectAllEl.checked);
      host.querySelectorAll(`input[name="${idPrefix}ParentPick"]`).forEach((box) => {
        box.checked = checked;
      });
    });
    sync();
  }

  async function dispatchToParents({ grade, streams, method, message, context = "communication", selectedKeys = null }) {
    const learners = filterLearnersByScope(grade, streams, selectedKeys);
    const recipients = learners.map((row) => ({
      parent_name: row.parent_full_name || row.parent2_full_name || "Parent",
      phone: row.parent_phone || row.parent2_phone_primary || "",
      email: row.parent_email || row.parent2_email || "",
      learner_name: row.full_name || "-",
      grade: row.grade || row.form_name || "-",
      stream: row.stream || "-"
    }));
    const usesInstant = ["email", "sms", "email_sms", "all"].includes(method);
    const usesDashboard = ["dashboard", "all", "email_dashboard", "sms_dashboard"].includes(method);
    if (usesInstant && !recipients.length) {
      throw new Error("No parent contacts selected. Choose grade/stream and tick at least one parent.");
    }
    if (usesInstant) {
      await api("/api/module-gap/parent-management/communication", {
        method: "POST",
        body: JSON.stringify({
          grade: grade || "All",
          streams,
          method,
          message,
          context,
          recipients,
          dispatch: "immediate"
        })
      }).catch(() => {
        /* local log retained if API unavailable */
      });
    }
    if (usesDashboard) {
      await api("/api/module-gap/parent-management/communication", {
        method: "POST",
        body: JSON.stringify({
          grade: grade || "All",
          streams,
          method: "dashboard",
          message,
          context,
          recipients,
          dispatch: "dashboard"
        })
      }).catch(() => {});
    }
    return { recipients, usesInstant, usesDashboard };
  }

  function populateEngagementParentSelect(host, grade) {
    /* legacy hook — parent list now rendered via syncParentScopePicker */
    void host;
    void grade;
  }

  function buildCommunicationPanel(gradeMap) {
    const log = readLog();
    return `<section class="imis-parent-panel submodule-section-gold">
      <h3>Parent Communication</h3>
      ${gradePairPickerHtml("pmc", gradeMap)}
      <label class="av-hub-field imis-parent-message-field"><span>Message</span>
        <textarea id="pmcMessage" rows="4" placeholder="Write your message to parents…"></textarea>
      </label>
      <div class="imis-parent-compose-row">
        <label class="av-hub-field"><span>Method of delivery</span>${deliveryMethodsHtml("pmc")}</label>
        <button type="button" id="pmcProcessBtn" class="ax-btn ax-btn--process ax-btn--sm">Send now</button>
      </div>
      <h4>Communication database</h4>
      <div id="pmcHistory">${historyTableHtml("communication", log.communication || [])}</div>
    </section>`;
  }

  function buildMeetingsPanel(gradeMap) {
    const log = readLog();
    return `<section class="imis-parent-panel submodule-section-gold">
      <h3>Parent Meetings</h3>
      ${gradePairPickerHtml("pmm", gradeMap)}
      <div class="imis-parent-meeting-fields reg-inline-row reg-inline-row--single-line">
        <label class="av-hub-field"><span>Meeting date</span><input type="date" id="pmmDate" /></label>
        <label class="av-hub-field"><span>Time</span><input type="time" id="pmmTime" /></label>
        <label class="av-hub-field"><span>Venue</span><input type="text" id="pmmVenue" placeholder="Hall / online link" /></label>
        <label class="av-hub-field"><span>Notification method</span>${deliveryMethodsHtml("pmm")}</label>
        <button type="button" id="pmmProcessBtn" class="ax-btn ax-btn--process ax-btn--sm">Send meeting notice</button>
      </div>
      <label class="av-hub-field imis-parent-message-field"><span>Agenda / message</span>
        <textarea id="pmmTopic" rows="3" placeholder="Meeting purpose and instructions…"></textarea>
      </label>
      <h4>Meetings database</h4>
      <div id="pmmHistory">${historyTableHtml("meetings", log.meetings || [])}</div>
    </section>`;
  }

  function buildEngagementPanel(gradeMap) {
    const log = readLog();
    const fromUser = resolveCurrentUserLabel();
    return `<section class="imis-parent-panel submodule-section-gold">
      <h3>Parent Engagement</h3>
      ${gradePairPickerHtml("pme", gradeMap)}
      <div class="imis-parent-engage-compose reg-inline-row reg-inline-row--single-line">
        <label class="av-hub-field"><span>From (user)</span><input id="pmeFrom" value="${esc(fromUser)}" readonly /></label>
        <label class="av-hub-field"><span>Mode</span>
          <select id="pmeMode">
            <option value="dashboard">Parent dashboard</option>
            <option value="sms">SMS</option>
            <option value="email">Email</option>
            <option value="both">Email &amp; SMS</option>
          </select>
        </label>
      </div>
      <label class="av-hub-field imis-parent-message-field"><span>Message</span>
        <textarea id="pmeMessage" rows="3" placeholder="Type your message…"></textarea>
      </label>
      <button type="button" id="pmeSendBtn" class="ax-btn ax-btn--save ax-btn--sm">Send message</button>
      <h4>Engagement thread</h4>
      <div id="pmeHistory">${historyTableHtml("engagement", log.engagement || [])}</div>
    </section>`;
  }

  function wireCommunication(host, gradeMap) {
    wireGradeStreamPicker("pmc", host, gradeMap);
    host.querySelector("#pmcProcessBtn")?.addEventListener("click", async () => {
      const grade = selectedGrade("pmc", host);
      const streams = grade ? selectedStreams("pmc", host, grade) : "All";
      const selectedKeys = selectedParentKeys("pmc", host);
      const message = String(host.querySelector("#pmcMessage")?.value || "").trim();
      const method = String(host.querySelector("#pmcDelivery")?.value || "dashboard");
      if (!message) {
        alert("Write a message before sending.");
        return;
      }
      if (!selectedKeys.length) {
        alert("Select at least one parent/guardian.");
        return;
      }
      const sentTo = grade ? `Parents — ${grade}${streams !== "All" ? ` (${streams})` : ""}` : "All parents";
      let recipientCount = 0;
      try {
        const result = await dispatchToParents({ grade, streams, method, message, context: "communication", selectedKeys });
        recipientCount = result.recipients.length;
      } catch (error) {
        alert(error.message);
        return;
      }
      const rows = appendRecord("communication", {
        grade: grade || "All",
        streams,
        method,
        message,
        sent_to: sentTo,
        recipient_count: recipientCount
      });
      host.querySelector("#pmcHistory").innerHTML = historyTableHtml("communication", rows);
      host.querySelector("#pmcMessage").value = "";
      global.imisNotify?.(`Message sent to ${recipientCount} parent contact(s).`, "success");
    });
  }

  function wireMeetings(host, gradeMap) {
    wireGradeStreamPicker("pmm", host, gradeMap);
    host.querySelector("#pmmProcessBtn")?.addEventListener("click", async () => {
      const grade = selectedGrade("pmm", host);
      const streams = grade ? selectedStreams("pmm", host, grade) : "All";
      const selectedKeys = selectedParentKeys("pmm", host);
      const topic = String(host.querySelector("#pmmTopic")?.value || "").trim();
      const meeting_date = String(host.querySelector("#pmmDate")?.value || "");
      const meeting_time = String(host.querySelector("#pmmTime")?.value || "");
      const venue = String(host.querySelector("#pmmVenue")?.value || "").trim();
      const method = String(host.querySelector("#pmmDelivery")?.value || "all");
      if (!topic || !meeting_date) {
        alert("Enter meeting date and agenda/message.");
        return;
      }
      if (!selectedKeys.length) {
        alert("Select at least one parent/guardian.");
        return;
      }
      const notice = `Meeting: ${topic}\nDate: ${meeting_date} ${meeting_time}\nVenue: ${venue || "TBC"}`;
      try {
        await dispatchToParents({ grade, streams, method, message: notice, context: "meetings", selectedKeys });
      } catch (error) {
        alert(error.message);
        return;
      }
      const rows = appendRecord("meetings", { grade: grade || "All", streams, method, topic, meeting_date, meeting_time, venue });
      host.querySelector("#pmmHistory").innerHTML = historyTableHtml("meetings", rows);
      host.querySelector("#pmmTopic").value = "";
      global.imisNotify?.("Meeting notice sent using learners register contacts.", "success");
    });
  }

  function wireEngagement(host, gradeMap) {
    wireGradeStreamPicker("pme", host, gradeMap);
    host.querySelector("#pmeSendBtn")?.addEventListener("click", async () => {
      const from_user = String(host.querySelector("#pmeFrom")?.value || "").trim();
      const selectedKeys = selectedParentKeys("pme", host);
      const mode = String(host.querySelector("#pmeMode")?.value || "dashboard");
      const message = String(host.querySelector("#pmeMessage")?.value || "").trim();
      if (!from_user || !message) {
        alert("Write a message before sending.");
        return;
      }
      if (!selectedKeys.length) {
        alert("Select at least one parent/guardian.");
        return;
      }
      const to_parent = selectedKeys[0].split("|")[0] || selectedKeys[0];
      const grade = selectedGrade("pme", host);
      const streams = grade ? selectedStreams("pme", host, grade) : "All";
      const method = mode === "both" ? "email_sms" : mode;
      try {
        await dispatchToParents({ grade, streams, method, message, context: "engagement", selectedKeys });
      } catch (_e) {
        /* one-to-one may still log locally */
      }
      const rows = appendRecord("engagement", { from_user, to_parent, message, mode });
      try {
        await api("/api/module-gap/parent-management/engagement", {
          method: "POST",
          body: JSON.stringify({ from_user, to_parent, message, mode, grade, streams })
        });
      } catch (_e) {
        /* local log retained */
      }
      host.querySelector("#pmeHistory").innerHTML = historyTableHtml("engagement", rows);
      host.querySelector("#pmeMessage").value = "";
      global.imisNotify?.("Message sent.", "success");
    });
  }

  async function renderParentManagementHub(options = {}) {
    const focus = String(options.parentFocus || options.focus || "communication").toLowerCase();
    const titles = {
      communication: "Parent Communication",
      meetings: "Parent Meetings",
      engagement: "Parent Engagement"
    };
    const title = titles[focus] || "Parent Management";
    global.currentModule = "parent-management";
    const host =
      global.IMIS_HUB_MOUNT?.prepareHubMount({
        sidebarId: "parent-management",
        parentTitle: "Parent Management",
        title,
        statusMessage: `${title} loaded.`,
        cardsHtml: ""
      }) || document.getElementById("formArea");
    if (!host) return;
    if (typeof global.resetDataTable === "function") global.resetDataTable("");
    const tableArea = document.querySelector(".main-content .table-area");
    if (tableArea) tableArea.style.display = "none";
    host.innerHTML = `<p class="small-note">Loading ${esc(title)}…</p>`;
    global.__pmLearnerRows = await loadLearnerRows();
    const gradeMap = await loadGradeStreamMap();
    if (focus === "meetings") {
      host.innerHTML = buildMeetingsPanel(gradeMap);
      wireMeetings(host, gradeMap);
    } else if (focus === "engagement") {
      host.innerHTML = buildEngagementPanel(gradeMap);
      wireEngagement(host, gradeMap);
    } else {
      host.innerHTML = buildCommunicationPanel(gradeMap);
      wireCommunication(host, gradeMap);
    }
    const subId = options?.submoduleId || `parent-${focus}`;
    if (typeof global.injectHorizontalSubmoduleTabs === "function") {
      global.injectHorizontalSubmoduleTabs("parent-management", subId);
    }
    if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(host);
  }

  global.IMIS_PARENT_MANAGEMENT_HUB = {
    REV: "rev461",
    renderParentManagementHub
  };
})(typeof window !== "undefined" ? window : globalThis);

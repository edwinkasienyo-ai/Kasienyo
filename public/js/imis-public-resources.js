(function () {
        const TYPE_LABELS = {
          scheme_of_work: "Scheme of Work",
          lesson_plan: "Lesson Plan",
          lesson_notes: "Teacher Notes",
          record_of_work: "Record of Work",
          exam_paper: "Exam Paper",
          revision_notes: "Revision Notes",
          assessment_tool: "Assessment Tool",
          other: "Other"
        };

        const FALLBACK_TYPE_GROUPS = [
          { label: "Professional Documents", types: ["scheme_of_work", "lesson_plan", "record_of_work", "assessment_tool"] },
          { label: "Exam Papers", types: ["exam_paper"] },
          { label: "Teacher Notes", types: ["lesson_notes", "revision_notes"] },
          { label: "Other", types: ["other"] }
        ];

        const SUBTYPE_TYPES = new Set(["exam_paper", "assessment_tool", "lesson_plan"]);

        const TEACHER_META_TYPES = new Set([
          "scheme_of_work", "lesson_plan", "record_of_work"
        ]);

        const TEACHER_META_REQUIRED = ["teacher_name", "institution_name", "tsc_number", "academic_year", "term"];

        const TEACHER_META_LINE1 = [
          ["teacher_name", "Teacher Name"],
          ["institution_name", "Institution"],
          ["tsc_number", "TSC No."]
        ];

        const TEACHER_META_LINE2 = [
          ["academic_year", "Academic Year"],
          ["term", "Term"]
        ];

        let currentPage = 1;
        let totalPages = 1;
        let filterOptions = {};
        let gradeLearningAreas = {};
        let storeToken = localStorage.getItem("imis_resource_store_token") || "";
        let walletBalance = 0;
        let activeResource = null;
        let activeOrderId = null;
        let activeRequestId = null;
        let checkoutItems = [];
        let cart = new Map();
        let storeMode = "register";
        let paymentPollTimer = null;

        const ACADEMIC_YEARS = ["2024", "2025", "2026", "2027"];
        const ACADEMIC_TERMS = ["Term 1", "Term 2", "Term 3"];

        function el(id) { return document.getElementById(id); }

        function scrubAutofillLeak() {
          const sq = el("searchQuery");
          if (!sq) return;
          const wipe = () => { if (String(sq.value || "").trim() === "952252") sq.value = ""; };
          wipe();
          sq.setAttribute("readonly", "readonly");
          sq.addEventListener("focus", () => sq.removeAttribute("readonly"));
          setTimeout(wipe, 250);
          setTimeout(wipe, 900);
        }

        function fetchWithTimeout(url, options = {}, ms = 15000) {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), ms);
          return fetch(url, { ...options, signal: ctrl.signal }).finally(() => clearTimeout(timer));
        }

        function clearStoreSession() {
          storeToken = "";
          walletBalance = 0;
          localStorage.removeItem("imis_resource_store_token");
          updateStoreUserBar();
        }

        async function validateStoreSession() {
          if (!storeToken) return false;
          try {
            const res = await fetchWithTimeout("/api/public/resource-store/session", {
              headers: storeAuthHeaders()
            });
            if (!res.ok) {
              clearStoreSession();
              return false;
            }
            const data = await res.json();
            walletBalance = Number(data.wallet_balance || 0);
            return true;
          } catch (_) {
            clearStoreSession();
            return false;
          }
        }

        function setStoreAuthMode(mode) {
          storeMode = mode === "login" ? "login" : "register";
          el("storeAuthTabs")?.querySelectorAll(".store-auth-tab").forEach((tab) => {
            tab.classList.toggle("is-active", tab.dataset.mode === storeMode);
          });
          el("storePrimaryBtn").textContent = storeMode === "login" ? "Log in & continue" : "Create account & send code";
          if (el("storeFullName")) {
            el("storeFullName").style.display = storeMode === "login" ? "none" : "";
          }
          showStoreMsg("");
        }

        function showAuthPanel() {
          el("storeAuthTabs").hidden = false;
          el("storeAuthForm").hidden = false;
          el("storeVerifyForm").hidden = true;
          el("storePaymentPanel").hidden = true;
          el("storeWalletPanel").hidden = true;
          el("storeLoginBtn").hidden = true;
          setStoreAuthMode(storeMode === "login" ? "login" : "register");
        }

        function buildPaymentInfoHtml(p, amount) {
          const amt = Number(amount || 0).toFixed(0);
          if (p.channel === "pochi" && p.pochi_phone) {
            let html = `Send <strong>KES ${amt}</strong> to M-Pesa / Pochi: <strong>${escapeHtml(p.pochi_phone)}</strong>`;
            if (p.paybill) {
              html += `<br>Or Paybill <strong>${escapeHtml(p.paybill)}</strong>, Account <strong>${escapeHtml(p.paybill_account || "THEIMIS")}</strong>`;
            }
            html += `<br>Enter your phone number below — amount is pre-filled. Pay, then enter the M-Pesa confirmation code from SMS.`;
            return html;
          }
          if (p.channel === "paybill" && p.paybill) {
            return `Pay <strong>KES ${amt}</strong> via Paybill <strong>${escapeHtml(p.paybill)}</strong>, Account <strong>${escapeHtml(p.paybill_account || "THEIMIS")}</strong>. Then enter your M-Pesa confirmation code.`;
          }
          if (p.show_bank && p.bank) {
            return `Pay <strong>KES ${amt}</strong> via bank: ${escapeHtml(p.bank.name)} — ${escapeHtml(p.bank.account)} (${escapeHtml(p.bank.branch || "")}). Enter bank reference below.`;
          }
          return `Pay <strong>KES ${amt}</strong>. Payment details not configured — contact support.`;
        }

        function needsTeacherMeta(type) {
          return TEACHER_META_TYPES.has(String(type || ""));
        }

        function renderTeacherMetaRow(items) {
          const row = el("storeTeacherMetaRow");
          if (!row) return;
          const needs = items.some((it) => needsTeacherMeta(it.resource_type));
          if (!needs) {
            row.hidden = true;
            row.innerHTML = "";
            return;
          }
          row.hidden = false;
          const inputFor = ([key, label]) => {
            const req = TEACHER_META_REQUIRED.includes(key) ? " *" : "";
            if (key === "academic_year") {
              return `<label>${label}${req}<select data-teacher-meta="${key}"><option value="">— Year —</option>${ACADEMIC_YEARS.map((y) => `<option value="${y}">${y}</option>`).join("")}</select></label>`;
            }
            if (key === "term") {
              return `<label>${label}${req}<select data-teacher-meta="${key}"><option value="">— Term —</option>${ACADEMIC_TERMS.map((t) => `<option value="${t}">${t}</option>`).join("")}</select></label>`;
            }
            return `<label>${label}${req}<input type="text" data-teacher-meta="${key}" autocomplete="off" /></label>`;
          };
          row.innerHTML =
            `<p class="store-meta-heading">Teacher &amp; institution details (required for this document type)</p>` +
            `<div class="store-meta-line">${TEACHER_META_LINE1.map(inputFor).join("")}</div>` +
            `<div class="store-meta-line store-meta-line--gap">${TEACHER_META_LINE2.map(inputFor).join("")}</div>`;
        }

        function collectTeacherMetadata() {
          const meta = {};
          el("storeTeacherMetaRow")?.querySelectorAll("[data-teacher-meta]").forEach((inp) => {
            meta[inp.dataset.teacherMeta] = inp.value?.trim() || "";
          });
          return meta;
        }

        function validateTeacherMetadataLocal(meta) {
          const labels = Object.fromEntries([...TEACHER_META_LINE1, ...TEACHER_META_LINE2]);
          const missing = TEACHER_META_REQUIRED.filter((f) => !String(meta[f] || "").trim());
          if (missing.length) {
            return {
              ok: false,
              error: `Please fill in: ${missing.map((f) => labels[f] || f).join(", ")}`
            };
          }
          return { ok: true, meta };
        }

        function stopPaymentPoll() {
          if (paymentPollTimer) {
            clearInterval(paymentPollTimer);
            paymentPollTimer = null;
          }
        }

        function renderDownloadPendingItems(data) {
          const list = el("storeDownloadItems");
          const statusEl = el("storeDownloadStatus");
          if (!list || !statusEl) return;
          const status = String(data.status || "pending").toLowerCase();
          const items = data.items || [];

          if (status === "approved") {
            statusEl.innerHTML = `<strong style="color:#059669;">Payment approved!</strong> Download your documents below.`;
          } else if (status === "rejected") {
            statusEl.innerHTML = `<strong style="color:#dc2626;">Request rejected.</strong> Check your email for the reason.`;
          } else if (status === "amended") {
            statusEl.innerHTML = `<strong style="color:#ca8a04;">Request needs amendment.</strong> Check your email for details, then resubmit payment.`;
          } else {
            statusEl.innerHTML = `Submitted successfully. Waiting for Service Provider approval — checking every 5 seconds…`;
          }

          list.innerHTML = items.map((it) => {
            const approved = status === "approved" && Number(it.approved) !== 0;
            return `<div class="store-download-item">
              <span>${escapeHtml(it.resource_title || "Resource")} · KES ${Number(it.amount_kes || 0).toFixed(0)}</span>
              <button type="button" class="store-download-btn ${approved ? "" : "is-locked"}" data-resource-id="${it.resource_id}" ${approved ? "" : "disabled"}>
                ${approved ? "Download now" : "Awaiting approval"}
              </button>
            </div>`;
          }).join("");

          list.querySelectorAll(".store-download-btn:not([disabled])").forEach((btn) => {
            btn.addEventListener("click", async () => {
              try {
                await tryDownload(Number(btn.dataset.resourceId || 0));
              } catch (err) {
                alert(err.message || "Download failed.");
              }
            });
          });
        }

        async function refreshPaymentRequestStatus() {
          if (!activeRequestId || !storeToken) return;
          try {
            const res = await fetchWithTimeout(`/api/public/resource-store/checkout/${activeRequestId}/status`, {
              headers: storeAuthHeaders()
            });
            if (!res.ok) return;
            const data = await res.json();
            renderDownloadPendingItems(data);
            if (["approved", "rejected", "amended"].includes(String(data.status || "").toLowerCase())) {
              stopPaymentPoll();
            }
          } catch (_) { /* keep polling */ }
        }

        function showDownloadPendingView(requestId) {
          activeRequestId = requestId;
          stopPaymentPoll();
          el("storePaymentPanel").hidden = true;
          el("storeAuthForm").hidden = true;
          el("storeVerifyForm").hidden = true;
          el("storeWalletPanel").hidden = true;
          el("storeDownloadPanel").hidden = false;
          el("storeModalMsg").hidden = true;
          const btn = el("storePrimaryBtn");
          if (btn) {
            btn.disabled = false;
            btn.textContent = "Close";
          }
          void refreshPaymentRequestStatus();
          paymentPollTimer = setInterval(() => void refreshPaymentRequestStatus(), 5000);
        }

        function updateCartBar() {
          const bar = el("resourceCartBar");
          if (!bar) return;
          let total = 0;
          cart.forEach((v) => { total += Number(v.price || 0); });
          if (!cart.size) {
            bar.hidden = true;
            return;
          }
          bar.hidden = false;
          const sum = el("resourceCartSummary");
          if (sum) sum.textContent = `${cart.size} selected · KES ${total.toFixed(0)}`;
        }

        function toggleCartItem(row, checked) {
          const id = Number(row.id || 0);
          if (!id) return;
          if (checked) {
            cart.set(id, {
              id,
              price: Number(row.price_kes || 0),
              title: row.title,
              resource_type: row.resource_type
            });
          } else {
            cart.delete(id);
          }
          updateCartBar();
        }

        function getImisAuthToken() {
          return String(
            localStorage.getItem("token") ||
            sessionStorage.getItem("auth_token_pending") ||
            ""
          ).trim();
        }

        function storeAuthHeaders() {
          const h = { "Content-Type": "application/json", Accept: "application/json" };
          if (storeToken) h.Authorization = `Bearer ${storeToken}`;
          return h;
        }

        /** Store customer token only — downloads require SSD-verified payment, not dashboard JWT. */
        function downloadAuthHeaders() {
          const h = { Accept: "application/pdf,application/octet-stream,*/*" };
          if (storeToken) h.Authorization = `Bearer ${storeToken}`;
          return h;
        }

        function showDownloadNotice(msg, kind = "info") {
          const status = el("resourcesStatus");
          if (!status || !msg) return;
          status.hidden = false;
          status.className = kind === "error" ? "resources-error" : "resources-loading";
          status.textContent = msg;
          if (kind !== "error") {
            window.setTimeout(() => {
              if (status.textContent === msg) status.hidden = true;
            }, 4000);
          }
        }

        function triggerBrowserDownload(blob, fileName) {
          const safeName = String(fileName || "resource.pdf").replace(/[\\/:*?"<>|]+/g, "_");
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = safeName;
          a.style.display = "none";
          document.body.appendChild(a);
          a.click();
          window.setTimeout(() => {
            a.remove();
            URL.revokeObjectURL(url);
          }, 1500);
        }

        async function loadWalletBalance() {
          if (!storeToken) {
            walletBalance = 0;
            return walletBalance;
          }
          try {
            const res = await fetchWithTimeout("/api/public/resource-store/wallet", {
              headers: storeAuthHeaders()
            });
            if (!res.ok) return walletBalance;
            const data = await res.json();
            walletBalance = Number(data.wallet_balance || 0);
          } catch (_) { /* keep last balance */ }
          return walletBalance;
        }

        function updateStoreUserBar() {
          const bar = el("storeUserBar");
          if (!bar) return;
          if (!storeToken) { bar.hidden = true; return; }
          bar.hidden = false;
          bar.innerHTML =
            `Signed in · Wallet: <strong>KES ${walletBalance.toFixed(0)}</strong>` +
            ` · <button type="button" id="storeTopUpBtn" class="link-btn">Top up via M-Pesa</button>` +
            ` · <button type="button" id="storeLogoutBtn" class="link-btn">Log out</button>`;
          el("storeTopUpBtn")?.addEventListener("click", () => openWalletTopUpModal());
          el("storeLogoutBtn")?.addEventListener("click", () => {
            clearStoreSession();
          });
        }

        function openWalletTopUpModal() {
          activeResource = null;
          activeOrderId = null;
          storeMode = "topup";
          el("storeModal").hidden = false;
          el("storeModalTitle").textContent = "Top up wallet";
          el("storeModalDesc").textContent = `Current balance: KES ${walletBalance.toFixed(0)}. Pay via M-Pesa then enter your receipt code.`;
          el("storeAuthForm").hidden = true;
          el("storeVerifyForm").hidden = true;
          el("storePaymentPanel").hidden = true;
          el("storeWalletPanel").hidden = false;
          el("storePrimaryBtn").textContent = "Credit wallet";
          el("storeLoginBtn").hidden = true;
          el("storeModalMsg").hidden = true;
          void loadTopUpPaymentInfo();
        }

        async function loadTopUpPaymentInfo() {
          try {
            const res = await fetchWithTimeout("/api/public/resource-store/config");
            if (!res.ok) return;
            const data = await res.json();
            const p = data.config || data.payment || {};
            const info = el("storeWalletPayInfo");
            if (info) {
              info.innerHTML =
                `M-Pesa Paybill <strong>${escapeHtml(p.mpesa_paybill || "522522")}</strong>, ` +
                `Account <strong>${escapeHtml(p.mpesa_account || "THEIMIS")}</strong>`;
            }
          } catch (_) { /* optional */ }
        }

        function populateResourceTypeSelect(groups, labels) {
          const select = el("filterResourceType");
          if (!select) return;
          const current = select.value;
          select.innerHTML = '<option value="">All types</option>';
          const labelMap = { ...TYPE_LABELS, ...(labels || {}) };
          (groups || FALLBACK_TYPE_GROUPS).forEach((group) => {
            const optgroup = document.createElement("optgroup");
            optgroup.label = group.label;
            (group.types || []).forEach((typeKey) => {
              const opt = document.createElement("option");
              opt.value = typeKey;
              opt.textContent = labelMap[typeKey] || typeKey;
              optgroup.appendChild(opt);
            });
            if (optgroup.children.length) select.appendChild(optgroup);
          });
          if (current && [...select.options].some((o) => o.value === current)) {
            select.value = current;
          }
        }

        function populateSelect(selectId, values, allLabel) {
          const select = el(selectId);
          if (!select) return;
          const current = select.value;
          select.innerHTML = `<option value="">${allLabel}</option>`;
          (values || []).forEach((v) => {
            const opt = document.createElement("option");
            opt.value = v;
            opt.textContent = v;
            select.appendChild(opt);
          });
          if (current && [...select.options].some((o) => o.value === current)) {
            select.value = current;
          }
        }

        function toggleSubtypeField() {
          const type = el("filterResourceType")?.value || "";
          const wrap = el("subtypeWrap");
          if (wrap) wrap.hidden = !SUBTYPE_TYPES.has(type);
        }

        async function loadFilters(termScope) {
          const res = await fetchWithTimeout(`/api/public/resource-library/filters`, {}, 30000);
          if (!res.ok) throw new Error("Could not load filters.");
          const data = await res.json();
          filterOptions = data.filters || {};
          gradeLearningAreas = data.grade_learning_areas || gradeLearningAreas;
          const groups = data.resource_type_groups?.length
            ? data.resource_type_groups
            : FALLBACK_TYPE_GROUPS;
          populateResourceTypeSelect(groups, data.resource_type_labels);
          populateSelect("filterGrade", filterOptions.grade, "All grades");
          const selectedGrade = el("filterGrade")?.value || "";
          const laList = selectedGrade && gradeLearningAreas[selectedGrade]
            ? gradeLearningAreas[selectedGrade]
            : filterOptions.learning_area;
          populateSelect("filterLearningArea", laList, "All areas");
          populateSelect("filterTerm", filterOptions.term, "All terms");
          if (termScope && el("filterTerm")) {
            el("filterTerm").value = termScope;
          }
          populateSelect("filterAcademicYear", filterOptions.academic_year, "All years");
          populateSelect("filterDocumentSubtype", filterOptions.document_subtype, "All subtypes");
          populateSelect("filterStrand", filterOptions.strand, "All strands");
          populateSelect("filterSubStrand", filterOptions.sub_strand, "All sub-strands");
          toggleSubtypeField();
          syncTypeStepHighlight();
          const status = el("resourcesStatus");
          if (status) status.textContent = "Loading resources…";
        }

        function syncTypeStepHighlight() {
          const current = el("filterResourceType")?.value || "";
          document.querySelectorAll("[data-type-step]").forEach((btn) => {
            const types = String(btn.dataset.types || "").split(",").filter(Boolean);
            const active = current && types.includes(current);
            btn.classList.toggle("is-active", active);
            btn.setAttribute("aria-pressed", active ? "true" : "false");
          });
        }

        function applyTypeGroup(types, label) {
          const select = el("filterResourceType");
          if (!select || !types?.length) return;
          select.value = types[0];
          toggleSubtypeField();
          syncTypeStepHighlight();
          const status = el("resourcesStatus");
          if (status) {
            status.hidden = false;
            status.className = "resources-loading";
            status.textContent = `Browsing ${label || "resources"}…`;
          }
          loadResources(1);
        }

        function refreshLearningAreasForGrade(grade) {
          const laList = grade && gradeLearningAreas[grade]
            ? gradeLearningAreas[grade]
            : filterOptions.learning_area;
          populateSelect("filterLearningArea", laList, "All areas");
        }

        function showSkeleton(show) {
          const sk = el("resourcesSkeleton");
          const grid = el("resourcesGrid");
          if (sk) {
            sk.hidden = !show;
            sk.setAttribute("aria-hidden", show ? "false" : "true");
          }
          if (grid && show) grid.hidden = true;
        }

        async function tryDownload(resourceId, triggerBtn) {
          const prevText = triggerBtn?.textContent;
          if (triggerBtn) {
            triggerBtn.disabled = true;
            triggerBtn.textContent = "Downloading…";
          }
          try {
            const res = await fetchWithTimeout(`/api/public/resource-library/${resourceId}/download`, {
              headers: downloadAuthHeaders()
            });
            if (res.status === 402) {
              const data = await res.json().catch(() => ({}));
              const msg = String(data.error || "");
              if (/rejected/i.test(msg)) throw new Error("Your request was rejected. Check your email for the reason.");
              if (/amended|amendment/i.test(msg)) throw new Error("Your request needs amendment. Check your email for details.");
              throw new Error(msg || "Login and complete payment to download this resource.");
            }
            if (!res.ok) {
              const data = await res.json().catch(() => ({}));
              throw new Error(data.error || "Download failed.");
            }
            const blob = await res.blob();
            const ct = String(res.headers.get("Content-Type") || "").toLowerCase();
            if (!ct.includes("pdf") && blob.size < 64) {
              throw new Error("Server did not return a PDF file. Refresh the page and try again.");
            }
            const dispo = res.headers.get("Content-Disposition") || "";
            const match = /filename\*?=(?:UTF-8''|"?)([^";]+)/i.exec(dispo);
            const fileName = decodeURIComponent(match?.[1] || "").replace(/"/g, "") || `resource-${resourceId}.pdf`;
            triggerBrowserDownload(blob, fileName);
            showDownloadNotice(`Download started: ${fileName}`);
            return fileName;
          } finally {
            if (triggerBtn) {
              triggerBtn.disabled = false;
              triggerBtn.textContent = prevText || "Download";
            }
          }
        }

        function checkoutLineItems() {
          if (checkoutItems.length) return checkoutItems;
          if (activeResource?.id) return [activeResource];
          return [];
        }

        function showPaymentPanelUi(payment, amount) {
          const items = checkoutLineItems();
          el("storeAuthForm").hidden = true;
          el("storeVerifyForm").hidden = true;
          el("storeWalletPanel").hidden = true;
          el("storePaymentPanel").hidden = false;
          renderTeacherMetaRow(items);
          el("storePaymentInfo").innerHTML = buildPaymentInfoHtml(payment, amount);
          if (el("storePayAmount")) el("storePayAmount").value = Number(amount || 0).toFixed(0);
          if (el("storePayerPhone")) el("storePayerPhone").value = "";
          if (el("storePaymentRef")) el("storePaymentRef").value = "";
          const btn = el("storePrimaryBtn");
          if (btn) {
            btn.disabled = false;
            btn.textContent = "Confirm payment & submit for verification";
          }
        }

        async function preparePaymentUI() {
          const items = checkoutLineItems();
          if (!items.length) return;
          const total = items.reduce((s, i) => s + Math.max(100, Number(i.price_kes ?? i.price ?? 0)), 0);
          await loadWalletBalance();
          activeRequestId = null;
          showStoreMsg("");
          const res = await fetchWithTimeout("/api/public/resource-store/config");
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || "Could not load payment details.");
          showPaymentPanelUi(data.payment || {}, total);
        }

        async function payFromWalletCheckout() {
          throw new Error("Instant wallet pay is disabled. Pay via M-Pesa and wait for SSD verification.");
        }

        function openStoreModal(resource) {
          activeResource = resource;
          activeOrderId = null;
          activeRequestId = null;
          checkoutItems = [];
          el("storeModal").hidden = false;
          el("storeModalTitle").textContent = "Get this resource";
          el("storeModalDesc").textContent = resource.title || "Selected resource";
          el("storeModalMsg").hidden = true;
          el("storePaymentPanel").hidden = true;
          el("storeWalletPanel").hidden = true;
          el("storeTeacherMetaRow").hidden = true;

          if (storeToken) {
            el("storeAuthTabs").hidden = true;
            el("storeAuthForm").hidden = true;
            el("storeVerifyForm").hidden = true;
            el("storeLoginBtn").hidden = true;
            el("storePrimaryBtn").textContent = "Continue to payment";
            el("storePrimaryBtn").disabled = false;
            void preparePaymentUI();
            return;
          }

          storeMode = "register";
          showAuthPanel();
          el("storePrimaryBtn").textContent = "Create account & send code";
        }

        function openCheckoutModal() {
          checkoutItems = Array.from(cart.values());
          activeResource = checkoutItems.length === 1 ? checkoutItems[0] : null;
          activeOrderId = null;
          activeRequestId = null;
          const total = checkoutItems.reduce((s, i) => s + Number(i.price || 0), 0);
          el("storeModal").hidden = false;
          el("storeModalTitle").textContent = "Checkout selected resources";
          el("storeModalDesc").textContent =
            `${checkoutItems.length} document(s) · KES ${total.toFixed(0)} — ` +
            checkoutItems.map((i) => i.title).slice(0, 3).join(", ") +
            (checkoutItems.length > 3 ? "…" : "");
          el("storeModalMsg").hidden = true;
          el("storePaymentPanel").hidden = true;
          el("storeWalletPanel").hidden = true;
          el("storeTeacherMetaRow").hidden = true;

          if (storeToken) {
            el("storeAuthTabs").hidden = true;
            el("storeAuthForm").hidden = true;
            el("storeVerifyForm").hidden = true;
            el("storeLoginBtn").hidden = true;
            el("storePrimaryBtn").textContent = "Continue to payment";
            el("storePrimaryBtn").disabled = false;
            void preparePaymentUI();
            return;
          }
          storeMode = "register";
          showAuthPanel();
          el("storePrimaryBtn").textContent = "Create account & send code";
        }

        function closeStoreModal() {
          el("storeModal").hidden = true;
          stopPaymentPoll();
          activeResource = null;
          activeOrderId = null;
          activeRequestId = null;
          checkoutItems = [];
          storeMode = "register";
          el("storeWalletPanel").hidden = true;
          el("storeDownloadPanel").hidden = true;
          el("storeLoginBtn").hidden = false;
          const btn = el("storePrimaryBtn");
          if (btn) btn.disabled = false;
        }

        async function createCheckoutRequest() {
          const items = checkoutLineItems();
          const meta = collectTeacherMetadata();
          const metaByResource = {};
          for (const it of items) {
            if (needsTeacherMeta(it.resource_type)) {
              const check = validateTeacherMetadataLocal(meta);
              if (!check.ok) throw new Error(check.error);
              metaByResource[it.id] = meta;
            }
          }
          const res = await fetchWithTimeout("/api/public/resource-store/checkout", {
            method: "POST",
            headers: storeAuthHeaders(),
            body: JSON.stringify({
              resource_ids: items.map((i) => i.id),
              teacher_metadata: metaByResource
            })
          });
          const data = await res.json().catch(() => ({}));
          if (res.status === 401) {
            clearStoreSession();
            showAuthPanel();
            throw new Error(
              data.session_expired
                ? "Session expired due to inactivity (1 hour). Please log in again."
                : "Please create an account or log in to continue."
            );
          }
          if (!res.ok) throw new Error(data.error || "Could not start checkout.");
          if (data.message && !data.request_id) {
            showStoreMsg(data.message);
            return null;
          }
          activeRequestId = data.request_id;
          walletBalance = Number(data.wallet_balance ?? walletBalance);
          updateStoreUserBar();
          return data;
        }

        async function registerOrLogin(mode) {
          const email = el("storeEmail")?.value?.trim().toLowerCase();
          const password = el("storePassword")?.value || "";
          const full_name = el("storeFullName")?.value?.trim();
          if (!email) throw new Error("Enter your email address.");
          const url = mode === "login" ? "/api/public/resource-store/login" : "/api/public/resource-store/register";
          const body = mode === "login" ? { email, password } : { email, password, full_name };
          const res = await fetchWithTimeout(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            if (data.needs_verification) {
              showVerifyStep(email);
              throw new Error(data.error || "Verify your email to continue.");
            }
            throw new Error(data.error || "Account action failed.");
          }
          if (data.needs_verification) {
            showVerifyStep(email);
            showStoreMsg("Verification code sent — check your email.");
            return;
          }
          storeToken = data.token;
          localStorage.setItem("imis_resource_store_token", storeToken);
          walletBalance = Number(data.wallet_balance || 0);
          await loadWalletBalance();
          updateStoreUserBar();
          el("storeAuthForm").hidden = true;
          el("storeVerifyForm").hidden = true;
          await preparePaymentUI();
        }

        function showVerifyStep(email) {
          el("storeAuthTabs").hidden = true;
          el("storeAuthForm").hidden = true;
          el("storeVerifyForm").hidden = false;
          el("storePrimaryBtn").textContent = "Verify email & continue";
          if (email && el("storeEmail")) el("storeEmail").value = email;
        }

        async function verifyEmailAndContinue() {
          const email = el("storeEmail")?.value?.trim().toLowerCase();
          const code = el("storeVerifyCode")?.value?.trim();
          const res = await fetchWithTimeout("/api/public/resource-store/verify-email", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, code })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || "Verification failed.");
          storeToken = data.token;
          localStorage.setItem("imis_resource_store_token", storeToken);
          walletBalance = Number(data.wallet_balance || 0);
          await loadWalletBalance();
          updateStoreUserBar();
          el("storeVerifyForm").hidden = true;
          await preparePaymentUI();
        }

        async function handleGetResource(btn) {
          const id = Number(btn.dataset.id || 0);
          const price = Math.max(100, Number(btn.dataset.price || 0));
          const resourceType = btn.dataset.type || btn.closest(".resource-card")?.dataset?.type || "";
          const title = btn.closest(".resource-card")?.querySelector(".resource-card__title")?.textContent?.trim();
          activeResource = { id, price_kes: price, title: title || "Selected resource", resource_type: resourceType };
          checkoutItems = [];

          const loggedIn = storeToken ? await validateStoreSession() : false;
          if (loggedIn) {
            try {
              await tryDownload(id, btn);
              return;
            } catch (err) {
              openStoreModal(activeResource);
              showStoreMsg(err.message || "Create an account, pay, and wait for SSD verification to download.");
            }
            return;
          }
          openStoreModal(activeResource);
          showStoreMsg("Create an account, pay via M-Pesa, then wait for SSD verification before download.");
        }

        function showStoreMsg(msg) {
          const box = el("storeModalMsg");
          if (!box) return;
          box.hidden = !msg;
          box.textContent = msg || "";
        }

        async function handleStorePrimary() {
          showStoreMsg("");
          try {
            if (el("storeWalletPanel") && !el("storeWalletPanel").hidden) {
              await topUpWallet();
              return;
            }
            if (el("storeVerifyForm") && !el("storeVerifyForm").hidden) {
              await verifyEmailAndContinue();
              return;
            }
            if (el("storeDownloadPanel") && !el("storeDownloadPanel").hidden) {
              closeStoreModal();
              return;
            }
            if (el("storePaymentPanel") && !el("storePaymentPanel").hidden) {
              await confirmPaymentAndDownload();
              return;
            }
            if (storeToken) {
              await preparePaymentUI();
              return;
            }
            await registerOrLogin(storeMode === "login" ? "login" : "register");
          } catch (err) {
            showStoreMsg(err.message || "Action failed.");
          }
        }

        async function confirmPaymentAndDownload() {
          const receipt = el("storePaymentRef")?.value?.trim();
          const payerPhone = el("storePayerPhone")?.value?.trim();
          if (!receipt) throw new Error("Enter your M-Pesa confirmation code from SMS.");
          if (receipt.replace(/\s+/g, "").length < 4) {
            throw new Error("Enter the M-Pesa confirmation code from your SMS.");
          }
          if (!activeRequestId) {
            const created = await createCheckoutRequest();
            if (!created?.request_id) return;
          }
          const res = await fetchWithTimeout(`/api/public/resource-store/checkout/${activeRequestId}/submit`, {
            method: "POST",
            headers: storeAuthHeaders(),
            body: JSON.stringify({ mpesa_receipt: receipt, payer_phone: payerPhone })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || "Payment submission failed.");
          if (data.fraud_warning) showStoreMsg(data.error || "This code is already linked to another account.");
          showStoreMsg(data.message || "Submitted successfully for verification.");
          showDownloadPendingView(activeRequestId);
        }

        async function topUpWallet() {
          const amount = Number(el("storeTopUpAmount")?.value || 0);
          const receipt = el("storeTopUpReceipt")?.value?.trim();
          if (!amount || amount < 10) throw new Error("Enter top-up amount (minimum KES 10).");
          if (!receipt) throw new Error("Enter your M-Pesa confirmation code.");
          const res = await fetchWithTimeout("/api/public/resource-store/wallet/topup", {
            method: "POST",
            headers: storeAuthHeaders(),
            body: JSON.stringify({ amount_kes: amount, mpesa_receipt: receipt })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || "Top-up failed.");
          if (data.fraud_warning) showStoreMsg(data.error);
          walletBalance = Number(data.wallet_balance || walletBalance);
          updateStoreUserBar();
          showStoreMsg(`Wallet credited. New balance: KES ${walletBalance.toFixed(0)}`);
          el("storeTopUpAmount").value = "";
          el("storeTopUpReceipt").value = "";
          if (activeResource) {
            setTimeout(() => void preparePaymentUI(), 600);
          } else {
            setTimeout(closeStoreModal, 1200);
          }
        }

        function buildQuery(page) {
          const params = new URLSearchParams();
          params.set("page", String(page));
          params.set("limit", "12");
          const form = el("resourceFilters");
          if (form) {
            new FormData(form).forEach((val, key) => {
              if (String(val).trim()) params.set(key, val);
            });
          }
          const q = el("searchQuery")?.value?.trim();
          if (q) params.set("q", q);
          const sort = el("sortOrder")?.value || "recent";
          if (sort) params.set("sort", sort);
          return params.toString();
        }

        function renderCard(row) {
          const typeLabel = TYPE_LABELS[row.resource_type] || row.resource_type || "Resource";
          const price = Math.max(100, Number(row.price_kes || 0));
          const priceLabel = `KES ${price.toFixed(0)}`;
          const meta = [
            row.grade,
            row.learning_area,
            row.term,
            row.academic_year
          ].filter(Boolean).join(" · ");
          return `
            <article class="resource-card" data-resource-id="${row.id}" data-type="${escapeHtml(row.resource_type || "other")}">
              <label class="resource-card__select"><input type="checkbox" class="resource-cart-cb" data-id="${row.id}" ${cart.has(row.id) ? "checked" : ""} /> Select</label>
              <span class="resource-card__type">${typeLabel}${row.document_subtype ? " — " + row.document_subtype : ""}</span>
              <h3 class="resource-card__title">${escapeHtml(row.title || "Untitled")}</h3>
              <p class="resource-card__meta">${escapeHtml(meta || "General")}${row.download_count ? `<br>${row.download_count} download(s)` : ""}</p>
              <p class="resource-card__price">${priceLabel}</p>
              <button type="button" class="resource-card__download btn-primary" data-action="get-resource" data-id="${row.id}" data-price="${price}" data-type="${escapeHtml(row.resource_type || "other")}">Get &amp; Download</button>
            </article>`;
        }

        function escapeHtml(s) {
          return String(s || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
        }

        function renderPagination(page, pages) {
          const nav = el("resourcesPagination");
          if (!nav) return;
          if (pages <= 1) {
            nav.hidden = true;
            return;
          }
          nav.hidden = false;
          nav.innerHTML = "";
          const prev = document.createElement("button");
          prev.className = "page-btn";
          prev.textContent = "← Previous";
          prev.disabled = page <= 1;
          prev.addEventListener("click", () => loadResources(page - 1));
          nav.appendChild(prev);

          const info = document.createElement("span");
          info.className = "resources-count";
          info.textContent = `Page ${page} of ${pages}`;
          nav.appendChild(info);

          const next = document.createElement("button");
          next.className = "page-btn";
          next.textContent = "Next →";
          next.disabled = page >= pages;
          next.addEventListener("click", () => loadResources(page + 1));
          nav.appendChild(next);
        }

        async function loadResources(page) {
          currentPage = page || 1;
          const status = el("resourcesStatus");
          const grid = el("resourcesGrid");
          const countEl = el("resultsCount");
          if (status) {
            status.hidden = false;
            status.className = "resources-loading";
            status.textContent = "Loading resources…";
          }
          showSkeleton(true);

          try {
            const res = await fetchWithTimeout(`/api/public/resource-library?${buildQuery(currentPage)}`);
            if (!res.ok) throw new Error("Could not load resources.");
            const data = await res.json();
            const rows = data.rows || [];
            totalPages = data.pagination?.pages || 1;

            if (countEl) {
              countEl.textContent = `${data.pagination?.total || 0} resource(s) found`;
            }

            if (!rows.length) {
              showSkeleton(false);
              if (status) {
                status.className = "resources-empty";
                status.textContent = "No approved resources match your filters yet.";
              }
              if (grid) { grid.innerHTML = ""; grid.hidden = true; }
              renderPagination(currentPage, totalPages);
              return;
            }

            showSkeleton(false);
            if (status) status.hidden = true;
            if (grid) {
              grid.innerHTML = rows.map(renderCard).join("");
              grid.hidden = false;
              grid.querySelectorAll("[data-action=get-resource]").forEach((btn) => {
                btn.addEventListener("click", () => void handleGetResource(btn));
              });
              grid.querySelectorAll(".resource-cart-cb").forEach((cb) => {
                cb.addEventListener("change", () => {
                  const card = cb.closest(".resource-card");
                  const id = Number(cb.dataset.id || 0);
                  const row = rows.find((r) => Number(r.id) === id) || {};
                  toggleCartItem({ id, price_kes: Number(row.price_kes || 0), title: row.title, resource_type: row.resource_type }, cb.checked);
                });
              });
            }
            renderPagination(currentPage, totalPages);
          } catch (err) {
            showSkeleton(false);
            if (status) {
              status.className = "resources-error";
              status.textContent = err.message || "Failed to load resources.";
            }
          }
        }

        el("sortOrder")?.addEventListener("change", () => loadResources(1));
        el("sidebarToggle")?.addEventListener("click", () => {
          const sidebar = document.querySelector(".resources-sidebar");
          const btn = el("sidebarToggle");
          if (!sidebar || !btn) return;
          const collapsed = sidebar.classList.toggle("is-collapsed");
          btn.textContent = collapsed ? "Show filters" : "Hide filters";
          btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
        });

        el("resourceFilters")?.addEventListener("submit", (e) => {
          e.preventDefault();
          loadResources(1);
        });
        el("clearFilters")?.addEventListener("click", () => {
          el("resourceFilters")?.reset();
          if (el("searchQuery")) el("searchQuery").value = "";
          toggleSubtypeField();
          loadResources(1);
        });
        el("filterResourceType")?.addEventListener("change", () => {
          toggleSubtypeField();
          syncTypeStepHighlight();
          loadResources(1);
        });
        el("filterGrade")?.addEventListener("change", () => {
          const grade = el("filterGrade")?.value || "";
          refreshLearningAreasForGrade(grade);
          loadResources(1);
        });
        el("searchQuery")?.addEventListener("keydown", (e) => {
          if (e.key === "Enter") { e.preventDefault(); loadResources(1); }
        });

        el("storePrimaryBtn")?.addEventListener("click", () => void handleStorePrimary());
        el("storeAuthTabs")?.querySelectorAll(".store-auth-tab").forEach((tab) => {
          tab.addEventListener("click", () => setStoreAuthMode(tab.dataset.mode));
        });
        el("storeResendCode")?.addEventListener("click", async () => {
          const email = el("storeEmail")?.value?.trim().toLowerCase();
          if (!email) { showStoreMsg("Enter your email first."); return; }
          try {
            const res = await fetchWithTimeout("/api/public/resource-store/resend-verification", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ email })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Could not resend code.");
            showStoreMsg("New verification code sent.");
          } catch (err) {
            showStoreMsg(err.message || "Resend failed.");
          }
        });
        el("storeLoginBtn")?.addEventListener("click", () => setStoreAuthMode("login"));
        el("storeCloseBtn")?.addEventListener("click", closeStoreModal);
        el("resourceCartCheckout")?.addEventListener("click", async () => {
          if (!cart.size) return;
          const loggedIn = storeToken ? await validateStoreSession() : false;
          if (!loggedIn) {
            openCheckoutModal();
            return;
          }
          openCheckoutModal();
        });
        el("resourceCartClear")?.addEventListener("click", () => {
          cart.clear();
          document.querySelectorAll(".resource-cart-cb").forEach((cb) => { cb.checked = false; });
          updateCartBar();
        });
        el("storeModal")?.addEventListener("click", (e) => {
          if (e.target === el("storeModal")) closeStoreModal();
        });

        document.querySelectorAll("[data-type-step]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const types = String(btn.dataset.types || "").split(",").filter(Boolean);
            applyTypeGroup(types, btn.dataset.label || btn.textContent?.trim());
          });
        });

        populateResourceTypeSelect(FALLBACK_TYPE_GROUPS, TYPE_LABELS);
        scrubAutofillLeak();
        showSkeleton(true);

        async function mountImisAccessMonitor() {
          const token = localStorage.getItem("token");
          const host = document.getElementById("imisSsdAccessMonitor");
          const body = document.getElementById("imisSsdAccessMonitorBody");
          if (!token || !host || !body) return;
          try {
            const res = await fetchWithTimeout(
              "/api/security/users-directory?scope=institution",
              { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } },
              15000
            );
            if (!res.ok) return;
            const data = await res.json();
            host.hidden = false;
            const fmtTime = (value) => {
              if (!value) return "—";
              try {
                return new Date(value).toLocaleString();
              } catch (_) {
                return String(value);
              }
            };
            const fmtDur = (start) => {
              if (!start) return "—";
              const sec = Math.max(0, Math.floor((Date.now() - new Date(start).getTime()) / 1000));
              const h = Math.floor(sec / 3600);
              const m = Math.floor((sec % 3600) / 60);
              const s = sec % 60;
              return `${h} hr, ${m} min, ${s} sec`;
            };
            const loc = (row) => row.location || [row.geo_city, row.geo_country].filter(Boolean).join(", ") || "—";
            const onlineRows = (Array.isArray(data.online) ? data.online : [])
              .slice(0, 12)
              .map(
                (row, idx) =>
                  `<tr><td>${idx + 1}</td><td>${row.username || "—"}</td><td>${fmtTime(
                    row.session_started_at || row.last_login_at
                  )}</td><td>${fmtDur(row.session_started_at || row.last_login_at)}</td><td>${
                    row.ip_address || "—"
                  }</td><td>${loc(row)}</td></tr>`
              )
              .join("");
            const failedRows = (Array.isArray(data.failed_attempts) ? data.failed_attempts : [])
              .slice(0, 12)
              .map(
                (row, idx) =>
                  `<tr><td>${idx + 1}</td><td>${row.institution_code || "—"}</td><td>${
                    row.username || "—"
                  }</td><td>${row.failure_reason || "—"}</td><td>${fmtTime(row.attempted_at)}</td><td>${
                    row.ip_address || "—"
                  }</td><td>${loc(row)}</td></tr>`
              )
              .join("");
            body.innerHTML = `
              <h3>Logged In (${(data.online || []).length})</h3>
              ${
                onlineRows
                  ? `<table><thead><tr><th>#</th><th>User</th><th>Logged In</th><th>Duration</th><th>IP</th><th>Location</th></tr></thead><tbody>${onlineRows}</tbody></table>`
                  : `<p class="small-note">No active IMIS sessions.</p>`
              }
              <h3 style="margin-top:10px">Failed Attempts (${(data.failed_attempts || []).length})</h3>
              ${
                failedRows
                  ? `<table><thead><tr><th>#</th><th>Inst. Code</th><th>Username</th><th>Reason</th><th>Time</th><th>IP</th><th>Location</th></tr></thead><tbody>${failedRows}</tbody></table>`
                  : `<p class="small-note">No failed login attempts recorded.</p>`
              }`;
          } catch (_) {
            host.hidden = true;
          }
        }
        void mountImisAccessMonitor();

        if (storeToken) {
          validateStoreSession().then((ok) => {
            if (ok) updateStoreUserBar();
            else clearStoreSession();
          });
        } else {
          updateStoreUserBar();
        }

        loadFilters("Term 3")
          .then(() => loadResources(1))
          .catch((err) => {
            const status = el("resourcesStatus");
            if (status) {
              status.className = "resources-error";
              status.textContent = (err.name === "AbortError"
                ? "Server timed out loading filters."
                : (err.message || "Could not load filters — please refresh.")) + " Using default type list.";
            }
            loadResources(1);
          });
      })();















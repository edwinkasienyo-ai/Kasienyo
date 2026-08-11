/**
 * IMIS Assessment & Academic — horizontal sub-tab host (lazy section loader)
 * HARD CAP: 800 lines
 */
(function (global) {
  "use strict";

  const AA = () => global.IMIS_AA_SHARED;

  async function ensureSectionLoaded(section) {
    if (section?.globalKey && global[section.globalKey]?.mount) {
      return global[section.globalKey];
    }
    const src = String(section.script || "").trim();
    if (!src || src.startsWith("#")) {
      throw new Error(`Section ${section.globalKey} is not registered`);
    }
    await AA().loadScript(section.script);
    const deadline = Date.now() + 4000;
    while (Date.now() < deadline) {
      const loaded = global[section.globalKey];
      if (loaded?.mount) return loaded;
      await new Promise((r) => setTimeout(r, 40));
    }
    throw new Error(`Section ${section.globalKey} failed to load`);
  }

  async function mountSection(contentEl, section, options, primaryTab) {
    AA().showLoadingSpinner(contentEl);
    const mod = await AA().withTimeout(
      ensureSectionLoaded(section),
      AA().DEFAULT_TIMEOUT_MS,
      `Section "${section.label}"`
    );
    await AA().withTimeout(
      Promise.resolve(mod.mount(contentEl, { ...options, sectionId: section.id, primaryTab })),
      AA().DEFAULT_TIMEOUT_MS,
      `Mount "${section.label}"`
    );
  }

  /**
   * @param {HTMLElement} container
   * @param {Array<{id,label,script,globalKey}>} sections
   * @param {object} options
   */
  async function mountWithSubtabs(container, sections, options = {}) {
    if (!container || !sections?.length) return;
    const primaryTab = options.primaryTab || "";
    const sessionKey = `imis_aa_subtab_${primaryTab}`;
    let activeId = options.sectionId || "";
    try {
      if (!activeId) activeId = sessionStorage.getItem(sessionKey) || sections[0].id;
    } catch (_) {
      activeId = sections[0].id;
    }

    const wrap = document.createElement("div");
    wrap.className = "aa-subtab-wrap";
    const subBar = document.createElement("div");
    subBar.className = "aa-subtab-bar";
    subBar.setAttribute("role", "tablist");
    const content = document.createElement("div");
    content.className = "aa-subtab-content";

    sections.forEach((sec) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "aa-subtab" + (sec.id === activeId ? " active" : "");
      btn.textContent = sec.label;
      btn.dataset.aaSubtab = sec.id;
      btn.setAttribute("role", "tab");
      btn.addEventListener("click", async () => {
        if (btn.classList.contains("active")) return;
        subBar.querySelectorAll(".aa-subtab").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        try {
          sessionStorage.setItem(sessionKey, sec.id);
        } catch (_) {
          /* ignore */
        }
        try {
          await mountSection(content, sec, options, primaryTab);
        } catch (err) {
          AA().showTabError(content, sec.label, err?.message || String(err));
        }
      });
      subBar.appendChild(btn);
    });

    wrap.appendChild(subBar);
    wrap.appendChild(content);
    container.innerHTML = "";
    container.appendChild(wrap);

    const initial = sections.find((s) => s.id === activeId) || sections[0];
    try {
      await mountSection(content, initial, options, primaryTab);
    } catch (err) {
      AA().showTabError(content, initial.label, err?.message || String(err));
    }
  }

  global.IMIS_AA_SUBTAB_HOST = { mountWithSubtabs, ensureSectionLoaded };
})(typeof window !== "undefined" ? window : globalThis);

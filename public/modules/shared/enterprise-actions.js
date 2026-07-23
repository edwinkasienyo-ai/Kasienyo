"use strict";

/**
 * Enterprise horizontal icon-only action bars (rev132).
 * Colors: Blue view/edit/save/print/pdf/copy, Red delete, Orange disable, Green activate.
 */
(function initEnterpriseActions(global) {
  const ACTION_META = {
    view: { cls: "ea-btn--view", icon: "fa-eye", label: "View" },
    edit: { cls: "ea-btn--edit", icon: "fa-pen", label: "Edit" },
    save: { cls: "ea-btn--save", icon: "fa-floppy-disk", label: "Save" },
    print: { cls: "ea-btn--print", icon: "fa-print", label: "Print" },
    pdf: { cls: "ea-btn--pdf", icon: "fa-file-pdf", label: "PDF" },
    copy: { cls: "ea-btn--copy", icon: "fa-copy", label: "Copy" },
    delete: { cls: "ea-btn--delete", icon: "fa-trash", label: "Delete" },
    disable: { cls: "ea-btn--disable", icon: "fa-ban", label: "Disable" },
    deactivate: { cls: "ea-btn--disable", icon: "fa-user-slash", label: "Deactivate" },
    activate: { cls: "ea-btn--activate", icon: "fa-check", label: "Activate" },
    enable: { cls: "ea-btn--activate", icon: "fa-toggle-on", label: "Enable" },
    refresh: { cls: "ea-btn--view", icon: "fa-rotate", label: "Refresh" },
    upload: { cls: "ea-btn--save", icon: "fa-upload", label: "Upload" }
  };

  function escapeAttr(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;");
  }

  function buildEnterpriseActionBar(actions = [], attrs = {}) {
    const dataAttrs = Object.entries(attrs)
      .map(([key, val]) => ` data-${escapeAttr(key)}="${escapeAttr(val)}"`)
      .join("");
    const buttons = (Array.isArray(actions) ? actions : [])
      .map((action) => {
        const key = String(action.action || action.key || "").toLowerCase();
        const meta = ACTION_META[key] || { cls: "ea-btn--view", icon: "fa-circle", label: key || "Action" };
        const title = action.title || meta.label;
        const id = action.id ? ` id="${escapeAttr(action.id)}"` : "";
        const extra = action.disabled ? " disabled" : "";
        const dataAction = action.dataAction || key;
        return `<button type="button" class="ea-btn ${meta.cls}"${id} data-ea-action="${escapeAttr(dataAction)}" title="${escapeAttr(title)}" aria-label="${escapeAttr(title)}"${extra}><i class="fa-solid ${meta.icon}" aria-hidden="true"></i></button>`;
      })
      .join("");
    return `<div class="enterprise-action-bar"${dataAttrs}>${buttons}</div>`;
  }

  function ensureEnterpriseActionsCss() {
    if (document.getElementById("enterprise-actions-css")) return;
    const link = document.createElement("link");
    link.id = "enterprise-actions-css";
    link.rel = "stylesheet";
    link.href = "/modules/shared/enterprise-actions.css?v=132";
    document.head.appendChild(link);
  }

  global.buildEnterpriseActionBar = buildEnterpriseActionBar;
  global.ensureEnterpriseActionsCss = ensureEnterpriseActionsCss;
})(typeof window !== "undefined" ? window : globalThis);

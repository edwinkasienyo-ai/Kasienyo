"use strict";

/**
 * MoE FDJSE capitation vote heads — disbursed to schools only (no centralized procurement).
 * Amounts left blank for institutions to enter.
 */
const CAPITATION_ACCOUNTS = [
  {
    account_key: "tuition",
    account_label: "Tuition Account",
    basis: "per_learner",
    description: "All payments by cheque — teaching & learning materials only. No virement authorized.",
    items: [
      { sno: 1, key: "tuition-lab-materials", label: "Laboratory Materials" },
      { sno: 2, key: "tuition-cbc-practicals", label: "Materials for Practical's Under CBC" },
      { sno: 3, key: "tuition-assessment", label: "Assessment" },
      { sno: 4, key: "tuition-stationery", label: "Stationery / Writing Materials" },
      { sno: 5, key: "tuition-teachers-guide", label: "Teachers Guide and Reference Materials (school allocation)" }
    ]
  },
  {
    account_key: "operation",
    account_label: "Operations Account",
    basis: "mixed",
    description: "GOK subsidies excluding tuition account funds.",
    items: [
      { sno: 1, key: "op-rmi-facilities", label: "Repairs Maintenance and Improvement (RMI) of Physical Facilities" },
      { sno: 2, key: "op-admin-costs", label: "Administrative Costs" },
      { sno: 3, key: "op-cocurricular", label: "Co-Curricular Activities (DFCC&CA)" },
      { sno: 4, key: "op-local-transport", label: "Local Transport and Travel" },
      { sno: 5, key: "op-medical-insurance", label: "Medical and Insurance" },
      { sno: 6, key: "op-rental-postage", label: "Rental Box and Postage, Telephone Charges, BOM Meetings and BOM Capacity Building" },
      { sno: 7, key: "op-utilities", label: "Electricity, Water and Conservancy" },
      { sno: 8, key: "op-internet", label: "Internet Connectivity" },
      { sno: 9, key: "op-personnel", label: "Personal Emolument" }
    ]
  },
  {
    account_key: "infrastructure",
    account_label: "Infrastructure Account",
    basis: "per_school",
    description: "Funds received under RMI — approvals required before utilization.",
    items: [
      { sno: 1, key: "infra-rmi", label: "Routine Maintenance and Improvement (RMI)" },
      { sno: 2, key: "infra-capital", label: "Infrastructure Development Projects" }
    ]
  }
];

function flattenVoteHeadTemplate() {
  const rows = [];
  CAPITATION_ACCOUNTS.forEach((account) => {
    account.items.forEach((item) => {
      rows.push({
        account_key: account.account_key,
        account_label: account.account_label,
        basis: account.basis,
        sno: item.sno,
        key: item.key,
        label: item.label,
        amount: null
      });
    });
  });
  return rows;
}

function mergeStoredVoteHeads(stored = []) {
  const template = flattenVoteHeadTemplate();
  const byKey = new Map();
  (Array.isArray(stored) ? stored : []).forEach((row) => {
    const key = String(row.key || row.vote_key || "").trim();
    if (key) byKey.set(key, row);
  });
  return template.map((row) => {
    const hit = byKey.get(row.key);
    return {
      ...row,
      amount: hit?.amount != null ? Number(hit.amount) : null,
      custom: Boolean(hit?.custom)
    };
  });
}

function groupVoteHeadsByAccount(rows = []) {
  const grouped = CAPITATION_ACCOUNTS.map((account) => ({
    account_key: account.account_key,
    account_label: account.account_label,
    basis: account.basis,
    description: account.description,
    items: rows.filter((r) => r.account_key === account.account_key),
    total: rows
      .filter((r) => r.account_key === account.account_key)
      .reduce((sum, r) => sum + (Number(r.amount) || 0), 0)
  }));
  return grouped;
}

module.exports = {
  CAPITATION_ACCOUNTS,
  flattenVoteHeadTemplate,
  mergeStoredVoteHeads,
  groupVoteHeadsByAccount
};

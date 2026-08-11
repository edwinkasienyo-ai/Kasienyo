"use strict";

const { getInventory, DIRECTIVE_MODULES } = require("./imisModuleRegistry");

const ASSISTANT_SCOPE_REFUSAL =
  "I can only help with using THE-IMIS system — navigation, workflows, and day-to-day tasks inside IMIS. " +
  "For questions about system design, source code, privacy, security internals, or topics outside IMIS usage, " +
  "please contact the Software Developer (Barrister Digital Solutions Limited) or your Head of Institution.";

const OFF_TOPIC_PROMPT_PATTERNS = [
  /\b(privacy|gdpr|data protection|confidential|security policy)\b/i,
  /\b(source code|codebase|api endpoint|database schema|backend|server\.js|how.*built|architecture)\b/i,
  /\b(ui design|ux design|css|html structure|wireframe|mockup)\b/i,
  /\b(hack|exploit|bypass|crack|penetration test)\b/i,
  /\b(write (an )?essay|homework|assignment|recipe|weather|news|politics|stock|crypto|betting)\b/i
];

const IMIS_USAGE_SIGNAL_PATTERNS = [
  /\bimis\b/i,
  /\bthe-imis\b/i,
  /\b(dashboard|sidebar|module|sub-?module|tab)\b/i,
  /\b(marks|merit|exam|assessment|admission|learner|teacher|institution|fee|attendance)\b/i,
  /\b(login|password|otp|forgot|unblock|register)\b/i,
  /\b(report|communication|sms|finance|curriculum|cbc)\b/i
];

const WORKFLOW_GUIDES = [
  {
    keywords: ["marks entry", "enter marks", "marks-entry", "exam entry", "score entry", "capture marks"],
    module: "system-academic-engine",
    guidance:
      "Open Examination Management (system-academic-engine or cbc-curriculum-editor) → Exam Entry tab. Select academic year, term, grade/stream, learning area, then enter marks per learner. Marks Entry Window communications are under Communication → Marks Entry Window."
  },
  {
    keywords: ["assessment", "assessment report", "merit", "result script", "moderation", "performance"],
    module: "system-academic-engine",
    guidance:
      "Open Examination Management → Assessment Reports tab for class/grade analytics and merit views. Result Scripts and Moderation are under Result Processing. Learner performance records are in Assessment Tracking and Progress Reports tabs."
  },
  {
    keywords: ["exam generation", "generate exam", "exam paper", "question bank"],
    module: "system-academic-engine",
    guidance:
      "Open Examination Management → Exam Generation tab. Configure grade, learning area, strand, and term; generate from curriculum or question bank. Templates and archives are in the same module."
  },
  {
    keywords: ["admission", "register learner", "learner registration", "bio data"],
    module: "admission",
    guidance:
      "Open Admission → Learners Registration for new learners, Admission Register for the roll, Admission Form/Letter for documents. Online applications appear in Admission Processing Centre."
  },
  {
    keywords: ["attendance", "daily register", "lesson attendance"],
    module: "learner-attendance-management",
    guidance:
      "Open Learner Attendance Management → Daily Register or Lesson Attendance. Staff attendance is under Staff Workforce Management."
  },
  {
    keywords: ["finance", "fee", "payment", "invoice", "receipt"],
    module: "finance-fee-status",
    guidance:
      "Open Finance → Fee Status, Fee Structure, or Fee Payments. Billing, receipts, and cashbook are finance sub-modules."
  },
  {
    keywords: ["sms", "message", "communication", "announcement"],
    module: "communication-messages",
    guidance:
      "Open Communication → Messages or SMS Centre. Header Messages shows recent notices; compose from Communication modules."
  },
  {
    keywords: ["access", "rights", "permission", "module rights"],
    module: "access-control",
    guidance:
      "Open Access Control (Module Rights). Select user, enable parent module and sub-module checkboxes, save overrides."
  },
  {
    keywords: ["institution", "register institution", "hoi", "letterhead", "logo"],
    module: "register-center",
    guidance:
      "Open Institution Registration for new tenants. Institution Edit / Uploads for letterhead, logo, and templates. Enterprise Registration for approval workflow."
  },
  {
    keywords: ["settings", "system config", "configuration", "live configuration"],
    module: "system-config",
    guidance:
      "Super System Developer: header Settings → System Configuration (Live Configuration, module diagnostics, build info)."
  },
  {
    keywords: ["password", "login", "locked", "otp", "forgot password"],
    module: "security-audit",
    guidance:
      "Use Forgot Password on login page. Admins: Security & Logging Audit and Account Lockout & Recovery. Check OTP/SMS settings in System Configuration if OTP login is enabled."
  },
  {
    keywords: ["report", "analytics", "dashboard"],
    module: "dashboard-institution",
    guidance:
      "Open the Institution Dashboard for live operational stats. Role dashboards (Enterprise, Institution, Teacher, Parent) are in the sidebar."
  }
];

function friendlyModuleLabel(moduleKey = "") {
  return String(moduleKey || "")
    .replaceAll("-", " ")
    .replaceAll("_", " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function buildNavigationCatalog() {
  const inventory = getInventory();
  const lines = [];
  lines.push("IMIS module navigation (parent → sub-modules):");
  inventory.modules.slice(0, 80).forEach((m) => {
    const label = friendlyModuleLabel(m.id);
    const subs = (m.submodules || []).slice(0, 12).map(friendlyModuleLabel).join(", ");
    lines.push(`- ${label} [module id: ${m.id}]${subs ? `: ${subs}` : ""}`);
  });
  lines.push("\nDirective groupings:");
  Object.entries(DIRECTIVE_MODULES).forEach(([name, spec]) => {
    lines.push(`- ${name}: ${(spec.parents || []).join(", ")}`);
  });
  lines.push("\nCommon workflows:");
  WORKFLOW_GUIDES.forEach((g) => lines.push(`- ${g.guidance}`));
  return lines.join("\n");
}

let catalogCache = { text: "", at: 0 };
function getCatalogText() {
  const now = Date.now();
  if (!catalogCache.text || now - catalogCache.at > 5 * 60 * 1000) {
    catalogCache = { text: buildNavigationCatalog(), at: now };
  }
  return catalogCache.text;
}

function matchWorkflowHint(normalizedPrompt) {
  return WORKFLOW_GUIDES.find((hint) => hint.keywords.some((key) => normalizedPrompt.includes(key)));
}

function classifyAssistantPrompt(prompt = "") {
  const text = String(prompt || "").trim();
  if (!text) return { allowed: true };
  if (OFF_TOPIC_PROMPT_PATTERNS.some((pattern) => pattern.test(text))) {
    return { allowed: false, reason: "off_topic" };
  }
  const normalized = text.toLowerCase();
  if (matchWorkflowHint(normalized)) return { allowed: true };
  if (IMIS_USAGE_SIGNAL_PATTERNS.some((pattern) => pattern.test(text))) return { allowed: true };
  return { allowed: false, reason: "not_imis" };
}

function buildScopeRefusalAnswer() {
  return {
    answer: ASSISTANT_SCOPE_REFUSAL,
    matched_module: null,
    source: "scope_guard"
  };
}

function buildRuleAnswer(prompt, allowedModules, lockedModules) {
  const normalizedPrompt = String(prompt || "").toLowerCase();
  const matchedHint = matchWorkflowHint(normalizedPrompt);
  const suggestedModule = matchedHint?.module || null;
  const canAccessSuggested = suggestedModule ? allowedModules.includes(suggestedModule) : false;
  const fallbackTop = allowedModules.slice(0, 10).map(friendlyModuleLabel);

  if (!prompt) {
    return {
      answer: `Ask any IMIS navigation or operations question. Modules in your scope include: ${fallbackTop.join(", ")}.`,
      matched_module: null,
      source: "rule_based"
    };
  }
  if (matchedHint && canAccessSuggested) {
    return { answer: matchedHint.guidance, matched_module: suggestedModule, source: "rule_based" };
  }
  if (matchedHint && !canAccessSuggested) {
    return {
      answer: `${matchedHint.guidance} This module is locked for your account — request access from your System Developer or Institution System Administrator.`,
      matched_module: suggestedModule,
      source: "rule_based"
    };
  }
  const suggestion = fallbackTop.length
    ? `Try asking about: ${fallbackTop.slice(0, 6).join(", ")}.`
    : "No module list was available for this account.";
  return {
    answer: `I could not map that question exactly. ${suggestion} For technical issues, contact your System Developer or Institution System Administrator.`,
    matched_module: null,
    source: "rule_based"
  };
}

async function tryOpenAiAnswer({ prompt, user, allowedModules }) {
  const apiKey = String(process.env.OPENAI_API_KEY || "").trim();
  if (!apiKey) return null;
  try {
    const OpenAI = require("openai");
    const client = new OpenAI({ apiKey });
    const model = String(process.env.OPENAI_ASSISTANT_MODEL || process.env.OPENAI_DIAGNOSTICS_MODEL || "gpt-4o-mini").trim();
    const role = String(user?.role || "user");
    const institution = user?.institution_name || user?.institution_id || "enterprise scope";
    const allowedLabels = allowedModules.slice(0, 40).map(friendlyModuleLabel).join(", ");
    const completion = await client.chat.completions.create({
      model,
      temperature: 0.25,
      max_tokens: 700,
      messages: [
        {
          role: "system",
          content:
            "You are THE-IMIS AI Assistant for Kenyan CBC school ERP. Answer clearly in plain English. " +
            "ONLY answer questions about using THE-IMIS system: navigation, workflows, modules, and day-to-day tasks. " +
            "For IMIS navigation: give exact sidebar module names, tabs, and step-by-step paths. " +
            "When the user asks how to do something in IMIS, always say WHERE to go first (module → sub-module → tab). " +
            "Do NOT answer questions about system design, source code, APIs, databases, privacy policies, security internals, or any topic outside IMIS usage. " +
            "If asked off-topic, reply with the scope refusal message and suggest contacting the Software Developer. " +
            "If a module is not in the user's allowed list, say they need access from an administrator. " +
            "Keep answers concise (under 180 words unless steps are needed). Do not invent features that are not in the catalog."
        },
        {
          role: "user",
          content:
            `User role: ${role}\nInstitution/scope: ${institution}\nAllowed modules: ${allowedLabels || "unknown"}\n\n` +
            `IMIS system catalog:\n${getCatalogText()}\n\nQuestion: ${prompt}`
        }
      ]
    });
    const text = String(completion.choices?.[0]?.message?.content || "").trim();
    if (text.length > 20) return { answer: text, source: "openai", model };
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("[dashboard-assistant] OpenAI skipped:", err?.message || err);
  }
  return null;
}

async function answerDashboardQuestion({ prompt, user, allowedModules = [], lockedModules = [] }) {
  const cleanPrompt = String(prompt || "").trim();
  const scope = classifyAssistantPrompt(cleanPrompt);
  if (!scope.allowed) {
    return {
      ...buildScopeRefusalAnswer(),
      prompt: cleanPrompt,
      allowed_modules: allowedModules,
      locked_modules: lockedModules,
      model: null
    };
  }
  const aiResult = await tryOpenAiAnswer({
    prompt: cleanPrompt,
    user,
    allowedModules
  });
  if (aiResult?.answer) {
    const hint = matchWorkflowHint(cleanPrompt.toLowerCase());
    return {
      answer: aiResult.answer,
      prompt: cleanPrompt,
      matched_module: hint?.module || null,
      allowed_modules: allowedModules,
      locked_modules: lockedModules,
      source: aiResult.source,
      model: aiResult.model || null
    };
  }
  const rule = buildRuleAnswer(cleanPrompt, allowedModules, lockedModules);
  return {
    ...rule,
    prompt: cleanPrompt,
    allowed_modules: allowedModules,
    locked_modules: lockedModules,
    model: null
  };
}

module.exports = {
  answerDashboardQuestion,
  buildNavigationCatalog,
  WORKFLOW_GUIDES
};

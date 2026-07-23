"use strict";

const { runAiTask } = require("./aiQueueService");

const institutionExamAiBuckets = new Map();

function consumeInstitutionExamAiBurst(institutionId) {
  const id = Number(institutionId || 0);
  if (!id) return false;
  const windowMs =
    Number(process.env.EXAM_OPENAI_RATE_LIMIT_WINDOW_MS || 0) > 0
      ? Number(process.env.EXAM_OPENAI_RATE_LIMIT_WINDOW_MS)
      : 10 * 60 * 1000;
  const maxCalls =
    Number(process.env.EXAM_OPENAI_MAX_CALLS_PER_INSTITUTION_PER_WINDOW || 0) > 0
      ? Number(process.env.EXAM_OPENAI_MAX_CALLS_PER_INSTITUTION_PER_WINDOW)
      : 12;
  const now = Date.now();
  const prev = institutionExamAiBuckets.get(id) || [];
  const recent = prev.filter((t) => now - t < windowMs);
  if (recent.length >= maxCalls) {
    return false;
  }
  recent.push(now);
  institutionExamAiBuckets.set(id, recent);
  return true;
}
/**
 * Optional OpenAI-powered MCQ stems (Kenyan CBC). Requires OPENAI_API_KEY.
 * Falls back silently when the key is missing or the request fails.
 */

const cleanValue = (value) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();

function buildCurriculumExcerpt(referenceRows, maxLen = 10000) {
  const parts = [];
  let joined = "";
  const rows = Array.isArray(referenceRows) ? referenceRows : [];
  for (const row of rows.slice(0, 45)) {
    const chunk = [
      row?.strand,
      row?.sub_strand,
      row?.notes,
      row?.learning_experiences,
      row?.specific_learning_outcomes
    ]
      .filter(Boolean)
      .join(" | ");
    if (chunk.length > 24) {
      parts.push(chunk.replace(/\s+/g, " ").trim().slice(0, 1400));
      joined = parts.join("\n");
      if (joined.length >= maxLen) break;
    }
  }
  return joined.slice(0, maxLen);
}

function extractJsonObject(text) {
  const t = String(text || "").trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const inner = fence ? fence[1] : t;
  try {
    return JSON.parse(inner);
  } catch {
    const i = inner.indexOf("{");
    const j = inner.lastIndexOf("}");
    if (i >= 0 && j > i) {
      try {
        return JSON.parse(inner.slice(i, j + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function retryAsync(execute, {
  retries = Number(process.env.OPENAI_TRANSIENT_RETRY_MAX || 2),
  baseMs = Number(process.env.OPENAI_TRANSIENT_RETRY_BASE_MS || 300)
} = {}) {
  let attempt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      return await execute();
    } catch (error) {
      const msg = String(error?.message || "");
      const isTransient =
        /OpenAI HTTP (408|409|429|500|502|503|504)\b/.test(msg)
        || /timeout|ECONNRESET|ETIMEDOUT|EAI_AGAIN/i.test(msg);
      if (!isTransient || attempt >= retries) {
        throw error;
      }
      const wait = Math.max(100, Number(baseMs || 300)) * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, wait));
      attempt += 1;
    }
  }
}

/**
 * @returns {Promise<string[]>}
 */
async function generateExamStemsWithOpenAi({
  institutionId = null,
  requestedByUserId = null,
  learningArea,
  gradeOrForm,
  referenceRows,
  questionBankHints = [],
  notesBankHints = [],
  maxStems = 42,
  variationNonce = ""
}) {
  const apiKey = String(process.env.OPENAI_API_KEY || "").trim();
  if (!apiKey) {
    return [];
  }

  const excerpt = buildCurriculumExcerpt(referenceRows);
  if (excerpt.length < 80) {
    return [];
  }

  if (!consumeInstitutionExamAiBurst(institutionId)) {
    // eslint-disable-next-line no-console
    console.warn("[exam-ai] OpenAI rate limit reached for this institution window; skipping AI stems.");
    return [];
  }

  const model = cleanValue(process.env.EXAM_OPENAI_MODEL) || "gpt-4o-mini";
  const count = Math.min(45, Math.max(10, Number(maxStems) || 42));
  const coveragePairs = Array.from(
    new Set(
      (Array.isArray(referenceRows) ? referenceRows : [])
        .map((row) => {
          const strand = cleanValue(row?.strand || "");
          const sub = cleanValue(row?.sub_strand || "");
          if (!strand && !sub) return "";
          return `${strand || "General"} -> ${sub || "General"}`;
        })
        .filter(Boolean)
    )
  ).slice(0, 48);
  const questionBankLines = Array.isArray(questionBankHints)
    ? questionBankHints
        .map((line) => cleanValue(line))
        .filter((line) => line.length > 10)
        .slice(0, 80)
    : [];
  const notesBankLines = Array.isArray(notesBankHints)
    ? notesBankHints
        .map((line) => cleanValue(line))
        .filter((line) => line.length > 16)
        .slice(0, 80)
    : [];

  const userPrompt = [
    "You are an expert Kenyan CBC junior-secondary assessment item writer.",
    `Learning area: ${cleanValue(learningArea) || "General"}.`,
    `Level / grade or form: ${cleanValue(gradeOrForm) || "not specified"}.`,
    `Regeneration nonce: ${cleanValue(variationNonce) || "none"}.`,
    `Using ONLY the curriculum notes below as the knowledge base, write ${count} distinct multiple-choice question stems.`,
    "Stay strictly within this grade or form and learning area. Do not import content from other levels or subjects.",
    "Write direct CBC-style question stems matching syllabus intent and learner level.",
    "Avoid boilerplate openers and repeated wording across questions.",
    "Distribute stems across the strand/sub-strand pairs in the coverage map (partial selection is valid — use only what is listed).",
    "Each stem must be ONE clear sentence ending with a question.",
    "Do NOT mention strand, sub-strand, syllabus numbering, catalogue headings, or book references in the stem.",
    "Do not include answer choices (A–D) or the correct answer in the stem text.",
    "Vary cognitive demand across items: recall, understanding, application, brief analysis.",
    "Use CBC-friendly command style: identify, choose, select, which, name, what, state.",
    "For pre-technical studies, use ONLY topics from the selected strands and sub-strands in the coverage map — never require Entrepreneurship or Business strands unless they appear in that map.",
    "Use ONLY the selected strands and sub-strands in the coverage map — never import other topics.",
    "Vary wording strongly when regeneration nonce changes so items are not repeats of prior exams.",
    `Respond with a JSON object ONLY, shape: {"stems":["stem1","stem2",...]} with exactly ${count} strings in "stems".`,
    "--- QUESTION BANK STYLE REFERENCES (MIMIC QUALITY, DO NOT COPY VERBATIM) ---",
    questionBankLines.join("\n"),
    "--- NOTES BANK REFERENCES (USE FOR CONTEXT, DO NOT COPY VERBATIM) ---",
    notesBankLines.join("\n"),
    "--- COVERAGE MAP (USE ALL) ---",
    coveragePairs.join("\n"),
    "--- CURRICULUM CONTEXT ---",
    excerpt
  ].join("\n");

  try {
    return await runAiTask({
      institutionId,
      requestedByUserId,
      namespace: "exam_stems",
      model,
      moderatePrompts: [userPrompt],
      cacheKeyPayload: {
        learningArea,
        gradeOrForm,
        count,
        excerptHash: excerpt.length,
        variationNonce: cleanValue(variationNonce || "")
      },
      execute: async () => retryAsync(async () => {
        const res = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model,
            temperature: 0.65,
            max_tokens: Math.min(8000, count * 140 + 220),
            messages: [
              {
                role: "system",
                content:
                  'Reply with a single JSON object only. The object must have key "stems" whose value is an array of strings. No markdown outside JSON.'
              },
              { role: "user", content: userPrompt }
            ]
          })
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => "");
          throw new Error(`OpenAI HTTP ${res.status}: ${errText.slice(0, 400)}`);
        }

        const json = await res.json();
        const content = json?.choices?.[0]?.message?.content || "";
        const parsed = extractJsonObject(content);
        const stems = parsed?.stems;
        if (!Array.isArray(stems)) return [];

        return stems
          .map((s) =>
            cleanValue(String(s || ""))
              .replace(/^\d+[\).\s]+/, "")
              .slice(0, 420)
          )
          .filter((s) => s.length > 18)
          .slice(0, count);
      })
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("[exam-ai] generation failed:", err?.message || err);
    return [];
  }
}

async function generateMarkingSchemeFromExamTextWithOpenAi({
  institutionId = null,
  requestedByUserId = null,
  examText = "",
  learningArea = "",
  gradeOrForm = ""
}) {
  const apiKey = String(process.env.OPENAI_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is missing.");
  }
  const examBody = String(examText || "").trim();
  if (examBody.length < 40) {
    throw new Error("Exam text is empty or too short to generate a marking scheme.");
  }
  if (!consumeInstitutionExamAiBurst(institutionId)) {
    throw new Error("OpenAI rate limit reached for this institution window.");
  }

  const model = cleanValue(process.env.EXAM_OPENAI_MODEL) || "gpt-4o-mini";
  const prompt = [
    "You are a strict CBC marking-scheme generator for Basic Education.",
    `Learning area: ${cleanValue(learningArea) || "General"}.`,
    `Level / grade or form: ${cleanValue(gradeOrForm) || "not specified"}.`,
    "Generate answers for ALL numbered questions found in the exam text below.",
    "Important: the exam may have been edited. Always use the exact current exam text and include edited questions.",
    "Do NOT repeat the original question text in your output.",
    "For MCQ questions, return only the option letter (A/B/C/D).",
    "For structured questions, return concise model-answer points, direct and learner-level appropriate.",
    "Output only plain text lines in this exact format:",
    "1. A",
    "2. C",
    "21. Any two of: ...",
    "Do not add markdown fences, JSON, or extra commentary.",
    "--- EXAM TEXT START ---",
    examBody,
    "--- EXAM TEXT END ---"
  ].join("\n");

  return runAiTask({
    institutionId,
    requestedByUserId,
    namespace: "exam_marking_scheme",
    model,
    moderatePrompts: [prompt],
    cacheKeyPayload: {
      learningArea: cleanValue(learningArea),
      gradeOrForm: cleanValue(gradeOrForm),
      examLen: examBody.length
    },
    execute: async () => retryAsync(async () => {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model,
          temperature: 0.35,
          max_tokens: 7000,
          messages: [
            {
              role: "system",
              content:
                "Return plain text only. No markdown, no code fences, no JSON. Keep answers concise and numbered."
            },
            { role: "user", content: prompt }
          ]
        })
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`OpenAI HTTP ${res.status}: ${errText.slice(0, 450)}`);
      }
      const json = await res.json();
      return String(json?.choices?.[0]?.message?.content || "").trim();
    })
  });
}

module.exports = {
  generateExamStemsWithOpenAi,
  buildCurriculumExcerpt,
  consumeInstitutionExamAiBurst,
  generateMarkingSchemeFromExamTextWithOpenAi
};

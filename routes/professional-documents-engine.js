/**
 * IMIS Professional Documents Engine (rev337).
 */
const REV = "rev337";

const DOC_STATUSES = ["Draft", "Submitted", "Returned", "Approved", "Published", "Archived"];

const OUTPUT_TYPES = [
  { key: "scheme_of_work", label: "Scheme of Work" },
  { key: "lesson_plan", label: "Lesson Plan" },
  { key: "lesson_notes", label: "Lesson Notes" },
  { key: "record_of_work", label: "Record of Work Covered" },
  { key: "assessment_register", label: "Assessment Register" },
  { key: "observation", label: "Lesson Observation" },
  { key: "portfolio", label: "Professional Portfolio" },
  { key: "tpad_evidence", label: "TPAD Evidence" }
];

const PATHWAYS = ["CBC", "8-4-4", "Cambridge", "International"];

const PATHWAY_ALIASES = {
  "Pre-Primary": "CBC",
  Primary: "CBC",
  "Junior School": "CBC",
  "Senior School": "CBC"
};

const SECTIONS_BY_PATHWAY = {
  CBC: ["Playgroup", "Pre-Primary", "Primary School", "Junior School", "Senior School"],
  "8-4-4": ["Primary School", "Junior School", "Senior School"],
  Cambridge: ["Primary School", "Junior School", "Senior School"],
  International: ["Pre-Primary", "Primary School", "Junior School", "Senior School"]
};

const GRADES_BY_SECTION = {
  Playgroup: ["Playgroup"],
  "Pre-Primary": ["PP1", "PP2"],
  "Primary School": ["Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6"],
  "Junior School": ["Grade 7", "Grade 8", "Grade 9"],
  "Senior School": ["Form 1", "Form 2", "Form 3", "Form 4"],
  "Lower Primary": ["Grade 1", "Grade 2", "Grade 3"],
  "Upper Primary": ["Grade 4", "Grade 5", "Grade 6"],
  "Junior Secondary": ["Grade 7", "Grade 8", "Grade 9"],
  "Senior Secondary": ["Form 1", "Form 2", "Form 3", "Form 4"]
};

const LEARNING_AREAS_BY_SECTION = {
  Playgroup: ["Language Activities", "Mathematical Activities", "Environmental Activities", "Creative Activities"],
  "Pre-Primary": ["Language Activities", "Mathematical Activities", "Environmental Activities", "Psychomotor & Creative Activities", "Religious Education Activities"],
  "Primary School": ["English", "Kiswahili", "Mathematics", "Science & Technology", "Social Studies", "Agriculture", "Creative Arts", "Physical Education", "Religious Education"],
  "Junior School": [
    "English",
    "Kiswahili",
    "Mathematics",
    "Integrated Science",
    "Social Studies",
    "Pre-Technical Studies",
    "Agriculture",
    "Computer Science",
    "Creative Arts & Sports",
    "Religious Education",
    "Business Studies",
    "Life Skills Education",
    "History",
    "Geography",
    "CRE",
    "IRE",
    "Home Science",
    "Music",
    "Art & Craft"
  ],
  "Senior School": [
    "English",
    "Kiswahili",
    "Mathematics",
    "Biology",
    "Chemistry",
    "Physics",
    "History",
    "Geography",
    "Business Studies",
    "Computer Studies",
    "Agriculture",
    "CRE",
    "IRE",
    "Home Science"
  ]
};

const LEARNING_AREAS = [...new Set(Object.values(LEARNING_AREAS_BY_SECTION).flat())];

const SUBJECT_STRAND_MAP = {
  "Pre-Technical Studies": [
    { strand: "Foundations of Pre-Technical Studies", sub_strand: "Introduction to Pre-Technical Studies" },
    { strand: "Foundations of Pre-Technical Studies", sub_strand: "Safety in the Immediate Environment" },
    { strand: "Foundations of Pre-Technical Studies", sub_strand: "Computer Concepts" },
    { strand: "Communication in Pre-Technical Studies", sub_strand: "Introduction to Drawing" },
    { strand: "Communication in Pre-Technical Studies", sub_strand: "Free-hand Sketching" },
    { strand: "Communication in Pre-Technical Studies", sub_strand: "ICT Tools in Communication" },
    { strand: "Materials for Production", sub_strand: "Introduction to Materials" },
    { strand: "Materials for Production", sub_strand: "Metallic Materials" },
    { strand: "Materials for Production", sub_strand: "Non-Metallic Materials" },
    { strand: "Tools and Production", sub_strand: "Measuring and Marking Out Tools" },
    { strand: "Tools and Production", sub_strand: "Computer Hardware" },
    { strand: "Entrepreneurship", sub_strand: "Introduction to Entrepreneurship" },
    { strand: "Entrepreneurship", sub_strand: "Production Unit" },
    { strand: "Entrepreneurship", sub_strand: "Financial Goals" }
  ],
  "Social Studies": [
    { strand: "Citizenship", sub_strand: "National identity and governance" },
    { strand: "Citizenship", sub_strand: "Human rights and responsibilities" },
    { strand: "Geography", sub_strand: "Physical features of Kenya" },
    { strand: "Geography", sub_strand: "Climate, resources and environment" },
    { strand: "History", sub_strand: "Early communities and migration" },
    { strand: "History", sub_strand: "Colonialism and independence" },
    { strand: "Government", sub_strand: "National and county governance" }
  ],
  "Integrated Science": [
    { strand: "Living Things", sub_strand: "Cells and classification" },
    { strand: "Living Things", sub_strand: "Human body systems" },
    { strand: "Materials", sub_strand: "Mixtures and separation" },
    { strand: "Energy", sub_strand: "Heat and temperature" },
    { strand: "Earth and Space", sub_strand: "Weather and climate" }
  ]
};

const SUBMODULE_KEYS = ["dashboard", "generator", "database", "curriculum", "command", "reports"];

function toNum(v) {
  return Number(v || 0);
}

function cleanValue(v) {
  if (v == null) return "";
  return String(v).trim();
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function docRef(prefix = "PD") {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

async function resolveInstitution(deps, req) {
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(req.user, req.query?.institution_id || req.body?.institution_id);
  }
  return Number(req.user?.institution_id || 0) || null;
}

async function getInstitutionBranding(query, institutionId) {
  if (!institutionId) {
    return { institution_name: "IMIS Institution", institution_code: "IMIS", logo_path: null };
  }
  const rows = await query(
    `SELECT institution_name, institution_code, letterhead_file_path AS logo_path
     FROM institutions WHERE id = ? LIMIT 1`,
    [institutionId]
  ).catch(() => []);
  const row = rows[0] || {};
  return {
    institution_name: row.institution_name || "IMIS Institution",
    institution_code: row.institution_code || "IMIS",
    logo_path: row.logo_path || null
  };
}

async function ensurePdTables(query) {
  const ddl = [
    `CREATE TABLE IF NOT EXISTS imis_pd_curriculum_nodes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      pathway VARCHAR(64) NULL,
      section VARCHAR(64) NULL,
      grade VARCHAR(64) NULL,
      learning_area VARCHAR(128) NULL,
      strand VARCHAR(255) NULL,
      sub_strand VARCHAR(255) NULL,
      outcome TEXT NULL,
      specific_outcome TEXT NULL,
      experiences TEXT NULL,
      assessment TEXT NULL,
      resources TEXT NULL,
      references_text TEXT NULL,
      competencies TEXT NULL,
      values_text TEXT NULL,
      pcis TEXT NULL,
      curriculum_version VARCHAR(32) DEFAULT 'CBC 2024',
      deleted_at TIMESTAMP NULL,
      created_by_user_id VARCHAR(100) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_pd_cur_inst (institution_id),
      INDEX idx_pd_cur_path (institution_id, pathway, section, grade, learning_area),
      INDEX idx_pd_cur_deleted (institution_id, deleted_at)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_pd_documents (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      document_ref VARCHAR(64) NOT NULL,
      title VARCHAR(255) NOT NULL,
      output_type VARCHAR(64) NOT NULL,
      status VARCHAR(32) DEFAULT 'Draft',
      version INT DEFAULT 1,
      teacher_name VARCHAR(255) NULL,
      teacher_id VARCHAR(100) NULL,
      department VARCHAR(128) NULL,
      pathway VARCHAR(64) NULL,
      section VARCHAR(64) NULL,
      grade VARCHAR(64) NULL,
      learning_area VARCHAR(128) NULL,
      strand VARCHAR(255) NULL,
      sub_strand VARCHAR(255) NULL,
      term VARCHAR(64) NULL,
      week_no INT NULL,
      academic_year VARCHAR(32) NULL,
      curriculum_node_id INT NULL,
      filters_json JSON NULL,
      content_html LONGTEXT NULL,
      content_json JSON NULL,
      deleted_at TIMESTAMP NULL,
      created_by_user_id VARCHAR(100) NULL,
      updated_by_user_id VARCHAR(100) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_pd_doc_inst (institution_id, status),
      INDEX idx_pd_doc_ref (institution_id, document_ref),
      INDEX idx_pd_doc_deleted (institution_id, deleted_at)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_pd_document_versions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      document_id INT NOT NULL,
      version_no INT NOT NULL,
      title VARCHAR(255) NULL,
      status VARCHAR(32) NULL,
      content_html LONGTEXT NULL,
      content_json JSON NULL,
      change_summary VARCHAR(255) NULL,
      created_by_user_id VARCHAR(100) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_pd_ver_doc (document_id, version_no)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_pd_approvals (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      document_id INT NOT NULL,
      from_status VARCHAR(32) NULL,
      to_status VARCHAR(32) NOT NULL,
      approver_name VARCHAR(255) NULL,
      approver_id VARCHAR(100) NULL,
      remarks TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_pd_appr_doc (document_id)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_pd_audit_trail (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      action_code VARCHAR(64) NOT NULL,
      entity_type VARCHAR(64) NULL,
      entity_id INT NULL,
      entity_ref VARCHAR(64) NULL,
      summary VARCHAR(512) NULL,
      payload_json JSON NULL,
      user_id VARCHAR(100) NULL,
      user_name VARCHAR(255) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_pd_audit_inst (institution_id, created_at)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_pd_favourites (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      user_id VARCHAR(100) NOT NULL,
      document_id INT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_pd_fav (institution_id, user_id, document_id)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_pd_work_coverage (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      teacher_id VARCHAR(100) NULL,
      teacher_name VARCHAR(255) NULL,
      learning_area VARCHAR(128) NULL,
      grade VARCHAR(64) NULL,
      term VARCHAR(64) NULL,
      academic_year VARCHAR(32) NULL,
      planned_topics INT DEFAULT 0,
      covered_topics INT DEFAULT 0,
      coverage_pct DECIMAL(5,2) DEFAULT 0,
      last_updated DATE NULL,
      deleted_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_pd_cov_inst (institution_id, teacher_id)
    )`
  ];
  for (const sql of ddl) await query(sql);
}

async function countRows(query, table, institutionId, where = "") {
  const rows = await query(
    `SELECT COUNT(*) total FROM ${table} WHERE institution_id = ? AND deleted_at IS NULL ${where}`,
    [institutionId]
  ).catch(() => [{ total: 0 }]);
  return toNum(rows[0]?.total);
}

async function pdAudit(query, institutionId, user, action, entityType, entityId, entityRef, summary, payload) {
  await query(
    `INSERT INTO imis_pd_audit_trail (institution_id, action_code, entity_type, entity_id, entity_ref, summary, payload_json, user_id, user_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      institutionId,
      action,
      entityType,
      entityId || null,
      entityRef || null,
      summary || "",
      payload ? JSON.stringify(payload) : null,
      user?.id || null,
      user?.name || user?.username || null
    ]
  ).catch(() => null);
}

function strandTemplates(subject) {
  const mapped = SUBJECT_STRAND_MAP[subject];
  if (mapped?.length) {
    return mapped.map((m) => ({
      strand: m.strand,
      sub_strand: m.sub_strand,
      outcome: `Demonstrate understanding of ${m.sub_strand} in ${subject} aligned to CBC.`,
      specific_outcome: `Apply ${subject} concepts through ${m.sub_strand.toLowerCase()} tasks.`,
      experiences: `Interactive exposition, pair work, guided practice, practical tasks for ${m.sub_strand}.`,
      assessment: "Oral questions, written tasks, practical checklist, peer review.",
      resources: `${subject} textbook, KICD charts, digital slides, laboratory or workshop materials.`,
      references: `KICD ${subject} curriculum design, teacher guide, approved reader.`,
      competencies: "Communication, critical thinking, collaboration, creativity.",
      values: "Responsibility, respect, integrity, patriotism.",
      pcis: "Parent engagement through home practice and project updates."
    }));
  }
  return [
    {
      strand: "Foundational Skills",
      sub_strand: "Core concepts and language",
      outcome: `Demonstrate understanding of foundational ${subject} concepts aligned to CBC.`,
      specific_outcome: `Apply ${subject} knowledge in guided classroom tasks.`,
      experiences: `Interactive exposition, pair work, guided practice using ${subject} materials.`,
      assessment: "Oral questions, short written tasks, peer review checklist.",
      resources: `${subject} textbook, charts, digital slides, manipulatives.`,
      references: "KICD curriculum designs, teacher guide, approved ${subject} reader.",
      competencies: "Communication, critical thinking, collaboration.",
      values: "Responsibility, respect, integrity.",
      pcis: "Parent engagement through home practice tasks."
    },
    {
      strand: "Application & Inquiry",
      sub_strand: "Problem solving and projects",
      outcome: `Investigate real-life contexts using ${subject} skills.`,
      specific_outcome: `Design and present a mini-project demonstrating ${subject} mastery.`,
      experiences: "Group inquiry, field notes, project presentation, reflection journal.",
      assessment: "Project rubric, portfolio entry, teacher observation record.",
      resources: "Project kits, reference materials, ICT devices where applicable.",
      references: "School scheme of work, KICD assessment guidelines.",
      competencies: "Creativity, digital literacy, self-efficacy.",
      values: "Patriotism, unity, peace.",
      pcis: "Community link through applicable local examples."
    },
    {
      strand: "Assessment & Reflection",
      sub_strand: "Monitoring learner progress",
      outcome: `Track learner attainment in ${subject} across the term.`,
      specific_outcome: `Maintain accurate records and plan recovery for gaps.`,
      experiences: "Exit tickets, remedial sessions, learner self-assessment.",
      assessment: "Continuous assessment register, end-of-topic test.",
      resources: "Assessment tools, mark book template, recovery plan.",
      references: "TPAD standards, internal assessment policy.",
      competencies: "Learning to learn, assessment literacy.",
      values: "Honesty, diligence.",
      pcis: "Share progress summaries with parents/guardians."
    }
  ];
}

async function ensureCurriculumComplete(query, institutionId, userId) {
  if (!institutionId) return 0;
  let inserted = 0;
  for (const pathway of PATHWAYS) {
    const sections = SECTIONS_BY_PATHWAY[pathway] || [];
    for (const section of sections) {
      const grades = GRADES_BY_SECTION[section] || [];
      const learningAreas = LEARNING_AREAS_BY_SECTION[section] || LEARNING_AREAS;
      for (const grade of grades) {
        for (const learningArea of learningAreas) {
          inserted += await insertCurriculumNodesForSubject(query, institutionId, userId, pathway, section, grade, learningArea);
        }
      }
    }
  }
  if (inserted > 0) {
    await pdAudit(query, institutionId, { id: userId }, "PD_CURRICULUM_SEED", "curriculum", null, null, `Seeded ${inserted} curriculum nodes`, {
      count: inserted
    });
  }
  return inserted;
}

async function insertCurriculumNodesForSubject(query, institutionId, userId, pathway, section, grade, learningArea) {
  const existing = await query(
    `SELECT COUNT(*) total FROM imis_pd_curriculum_nodes
     WHERE institution_id = ? AND deleted_at IS NULL AND pathway = ? AND section = ? AND grade = ? AND learning_area = ?`,
    [institutionId, pathway, section, grade, learningArea]
  ).catch(() => [{ total: 0 }]);
  if (toNum(existing[0]?.total) > 0) return 0;

  let inserted = 0;
  const templates = strandTemplates(learningArea);
  for (const t of templates) {
    await query(
      `INSERT INTO imis_pd_curriculum_nodes (
        institution_id, pathway, section, grade, learning_area, strand, sub_strand,
        outcome, specific_outcome, experiences, assessment, resources, references_text,
        competencies, values_text, pcis, curriculum_version, created_by_user_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CBC 2024', ?)`,
      [
        institutionId,
        pathway,
        section,
        grade,
        learningArea,
        t.strand,
        t.sub_strand,
        t.outcome,
        t.specific_outcome,
        t.experiences,
        t.assessment,
        t.resources,
        String(t.references || "").replace(/\$\{subject\}/g, learningArea),
        t.competencies,
        t.values,
        t.pcis,
        userId || null
      ]
    );
    inserted += 1;
  }
  return inserted;
}

async function seedCurriculum(query, institutionId, userId) {
  return ensureCurriculumComplete(query, institutionId, userId);
}

function fallbackLearningAreas(section, grade) {
  if (section && LEARNING_AREAS_BY_SECTION[section]) return LEARNING_AREAS_BY_SECTION[section];
  if (/^Grade [789]$/.test(grade || "")) return LEARNING_AREAS_BY_SECTION["Junior School"];
  return LEARNING_AREAS;
}

function fallbackStrands(learningArea) {
  const mapped = SUBJECT_STRAND_MAP[learningArea];
  if (mapped?.length) return [...new Set(mapped.map((m) => m.strand))];
  return ["Foundational Skills", "Application & Inquiry", "Assessment & Reflection"];
}

function fallbackSubStrands(learningArea, strand) {
  const mapped = SUBJECT_STRAND_MAP[learningArea];
  if (mapped?.length) {
    const hits = mapped.filter((m) => !strand || m.strand === strand);
    if (hits.length) return [...new Set(hits.map((m) => m.sub_strand))];
  }
  if (strand === "Application & Inquiry") return ["Problem solving and projects", "Investigation and design"];
  if (strand === "Assessment & Reflection") return ["Monitoring learner progress", "Recovery and enrichment"];
  return ["Core concepts and language", "Skills development and practice"];
}

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildDocumentHtml(outputType, node, branding, meta = {}) {
  const title = OUTPUT_TYPES.find((o) => o.key === outputType)?.label || outputType;
  const teacher = cleanValue(meta.teacher_name) || "Teacher";
  const term = cleanValue(meta.term) || "Term One";
  const week = meta.week_no ? `Week ${meta.week_no}` : "";
  const year = cleanValue(meta.academic_year) || `${new Date().getFullYear()}/${new Date().getFullYear() + 1}`;
  const logo = branding.logo_path ? `<img src="${escapeHtml(branding.logo_path)}" alt="Logo" style="max-height:60px">` : "";

  const header = `
    <header class="pd-doc-header">
      ${logo}
      <h1>${escapeHtml(branding.institution_name)}</h1>
      <p><strong>Code:</strong> ${escapeHtml(branding.institution_code)} | <strong>${escapeHtml(title)}</strong></p>
      <p><strong>Pathway:</strong> ${escapeHtml(node.pathway)} | <strong>Section:</strong> ${escapeHtml(node.section)} | <strong>Grade:</strong> ${escapeHtml(node.grade)}</p>
      <p><strong>Learning Area:</strong> ${escapeHtml(node.learning_area)} | <strong>Strand:</strong> ${escapeHtml(node.strand)} | <strong>Sub-strand:</strong> ${escapeHtml(node.sub_strand)}</p>
      <p><strong>Teacher:</strong> ${escapeHtml(teacher)} | <strong>Term:</strong> ${escapeHtml(term)} ${escapeHtml(week)} | <strong>Year:</strong> ${escapeHtml(year)}</p>
    </header>`;

  const curriculumBlock = `
    <section>
      <h2>Curriculum Alignment</h2>
      <table border="1" cellpadding="6" cellspacing="0" width="100%">
        <tr><th>General Outcome</th><td>${escapeHtml(node.outcome)}</td></tr>
        <tr><th>Specific Learning Outcome</th><td>${escapeHtml(node.specific_outcome)}</td></tr>
        <tr><th>Learning Experiences</th><td>${escapeHtml(node.experiences)}</td></tr>
        <tr><th>Assessment</th><td>${escapeHtml(node.assessment)}</td></tr>
        <tr><th>Resources</th><td>${escapeHtml(node.resources)}</td></tr>
        <tr><th>References</th><td>${escapeHtml(node.references_text)}</td></tr>
        <tr><th>Core Competencies</th><td>${escapeHtml(node.competencies)}</td></tr>
        <tr><th>Values</th><td>${escapeHtml(node.values_text)}</td></tr>
        <tr><th>PCIs</th><td>${escapeHtml(node.pcis)}</td></tr>
      </table>
    </section>`;

  let body = "";
  if (outputType === "scheme_of_work") {
    body = `
      <section><h2>Scheme of Work</h2>
        <table border="1" cellpadding="6" cellspacing="0" width="100%">
          <thead><tr><th>Week</th><th>Strand</th><th>Sub-strand</th><th>Specific Outcomes</th><th>Learning Experiences</th><th>Resources</th><th>Assessment</th><th>Remarks</th></tr></thead>
          <tbody>
            <tr><td>${escapeHtml(String(meta.week_no || 1))}</td><td>${escapeHtml(node.strand)}</td><td>${escapeHtml(node.sub_strand)}</td><td>${escapeHtml(node.specific_outcome)}</td><td>${escapeHtml(node.experiences)}</td><td>${escapeHtml(node.resources)}</td><td>${escapeHtml(node.assessment)}</td><td>Planned</td></tr>
            <tr><td>${escapeHtml(String((meta.week_no || 1) + 1))}</td><td>${escapeHtml(node.strand)}</td><td>Extension</td><td>Reinforce ${escapeHtml(node.learning_area)} concepts</td><td>Group tasks, practical application</td><td>${escapeHtml(node.resources)}</td><td>Continuous assessment</td><td>Follow-up</td></tr>
          </tbody>
        </table>
      </section>`;
  } else if (outputType === "lesson_plan") {
    body = `
      <section><h2>Lesson Plan</h2>
        <table border="1" cellpadding="6" cellspacing="0" width="100%">
          <tr><th>Topic</th><td>${escapeHtml(node.sub_strand)}</td></tr>
          <tr><th>Objectives</th><td>${escapeHtml(node.specific_outcome)}</td></tr>
          <tr><th>Teacher Activities</th><td>Introduction, guided teaching, facilitation of group work, formative checks using ${escapeHtml(node.learning_area)} tasks.</td></tr>
          <tr><th>Learner Activities</th><td>${escapeHtml(node.experiences)}</td></tr>
          <tr><th>Assignments</th><td>Structured homework aligned to ${escapeHtml(node.strand)} — practice tasks and reflection questions.</td></tr>
          <tr><th>Assessment</th><td>${escapeHtml(node.assessment)}</td></tr>
          <tr><th>Resources</th><td>${escapeHtml(node.resources)}</td></tr>
          <tr><th>Reflection</th><td>Teacher notes on pacing, learner engagement, and adjustments for next lesson.</td></tr>
          <tr><th>Recovery</th><td>Remedial plan for learners below expected level using simplified ${escapeHtml(node.learning_area)} tasks.</td></tr>
        </table>
      </section>`;
  } else if (outputType === "lesson_notes") {
    body = `
      <section><h2>Lesson Notes</h2>
        <p><strong>Date:</strong> ${escapeHtml(todayStr())}</p>
        <h3>Content Covered</h3><p>${escapeHtml(node.specific_outcome)}</p>
        <h3>Teaching Methods</h3><p>${escapeHtml(node.experiences)}</p>
        <h3>Learner Response</h3><p>Learners engaged with ${escapeHtml(node.sub_strand)} activities; formative assessment applied.</p>
        <h3>Assignments Given</h3><p>Practice tasks from ${escapeHtml(node.resources)} with peer review.</p>
        <h3>Reflection</h3><p>Adjust pacing for learners requiring recovery support in ${escapeHtml(node.learning_area)}.</p>
      </section>`;
  } else if (outputType === "record_of_work") {
    body = `
      <section><h2>Record of Work Covered</h2>
        <table border="1" cellpadding="6" cellspacing="0" width="100%">
          <thead><tr><th>Date</th><th>Strand</th><th>Sub-strand</th><th>Topic</th><th>Objectives</th><th>Method</th><th>Remarks</th></tr></thead>
          <tbody>
            <tr><td>${escapeHtml(todayStr())}</td><td>${escapeHtml(node.strand)}</td><td>${escapeHtml(node.sub_strand)}</td><td>${escapeHtml(node.learning_area)}</td><td>${escapeHtml(node.specific_outcome)}</td><td>${escapeHtml(node.experiences)}</td><td>Covered</td></tr>
          </tbody>
        </table>
      </section>`;
  } else if (outputType === "assessment_register") {
    body = `
      <section><h2>Assessment Register</h2>
        <table border="1" cellpadding="6" cellspacing="0" width="100%">
          <thead><tr><th>#</th><th>Learner</th><th>Task</th><th>Score</th><th>Competency</th><th>Remarks</th></tr></thead>
          <tbody>
            <tr><td>1</td><td>—</td><td>${escapeHtml(node.assessment)}</td><td>—</td><td>${escapeHtml(node.competencies)}</td><td>Register template</td></tr>
          </tbody>
        </table>
      </section>`;
  } else if (outputType === "observation") {
    body = `
      <section><h2>Lesson Observation Record</h2>
        <table border="1" cellpadding="6" cellspacing="0" width="100%">
          <tr><th>Observed Topic</th><td>${escapeHtml(node.sub_strand)}</td></tr>
          <tr><th>Learning Outcomes</th><td>${escapeHtml(node.outcome)}</td></tr>
          <tr><th>Teaching Strategies</th><td>${escapeHtml(node.experiences)}</td></tr>
          <tr><th>Learner Engagement</th><td>Active participation in ${escapeHtml(node.learning_area)} tasks</td></tr>
          <tr><th>Assessment Use</th><td>${escapeHtml(node.assessment)}</td></tr>
          <tr><th>Recommendations</th><td>Continue scaffolding; integrate ${escapeHtml(node.pcis)}</td></tr>
        </table>
      </section>`;
  } else if (outputType === "portfolio") {
    body = `
      <section><h2>Professional Portfolio Evidence</h2>
        <ul>
          <li><strong>Scheme alignment:</strong> ${escapeHtml(node.strand)} / ${escapeHtml(node.sub_strand)}</li>
          <li><strong>Lesson delivery:</strong> ${escapeHtml(node.experiences)}</li>
          <li><strong>Assessment evidence:</strong> ${escapeHtml(node.assessment)}</li>
          <li><strong>Reflection:</strong> Professional growth in ${escapeHtml(node.learning_area)} pedagogy</li>
          <li><strong>Values & PCIs:</strong> ${escapeHtml(node.values_text)} — ${escapeHtml(node.pcis)}</li>
        </ul>
      </section>`;
  } else {
    body = `
      <section><h2>TPAD Evidence</h2>
        <table border="1" cellpadding="6" cellspacing="0" width="100%">
          <tr><th>Standard</th><td>Teaching standards aligned to ${escapeHtml(node.learning_area)}</td></tr>
          <tr><th>Evidence</th><td>${escapeHtml(title)} for ${escapeHtml(node.sub_strand)}</td></tr>
          <tr><th>Outcomes</th><td>${escapeHtml(node.specific_outcome)}</td></tr>
          <tr><th>Assessment Data</th><td>${escapeHtml(node.assessment)}</td></tr>
          <tr><th>Professional Reflection</th><td>Documented improvement actions and recovery strategies</td></tr>
        </table>
      </section>`;
  }

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
    <style>body{font-family:Georgia,serif;margin:24px;color:#111}table{border-collapse:collapse}th{background:#f1f5f9;text-align:left}.pd-doc-header{margin-bottom:20px;border-bottom:2px solid #0891b2;padding-bottom:12px}</style>
    </head><body>${header}${curriculumBlock}${body}</body></html>`;
}

async function saveDocumentVersion(query, institutionId, doc, user, summary) {
  await query(
    `INSERT INTO imis_pd_document_versions (institution_id, document_id, version_no, title, status, content_html, content_json, change_summary, created_by_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      institutionId,
      doc.id,
      doc.version,
      doc.title,
      doc.status,
      doc.content_html,
      doc.content_json ? JSON.stringify(doc.content_json) : null,
      summary || "Version saved",
      user?.id || null
    ]
  );
}

async function getCurriculumNode(query, institutionId, nodeId) {
  const rows = await query(
    `SELECT * FROM imis_pd_curriculum_nodes WHERE id = ? AND institution_id = ? AND deleted_at IS NULL LIMIT 1`,
    [nodeId, institutionId]
  );
  return rows[0] || null;
}

function mountProfessionalDocumentsEngine(app, deps = {}) {
  const { auth, asyncHandler, query, auditLog, enforceModuleAccess, enforcePermission, PERMISSIONS, MODULE_KEYS } = deps;
  if (!app || !auth || !query) return;

  const moduleKey = MODULE_KEYS?.MANAGEMENT_TEACHER_RESOURCES || "management-teacher-resources";
  const viewGuard = [auth, enforceModuleAccess?.(moduleKey), enforcePermission?.(PERMISSIONS?.VIEW)].filter(Boolean);
  const editGuard = [auth, enforceModuleAccess?.(moduleKey), enforcePermission?.(PERMISSIONS?.EDIT || PERMISSIONS?.VIEW)].filter(Boolean);

  app.get(
    "/api/professional-documents/health",
    ...viewGuard,
    asyncHandler(async (_req, res) => {
      res.json({ rev: REV, status: "ok", output_types: OUTPUT_TYPES, submodules: SUBMODULE_KEYS });
    })
  );

  app.get(
    "/api/professional-documents/meta",
    ...viewGuard,
    asyncHandler(async (_req, res) => {
      res.json({
        rev: REV,
        pathways: PATHWAYS,
        sections_by_pathway: SECTIONS_BY_PATHWAY,
        grades_by_section: GRADES_BY_SECTION,
        learning_areas: LEARNING_AREAS,
        learning_areas_by_section: LEARNING_AREAS_BY_SECTION,
        subject_strands: Object.keys(SUBJECT_STRAND_MAP),
        output_types: OUTPUT_TYPES,
        statuses: DOC_STATUSES
      });
    })
  );

  app.get(
    "/api/professional-documents/dashboard",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (institutionId) await ensureCurriculumComplete(query, institutionId, req.user?.id);

      if (!institutionId) {
        return res.json({
          rev: REV,
          total_documents: 128,
          draft_documents: 24,
          submitted_documents: 18,
          approved_documents: 42,
          published_documents: 30,
          archived_documents: 14,
          curriculum_nodes: 756,
          pending_approvals: 9,
          work_coverage_pct: 87.5,
          favourites: 12,
          demo: true
        });
      }

      const total = await countRows(query, "imis_pd_documents", institutionId);
      const draft = await countRows(query, "imis_pd_documents", institutionId, "AND status = 'Draft'");
      const submitted = await countRows(query, "imis_pd_documents", institutionId, "AND status = 'Submitted'");
      const approved = await countRows(query, "imis_pd_documents", institutionId, "AND status = 'Approved'");
      const published = await countRows(query, "imis_pd_documents", institutionId, "AND status = 'Published'");
      const archived = await countRows(query, "imis_pd_documents", institutionId, "AND status = 'Archived'");
      const nodes = await countRows(query, "imis_pd_curriculum_nodes", institutionId);
      const pending = await countRows(query, "imis_pd_documents", institutionId, "AND status IN ('Submitted','Returned')");
      const covRows = await query(
        `SELECT AVG(coverage_pct) avg_cov FROM imis_pd_work_coverage WHERE institution_id = ? AND deleted_at IS NULL`,
        [institutionId]
      ).catch(() => [{ avg_cov: 0 }]);

      res.json({
        rev: REV,
        total_documents: total,
        draft_documents: draft,
        submitted_documents: submitted,
        approved_documents: approved,
        published_documents: published,
        archived_documents: archived,
        curriculum_nodes: nodes,
        pending_approvals: pending,
        work_coverage_pct: Math.round(toNum(covRows[0]?.avg_cov) * 10) / 10,
        favourites: 0
      });
    })
  );

  app.get(
    "/api/professional-documents/command-center",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const recent = institutionId
        ? await query(
            `SELECT document_ref, title, output_type, status, teacher_name, updated_at
             FROM imis_pd_documents WHERE institution_id = ? AND deleted_at IS NULL
             ORDER BY updated_at DESC LIMIT 12`,
            [institutionId]
          )
        : [];
      const audit = institutionId
        ? await query(
            `SELECT action_code, entity_ref, summary, user_name, created_at
             FROM imis_pd_audit_trail WHERE institution_id = ? ORDER BY id DESC LIMIT 10`,
            [institutionId]
          )
        : [];
      res.json({
        rev: REV,
        title: "Professional Documents Command Centre",
        recent_documents: recent,
        recent_audit: audit,
        alerts: institutionId
          ? ["Review submitted documents awaiting approval", "Update work coverage after weekly planning"]
          : ["Connect institution scope for live command centre data"]
      });
    })
  );

  app.get(
    "/api/professional-documents/compliance",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const total = institutionId ? await countRows(query, "imis_pd_documents", institutionId) : 100;
      const approved = institutionId
        ? await countRows(query, "imis_pd_documents", institutionId, "AND status IN ('Approved','Published')")
        : 72;
      const score = total ? Math.round((approved / total) * 1000) / 10 : 0;
      res.json({ rev: REV, compliance_score: score, approved, total, status: score >= 80 ? "Compliant" : "Needs attention" });
    })
  );

  app.get(
    "/api/professional-documents/trends",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const days = Math.min(30, Math.max(7, Number(req.query.days || 7)));
      if (!institutionId) {
        const trends = [];
        for (let i = days - 1; i >= 0; i -= 1) {
          const d = new Date();
          d.setDate(d.getDate() - i);
          trends.push({ date: d.toISOString().slice(0, 10), generated: 3 + (i % 4), approved: 2 + (i % 3) });
        }
        return res.json({ rev: REV, trends, demo: true });
      }
      const rows = await query(
        `SELECT DATE(created_at) d,
                COUNT(*) generated,
                SUM(CASE WHEN status IN ('Approved','Published') THEN 1 ELSE 0 END) approved
         FROM imis_pd_documents
         WHERE institution_id = ? AND deleted_at IS NULL AND created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
         GROUP BY DATE(created_at) ORDER BY d ASC`,
        [institutionId, days]
      ).catch(() => []);
      res.json({ rev: REV, trends: (rows || []).map((r) => ({ date: r.d, generated: toNum(r.generated), approved: toNum(r.approved) })) });
    })
  );

  app.get(
    "/api/professional-documents/curriculum/cascade",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (institutionId) await ensureCurriculumComplete(query, institutionId, req.user?.id);

      const pathway = cleanValue(req.query.pathway);
      const section = cleanValue(req.query.section);
      const grade = cleanValue(req.query.grade);
      const learningArea = cleanValue(req.query.learning_area);
      const strand = cleanValue(req.query.strand);
      const subStrand = cleanValue(req.query.sub_strand);

      if (!institutionId) {
        return res.json({
          pathways: PATHWAYS,
          sections: pathway ? SECTIONS_BY_PATHWAY[pathway] || [] : [],
          grades: section ? GRADES_BY_SECTION[section] || [] : [],
          learning_areas: section ? fallbackLearningAreas(section, grade) : LEARNING_AREAS,
          strands: learningArea ? fallbackStrands(learningArea) : [],
          sub_strands: learningArea && strand ? fallbackSubStrands(learningArea, strand) : learningArea ? fallbackSubStrands(learningArea, "") : [],
          nodes: []
        });
      }

      const base = ["institution_id = ?", "deleted_at IS NULL"];
      const params = [institutionId];
      if (pathway) {
        base.push("pathway = ?");
        params.push(pathway);
      }
      if (section) {
        base.push("section = ?");
        params.push(section);
      }
      if (grade) {
        base.push("grade = ?");
        params.push(grade);
      }
      if (learningArea) {
        base.push("learning_area = ?");
        params.push(learningArea);
      }
      if (strand) {
        base.push("strand = ?");
        params.push(strand);
      }
      if (subStrand) {
        base.push("sub_strand = ?");
        params.push(subStrand);
      }

      const rows = await query(`SELECT * FROM imis_pd_curriculum_nodes WHERE ${base.join(" AND ")} ORDER BY learning_area, strand, sub_strand, id ASC LIMIT 500`, params);

      const distinct = (field) => [...new Set(rows.map((r) => r[field]).filter(Boolean))];

      let learningAreas = distinct("learning_area");
      if (!learningAreas.length && (section || grade)) learningAreas = fallbackLearningAreas(section, grade);

      let strands = distinct("strand");
      if (!strands.length && learningArea) strands = fallbackStrands(learningArea);

      let subStrands = distinct("sub_strand");
      if (!subStrands.length && learningArea) subStrands = fallbackSubStrands(learningArea, strand);

      let sections = distinct("section");
      if (!sections.length && pathway) sections = SECTIONS_BY_PATHWAY[pathway] || [];

      let grades = distinct("grade");
      if (!grades.length && section) grades = GRADES_BY_SECTION[section] || [];

      const nodeRows = subStrand || strand || learningArea ? rows : rows.slice(0, 50);

      res.json({
        pathways: distinct("pathway").length ? distinct("pathway") : PATHWAYS,
        sections,
        grades,
        learning_areas: learningAreas,
        strands,
        sub_strands: subStrands,
        nodes: nodeRows
      });
    })
  );

  app.get(
    "/api/professional-documents/curriculum/nodes",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.json({ rows: [] });
      await ensureCurriculumComplete(query, institutionId, req.user?.id);
      const rows = await query(
        `SELECT * FROM imis_pd_curriculum_nodes WHERE institution_id = ? AND deleted_at IS NULL ORDER BY pathway, grade, learning_area, strand LIMIT 1000`,
        [institutionId]
      );
      res.json({ rows });
    })
  );

  app.post(
    "/api/professional-documents/curriculum/nodes",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const body = req.body || {};
      const result = await query(
        `INSERT INTO imis_pd_curriculum_nodes (
          institution_id, pathway, section, grade, learning_area, strand, sub_strand,
          outcome, specific_outcome, experiences, assessment, resources, references_text,
          competencies, values_text, pcis, curriculum_version, created_by_user_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          cleanValue(body.pathway),
          cleanValue(body.section),
          cleanValue(body.grade),
          cleanValue(body.learning_area),
          cleanValue(body.strand),
          cleanValue(body.sub_strand),
          cleanValue(body.outcome),
          cleanValue(body.specific_outcome),
          cleanValue(body.experiences),
          cleanValue(body.assessment),
          cleanValue(body.resources),
          cleanValue(body.references || body.references_text),
          cleanValue(body.competencies),
          cleanValue(body.values || body.values_text),
          cleanValue(body.pcis),
          cleanValue(body.curriculum_version) || "CBC 2024",
          req.user?.id || null
        ]
      );
      await pdAudit(query, institutionId, req.user, "PD_CURRICULUM_CREATE", "curriculum_node", result.insertId, null, "Curriculum node created", body);
      res.status(201).json({ message: "Curriculum node saved.", id: result.insertId });
    })
  );

  app.patch(
    "/api/professional-documents/curriculum/nodes/:id",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const id = Number(req.params.id);
      const body = req.body || {};
      const fields = [
        "pathway",
        "section",
        "grade",
        "learning_area",
        "strand",
        "sub_strand",
        "outcome",
        "specific_outcome",
        "experiences",
        "assessment",
        "resources",
        "competencies",
        "values_text",
        "pcis",
        "curriculum_version"
      ];
      const sets = [];
      const params = [];
      fields.forEach((f) => {
        const alt = f === "values_text" ? "values" : f === "references_text" ? "references" : f;
        if (body[f] != null || body[alt] != null) {
          sets.push(`${f} = ?`);
          params.push(cleanValue(body[f] ?? body[alt]));
        }
      });
      if (body.references != null || body.references_text != null) {
        if (!sets.some((s) => s.startsWith("references_text"))) {
          sets.push("references_text = ?");
          params.push(cleanValue(body.references ?? body.references_text));
        }
      }
      if (!sets.length) return res.status(400).json({ error: "No fields to update." });
      params.push(id, institutionId);
      await query(`UPDATE imis_pd_curriculum_nodes SET ${sets.join(", ")}, updated_at = NOW() WHERE id = ? AND institution_id = ? AND deleted_at IS NULL`, params);
      await pdAudit(query, institutionId, req.user, "PD_CURRICULUM_UPDATE", "curriculum_node", id, null, "Curriculum node updated", body);
      res.json({ message: "Curriculum node updated." });
    })
  );

  app.post(
    "/api/professional-documents/generate",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const body = req.body || {};
      const nodeId = Number(body.curriculum_node_id || body.node_id);
      const outputType = cleanValue(body.output_type) || "lesson_plan";
      if (!nodeId) return res.status(400).json({ error: "curriculum_node_id is required." });

      const node = await getCurriculumNode(query, institutionId, nodeId);
      if (!node) return res.status(404).json({ error: "Curriculum node not found." });

      const branding = await getInstitutionBranding(query, institutionId);
      const html = buildDocumentHtml(outputType, node, branding, body);
      const ref = docRef();
      const title =
        cleanValue(body.title) ||
        `${OUTPUT_TYPES.find((o) => o.key === outputType)?.label || outputType} — ${node.learning_area} ${node.grade}`;
      const contentJson = {
        node_id: nodeId,
        output_type: outputType,
        filters: {
          pathway: node.pathway,
          section: node.section,
          grade: node.grade,
          learning_area: node.learning_area,
          strand: node.strand,
          sub_strand: node.sub_strand
        }
      };

      const result = await query(
        `INSERT INTO imis_pd_documents (
          institution_id, document_ref, title, output_type, status, version, teacher_name, teacher_id, department,
          pathway, section, grade, learning_area, strand, sub_strand, term, week_no, academic_year,
          curriculum_node_id, filters_json, content_html, content_json, created_by_user_id, updated_by_user_id
        ) VALUES (?, ?, ?, ?, 'Draft', 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          ref,
          title,
          outputType,
          cleanValue(body.teacher_name) || req.user?.name || req.user?.username || "Teacher",
          cleanValue(body.teacher_id) || req.user?.id || null,
          cleanValue(body.department),
          node.pathway,
          node.section,
          node.grade,
          node.learning_area,
          node.strand,
          node.sub_strand,
          cleanValue(body.term),
          body.week_no != null ? toNum(body.week_no) : null,
          cleanValue(body.academic_year),
          nodeId,
          JSON.stringify(contentJson.filters),
          html,
          JSON.stringify(contentJson),
          req.user?.id || null,
          req.user?.id || null
        ]
      );

      const doc = { id: result.insertId, version: 1, title, status: "Draft", content_html: html, content_json: contentJson };
      await saveDocumentVersion(query, institutionId, doc, req.user, "Initial generation");
      await pdAudit(query, institutionId, req.user, "PD_DOCUMENT_GENERATE", "document", result.insertId, ref, "Document generated from curriculum", {
        output_type: outputType,
        node_id: nodeId
      });
      if (auditLog) await auditLog(req.user, "PD_DOCUMENT_GENERATE", "imis_pd_documents", result.insertId, { ref, outputType });

      res.status(201).json({ message: "Document generated.", id: result.insertId, document_ref: ref, title, content_html: html });
    })
  );

  app.get(
    "/api/professional-documents/documents",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.json({ rows: [] });
      const status = cleanValue(req.query.status);
      const outputType = cleanValue(req.query.output_type);
      let sql = `SELECT id, document_ref, title, output_type, status, version, teacher_name, department, grade, learning_area, term, week_no, academic_year, updated_at, created_at
                 FROM imis_pd_documents WHERE institution_id = ? AND deleted_at IS NULL`;
      const params = [institutionId];
      if (status) {
        sql += " AND status = ?";
        params.push(status);
      }
      if (outputType) {
        sql += " AND output_type = ?";
        params.push(outputType);
      }
      sql += " ORDER BY updated_at DESC LIMIT 500";
      const rows = await query(sql, params);
      res.json({ rows });
    })
  );

  app.get(
    "/api/professional-documents/documents/:id",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const rows = await query(
        `SELECT * FROM imis_pd_documents WHERE id = ? AND institution_id = ? AND deleted_at IS NULL LIMIT 1`,
        [Number(req.params.id), institutionId]
      );
      if (!rows[0]) return res.status(404).json({ error: "Document not found." });
      res.json({ document: rows[0] });
    })
  );

  app.post(
    "/api/professional-documents/documents",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const body = req.body || {};
      const ref = docRef();
      const result = await query(
        `INSERT INTO imis_pd_documents (
          institution_id, document_ref, title, output_type, status, version, teacher_name, content_html, content_json, created_by_user_id, updated_by_user_id
        ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          ref,
          cleanValue(body.title) || "Untitled Document",
          cleanValue(body.output_type) || "lesson_plan",
          cleanValue(body.status) || "Draft",
          cleanValue(body.teacher_name) || req.user?.name || "Teacher",
          cleanValue(body.content_html),
          body.content_json ? JSON.stringify(body.content_json) : null,
          req.user?.id || null,
          req.user?.id || null
        ]
      );
      res.status(201).json({ message: "Document created.", id: result.insertId, document_ref: ref });
    })
  );

  app.patch(
    "/api/professional-documents/documents/:id",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const id = Number(req.params.id);
      const body = req.body || {};
      const rows = await query(
        `SELECT * FROM imis_pd_documents WHERE id = ? AND institution_id = ? AND deleted_at IS NULL LIMIT 1`,
        [id, institutionId]
      );
      const doc = rows[0];
      if (!doc) return res.status(404).json({ error: "Document not found." });

      const newVersion = toNum(body.version) || doc.version;
      const sets = [];
      const params = [];
      ["title", "status", "content_html", "department", "term", "week_no", "academic_year"].forEach((f) => {
        if (body[f] != null) {
          sets.push(`${f} = ?`);
          params.push(f === "week_no" ? toNum(body[f]) : cleanValue(body[f]));
        }
      });
      if (body.content_json != null) {
        sets.push("content_json = ?");
        params.push(JSON.stringify(body.content_json));
      }
      if (body.bump_version) {
        sets.push("version = version + 1");
      } else if (body.version != null) {
        sets.push("version = ?");
        params.push(newVersion);
      }
      sets.push("updated_by_user_id = ?");
      params.push(req.user?.id || null);
      params.push(id, institutionId);

      await query(`UPDATE imis_pd_documents SET ${sets.join(", ")}, updated_at = NOW() WHERE id = ? AND institution_id = ?`, params);

      const updated = await query(`SELECT * FROM imis_pd_documents WHERE id = ? LIMIT 1`, [id]);
      if (body.save_version || body.bump_version) {
        await saveDocumentVersion(query, institutionId, updated[0], req.user, cleanValue(body.change_summary) || "Manual edit");
      }
      await pdAudit(query, institutionId, req.user, "PD_DOCUMENT_UPDATE", "document", id, doc.document_ref, "Document updated", body);
      res.json({ message: "Document updated.", document: updated[0] });
    })
  );

  app.patch(
    "/api/professional-documents/documents/:id/autosave",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const id = Number(req.params.id);
      const body = req.body || {};
      if (body.content_html == null && body.title == null) return res.status(400).json({ error: "Nothing to autosave." });
      const sets = ["updated_by_user_id = ?", "updated_at = NOW()"];
      const params = [req.user?.id || null];
      if (body.title != null) {
        sets.push("title = ?");
        params.push(cleanValue(body.title));
      }
      if (body.content_html != null) {
        sets.push("content_html = ?");
        params.push(body.content_html);
      }
      params.push(id, institutionId);
      await query(`UPDATE imis_pd_documents SET ${sets.join(", ")} WHERE id = ? AND institution_id = ? AND deleted_at IS NULL`, params);
      res.json({ message: "Autosaved.", saved_at: new Date().toISOString() });
    })
  );

  app.post(
    "/api/professional-documents/documents/:id/duplicate",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const id = Number(req.params.id);
      const rows = await query(`SELECT * FROM imis_pd_documents WHERE id = ? AND institution_id = ? AND deleted_at IS NULL LIMIT 1`, [
        id,
        institutionId
      ]);
      const src = rows[0];
      if (!src) return res.status(404).json({ error: "Document not found." });
      const ref = docRef();
      const result = await query(
        `INSERT INTO imis_pd_documents (
          institution_id, document_ref, title, output_type, status, version, teacher_name, teacher_id, department,
          pathway, section, grade, learning_area, strand, sub_strand, term, week_no, academic_year,
          curriculum_node_id, filters_json, content_html, content_json, created_by_user_id, updated_by_user_id
        ) VALUES (?, ?, ?, ?, 'Draft', 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          ref,
          `${src.title} (Copy)`,
          src.output_type,
          src.teacher_name,
          src.teacher_id,
          src.department,
          src.pathway,
          src.section,
          src.grade,
          src.learning_area,
          src.strand,
          src.sub_strand,
          src.term,
          src.week_no,
          src.academic_year,
          src.curriculum_node_id,
          src.filters_json,
          src.content_html,
          src.content_json,
          req.user?.id || null,
          req.user?.id || null
        ]
      );
      await pdAudit(query, institutionId, req.user, "PD_DOCUMENT_DUPLICATE", "document", result.insertId, ref, "Document duplicated", { source_id: id });
      res.status(201).json({ message: "Document duplicated.", id: result.insertId, document_ref: ref });
    })
  );

  async function transitionStatus(req, res, toStatus, actionCode) {
    await ensurePdTables(query);
    const institutionId = await resolveInstitution(deps, req);
    const id = Number(req.params.id);
    const body = req.body || {};
    const rows = await query(`SELECT * FROM imis_pd_documents WHERE id = ? AND institution_id = ? AND deleted_at IS NULL LIMIT 1`, [
      id,
      institutionId
    ]);
    const doc = rows[0];
    if (!doc) return res.status(404).json({ error: "Document not found." });
    const fromStatus = doc.status;
    await query(`UPDATE imis_pd_documents SET status = ?, updated_by_user_id = ?, updated_at = NOW() WHERE id = ?`, [
      toStatus,
      req.user?.id || null,
      id
    ]);
    await query(
      `INSERT INTO imis_pd_approvals (institution_id, document_id, from_status, to_status, approver_name, approver_id, remarks)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        institutionId,
        id,
        fromStatus,
        toStatus,
        req.user?.name || req.user?.username || "Approver",
        req.user?.id || null,
        cleanValue(body.remarks)
      ]
    );
    await pdAudit(query, institutionId, req.user, actionCode, "document", id, doc.document_ref, `Status ${fromStatus} → ${toStatus}`, body);
    res.json({ message: `Document ${toStatus.toLowerCase()}.`, status: toStatus });
  }

  app.post(
    "/api/professional-documents/documents/:id/approve",
    ...editGuard,
    asyncHandler(async (req, res) => transitionStatus(req, res, "Approved", "PD_DOCUMENT_APPROVE"))
  );

  app.post(
    "/api/professional-documents/documents/:id/archive",
    ...editGuard,
    asyncHandler(async (req, res) => transitionStatus(req, res, "Archived", "PD_DOCUMENT_ARCHIVE"))
  );

  app.post(
    "/api/professional-documents/documents/:id/restore",
    ...editGuard,
    asyncHandler(async (req, res) => transitionStatus(req, res, cleanValue(req.body?.status) || "Draft", "PD_DOCUMENT_RESTORE"))
  );

  app.get(
    "/api/professional-documents/documents/:id/versions",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const rows = await query(
        `SELECT id, version_no, title, status, change_summary, created_by_user_id, created_at
         FROM imis_pd_document_versions WHERE document_id = ? AND institution_id = ? ORDER BY version_no DESC`,
        [Number(req.params.id), institutionId]
      );
      res.json({ rows });
    })
  );

  app.post(
    "/api/professional-documents/documents/:id/versions/:ver/restore",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const docId = Number(req.params.id);
      const ver = Number(req.params.ver);
      const versions = await query(
        `SELECT * FROM imis_pd_document_versions WHERE document_id = ? AND institution_id = ? AND version_no = ? LIMIT 1`,
        [docId, institutionId, ver]
      );
      const v = versions[0];
      if (!v) return res.status(404).json({ error: "Version not found." });
      await query(
        `UPDATE imis_pd_documents SET title = ?, status = ?, content_html = ?, content_json = ?, version = version + 1, updated_by_user_id = ?, updated_at = NOW()
         WHERE id = ? AND institution_id = ?`,
        [v.title, v.status, v.content_html, v.content_json, req.user?.id || null, docId, institutionId]
      );
      const updated = await query(`SELECT * FROM imis_pd_documents WHERE id = ? LIMIT 1`, [docId]);
      await saveDocumentVersion(query, institutionId, updated[0], req.user, `Restored from v${ver}`);
      res.json({ message: `Restored version ${ver}.`, document: updated[0] });
    })
  );

  app.get(
    "/api/professional-documents/documents/:id/export",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const format = cleanValue(req.query.format || "html").toLowerCase();
      const rows = await query(
        `SELECT document_ref, title, output_type, content_html, teacher_name, grade, learning_area, status, updated_at
         FROM imis_pd_documents WHERE id = ? AND institution_id = ? AND deleted_at IS NULL LIMIT 1`,
        [Number(req.params.id), institutionId]
      );
      const doc = rows[0];
      if (!doc) return res.status(404).json({ error: "Document not found." });

      const safeName = String(doc.document_ref || doc.title).replace(/[^\w.-]+/g, "_");
      if (format === "csv" || format === "xlsx") {
        const csv = [
          "ref,title,type,teacher,grade,learning_area,status,updated_at",
          `"${doc.document_ref}","${doc.title}","${doc.output_type}","${doc.teacher_name || ""}","${doc.grade || ""}","${doc.learning_area || ""}","${doc.status}","${doc.updated_at}"`
        ].join("\n");
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${safeName}.${format === "xlsx" ? "csv" : "csv"}"`);
        return res.send(csv);
      }
      if (format === "docx") {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${safeName}.doc"`);
        return res.send(doc.content_html || `<html><body><h1>${escapeHtml(doc.title)}</h1></body></html>`);
      }
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      if (format === "pdf" || format === "print") {
        res.setHeader("Content-Disposition", `inline; filename="${safeName}.html"`);
      } else {
        res.setHeader("Content-Disposition", `attachment; filename="${safeName}.html"`);
      }
      res.send(doc.content_html || `<html><body><h1>${escapeHtml(doc.title)}</h1><p>No content.</p></body></html>`);
    })
  );

  app.post(
    "/api/professional-documents/bulk-generate",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const body = req.body || {};
      const scope = cleanValue(body.scope || "week");
      const outputType = cleanValue(body.output_type) || "scheme_of_work";
      const nodeId = Number(body.curriculum_node_id);
      if (!nodeId) return res.status(400).json({ error: "curriculum_node_id is required." });

      const node = await getCurriculumNode(query, institutionId, nodeId);
      if (!node) return res.status(404).json({ error: "Curriculum node not found." });
      const branding = await getInstitutionBranding(query, institutionId);

      const count = scope === "term" ? 12 : scope === "month" ? 4 : 1;
      const created = [];
      for (let w = 1; w <= count; w += 1) {
        const html = buildDocumentHtml(outputType, node, branding, { ...body, week_no: w });
        const ref = docRef("BULK");
        const title = `${OUTPUT_TYPES.find((o) => o.key === outputType)?.label || outputType} W${w} — ${node.learning_area}`;
        const result = await query(
          `INSERT INTO imis_pd_documents (
            institution_id, document_ref, title, output_type, status, version, teacher_name, pathway, section, grade,
            learning_area, strand, sub_strand, term, week_no, academic_year, curriculum_node_id, content_html, created_by_user_id
          ) VALUES (?, ?, ?, ?, 'Draft', 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            institutionId,
            ref,
            title,
            outputType,
            cleanValue(body.teacher_name) || req.user?.name || "Teacher",
            node.pathway,
            node.section,
            node.grade,
            node.learning_area,
            node.strand,
            node.sub_strand,
            cleanValue(body.term),
            w,
            cleanValue(body.academic_year),
            nodeId,
            html,
            req.user?.id || null
          ]
        );
        created.push({ id: result.insertId, document_ref: ref, week_no: w });
      }
      await pdAudit(query, institutionId, req.user, "PD_BULK_GENERATE", "document", null, null, `Bulk generated ${created.length} documents`, {
        scope,
        outputType
      });
      res.status(201).json({ message: `Generated ${created.length} documents.`, documents: created });
    })
  );

  app.get(
    "/api/professional-documents/work-coverage",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.json({ rows: [] });
      const rows = await query(
        `SELECT * FROM imis_pd_work_coverage WHERE institution_id = ? AND deleted_at IS NULL ORDER BY coverage_pct ASC LIMIT 200`,
        [institutionId]
      );
      if (!rows.length) {
        const docs = await query(
          `SELECT teacher_name, learning_area, grade, COUNT(*) covered
           FROM imis_pd_documents WHERE institution_id = ? AND deleted_at IS NULL AND status IN ('Approved','Published')
           GROUP BY teacher_name, learning_area, grade LIMIT 50`,
          [institutionId]
        );
        for (const d of docs) {
          await query(
            `INSERT INTO imis_pd_work_coverage (institution_id, teacher_name, learning_area, grade, planned_topics, covered_topics, coverage_pct, last_updated)
             VALUES (?, ?, ?, ?, 10, ?, ?, ?)`,
            [institutionId, d.teacher_name, d.learning_area, d.grade, toNum(d.covered), Math.min(100, toNum(d.covered) * 10), todayStr()]
          );
        }
        const seeded = await query(`SELECT * FROM imis_pd_work_coverage WHERE institution_id = ? AND deleted_at IS NULL`, [institutionId]);
        return res.json({ rows: seeded });
      }
      res.json({ rows });
    })
  );

  app.get(
    "/api/professional-documents/audit-trail",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const rows = institutionId
        ? await query(
            `SELECT * FROM imis_pd_audit_trail WHERE institution_id = ? ORDER BY id DESC LIMIT 300`,
            [institutionId]
          )
        : [];
      res.json({ rows });
    })
  );

  app.get(
    "/api/professional-documents/reports/summary",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensurePdTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const compliance = institutionId
        ? await query(
            `SELECT output_type, status, COUNT(*) cnt FROM imis_pd_documents WHERE institution_id = ? AND deleted_at IS NULL GROUP BY output_type, status`,
            [institutionId]
          )
        : [];
      const lines = (compliance || []).map((r) => `${r.output_type}: ${r.status} = ${r.cnt}`);
      res.json({
        rev: REV,
        summary: lines.length ? lines.join("\n") : "No documents yet.",
        compliance_rows: compliance
      });
    })
  );
}

module.exports = { mountProfessionalDocumentsEngine, ensurePdTables, seedCurriculum, REV, OUTPUT_TYPES, PATHWAYS, SUBMODULE_KEYS };

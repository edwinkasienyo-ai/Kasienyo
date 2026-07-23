const { CBC_LEVELS } = require("./constants");

const DEFAULT_STRANDS = [
  "Foundational Literacy and Communication",
  "Inquiry and Problem Solving",
  "Practical Skills and Creativity"
];

function buildDefaultSubStrands(learningArea) {
  return [
    `Core Concepts in ${learningArea}`,
    `Application of ${learningArea} in Daily Life`,
    `${learningArea} Assessment and Reflection`
  ];
}

const SUBJECT_LIBRARY = {
  English: {
    strands: ["Listening and Speaking", "Reading", "Writing", "Language Use"],
    subStrandsByStrand: {
      "Listening and Speaking": ["Oral Narratives", "Pronunciation and Fluency", "Conversation Skills"],
      Reading: ["Guided Reading", "Comprehension Skills", "Vocabulary Development"],
      Writing: ["Creative Writing", "Functional Writing", "Grammar in Writing"],
      "Language Use": ["Parts of Speech", "Sentence Construction", "Editing and Proofreading"]
    }
  },
  Kiswahili: {
    strands: ["Kusikiliza na Kuzungumza", "Kusoma", "Kuandika", "Sarufi"],
    subStrandsByStrand: {
      "Kusikiliza na Kuzungumza": ["Matamshi", "Mazungumzo", "Hadithi za Mdomo"],
      Kusoma: ["Ufahamu", "Msamiati", "Kusoma kwa Ufasaha"],
      Kuandika: ["Insha", "Uandishi wa Kiutendaji", "Tahajia"],
      Sarufi: ["Aina za Maneno", "Uundaji wa Sentensi", "Matumizi Sahihi ya Lugha"]
    }
  },
  Mathematics: {
    strands: ["Numbers", "Measurement", "Geometry", "Data Handling"],
    subStrandsByStrand: {
      Numbers: ["Whole Numbers", "Operations", "Fractions and Decimals"],
      Measurement: ["Length and Mass", "Time", "Money"],
      Geometry: ["Shapes", "Angles", "Spatial Reasoning"],
      "Data Handling": ["Collection and Recording", "Representation", "Interpretation"]
    }
  },
  SSTRE: {
    strands: ["Core Concepts", "Application", "Assessment"],
    subStrandsByStrand: {
      "Core Concepts": ["Foundational Knowledge", "Key Skills"],
      Application: ["Daily Life Application", "Project Work"],
      Assessment: ["Formative Assessment", "Summative Assessment"]
    }
  }
};

const PRE_TECHNICAL_JSS_LIBRARY = {
  "Grade 7": {
    "1.0 Foundations of Pre-Technical Studies": [
      "1.1 Introduction to Pre-Technical Studies",
      "1.2 Safety in the Immediate environment",
      "1.3 Computer Concepts"
    ],
    "2.0 Communication in Pre-Technical studies": [
      "2.1 Introduction to Drawing",
      "2.2 Free-hand sketching",
      "2.3 ICT tools in Communication"
    ],
    "3.0 Materials for Production": [
      "3.1 Introduction to Materials",
      "3.2 Metallic Materials",
      "3.3 Non-Metallic Materials"
    ],
    "4.0 Tools and Production": [
      "4.1 Measuring and Marking Out Tools",
      "4.2 computer hardware"
    ],
    "5.0 Entrepreneurship": [
      "5.1 Introduction to Entrepreneurship",
      "5.2 Production Unit",
      "5.3 Financial Goals"
    ]
  },
  "Grade 8": {
    "1.0 Foundations of Pre-Technical studies": [
      "1.1 Fire Safety",
      "1.2 Data Safety"
    ],
    "2.0 Communication": [
      "2.1 Plane Geometry",
      "2.2 Dimensioning",
      "2.3 Plain scale drawing",
      "2.4 Visual programming"
    ],
    "3.0 Materials for production": [
      "3.1 Composite Materials",
      "3.2 Ceramics"
    ],
    "4.0 Tools and Production": [
      "4.1 Cutting Tools",
      "4.2 Computer Software"
    ],
    "5.0 Entrepreneurship": [
      "5.1 Bookkeeping",
      "5.2 Income and Budgeting",
      "5.3 Marketing goods and Services",
      "5.4 Distribution of Goods and Services"
    ]
  },
  "Grade 9": {
    "1.0 Foundations of Pre-Technical Studies": [
      "1.1 Safety on Raised Platforms",
      "1.2 Handling Hazardous Substances",
      "1.3 Self-Exploration and Career Development"
    ],
    "2.0 Communication in Pre-Technical Studies": [
      "2.1 Oblique Projection",
      "2.2 Visual Programming"
    ],
    "3.0 Materials for Production": [
      "3.1 Wood",
      "3.2 Handling Waste Materials"
    ],
    "4.0 Tools and Production": [
      "4.1 Holding Tools",
      "4.2 Driving Tools",
      "4.3 Project"
    ],
    "5.0 Entrepreneurship": [
      "5.1 Financial Services",
      "5.2 Government and Business",
      "5.3 Business Plan"
    ]
  }
};

const SOCIAL_STUDIES_JSS_LIBRARY = {
  "Grade 7": {
    "1.0 Personal Development": [
      "1.1 Self exploration",
      "1.2 Entrepreneurial opportunities in Social Studies"
    ],
    "2.0 People and Relationships": [
      "2.1 Human Origin",
      "2.2 Early Civilization",
      "2.3 Slavery and Servitude",
      "2.4 Development in Medium of Trade",
      "2.6 Peaceful Coexistence"
    ],
    "3.0 Community Service Learning": [
      "3.1 Community Service Learning"
    ],
    "4.0 Natural and Historic Built Environment": [
      "4.1 Historical Information",
      "4.2 Historical Development of Agriculture",
      "4.3 Maps and Map Work",
      "4.4 Earth and the Solar System",
      "4.5 Weather",
      "4.6 Fieldwork"
    ]
  },
  "Grade 8": {
    "1.0 People and Population": [
      "1.1 Scientific theory about human origin",
      "1.2 Early Civilization",
      "1.3 Population Group in Africa"
    ],
    "2.0 People and Relationships": [
      "2.1 Building Self-Esteem",
      "2.2 Emotional Care",
      "2.3 Resilience",
      "2.4 Socio-cultural Diversity and Inclusion",
      "2.5 Building Healthy Relationships",
      "2.6 Peaceful Conflict Resolution"
    ],
    "3.0 Community Service Learning": [
      "3.1 Community Service-learning project"
    ],
    "4.0 Natural and Historical Building Environments": [
      "4.1 Map Reading and Interpretation",
      "4.2 Weather and Climate",
      "4.3 Vegetation in Africa",
      "4.4 Historical Sites and Monuments in Africa"
    ],
    "5.0 Political Developments and Governance": [
      "5.1 The Constitution",
      "5.2 Human Rights",
      "5.3 Citizenship",
      "5.4 Essential skills in Critical Thinking",
      "5.5 Development of Creative Thinking",
      "5.6 Process of Problem-solving"
    ]
  },
  "Grade 9": {
    "1.0 Social Studies and Career Development": [
      "1.1 Pathway Choices",
      "1.2 Pre-Career Support System"
    ],
    "2.0 Community Service-Learning": [
      "2.1 Community Service-learning project"
    ],
    "3.0 People and Relationships": [
      "3.1 Social-economic practices of Early Humans",
      "3.2 Indigenous Knowledge Systems in African Societies",
      "3.3 Poverty Reduction",
      "3.4 Population Structure",
      "3.5 Peaceful Conflict Resolution",
      "3.6 Healthy Relationships"
    ],
    "4.0 Natural and Historical Built Environments": [
      "4.1 Topographical Maps",
      "4.2 Internal Land Forming Processes",
      "4.3 Multipurpose River Projects in Africa",
      "4.4 Management and Conservation of the Environment"
    ],
    "5.0 Political Developments and Governance": [
      "5.1 The Constitution of Kenya",
      "5.2 Civic Engagement in Governance",
      "5.3 Kenya's Bill of Rights",
      "5.4 Cultural Globalization"
    ]
  }
};

function collectLevelLearningAreas(level = {}) {
  return [
    ...(Array.isArray(level.learningAreas) ? level.learningAreas : []),
    ...Object.values(level.pathways || {}).flatMap((areas) => (Array.isArray(areas) ? areas : []))
  ]
    .map((area) => String(area || "").trim())
    .filter(Boolean);
}

function buildLearningAreasByLevel() {
  if (!Array.isArray(CBC_LEVELS)) return {};
  return CBC_LEVELS.reduce((acc, level) => {
    acc[level.key] = Array.from(new Set(collectLevelLearningAreas(level)));
    return acc;
  }, {});
}

const LEARNING_AREAS_BY_LEVEL = buildLearningAreasByLevel();

function getAllCbcLearningAreas() {
  const levelAreas = Array.isArray(CBC_LEVELS)
    ? CBC_LEVELS.flatMap((level) => collectLevelLearningAreas(level))
    : [];
  return Array.from(new Set([...Object.keys(SUBJECT_LIBRARY), ...levelAreas]));
}

const LEARNING_AREAS = getAllCbcLearningAreas();

function getCbcLevelForGrade(grade = "") {
  const chosenKey = normalizeKey(grade);
  if (!chosenKey || !Array.isArray(CBC_LEVELS)) return null;
  return (
    CBC_LEVELS.find(
      (level) =>
        Array.isArray(level.grades)
        && level.grades.some((item) => normalizeKey(item) === chosenKey)
    ) || null
  );
}

function getLearningAreasForGrade(grade = "") {
  const level = getCbcLevelForGrade(grade);
  if (!level) return [];
  return Array.from(new Set(collectLevelLearningAreas(level)));
}

function getLearningAreasForLevelKey(levelKey = "") {
  const key = normalizeKey(levelKey);
  if (!key) return [];
  const match = Object.entries(LEARNING_AREAS_BY_LEVEL).find(
    ([candidate]) => normalizeKey(candidate) === key
  );
  return match ? [...match[1]] : [];
}

/** Institution registration level codes (P, CMS/CS, JS, SS) → grade/form options. */
const INSTITUTION_LEVEL_CBC_KEYS = {
  P: ["pre-primary", "lower-primary", "upper-primary"],
  CS: ["pre-primary", "lower-primary", "upper-primary", "junior-secondary"],
  PJ: ["pre-primary", "lower-primary", "upper-primary", "junior-secondary"],
  CMS: ["pre-primary", "lower-primary", "upper-primary", "junior-secondary", "senior-secondary"],
  JS: ["junior-secondary"],
  SS: ["senior-secondary"]
};

const PLAYGROUP_AND_PP = ["Play Group", "PP1", "PP2"];
const GRADES_1_6 = Array.from({ length: 6 }, (_, index) => `Grade ${index + 1}`);
const GRADES_1_9 = Array.from({ length: 9 }, (_, index) => `Grade ${index + 1}`);
const JSS_JUNIOR = ["Grade 7", "Grade 8", "Grade 9"];
const JSS_SENIOR = ["Grade 10", "Grade 11", "Grade 12"];
const SENIOR_FORMS = ["Form 3", "Form 4"];

const INSTITUTION_GRADE_OPTIONS = {
  P: [...PLAYGROUP_AND_PP, ...GRADES_1_6],
  CS: [...PLAYGROUP_AND_PP, ...GRADES_1_9],
  PJ: [...PLAYGROUP_AND_PP, ...GRADES_1_9],
  CMS: [...PLAYGROUP_AND_PP, ...GRADES_1_9, ...JSS_SENIOR, ...SENIOR_FORMS],
  JS: [...JSS_JUNIOR],
  SS: [...JSS_SENIOR, ...SENIOR_FORMS]
};

function getCbcLevelKeysForInstitutionLevelCode(levelCode = "") {
  const code = String(levelCode || "").trim().toUpperCase();
  if (code === "PJ" || code === "CS") return INSTITUTION_LEVEL_CBC_KEYS.CS;
  return INSTITUTION_LEVEL_CBC_KEYS[code] || null;
}

function getGradesForInstitutionLevelCode(levelCode = "") {
  const code = String(levelCode || "").trim().toUpperCase();
  const mapped = code === "PJ" || code === "CS" ? "CS" : code;
  if (INSTITUTION_GRADE_OPTIONS[mapped]) {
    return [...INSTITUTION_GRADE_OPTIONS[mapped]];
  }
  const levelKeys = getCbcLevelKeysForInstitutionLevelCode(levelCode);
  if (!levelKeys || !Array.isArray(CBC_LEVELS)) return null;
  const grades = [];
  CBC_LEVELS.forEach((level) => {
    if (levelKeys.includes(String(level.key || ""))) {
      (level.grades || []).forEach((grade) => grades.push(grade));
    }
  });
  return Array.from(new Set(grades));
}

function getFormsForInstitutionLevelCode(levelCode = "") {
  const code = String(levelCode || "").trim().toUpperCase();
  if (code === "CS" || code === "PJ") return [];
  const mapped = code;
  if (mapped === "SS" || mapped === "CMS") return [...SENIOR_FORMS];
  return [];
}

function getLearningAreasForInstitutionLevelCode(levelCode = "") {
  const levelKeys = getCbcLevelKeysForInstitutionLevelCode(levelCode);
  if (!levelKeys?.length) return null;
  const areas = [];
  levelKeys.forEach((key) => {
    areas.push(...getLearningAreasForLevelKey(key));
  });
  return Array.from(new Set(areas.map((item) => String(item || "").trim()).filter(Boolean)));
}

/** Normalizes registration labels (CS/PJ, Primary/Junior, etc.) to P | CS | JS | SS (stored as CS for comprehensive). */
function normalizeInstitutionLevelCode(value = "", categoryLabel = "") {
  const raw = String(value || "").trim().toUpperCase();
  if (raw === "P" || raw === "JS" || raw === "SS") return raw;
  if (raw === "PJ" || raw === "CS" || raw === "CMS") return "CS";
  if (raw.includes("COMPREHENSIVE")) return "CS";
  if (raw.includes("PRIMARY") && raw.includes("JUNIOR")) return "CS";
  if (raw.includes("JUNIOR") && raw.includes("SECONDARY")) return "JS";
  if (raw.includes("SENIOR") && raw.includes("SECONDARY")) return "SS";
  if (raw.includes("PRIMARY") || raw.includes("PRE")) return "P";
  if (raw.includes("JUNIOR")) return "JS";
  if (raw.includes("SENIOR")) return "SS";
  const cat = String(categoryLabel || "").trim().toUpperCase();
  if (cat.includes("PRIMARY") && cat.includes("JUNIOR")) return "CS";
  if (cat.includes("COMPREHENSIVE")) return "CS";
  if (cat.includes("SENIOR") && cat.includes("SECONDARY")) return "SS";
  if (cat.includes("JUNIOR") && cat.includes("SECONDARY")) return "JS";
  if (cat === "PRIMARY" || (cat.includes("PRIMARY") && !cat.includes("JUNIOR"))) return "P";
  return "";
}

function normalize(value) {
  return String(value || "").trim();
}

function normalizeKey(value) {
  return normalize(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function isPreTechnicalLearningArea(value = "") {
  const key = normalizeKey(value);
  return key.includes("pretechnical") && key.includes("studies");
}

function isSocialStudiesLearningArea(value = "") {
  const key = normalizeKey(value);
  return key.includes("social") && key.includes("studies");
}

function textbookReferences(learningArea, gradeOrForm) {
  const base = `${gradeOrForm} ${learningArea}`;
  return [
    `KICD Approved ${base} Learner's Book`,
    `KICD Approved ${base} Teacher's Guide`,
    `KLB ${base} Coursebook`,
    `Longhorn ${base} Integrated Resource`
  ];
}

function makeNotes({ grade, formName, learningArea, strand, subStrand }) {
  const level = normalize(grade) || normalize(formName) || "Class";
  return [
    `AI SIMPLIFIED NOTES - ${level}`,
    `Learning Area: ${learningArea}`,
    `Strand: ${strand}`,
    `Sub-Strand: ${subStrand}`,
    "",
    "Lesson Overview:",
    `This lesson introduces ${subStrand.toLowerCase()} under ${strand.toLowerCase()} in ${learningArea}.`,
    "",
    "Key Competencies:",
    "- Communication and collaboration",
    "- Critical thinking and problem solving",
    "- Learning to learn",
    "",
    "Teacher Guide:",
    "1) Warm-up activity (5 minutes)",
    "2) Guided content delivery (15 minutes)",
    "3) Learner practice task (15 minutes)",
    "4) Reflection and assessment (5 minutes)",
    "",
    "Assessment Rubric (Quick):",
    "- Exceeding expectation",
    "- Meeting expectation",
    "- Approaching expectation",
    "- Below expectation",
    "",
    "Homework:",
    `Learners complete one practical activity based on ${subStrand}.`
  ].join("\n");
}

function buildCbcSuggestion({ grade, formName, learningArea, mappingRows = [] }) {
  const mappedSuggestion = buildSuggestionFromMappings({
    grade,
    formName,
    learningArea,
    mappings: Array.isArray(mappingRows) ? mappingRows : []
  });
  if (mappedSuggestion) {
    return mappedSuggestion;
  }
  const subjectKey = normalize(learningArea);
  const gradeKey = normalize(grade);
  if (isPreTechnicalLearningArea(subjectKey) && PRE_TECHNICAL_JSS_LIBRARY[gradeKey]) {
    const strands = Object.keys(PRE_TECHNICAL_JSS_LIBRARY[gradeKey]);
    const subStrandsByStrand = {};
    strands.forEach((strand) => {
      subStrandsByStrand[strand] = [...PRE_TECHNICAL_JSS_LIBRARY[gradeKey][strand]];
    });
    const selectedStrand = strands[0] || "";
    const selectedSubStrand = (subStrandsByStrand[selectedStrand] || [])[0] || "";
    return {
      strand: selectedStrand,
      sub_strand: selectedSubStrand,
      strand_options: strands,
      sub_strand_options_by_strand: subStrandsByStrand,
      learning_outcomes: "",
      assessment_rubric: "Add notes and assessment guidance for the selected sub-strand.",
      textbook_references: textbookReferences(subjectKey || "Pre-Technical Studies", gradeKey || "Junior Secondary"),
      generated_notes: ""
    };
  }
  if (isSocialStudiesLearningArea(subjectKey) && SOCIAL_STUDIES_JSS_LIBRARY[gradeKey]) {
    const strands = Object.keys(SOCIAL_STUDIES_JSS_LIBRARY[gradeKey]);
    const subStrandsByStrand = {};
    strands.forEach((strand) => {
      subStrandsByStrand[strand] = [...SOCIAL_STUDIES_JSS_LIBRARY[gradeKey][strand]];
    });
    const selectedStrand = strands[0] || "";
    const selectedSubStrand = (subStrandsByStrand[selectedStrand] || [])[0] || "";
    return {
      strand: selectedStrand,
      sub_strand: selectedSubStrand,
      strand_options: strands,
      sub_strand_options_by_strand: subStrandsByStrand,
      learning_outcomes: "",
      assessment_rubric: "Add notes and assessment guidance for the selected sub-strand.",
      textbook_references: textbookReferences(subjectKey || "Social Studies", gradeKey || "Junior Secondary"),
      generated_notes: ""
    };
  }
  const library = SUBJECT_LIBRARY[subjectKey];
  const strands = library?.strands?.length ? library.strands : DEFAULT_STRANDS;
  const subStrandsByStrand = {};

  strands.forEach((strand) => {
    const configured = library?.subStrandsByStrand?.[strand];
    subStrandsByStrand[strand] = configured?.length ? configured : buildDefaultSubStrands(subjectKey || "the learning area");
  });

  const selectedStrand = strands[0];
  const selectedSubStrand = subStrandsByStrand[selectedStrand][0];
  const gradeOrForm = normalize(grade) || normalize(formName) || "General";

  return {
    strand: selectedStrand,
    sub_strand: selectedSubStrand,
    strand_options: strands,
    sub_strand_options_by_strand: subStrandsByStrand,
    learning_outcomes: `By the end of the lesson, learners should explain and apply ${selectedSubStrand} in ${subjectKey || "the learning area"}.`,
    assessment_rubric: "Assess participation, concept understanding, task completion, and reflection quality.",
    textbook_references: textbookReferences(subjectKey || "General Studies", gradeOrForm),
    generated_notes: makeNotes({
      grade,
      formName,
      learningArea: subjectKey || "General Studies",
      strand: selectedStrand,
      subStrand: selectedSubStrand
    })
  };
}

function normalizeLearningAreaKey(value = "") {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function getStrandsForLearningArea(learningArea = "", grade = "") {
  const area = String(learningArea || "").trim();
  const gradeKey = String(grade || "").trim();
  if (!area) return [];
  if (SUBJECT_LIBRARY[area]?.strands?.length) {
    return [...SUBJECT_LIBRARY[area].strands];
  }
  const areaKey = normalizeLearningAreaKey(area);
  if (areaKey.includes("pretechnical") && gradeKey && PRE_TECHNICAL_JSS_LIBRARY[gradeKey]) {
    return Object.keys(PRE_TECHNICAL_JSS_LIBRARY[gradeKey]);
  }
  if (areaKey.includes("socialstudies") && gradeKey && SOCIAL_STUDIES_JSS_LIBRARY[gradeKey]) {
    return Object.keys(SOCIAL_STUDIES_JSS_LIBRARY[gradeKey]);
  }
  const level = getCbcLevelForGrade(gradeKey);
  if (level) {
    const fromLevel = collectLevelLearningAreas(level);
    if (fromLevel.includes(area)) return DEFAULT_STRANDS;
  }
  return DEFAULT_STRANDS;
}

function getSubStrandsForStrand(learningArea = "", strand = "", grade = "") {
  const area = String(learningArea || "").trim();
  const strandKey = String(strand || "").trim();
  const gradeKey = String(grade || "").trim();
  if (!area || !strandKey) return [];
  const subject = SUBJECT_LIBRARY[area];
  if (subject?.subStrandsByStrand?.[strandKey]?.length) {
    return [...subject.subStrandsByStrand[strandKey]];
  }
  const areaKey = normalizeLearningAreaKey(area);
  if (areaKey.includes("pretechnical") && gradeKey && PRE_TECHNICAL_JSS_LIBRARY[gradeKey]?.[strandKey]) {
    return [...PRE_TECHNICAL_JSS_LIBRARY[gradeKey][strandKey]];
  }
  if (areaKey.includes("socialstudies") && gradeKey && SOCIAL_STUDIES_JSS_LIBRARY[gradeKey]?.[strandKey]) {
    return [...SOCIAL_STUDIES_JSS_LIBRARY[gradeKey][strandKey]];
  }
  return buildDefaultSubStrands(area);
}

function getPreTechnicalSeedRows() {
  const rows = [];
  const describeStrand = (strand) => `Focuses on ${strand.replace(/^\d+(\.\d+)?\s*/g, "").trim()} competencies, practical skills, and safe application in real-world contexts.`;
  const describeSubStrand = (subStrand) => `Learners develop practical understanding of ${subStrand.replace(/^\d+(\.\d+)?\s*/g, "").trim()} through guided tasks, reflection, and assessment.`;
  Object.entries(PRE_TECHNICAL_JSS_LIBRARY).forEach(([grade, strandsMap]) => {
    Object.entries(strandsMap).forEach(([strand, subStrands]) => {
      subStrands.forEach((subStrand) => {
        const strandDescription = describeStrand(strand);
        const subStrandDescription = describeSubStrand(subStrand);
        rows.push({
          grade,
          form_name: null,
          learning_area: "Pre-Technical Studies",
          strand,
          sub_strand: subStrand,
          strand_description: strandDescription,
          sub_strand_description: subStrandDescription,
          specific_learning_outcomes: subStrandDescription,
          learning_experiences: "Warm-up, demonstration, guided practice, learner task, reflection and rubric-based assessment.",
          notes: `Strand Description: ${strandDescription}\nSub-strand Description: ${subStrandDescription}`
        });
      });
    });
  });
  return rows;
}

function getSocialStudiesSeedRows() {
  const rows = [];
  const describeStrand = (strand) => `Builds learner competence in ${strand.replace(/^\d+(\.\d+)?\s*/g, "").trim()} with civic awareness, inquiry, and community-linked learning.`;
  const describeSubStrand = (subStrand) => `Learners explore ${subStrand.replace(/^\d+(\.\d+)?\s*/g, "").trim()} through discussion, evidence-based interpretation, and context-based tasks.`;
  Object.entries(SOCIAL_STUDIES_JSS_LIBRARY).forEach(([grade, strandsMap]) => {
    Object.entries(strandsMap).forEach(([strand, subStrands]) => {
      subStrands.forEach((subStrand) => {
        const strandDescription = describeStrand(strand);
        const subStrandDescription = describeSubStrand(subStrand);
        rows.push({
          grade,
          form_name: null,
          learning_area: "Social Studies",
          strand,
          sub_strand: subStrand,
          strand_description: strandDescription,
          sub_strand_description: subStrandDescription,
          specific_learning_outcomes: subStrandDescription,
          learning_experiences: "Starter activity, source analysis, mapping/discussion, learner task, reflection and competency check.",
          notes: `Strand Description: ${strandDescription}\nSub-strand Description: ${subStrandDescription}`
        });
      });
    });
  });
  return rows;
}

function getJuniorSecondaryCoreSeedRows() {
  return [...getPreTechnicalSeedRows(), ...getSocialStudiesSeedRows()];
}

function buildSuggestionFromMappings({ grade, formName, learningArea, mappings = [] }) {
  const subjectKey = normalizeKey(learningArea);
  const selectedGrade = normalize(grade);
  const selectedForm = normalize(formName);
  const filtered = mappings.filter((row) => {
    if (normalizeKey(row.learning_area) !== subjectKey) return false;
    const rowGrade = normalize(row.grade);
    const rowForm = normalize(row.form_name);
    if (selectedGrade && rowGrade && rowGrade !== selectedGrade) return false;
    if (selectedForm && rowForm && rowForm !== selectedForm) return false;
    return true;
  });
  if (!filtered.length) return null;

  const strands = [];
  const subStrandsByStrand = {};
  filtered.forEach((row) => {
    const strand = normalize(row.strand);
    const subStrand = normalize(row.sub_strand);
    if (!strand || !subStrand) return;
    if (!strands.includes(strand)) {
      strands.push(strand);
    }
    if (!Array.isArray(subStrandsByStrand[strand])) {
      subStrandsByStrand[strand] = [];
    }
    if (!subStrandsByStrand[strand].includes(subStrand)) {
      subStrandsByStrand[strand].push(subStrand);
    }
  });
  if (!strands.length) return null;
  const selectedStrand = strands[0];
  const selectedSubStrand = (subStrandsByStrand[selectedStrand] || [])[0] || "";
  const gradeOrForm = selectedGrade || selectedForm || "General";

  return {
    strand: selectedStrand,
    sub_strand: selectedSubStrand,
    strand_options: strands,
    sub_strand_options_by_strand: subStrandsByStrand,
    learning_outcomes: `By the end of the lesson, learners should explain and apply ${selectedSubStrand} in ${subjectKey || "the learning area"}.`,
    assessment_rubric: "Assess participation, concept understanding, task completion, and reflection quality.",
    textbook_references: textbookReferences(subjectKey || "General Studies", gradeOrForm),
    generated_notes: makeNotes({
      grade: selectedGrade,
      formName: selectedForm,
      learningArea: subjectKey || "General Studies",
      strand: selectedStrand,
      subStrand: selectedSubStrand
    })
  };
}

function buildBulkCbcEntries({ grade, formName, term, year, learningAreas = [] }) {
  const selectedAreas = Array.isArray(learningAreas) && learningAreas.length
    ? learningAreas
    : getAllCbcLearningAreas();
  const rows = [];
  selectedAreas.forEach((learningArea) => {
    const suggestion = buildCbcSuggestion({ grade, formName, learningArea });
    const selectedGrade = normalize(grade) || null;
    const selectedForm = normalize(formName) || null;
    (suggestion.strand_options || []).forEach((strand) => {
      const subStrands = suggestion.sub_strand_options_by_strand?.[strand] || [];
      subStrands.forEach((subStrand) => {
        rows.push({
          grade: selectedGrade,
          form_name: selectedForm,
          learning_area: learningArea,
          strand,
          sub_strand: subStrand,
          specific_learning_outcomes: `Learners explain and apply ${subStrand} in ${learningArea}.`,
          suggested_assessment_rubric: suggestion.assessment_rubric,
          learning_experiences: "Discussion, guided examples, group practice, reflection.",
          resources_reference: suggestion.textbook_references.join("\n"),
          term: normalize(term) || null,
          year: Number(year) || null,
          notes: makeNotes({
            grade: selectedGrade || "",
            formName: selectedForm || "",
            learningArea,
            strand,
            subStrand
          })
        });
      });
    });
  });
  return rows;
}

module.exports = {
  PRE_TECHNICAL_JSS_LIBRARY,
  LEARNING_AREAS,
  LEARNING_AREAS_BY_LEVEL,
  buildCbcSuggestion,
  buildSuggestionFromMappings,
  makeNotes,
  getAllCbcLearningAreas,
  getCbcLevelForGrade,
  getLearningAreasForGrade,
  getLearningAreasForLevelKey,
  getCbcLevelKeysForInstitutionLevelCode,
  getGradesForInstitutionLevelCode,
  getFormsForInstitutionLevelCode,
  getLearningAreasForInstitutionLevelCode,
  normalizeInstitutionLevelCode,
  buildBulkCbcEntries,
  getPreTechnicalSeedRows,
  getSocialStudiesSeedRows,
  getJuniorSecondaryCoreSeedRows,
  getStrandsForLearningArea,
  getSubStrandsForStrand
};

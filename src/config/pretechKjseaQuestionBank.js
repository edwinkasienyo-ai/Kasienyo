"use strict";

/** National-sample Pre-Technical items — used for DB seed and paper generation (photo + JESMA). */
const PRETECH_KJSEA_SECTION_A_ITEMS = [
  {
    stem: "Wambui drew a technical drawing line as shown below. What is its name?",
    options: ["Drawing line", "Phantom line", "Break line", "Centre line"],
    answer: "B",
    visual: "phantom_line",
    priority: 1
  },
  {
    stem: "The measuring instrument below is a:",
    options: ["Ruler", "Protractor", "Compass", "Set square"],
    answer: "B",
    visual: "protractor",
    priority: 2
  },
  {
    stem: "Which one of the following is a type of natural material?",
    options: ["Plastic", "Wood", "Rubber", "Concrete"],
    answer: "B",
    visual: null,
    priority: 3
  },
  {
    stem: "Which one of the following is not a component of pre-technical studies?",
    options: ["Physics studies", "Computer studies", "Business studies", "Technical studies"],
    answer: "A",
    visual: null,
    priority: 4
  },
  {
    stem: "A tool used for cutting pieces of wood is a:",
    options: ["Hammer", "Saw", "Chisel", "File"],
    answer: "B",
    visual: null,
    priority: 5
  },
  {
    stem: "Which one of the following is a safety precaution in a workshop?",
    options: [
      "Running in the workshop",
      "Keeping the work area clean",
      "Playing with tools",
      "Using damaged tools"
    ],
    answer: "B",
    visual: null,
    priority: 6
  },
  {
    stem: "Which one of the following is a common hazard in a workshop showing high voltage?",
    options: ["Toxic", "High voltage", "Health hazard", "Corrosive"],
    answer: "B",
    visual: "hazard_symbols",
    priority: 7
  },
  {
    stem: "A tool used for driving screws is a:",
    options: ["Wrench", "Pliers", "Screwdriver", "Mallet"],
    answer: "C",
    visual: null,
    priority: 8
  },
  {
    stem: "A tool was used to tighten and cut wires. Which tool was used for that purpose?",
    options: ["Adjustable wrench", "Screwdriver", "Combination pliers", "Claw hammer"],
    answer: "C",
    visual: "tools_row",
    priority: 9
  },
  {
    stem: "What is a need?",
    options: [
      "Something you want but do not need",
      "Something essential for survival",
      "A luxury item only",
      "A type of tool in the workshop"
    ],
    answer: "B",
    visual: null,
    priority: 10
  }
];

const PRETECH_KJSEA_SECTION_A_EXTRA = [
  {
    stem: "The symbol below is used in drawing activities. Identify it.",
    options: ["Angle", "Radius", "Diameter", "Arc"],
    answer: "C",
    visual: "diameter_symbol",
    priority: 11
  },
  {
    stem: "Which one of the following is not a peripheral device?",
    options: ["Router", "Flash disk", "Laptop", "Printer"],
    answer: "C",
    visual: null,
    priority: 12
  },
  {
    stem: "Which one of the following is not a combustible material?",
    options: ["Petrol", "Charcoal", "Paper", "Glass"],
    answer: "D",
    visual: null,
    priority: 13
  },
  {
    stem: "The following are computer storage devices. Which one is wrong?",
    options: ["Printer", "Memory card", "Flash disk", "Hard disk"],
    answer: "A",
    visual: null,
    priority: 14
  },
  {
    stem: "What is the use of a pencil in technical studies?",
    options: [
      "Make marks on a drawing paper",
      "Construct angles only",
      "Place points on drawing paper",
      "Make straight lines only"
    ],
    answer: "A",
    visual: null,
    priority: 15
  },
  {
    stem: "Which one of the following is not a way of communication using ICT tools?",
    options: ["Chats", "Texts", "Calls", "Phishing"],
    answer: "D",
    visual: null,
    priority: 16
  },
  {
    stem: "Which one of the following is not a category of computer hardware?",
    options: ["Scanning device", "Input device", "Output device", "Storage device"],
    answer: "A",
    visual: null,
    priority: 17
  },
  {
    stem: "Which metal listed below is not attracted by a magnet?",
    options: ["Steel", "Nickel", "Copper", "Iron"],
    answer: "C",
    visual: null,
    priority: 18
  },
  {
    stem: "Which one of the following is a 2D shape or item?",
    options: ["TV", "Portrait", "Car", "Table"],
    answer: "B",
    visual: null,
    priority: 19
  },
  {
    stem: "Below are injuries caused by fire. Which one is false?",
    options: ["Burn", "Smoke choke", "Scald", "Shock"],
    answer: "D",
    visual: null,
    priority: 20
  },
  {
    stem: "The type of line shown below is used in drawing. Identify it.",
    options: ["Thin dashed line", "Thin chain line", "Short break line", "Long break line"],
    answer: "A",
    visual: "dashed_line",
    priority: 21
  },
  {
    stem: "The following are potential safety threats in the immediate environment. Which one is wrong?",
    options: ["Slippery floors", "Poorly lit rooms", "Naked electric cables", "Protective gears"],
    answer: "D",
    visual: null,
    priority: 22
  },
  {
    stem: "The following are characteristics of a computer. Which one is false?",
    options: ["Versatile", "Slow", "Diligent", "Accurate"],
    answer: "B",
    visual: null,
    priority: 23
  }
];

const PRETECH_KJSEA_SECTION_B_ITEMS = [
  { stem: "List any two computer hardware components.", baseMarks: 2, answerLines: 2, visual: null, priority: 1 },
  { stem: "State three examples of safety.", baseMarks: 3, answerLines: 3, visual: null, priority: 2 },
  { stem: "Mention three physical threats in the workplace.", baseMarks: 3, answerLines: 3, visual: null, priority: 3 },
  { stem: "Name four examples of online threats in the workplace.", baseMarks: 4, answerLines: 4, visual: null, priority: 4 },
  { stem: "Name any four tools found in a first aid kit.", baseMarks: 4, answerLines: 4, visual: null, priority: 5 },
  { stem: "Name the tools below.", baseMarks: 4, answerLines: 4, visual: "tools_row", priority: 6 },
  { stem: "List any two professions that require training on safety.", baseMarks: 2, answerLines: 2, visual: null, priority: 7 },
  { stem: "Name the parts of the computer shown below.", baseMarks: 5, answerLines: 5, visual: "computer_parts", priority: 8 }
];

const PRETECH_KJSEA_SECTION_B_EXTRA = [
  { stem: "State two output devices used in a computer laboratory.", baseMarks: 2, answerLines: 2, visual: null, priority: 9 },
  { stem: "Give three examples of fire safety precautions.", baseMarks: 3, answerLines: 3, visual: "fire_safety", priority: 10 },
  { stem: "Mention two chemical hazards in a workshop.", baseMarks: 2, answerLines: 2, visual: null, priority: 11 },
  { stem: "Name three ways to keep personal data safe at school.", baseMarks: 3, answerLines: 3, visual: null, priority: 12 },
  { stem: "List two items kept in a school first aid box.", baseMarks: 2, answerLines: 2, visual: null, priority: 13 },
  { stem: "Name the materials shown below.", baseMarks: 4, answerLines: 4, visual: "materials", priority: 14 },
  { stem: "State two rules for using workshop tools safely.", baseMarks: 2, answerLines: 2, visual: null, priority: 15 },
  { stem: "Name two input devices on a desktop computer.", baseMarks: 2, answerLines: 2, visual: "computer_parts", priority: 16 }
];

function pretechKjseaMcqToBankRow(item, meta = {}) {
  const options = (Array.isArray(item.options) ? item.options : []).slice(0, 4);
  const letters = ["A", "B", "C", "D"];
  const tuples = options.map((text, idx) => ({ letter: letters[idx], text }));
  const answer = String(item.answer || "A").toUpperCase().charAt(0);
  return {
    stem_text: String(item.stem || "").trim(),
    mcq_json: JSON.stringify({ options: tuples, answer }),
    question_type: "MCQ",
    source: "KJSEA_SAMPLE",
    priority: Number(item.priority) || 999,
    visual: item.visual || null,
    strand: meta.strand || "KJSEA Sample",
    sub_strand: meta.subStrand || "National format",
    grade_or_form: meta.gradeOrForm || "Grade 8",
    learning_area: "Pre-Technical Studies",
    status: "APPROVED"
  };
}

function pretechKjseaStructuredToBankRow(item, meta = {}) {
  return {
    stem_text: String(item.stem || "").trim(),
    mcq_json: null,
    question_type: "STRUCTURED",
    source: "KJSEA_SAMPLE",
    priority: Number(item.priority) || 999,
    visual: item.visual || null,
    base_marks: Number(item.baseMarks) || 2,
    answer_lines: Number(item.answerLines) || 2,
    strand: meta.strand || "KJSEA Sample",
    sub_strand: meta.subStrand || "National format",
    grade_or_form: meta.gradeOrForm || "Grade 8",
    learning_area: "Pre-Technical Studies",
    status: "APPROVED"
  };
}

function getPretechKjseaMcqBankRows() {
  return [...PRETECH_KJSEA_SECTION_A_ITEMS, ...PRETECH_KJSEA_SECTION_A_EXTRA].map((item) =>
    pretechKjseaMcqToBankRow(item)
  );
}

function getPretechKjseaStructuredBankRows() {
  return [...PRETECH_KJSEA_SECTION_B_ITEMS, ...PRETECH_KJSEA_SECTION_B_EXTRA].map((item) =>
    pretechKjseaStructuredToBankRow(item)
  );
}

module.exports = {
  PRETECH_KJSEA_SECTION_A_ITEMS,
  PRETECH_KJSEA_SECTION_A_EXTRA,
  PRETECH_KJSEA_SECTION_B_ITEMS,
  PRETECH_KJSEA_SECTION_B_EXTRA,
  getPretechKjseaMcqBankRows,
  getPretechKjseaStructuredBankRows,
  pretechKjseaMcqToBankRow,
  pretechKjseaStructuredToBankRow
};

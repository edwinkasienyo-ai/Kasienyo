"use strict";

/** Approved End Term Two 2026 timetable — Joel Omino Comprehensive School */

const ET2_G9_TITLE = "Grade 9 Zonal Assessment Term Two 2026";
const ET2_TITLE = "End Term Two Assessment 2026";

const GRADE_SUPERVISORS = {
  "Grade 9": "STEPHEN OMONDI ALOO",
  "Grade 8": "JACKLINE ADHIAMBO",
  "Grade 7": "RODGERS OKUNGU OCHUKA",
  "Grade 6": "KEVIN OMONDI",
  "Grade 5": "WINNIE ODIPO",
  "Grade 4": "CAROLYNE MORAA",
  "Grade 3": "LEAH ACHIENG",
  "Grade 2": "JESINTER APIYO",
  "Grade 1": "MISITA BEATRICE AKOTH"
};

const INVIGILATORS_BY_GRADE = {
  "Grade 9": {
    Blue: "MARGARET OGUTU",
    Orange: "VALARY ACHIENG OCHIENG",
    Violet: "STEPHEN OMONDI ALOO",
    Yellow: "VERA AUMA OUMA"
  },
  "Grade 8": {
    Blue: "JACKLINE ADHIAMBO",
    Orange: "PHOEBE AWUOR",
    Violet: "BERYL OCHIENG",
    Yellow: "MAUREEN ACHIENG OSWAGO"
  },
  "Grade 7": {
    Blue: "SHARON ADHIAMBO",
    Orange: "KEVIN OBUNDE",
    Violet: "RODGERS OKUNGU OCHUKA",
    Yellow: "TREZY OCHIENG"
  },
  "Grade 6": {
    Orange: "BONYO SYLVANUS",
    Violet: "CONCEPTA ATIENO OMAMO",
    Yellow: "KEVIN OMONDI"
  },
  "Grade 5": {
    Orange: "WINNIE ODIPO",
    Violet: "RACHEL ANJEJO"
  },
  "Grade 4": {
    Orange: "ABIGAEL OKELO",
    Violet: "MAURINE ATIENO",
    Yellow: "CAROLYNE MORAA"
  },
  "Grade 3": {
    Violet: "BERYL OCHIENG"
  },
  "Grade 2": {
    Orange: "JESINTER APIYO",
    Violet: "KEROULE VERA",
    Yellow: "LINET NG'ONG'A"
  },
  "Grade 1": {
    Orange: "MISITA BEATRICE AKOTH",
    Violet: "KEROULE VERA",
    Yellow: "LINET NG'ONG'A"
  }
};

function invigilatorsForGrade(grade) {
  const map = INVIGILATORS_BY_GRADE[grade] || {};
  return { ...map };
}

function slot(grade, learning_area, { paper = "", date, start, end, invigilators_by_stream = null }) {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  const diff = Math.max(0, (eh * 60 + em) - (sh * 60 + sm));
  const invMap = invigilators_by_stream || invigilatorsForGrade(grade);
  return {
    learning_area,
    paper,
    grade,
    streams: ["All"],
    stream: "All",
    date,
    time_start: start,
    time_end: end,
    time: `${start} – ${end}`,
    duration_hours: Math.floor(diff / 60),
    duration_minutes: diff % 60,
    invigilators_by_stream: { ...invMap },
    invigilators: Object.values(invMap).filter(Boolean)
  };
}

function forGrades(grades, learning_area, opts) {
  return grades.map((grade) => slot(grade, learning_area, opts));
}

const G7 = ["Grade 7"];
const G8 = ["Grade 8"];
const G78 = ["Grade 7", "Grade 8"];
const G456 = ["Grade 4", "Grade 5", "Grade 6"];
const G123 = ["Grade 1", "Grade 2", "Grade 3"];

function buildGrade9Slots() {
  const g = "Grade 9";
  return [
    slot(g, "Mathematics", { date: "2026-07-15", start: "08:30", end: "10:30" }),
    slot(g, "English/KSL", { paper: "PP1", date: "2026-07-15", start: "10:40", end: "12:30" }),
    slot(g, "English/KSL", { paper: "PP2", date: "2026-07-15", start: "14:00", end: "15:30" }),
    slot(g, "Integrated Science", { paper: "PP1", date: "2026-07-16", start: "08:30", end: "10:20" }),
    slot(g, "Kiswahili/KSL", { paper: "PP1", date: "2026-07-16", start: "10:30", end: "12:40" }),
    slot(g, "Kiswahili/KSL", { paper: "PP2", date: "2026-07-16", start: "14:00", end: "15:30" }),
    slot(g, "Social Studies", { date: "2026-07-17", start: "08:30", end: "10:20" }),
    slot(g, "Agriculture", { date: "2026-07-17", start: "10:40", end: "12:30" }),
    slot(g, "Christian Religious Education", { date: "2026-07-17", start: "14:00", end: "15:30" }),
    slot(g, "Pre-Technical Studies", { date: "2026-07-20", start: "08:30", end: "10:20" }),
    slot(g, "Creative Arts and Sports", { date: "2026-07-20", start: "10:30", end: "12:40" }),
    slot(g, "Integrated Science", { paper: "PP2", date: "2026-07-20", start: "14:00", end: "15:40" })
  ];
}

function buildGrade78Slots() {
  const rows = [
    ["Mathematics", { date: "2026-07-17", start: "08:30", end: "10:30" }],
    ["English/KSL", { paper: "PP1", date: "2026-07-17", start: "10:40", end: "12:30" }],
    ["English/KSL", { paper: "PP2", date: "2026-07-17", start: "14:00", end: "15:30" }],
    ["Integrated Science", { date: "2026-07-20", start: "08:30", end: "10:20" }],
    ["Kiswahili/KSL", { paper: "PP1", date: "2026-07-20", start: "10:40", end: "12:30" }],
    ["Kiswahili/KSL", { paper: "PP2", date: "2026-07-20", start: "14:00", end: "15:30" }],
    ["Social Studies", { date: "2026-07-21", start: "08:30", end: "10:20" }],
    ["Agriculture", { date: "2026-07-21", start: "10:40", end: "12:30" }],
    ["Christian Religious Education", { date: "2026-07-21", start: "14:00", end: "15:30" }],
    ["Pre-Technical Studies", { date: "2026-07-22", start: "08:30", end: "10:20" }],
    ["Creative Arts and Sports", { date: "2026-07-22", start: "10:30", end: "12:40" }]
  ];
  return rows.flatMap(([la, opts]) => forGrades(G78, la, opts));
}

function buildGrade456Slots() {
  const rows = [
    ["Mathematics", { date: "2026-07-17", start: "08:30", end: "10:30" }],
    ["English", { date: "2026-07-17", start: "10:40", end: "12:30" }],
    ["Science and Technology", { date: "2026-07-17", start: "14:00", end: "15:30" }],
    ["Kiswahili", { date: "2026-07-20", start: "08:30", end: "10:30" }],
    ["Social Studies", { date: "2026-07-20", start: "10:40", end: "12:30" }],
    ["Agriculture", { date: "2026-07-20", start: "14:00", end: "15:30" }],
    ["Creative Arts", { date: "2026-07-21", start: "08:30", end: "10:30" }],
    ["Christian Religious Education", { date: "2026-07-21", start: "10:40", end: "12:30" }]
  ];
  return rows.flatMap(([la, opts]) => forGrades(G456, la, opts));
}

function buildGrade123Slots() {
  const out = [
    slot("Grade 1", "Reading / Kusoma", { date: "2026-07-15", start: "08:30", end: "10:20" }),
    slot("Grade 2", "Reading / Kusoma", { date: "2026-07-16", start: "08:30", end: "10:20" }),
    slot("Grade 3", "Reading / Kusoma", { date: "2026-07-17", start: "08:30", end: "10:20" })
  ];
  const shared = [
    ["Mathematics", { date: "2026-07-20", start: "08:30", end: "10:30" }],
    ["English", { date: "2026-07-20", start: "10:40", end: "12:20" }],
    ["Kiswahili", { date: "2026-07-21", start: "08:30", end: "10:30" }],
    ["Environmental Activities", { date: "2026-07-21", start: "10:40", end: "12:20" }],
    ["Creative Arts", { date: "2026-07-22", start: "08:30", end: "10:30" }],
    ["Christian Religious Education", { date: "2026-07-22", start: "10:40", end: "12:20" }]
  ];
  shared.forEach(([la, opts]) => out.push(...forGrades(G123, la, opts)));
  return out;
}

function buildAllSlots() {
  return [
    ...buildGrade9Slots(),
    ...buildGrade78Slots(),
    ...buildGrade456Slots(),
    ...buildGrade123Slots()
  ];
}

function buildExamTitles() {
  const titles = { "Grade 9": ET2_G9_TITLE };
  [
    "Grade 8", "Grade 7", "Grade 6", "Grade 5", "Grade 4",
    "Grade 3", "Grade 2", "Grade 1"
  ].forEach((g) => { titles[g] = ET2_TITLE; });
  return titles;
}

function buildGradeSupervisorsMap() {
  const out = {};
  Object.entries(GRADE_SUPERVISORS).forEach(([grade, name]) => {
    out[grade] = { id: "", name };
  });
  return out;
}

function buildScheduleJson() {
  return {
    exam_titles: buildExamTitles(),
    grade_supervisors: buildGradeSupervisorsMap(),
    principal_name: "Mrs. Veronica Otieno",
    dos_name: "Mr. Seth Olila",
    slots: buildAllSlots(),
    seeded: true,
    seed_source: "joel_omino_endterm2_timetable_v96",
    seeded_at: new Date().toISOString()
  };
}

module.exports = {
  ET2_G9_TITLE,
  ET2_TITLE,
  GRADE_SUPERVISORS,
  INVIGILATORS_BY_GRADE,
  buildAllSlots,
  buildScheduleJson,
  buildExamTitles,
  buildGradeSupervisorsMap
};

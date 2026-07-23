/**
 * Generates EXAMINATION-ASSESSMENT-SUBMODULE-REPORT.docx
 * Run: node scripts/generate-exam-submodule-report.js
 */
const fs = require("fs");
const path = require("path");
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  AlignmentType
} = require("docx");

const REPORT_DATE = new Date().toISOString().slice(0, 10);

/** @type {Record<string, { purpose: string, users?: string, workflow?: string, connects?: string, ui?: string, editNotes?: string }>} */
const DETAILS = {
  dashboard: {
    purpose: "Main operational command centre for the institution examination pipeline. Shows KPIs (assessments generated, pending approval, pending marking/moderation, released results, promotion/graduation candidates, CBC completion). Monitors workflow stages and links to other modules.",
    users: "Principal, Deputy Principal, Director of Studies, HoD, ICT",
    workflow: "Monitor only — drill down into Planning → Generation → Entry → Results",
    connects: "Feeds from all modules; links to every pipeline stage",
    ui: "Enterprise dashboard + live widget cards",
    editNotes: "Ensure KPI cards never show empty in demo mode; pipeline grid must open target submodule on click."
  },
  "exam-command-center": {
    purpose: "Executive single-screen view for the Principal: upcoming exams, exams in progress, marks pending, results pending, approvals pending, learners at risk, competencies pending.",
    users: "Principal, Deputy Principal",
    workflow: "Read-only executive oversight with action shortcuts",
    connects: "Aggregates planning, entry, results, CBC, approvals",
    ui: "Dashboard workspace with command KPIs",
    editNotes: "Must show actionable counts and link to resolve each queue."
  },
  "outcome-engine": {
    purpose: "Achievement Level Dashboard — configure and view CBC bands (EE, ME, AE, BE, EM), special codes (NA, ABS, INC, etc.), band distribution across grades and learning areas.",
    users: "Principal, DoS, HoD",
    workflow: "Configure bands → Apply to marking/results → View distribution",
    connects: "Upstream: Configuration. Downstream: Marking, Gradebook, Report Cards",
    ui: "Enterprise workspace + achievement level form",
    editNotes: "Band ranges must not overlap; dashboard shows EE/ME/AE/BE counts."
  },
  "cbc-competency-dashboard": {
    purpose: "CBC Competency Dashboard — competency coverage, assessed vs pending competencies, learner mastery summaries by grade and learning area.",
    users: "Principal, DoS, CBC coordinator, Teachers",
    workflow: "View competency status → Drill to Competency Tracking / CBC Assessment",
    connects: "Competency Tracking, Portfolio, Continuous Assessment, Evidence Repository",
    ui: "Dashboard widgets + competency panels",
    editNotes: "Link widgets to CBC Assessment submodules."
  },
  "examination-analytics-dashboard": {
    purpose: "Examination-focused analytics dashboard — exam counts, conduct rates, subject performance, stream comparisons for formal examinations only.",
    users: "Principal, DoS, HoD",
    workflow: "Filter by year/term/grade → View charts → Export",
    connects: "Exam Generation, Results Processing, Analytics Center",
    ui: "Dashboard + analytics charts",
    editNotes: "Separate from general Assessment Analytics Dashboard."
  },
  "assessment-analytics-dashboard": {
    purpose: "Assessment Analytics Dashboard — CATs, homework, projects, continuous assessment trends (not only end-term exams).",
    users: "Principal, DoS, Teachers",
    workflow: "Filter → Trend analysis → Identify weak learning areas",
    connects: "Assessment Factory, Continuous Assessment, Gradebook",
    ui: "Dashboard + trend widgets",
    editNotes: "Include CAT/weekly/monthly assessment metrics."
  },
  "exam-registration": {
    purpose: "Register candidates for examinations — learner eligibility, admission numbers, serial numbers, subject registration, stream assignment, special needs flags.",
    users: "Exam officer, Registrar, Admin",
    workflow: "Draft registration → Verify roster → Confirm → Publish to seating/timetable",
    connects: "Downstream: Timetabling, Room & Seating, Invigilation, Mark Entry",
    ui: "Dedicated registration desk workspace",
    editNotes: "Must NOT clone exam-generation UI; show registration roster CRUD."
  },
  "exam-planning": {
    purpose: "Plan examination cycles — sessions (CAT, Midterm, End Term, Mock, KNEC), dates, grades, streams, subjects, invigilation requirements, resource needs.",
    users: "DoS, Exam officer, Principal",
    workflow: "Draft plan → HoD review → Principal approve → Publish schedule",
    connects: "Upstream: Academic calendar. Downstream: Timetabling, Generation, Administration",
    ui: "Planning calendar workspace",
    editNotes: "Sessions list must match institution exam types."
  },
  "exam-timetabling": {
    purpose: "Examination Timetabling — schedule exam sessions by date, time, room, grade, subject; detect clashes with lessons and other exams.",
    users: "DoS, Exam officer, Timetable master",
    workflow: "Build timetable → Resolve conflicts → Publish",
    connects: "Links to Timetable Hub module; feeds Room & Seating, Invigilation",
    ui: "External embed → Timetable Hub",
    editNotes: "Opens timetable-hub; must sync with Assessment Calendar."
  },
  "room-seating": {
    purpose: "Room & Seating Management — assign exam rooms, seat numbers, capacity, accessibility; print seating plans.",
    users: "Exam officer, Admin",
    workflow: "Assign rooms → Allocate seats → Publish seating charts",
    connects: "Upstream: Registration, Timetabling. Downstream: Invigilation, Administration",
    ui: "Seating map workspace",
    editNotes: "Show room capacity vs registered candidates."
  },
  invigilation: {
    purpose: "Invigilation Management — assign invigilators to rooms/sessions, duty rosters, swap requests, attendance of invigilators.",
    users: "DoS, Exam officer, Deputy Principal",
    workflow: "Build roster → Confirm staff → Publish duty list",
    connects: "Upstream: Timetabling, Room & Seating. Downstream: Exam Administration",
    ui: "Invigilation roster workspace",
    editNotes: "Link invigilator to staff HR records."
  },
  "exam-administration": {
    purpose: "Examination Administration — exam day operations: materials distribution, paper security, incident log, malpractice referrals, session open/close.",
    users: "Exam officer, Deputy Principal, Invigilators",
    workflow: "Pre-exam checklist → Conduct session → Close session → Hand to marking",
    connects: "Upstream: Planning, Seating, Invigilation. Downstream: Mark Entry, Malpractice module",
    ui: "Administration checklist workspace",
    editNotes: "Include malpractice quick-link and print control."
  },
  "exam-malpractice": {
    purpose: "Exam Malpractice Management — record cheating incidents, irregularities, investigations, evidence, witness statements, disciplinary actions, reports.",
    users: "Deputy Principal, Principal, Discipline master",
    workflow: "Report incident → Investigate → Decision → Archive",
    connects: "Exam Administration, Audit, Archives",
    ui: "Integrated under Exam Planning (not separate menu clutter)",
    editNotes: "Auto-generate investigation reports; link learner records."
  },
  "assessment-calendar": {
    purpose: "Central Assessment Calendar — all exams, CATs, assignments, projects, practicals, oral assessments on one calendar; auto-flag timetable conflicts.",
    users: "DoS, Teachers, Exam officer",
    workflow: "View calendar → Add event → Conflict check → Approve",
    connects: "Planning, Timetabling, all assessment types",
    ui: "Calendar workspace",
    editNotes: "Must prevent double-booking same class/room."
  },
  "assessment-factory": {
    purpose: "Assessment Factory — batch-generate up to 16 CBC-aligned artifact types (homework, CAT, lesson notes, schemes, etc.) from curriculum selections.",
    users: "Teachers, Senior teachers",
    workflow: "Select grade/LA/strand → Pick artifact types → Generate batch → Review → Publish",
    connects: "Upstream: Curriculum mapping. Downstream: Digital library, Exam Generation",
    ui: "Factory handler (dedicated factory UI)",
    editNotes: "POST /api/exam-engine/factory/generate must return preview package."
  },
  "exam-generation": {
    purpose: "Examination Generation (Paper Engine) — produce official exam papers: session, academic year, term, grade, stream, learning area, strands, structure, questions, marking scheme, QR code, serial number, watermark, PDF print.",
    users: "Teachers, HoD, Exam officer",
    workflow: "Select profile → Map strands → Generate → Preview → Moderate → Approve → Print",
    connects: "Upstream: Question Bank, Blueprint, Curriculum. Downstream: Administration, Mark Entry",
    ui: "LEGACY production UI (original exam generation tab in dashboard.js)",
    editNotes: "Must use original paper engine — NOT enterprise shell clone. Supports CAT through Project Assessment types."
  },
  "ai-exam-generator": {
    purpose: "AI Exam Generator — AI-assisted exam creation from curriculum outcomes, difficulty mix, and question types; teacher review before publish.",
    users: "Teachers, HoD",
    workflow: "Prompt/specify → AI draft → Teacher edit → Submit moderation → Publish",
    connects: "Question Bank, Exam Generation, AI Academic Intelligence",
    ui: "Enterprise workspace + AI panel",
    editNotes: "Human approval required before exam goes live."
  },
  "question-bank": {
    purpose: "Question Bank — create, import, tag, moderate, and retire exam items; link to strands/competencies; exposure tracking.",
    users: "Teachers, HoD, Item reviewers",
    workflow: "Draft item → Submit → HoD review → Approve → Available for generation",
    connects: "Upstream: Curriculum. Downstream: Exam Generation, Exposure Control (backend)",
    ui: "LEGACY question-bank tab + workspace",
    editNotes: "Moderation queue must be functional."
  },
  "assessment-bank": {
    purpose: "Assessment Bank — repository of assessment instruments (rubrics, CAT papers, project briefs, oral guides) reusable across terms.",
    users: "Teachers, DoS",
    workflow: "Upload/create → Tag → Share → Reuse in generators",
    connects: "Assessment Factory, Bulk generators, CBC generators",
    ui: "Assessment repository workspace",
    editNotes: "Distinct from Question Bank (items vs full assessments)."
  },
  "marking-scheme": {
    purpose: "Marking Scheme Center — create and manage marking schemes aligned to exam papers; points per question, rubrics, sample answers.",
    users: "Teachers, HoD, Markers",
    workflow: "Create scheme → Link to exam → Approve → Use in Marking Center",
    connects: "Exam Generation, Marking Center, Moderation",
    ui: "Scheme builder workspace",
    editNotes: "Export PDF marking scheme with exam paper."
  },
  "bulk-exam-generator": {
    purpose: "Bulk Exam Generator — generate exam papers for multiple classes/streams/subjects in one operation.",
    users: "Exam officer, DoS, ICT",
    workflow: "Select batch scope → Configure blueprint → Generate all → Review queue → Publish",
    connects: "Blueprint Engine, Exam Generation, Print Management (backend)",
    ui: "Bulk operations panel in Exam Creation",
    editNotes: "One-click multi-stream generation with progress bar."
  },
  "cbc-assessment-generator": {
    purpose: "CBC Assessment Generator — create competency-based assessments aligned to strands, sub-strands, and learning outcomes.",
    users: "Teachers, CBC coordinators",
    workflow: "Select competency targets → Generate formative/summative task → Publish",
    connects: "CBC Assessment Center, Competency Tracking, Portfolio",
    ui: "CBC generator workspace",
    editNotes: "Must map to KICD learning areas."
  },
  "practical-assessment-generator": {
    purpose: "Practical Assessment Generator — lab/workshop practical papers with apparatus lists, procedure, observation tables, marking rubrics.",
    users: "Science/Technical teachers",
    workflow: "Define practical → Generate script → Allocate session → Mark",
    connects: "Assessment Calendar, Mark Entry, CBC Assessment",
    ui: "Practical generator workspace",
    editNotes: "Include safety checklist section."
  },
  "oral-assessment-generator": {
    purpose: "Oral Assessment Generator — oral exam prompts, reading passages, speaking rubrics, recording instructions.",
    users: "Language teachers, examiners",
    workflow: "Create oral pack → Schedule session → Record scores",
    connects: "Assessment Calendar, Mobile Marks Entry",
    ui: "Oral generator workspace",
    editNotes: "Support Kiswahili/English oral formats."
  },
  "project-assessment-generator": {
    purpose: "Project Assessment Generator — project briefs, milestones, rubrics, portfolio submission rules.",
    users: "Teachers, HoD",
    workflow: "Define project → Assign learners → Track submissions → Assess",
    connects: "Portfolio Assessment, Continuous Assessment",
    ui: "Project generator workspace",
    editNotes: "Link to learner portfolio evidence."
  },
  "blueprint-engine": {
    purpose: "Exam Blueprint Engine — define subject/grade/strand/cognitive level/difficulty/question-type mix before generation; validate curriculum coverage and marks balance.",
    users: "DoS, HoD, Exam officer",
    workflow: "Define blueprint → Validate balance → Approve → Used by generators",
    connects: "Upstream: Curriculum. Downstream: Exam Generation, Bulk Generator, AI Blueprint",
    ui: "Blueprint workspace (backend-integrated, visible in Exam Creation)",
    editNotes: "Example: 20% Knowledge, 30% Understanding, 30% Application, 20% HOT."
  },
  "exam-attendance": {
    purpose: "Attendance During Exams — record which candidates sat, absent, late, or withdrawn per exam session.",
    users: "Invigilators, Exam officer",
    workflow: "Open session → Mark present/absent → Close → Sync to mark entry",
    connects: "Exam Administration, Mark Entry",
    ui: "Attendance roster workspace",
    editNotes: "Absent candidates must block mark entry or flag NA."
  },
  "exam-entry": {
    purpose: "Mark Entry Center — capture learner marks per assessment in grid or batch; validate ranges; submit to moderation.",
    users: "Teachers, Class teachers",
    workflow: "Select batch → Enter marks → Validate → Submit",
    connects: "Upstream: Exam Generation. Downstream: Moderation, Verification, Gradebook",
    ui: "LEGACY exam-entry tab + workspace",
    editNotes: "Core production module — must support bulk paste and CSV."
  },
  marking: {
    purpose: "Marking Center — marking queue, script assignment, rubric scoring, quality checks before moderation.",
    users: "Markers, Teachers, HoD",
    workflow: "Assign scripts → Score → Quality check → Forward to moderation",
    connects: "Exam Entry, Outcome Engine, Moderation",
    ui: "Marking queue workspace",
    editNotes: "Support rubric-based and numeric marking."
  },
  moderation: {
    purpose: "Moderation Center — review entered marks, correct outliers, compare markers, approve forward to verification.",
    users: "HoD, DoS, Senior teachers",
    workflow: "Queue → Review → Adjust → Sign off",
    connects: "Marking, Verification, Results Processing",
    ui: "Moderation queue workspace",
    editNotes: "Approval chain: Teacher → HoD → Deputy → Principal."
  },
  verification: {
    purpose: "Verification Center — final cross-check of moderated marks, CBC band distribution, principal sign-off before results processing.",
    users: "Deputy Principal, Principal, DoS",
    workflow: "Verify totals → Confirm bands → Approve processing",
    connects: "Moderation, Results Processing, Data Validation Engine",
    ui: "Verification checklist workspace",
    editNotes: "Block publication until verification complete."
  },
  "bulk-marks-upload": {
    purpose: "Bulk Marks Upload — import marks from Excel/CSV templates; validate against roster; flag errors.",
    users: "Teachers, Exam officer, ICT",
    workflow: "Download template → Fill → Upload → Validate → Commit",
    connects: "Mark Entry, Moderation",
    ui: "Bulk upload panel",
    editNotes: "Show row-level validation errors before commit."
  },
  "ocr-marks-capture": {
    purpose: "OCR Marks Capture — scan mark sheets, OCR read scores, teacher verification queue.",
    users: "Teachers, Markers",
    workflow: "Scan → OCR → Verify → Import to mark entry",
    connects: "Digital Script Management, Mark Entry",
    ui: "OCR capture workspace",
    editNotes: "Accuracy % and pending verification count."
  },
  "mobile-marks-entry": {
    purpose: "Mobile Marks Entry — touch-friendly mark entry on phone/tablet; offline capable with sync.",
    users: "Teachers in classrooms, rural schools",
    workflow: "Select class offline → Enter marks → Sync when online",
    connects: "Mark Entry, Offline Assessment (backend)",
    ui: "Mobile-responsive mark grid",
    editNotes: "Critical for rural/offline schools."
  },
  "digital-script-management": {
    purpose: "Digital Script Management — upload scanned scripts, OCR read, archive, search, retrieval with retention policies (1/3/5 years/permanent).",
    users: "Exam officer, Markers, Archivist",
    workflow: "Upload scan → Index learner → Store → Retrieve on appeal",
    connects: "OCR Marks, Script Repository, Archives",
    ui: "Script management workspace",
    editNotes: "Link script to learner + exam serial."
  },
  "results-processing": {
    purpose: "Results Processing Center — calculate grades, means, ranks, CBC bands; release results to portals after validation.",
    users: "DoS, Exam officer, Principal",
    workflow: "Select batch → Process → Review means → Release",
    connects: "Verification, Gradebook, Ranking, Report Cards, Parent Portal",
    ui: "Results engine workspace",
    editNotes: "Must run Data Validation Engine before release."
  },
  gradebook: {
    purpose: "Gradebook Center — class/subject matrix of all learners, term aggregates, CBC bands, export Excel/PDF.",
    users: "Teachers, HoD, DoS",
    workflow: "Select class → View matrix → Drill learner → Export",
    connects: "Results Processing, Report Cards, Analytics",
    ui: "LEGACY gradebook tab + workspace",
    editNotes: "Only show released results."
  },
  ranking: {
    purpose: "Ranking Engine — compute class/stream/grade/institution rankings from processed results.",
    users: "DoS, Exam officer",
    workflow: "Process results → Run ranking → Publish merit lists",
    connects: "Results Processing, Merit List, Position Engine",
    ui: "Ranking engine workspace",
    editNotes: "Configurable ranking rules per institution."
  },
  position: {
    purpose: "Position Engine — learner position per subject, stream mean position, overall position.",
    users: "DoS, Teachers",
    workflow: "Calculate positions → Review → Include in report cards",
    connects: "Ranking, Report Cards, Transcripts",
    ui: "Position engine workspace",
    editNotes: "Handle ties consistently."
  },
  "report-cards": {
    purpose: "Report Card Engine — generate CBC report cards with bands, teacher comments, principal remarks, parent guidance; print and release.",
    users: "Teachers, Class teachers, Principal",
    workflow: "Draft comments → HoD review → Principal release → Print/publish",
    connects: "Gradebook, Outcome Engine, Parent Portal, SMS/Email publishing",
    ui: "LEGACY assessment-reports tab + report builder",
    editNotes: "Template designer integration (backend report-templates)."
  },
  transcripts: {
    purpose: "Transcript Engine — cumulative academic transcripts for transfer, graduation, higher education.",
    users: "Registrar, Principal",
    workflow: "Select learner → Generate transcript → Certify → Print",
    connects: "Gradebook, Graduation, Archives",
    ui: "Transcript builder workspace",
    editNotes: "Multi-year cumulative view."
  },
  promotion: {
    purpose: "Promotion Engine — end-year promotion decisions based on performance rules; principal approval.",
    users: "Principal, DoS, Class teachers",
    workflow: "Load eligibility → Record decision → Approve → Export",
    connects: "Results Processing, Graduation, Analytics",
    ui: "Promotion decisions workspace",
    editNotes: "Requires released results batch."
  },
  "merit-list": {
    purpose: "Merit List Generator — top performers by stream, grade, subject; printable merit lists.",
    users: "DoS, Principal, Teachers",
    workflow: "Select scope → Generate list → Print/publish",
    connects: "Ranking, Results Processing",
    ui: "Merit list workspace",
    editNotes: "Support stream and subject merit lists."
  },
  "subject-analysis": {
    purpose: "Subject Analysis — mean scores, grade distribution, weak topics per subject across streams.",
    users: "HoD, DoS, Teachers",
    workflow: "Select subject → View analysis → Export report",
    connects: "Results Processing, Teacher Analytics",
    ui: "Analysis dashboard",
    editNotes: "Highlight below-target subjects."
  },
  "stream-analysis": {
    purpose: "Stream Analysis — compare stream performance within a grade; identify strong/weak streams.",
    users: "DoS, HoD",
    workflow: "Select grade → Compare streams → Action plan",
    connects: "Results Processing, Department Analysis",
    ui: "Stream comparison charts",
    editNotes: "Show mean, rank, learner count per stream."
  },
  "department-analysis": {
    purpose: "Department Analysis — department-wide performance (e.g. Languages, Sciences, Humanities).",
    users: "HoD, DoS, Principal",
    workflow: "Select department → Aggregate subjects → Report",
    connects: "Subject Analysis, Institutional Analytics",
    ui: "Department dashboard",
    editNotes: "Map subjects to departments."
  },
  "bulk-operations-center": {
    purpose: "Bulk Operations Center — one-click bulk exam generation, marks upload, report generation, result publication, transcript generation.",
    users: "Exam officer, ICT, Principal",
    workflow: "Select operation → Configure scope → Execute → Monitor progress",
    connects: "All major processing modules",
    ui: "Bulk ops command panel",
    editNotes: "Progress bar and audit trail per batch job."
  },
  "data-validation-engine": {
    purpose: "Data Validation Engine — before publishing results, validate missing marks, outliers, invalid grades, duplicate learners, missing subjects; block until resolved.",
    users: "DoS, Exam officer (runs automatically before release)",
    workflow: "Scan batch → List errors → Fix → Re-validate → Allow publish",
    connects: "Results Processing, Verification",
    ui: "Validation checklist (integrated in Results Processing)",
    editNotes: "Must block Principal release if errors remain."
  },
  "cbc-center": {
    purpose: "CBC Assessment Center — hub for competency-based assessments, formative/summative tasks, rubric application.",
    users: "Teachers, CBC coordinators",
    workflow: "Create assessment → Assess competencies → Record levels",
    connects: "Competency Tracking, Portfolio, Continuous Assessment",
    ui: "CBC assessment hub workspace",
    editNotes: "Align to KICD competency framework."
  },
  "competency-tracking": {
    purpose: "Competency Tracking Center — track learner competency attainment over time per strand/sub-strand.",
    users: "Teachers, HoD, Parents (read-only)",
    workflow: "Record evidence → Assign level → Track progression",
    connects: "CBC Center, Evidence Repository, Progression Tracker",
    ui: "LEGACY assessment-tracking + competency tracker",
    editNotes: "Show EE/ME/AE/BE per competency."
  },
  "portfolio-mgmt": {
    purpose: "Portfolio Assessment — learner portfolios of work samples, projects, observations linked to competencies.",
    users: "Teachers, Learners",
    workflow: "Collect artifacts → Tag competency → Assess → Archive",
    connects: "Evidence Repository, CBC Center",
    ui: "Portfolio workspace",
    editNotes: "Support photos, PDFs, videos."
  },
  "continuous-assessment": {
    purpose: "Continuous Assessment — ongoing CATs, homework, quizzes aggregated into term weights.",
    users: "Teachers",
    workflow: "Create CA task → Mark → Roll into term result",
    connects: "Assessment Framework, Gradebook, Results Processing",
    ui: "Continuous assessment workspace",
    editNotes: "Respect CAT weight matrix from Assessment Framework."
  },
  "competency-evidence-repository": {
    purpose: "Competency Evidence Repository (Vault) — store photos, videos, PDFs, projects, observations linked to learner + competency + assessment.",
    users: "Teachers, CBC coordinators",
    workflow: "Upload evidence → Tag learner/competency → Link assessment → Review",
    connects: "Portfolio, Competency Tracking, CBC Progression",
    ui: "Evidence vault workspace",
    editNotes: "Multi-media upload with retention policy."
  },
  "cbc-progression-tracker": {
    purpose: "CBC Progression Tracker — track learner movement through competency levels across terms and grades.",
    users: "Teachers, DoS, Parents",
    workflow: "View progression chart → Identify gaps → Plan intervention",
    connects: "Competency Tracking, Learner Mastery Tracker",
    ui: "Progression timeline workspace",
    editNotes: "Visual term-over-term competency chart."
  },
  "learner-mastery-tracker": {
    purpose: "Learner Mastery Tracker — per-learner mastery status per competency; at-risk and excelling flags.",
    users: "Teachers, Class teachers, Parents",
    workflow: "Monitor mastery → Trigger intervention → Update",
    connects: "Intervention Management (backend), AI Risk Detector",
    ui: "Mastery dashboard per learner",
    editNotes: "Link to intervention plans."
  },
  "parent-comm": {
    purpose: "Parent Communication Center — messages to parents about assessments, results, meetings, interventions.",
    users: "Teachers, Class teachers, Principal",
    workflow: "Compose → Target parent group → Send → Track delivery",
    connects: "SMS/Email publishing, Parent Results Portal",
    ui: "Communication hub workspace",
    editNotes: "Multi-tenant: parents see own learners only."
  },
  "learner-comm": {
    purpose: "Learner Communication Center — notify learners about exams, results, assignments, interventions.",
    users: "Teachers, Exam officer",
    workflow: "Compose → Send to class/stream → Confirm read",
    connects: "Assessment Calendar, Results Publishing",
    ui: "Learner comm hub",
    editNotes: "Learners see own records only."
  },
  "teacher-comm": {
    purpose: "Teacher Communication Center — internal staff messages about marking deadlines, moderation, exam duties.",
    users: "DoS, HoD, Exam officer",
    workflow: "Broadcast → Assign action → Track responses",
    connects: "Invigilation, Moderation, Planning",
    ui: "Teacher comm hub",
    editNotes: "Role-scoped recipient lists."
  },
  "sms-results-publishing": {
    purpose: "SMS Results Publishing — send result summaries to parents via SMS gateway.",
    users: "Principal, Exam officer, ICT",
    workflow: "Select released batch → Preview SMS → Send → Delivery report",
    connects: "Results Processing, Parent Portal",
    ui: "SMS publish workspace",
    editNotes: "Integrate with SMS config hub; no full marks if policy restricts."
  },
  "email-results-publishing": {
    purpose: "Email Results Publishing — email result slips and report PDFs to parents.",
    users: "Principal, Exam officer",
    workflow: "Select cohort → Attach reports → Send → Track bounces",
    connects: "Report Cards, Parent Portal",
    ui: "Email publish workspace",
    editNotes: "Use institution email templates."
  },
  "parent-results-portal": {
    purpose: "Parent Results Portal — parents view results, download reports, track competencies, trends, interventions for their children only.",
    users: "Parents, Guardians",
    workflow: "Login → Select child → View/download → Track trends",
    connects: "Results Processing, CBC trackers, Communication",
    ui: "Parent-facing portal (scoped by learner)",
    editNotes: "Strict multi-tenant: never show other learners."
  },
  analytics: {
    purpose: "Examination Analytics Center — institution-wide academic analytics: trends, weak areas, drill by grade/stream/LA.",
    users: "Principal, DoS, HoD",
    workflow: "Filter → Analyze → Export → Share",
    connects: "Results Processing, Gradebook, AI modules",
    ui: "LEGACY analytics tab + analytics dashboard",
    editNotes: "Role-based drill scope."
  },
  "cbc-analytics": {
    purpose: "Examination CBC Analytics — competency attainment analytics, band trends, learning area gaps.",
    users: "DoS, CBC coordinators, Principal",
    workflow: "Select scope → CBC charts → Export",
    connects: "Competency Tracking, CBC Assessment",
    ui: "CBC analytics workspace",
    editNotes: "Separate from general examination analytics."
  },
  "competency-analytics": {
    purpose: "Examination Competency Analytics — deep dive on specific competencies across institution.",
    users: "DoS, HoD, CBC coordinators",
    workflow: "Pick competency → Compare classes → Action plan",
    connects: "Competency Tracking, Teacher Analytics",
    ui: "Competency analytics workspace",
    editNotes: "Heatmap by grade and LA."
  },
  "institutional-analytics": {
    purpose: "Institution Analytics — whole-school KPIs, year-on-year comparison, goal tracking.",
    users: "Principal, Board, DoS",
    workflow: "Dashboard → Trend → Benchmark against targets",
    connects: "All results and assessment data",
    ui: "Institutional analytics workspace",
    editNotes: "Institution-scoped only."
  },
  "department-analytics": {
    purpose: "Department Analytics — performance by academic department.",
    users: "HoD, DoS",
    workflow: "Select department → Subject breakdown → Report",
    connects: "Subject Analysis, Teacher Analytics",
    ui: "Department analytics workspace",
    editNotes: "Map teachers to departments."
  },
  "teacher-analytics": {
    purpose: "Teacher Analytics — link assessment outcomes to teaching effectiveness, scheme coverage, TPAD evidence.",
    users: "HoD, Principal, DoS",
    workflow: "Select teacher → View class outcomes → Compare to coverage",
    connects: "Lesson attendance, Scheme coverage, Gradebook",
    ui: "Teacher effectiveness dashboard",
    editNotes: "Connect to HR/TPAD modules."
  },
  "learner-analytics": {
    purpose: "Learner Analytics — individual learner performance journey across subjects, terms, years.",
    users: "Teachers, Class teachers, Counselors",
    workflow: "Select learner → Trend charts → Intervention trigger",
    connects: "Learner Mastery, Intervention Management, AI Predictor",
    ui: "Learner journey workspace",
    editNotes: "Performance/regression/competency trends."
  },
  "assessment-trend-analytics": {
    purpose: "Assessment Trend Analytics — longitudinal trends for CATs, exams, projects over terms.",
    users: "DoS, HoD, Teachers",
    workflow: "Select metric → Time series → Forecast",
    connects: "Continuous Assessment, Results Processing",
    ui: "Trend charts workspace",
    editNotes: "Identify improving/declining patterns."
  },
  "risk-prediction-analytics": {
    purpose: "Risk Prediction Analytics — predict at-risk learners from mark trends, attendance, competency gaps.",
    users: "DoS, Counselors, Class teachers",
    workflow: "Run model → Review at-risk list → Assign intervention",
    connects: "AI Risk Detector, Intervention Management",
    ui: "Risk dashboard",
    editNotes: "Flag declining learners early."
  },
  "county-analytics": {
    purpose: "County Analytics — aggregate institution KPIs at county level (Super Admin / Ministry only).",
    users: "MOD, Super System Developer, TSC",
    workflow: "Select county → Compare institutions → Export rollup",
    connects: "Institutional Analytics, National Analytics",
    ui: "County rollup dashboard (role-gated)",
    editNotes: "No learner-identifiable data — aggregated only."
  },
  "national-analytics": {
    purpose: "National Analytics — national benchmarking across counties (Ministry / Super Admin only).",
    users: "MOD, Super System Developer",
    workflow: "National view → County compare → Policy insights",
    connects: "County Analytics, National Benchmarking",
    ui: "National dashboard (role-gated)",
    editNotes: "Aggregated statistics only."
  },
  "national-benchmarking": {
    purpose: "National Benchmarking — compare institutions, counties, regions without exposing learner identities.",
    users: "MOD, Super System Developer",
    workflow: "Select benchmark set → Compare → Export",
    connects: "National Analytics",
    ui: "Benchmarking engine (role-gated)",
    editNotes: "Super-admin only."
  },
  "ai-assistant": {
    purpose: "AI Academic Intelligence Center — central AI hub for examination insights, recommendations, and assisted workflows.",
    users: "Principal, DoS, Teachers (role-scoped)",
    workflow: "Ask AI → Review suggestion → Apply with approval",
    connects: "All AI submodules",
    ui: "LEGACY ai-copilot + AI hub",
    editNotes: "Human-in-the-loop for all AI outputs."
  },
  "ai-marking": {
    purpose: "AI Marking Assistant — suggest scores/rubric levels from script text or structured answers; teacher confirms.",
    users: "Markers, Teachers",
    workflow: "Upload response → AI suggest → Teacher verify → Save",
    connects: "Marking Center, Digital Scripts",
    ui: "AI marking panel",
    editNotes: "Never auto-publish marks without teacher approval."
  },
  "ai-moderation": {
    purpose: "AI Moderation Assistant — flag outlier marks, inconsistent grading, suggest adjustments.",
    users: "HoD, Moderators",
    workflow: "Run AI scan → Review flags → Accept/reject suggestions",
    connects: "Moderation Center",
    ui: "AI moderation panel",
    editNotes: "Advisory only — moderator decides."
  },
  "ai-predictor": {
    purpose: "AI Performance Predictor — forecast learner/subject performance for upcoming assessments.",
    users: "DoS, Teachers",
    workflow: "Select cohort → Run prediction → Review forecast",
    connects: "Learner Analytics, Risk Prediction",
    ui: "AI predictor workspace",
    editNotes: "Show confidence intervals."
  },
  "ai-risk": {
    purpose: "AI Risk Learner Detector — identify at-risk, declining, non-performing learners automatically.",
    users: "DoS, Class teachers, Counselors",
    workflow: "Scan → At-risk list → Generate intervention",
    connects: "Intervention Management, Learner Analytics",
    ui: "AI risk detector workspace",
    editNotes: "Link to intervention plans."
  },
  "ai-comments": {
    purpose: "AI Comment Generator — auto-generate teacher, HOD, principal, CBC competency, and parent guidance comments from scores and trends.",
    users: "Teachers, Class teachers, Principal",
    workflow: "Select learner → Generate comments → Edit → Approve for report card",
    connects: "Report Cards, Outcome Engine",
    ui: "AI comment generator panel",
    editNotes: "Teacher must edit before publish."
  },
  "ai-report-writer": {
    purpose: "AI Report Writer — draft narrative sections for report cards, assessment reports, transcripts.",
    users: "Teachers, Principal",
    workflow: "Select template → AI draft → Edit → Publish",
    connects: "Report Cards, Report Templates (backend)",
    ui: "AI report writer workspace",
    editNotes: "Match institution tone and CBC language."
  },
  "ai-blueprint-generator": {
    purpose: "AI Exam Blueprint Generator — AI suggests exam structure, cognitive mix, and curriculum coverage from syllabus.",
    users: "DoS, HoD, Teachers",
    workflow: "Input syllabus scope → AI blueprint → Review → Save to Blueprint Engine",
    connects: "Blueprint Engine, Exam Generation",
    ui: "AI blueprint panel",
    editNotes: "Validate against Blueprint Engine rules."
  },
  "ai-competency-analyzer": {
    purpose: "AI Competency Analyzer — analyze competency evidence and suggest attainment levels.",
    users: "CBC coordinators, Teachers",
    workflow: "Upload evidence → AI analyze → Teacher confirm level",
    connects: "Evidence Repository, Competency Tracking",
    ui: "AI competency panel",
    editNotes: "Teacher confirms all competency levels."
  },
  "ai-intervention-generator": {
    purpose: "AI Intervention Generator — create remedial plans, parent engagement plans, teacher recommendations for at-risk learners.",
    users: "DoS, Class teachers, Counselors",
    workflow: "Select at-risk learner → Generate plan → Assign → Track outcomes",
    connects: "Intervention Management, Parent Communication",
    ui: "AI intervention workspace",
    editNotes: "Track intervention outcomes over time."
  },
  archives: {
    purpose: "Archives Center — browse and retrieve archived exams, results, assessments, scripts with retention and soft-delete recovery.",
    users: "Exam officer, Registrar, Principal",
    workflow: "Search → Retrieve → Export/Print → Restore if permitted",
    connects: "All repositories, Recovery Center (backend)",
    ui: "LEGACY archives tab + archive browser",
    editNotes: "Permanent retention per institution policy."
  },
  "exam-repository": {
    purpose: "Exam Repository — searchable archive of all generated exam papers and versions.",
    users: "Exam officer, Teachers, HoD",
    workflow: "Search by grade/LA/term → View version → Download",
    connects: "Exam Generation, Version Control (backend)",
    ui: "Exam repository workspace",
    editNotes: "Version compare and restore."
  },
  "result-repository": {
    purpose: "Result Repository — archived result batches, released marks, processing history.",
    users: "Exam officer, Registrar, DoS",
    workflow: "Search batch → View results → Re-export",
    connects: "Results Processing, Transcripts",
    ui: "Result repository workspace",
    editNotes: "Read-only after release unless Principal unlock."
  },
  "assessment-repository": {
    purpose: "Assessment Repository — archive of all assessment types (CAT, project, oral, practical, CBC tasks).",
    users: "Teachers, DoS",
    workflow: "Browse → Filter → Reuse or reference",
    connects: "Assessment Bank, CBC Center",
    ui: "Assessment repository workspace",
    editNotes: "Tag by type and term."
  },
  "script-repository": {
    purpose: "Script Repository — archived scanned scripts with retention periods and secure retrieval.",
    users: "Exam officer, Markers",
    workflow: "Search learner/exam → Retrieve script → Audit access",
    connects: "Digital Script Management, Archives",
    ui: "Script repository workspace",
    editNotes: "Audit who viewed/printed each script."
  }
};

const CATEGORIES = [
  {
    title: "1. DASHBOARD",
    modules: [
      ["Dashboard", "dashboard"],
      ["Examination Command Center", "exam-command-center"],
      ["Achievement Level Dashboard", "outcome-engine"],
      ["CBC Competency Dashboard", "cbc-competency-dashboard"],
      ["Examination Analytics Dashboard", "examination-analytics-dashboard"],
      ["Assessment Analytics Dashboard", "assessment-analytics-dashboard"]
    ]
  },
  {
    title: "2. EXAM PLANNING",
    modules: [
      ["Examination Registration", "exam-registration"],
      ["Examination Planning", "exam-planning"],
      ["Examination Timetabling", "exam-timetabling"],
      ["Room & Seating Management", "room-seating"],
      ["Invigilation Management", "invigilation"],
      ["Examination Administration", "exam-administration"],
      ["Exam Malpractice Management", "exam-malpractice"],
      ["Assessment Calendar", "assessment-calendar"]
    ]
  },
  {
    title: "3. EXAM CREATION",
    modules: [
      ["Assessment Factory", "assessment-factory"],
      ["Examination Generation", "exam-generation"],
      ["AI Exam Generator", "ai-exam-generator"],
      ["Question Bank", "question-bank"],
      ["Assessment Bank", "assessment-bank"],
      ["Marking Scheme Center", "marking-scheme"],
      ["Bulk Exam Generator", "bulk-exam-generator"],
      ["CBC Assessment Generator", "cbc-assessment-generator"],
      ["Practical Assessment Generator", "practical-assessment-generator"],
      ["Oral Assessment Generator", "oral-assessment-generator"],
      ["Project Assessment Generator", "project-assessment-generator"],
      ["Exam Blueprint Engine", "blueprint-engine"]
    ]
  },
  {
    title: "4. MARKING & ENTRY",
    modules: [
      ["Attendance During Exams", "exam-attendance"],
      ["Mark Entry Center", "exam-entry"],
      ["Marking Center", "marking"],
      ["Moderation Center", "moderation"],
      ["Verification Center", "verification"],
      ["Bulk Marks Upload", "bulk-marks-upload"],
      ["OCR Marks Capture", "ocr-marks-capture"],
      ["Mobile Marks Entry", "mobile-marks-entry"],
      ["Digital Script Management", "digital-script-management"]
    ]
  },
  {
    title: "5. RESULTS PROCESSING",
    modules: [
      ["Results Processing Center", "results-processing"],
      ["Gradebook Center", "gradebook"],
      ["Ranking Engine", "ranking"],
      ["Position Engine", "position"],
      ["Report Card Engine", "report-cards"],
      ["Transcript Engine", "transcripts"],
      ["Promotion Engine", "promotion"],
      ["Merit List Generator", "merit-list"],
      ["Subject Analysis", "subject-analysis"],
      ["Stream Analysis", "stream-analysis"],
      ["Department Analysis", "department-analysis"],
      ["Bulk Operations Center", "bulk-operations-center"],
      ["Data Validation Engine", "data-validation-engine"]
    ]
  },
  {
    title: "6. CBC ASSESSMENT",
    modules: [
      ["CBC Assessment Center", "cbc-center"],
      ["Competency Tracking Center", "competency-tracking"],
      ["Portfolio Assessment", "portfolio-mgmt"],
      ["Continuous Assessment", "continuous-assessment"],
      ["Competency Evidence Repository", "competency-evidence-repository"],
      ["CBC Progression Tracker", "cbc-progression-tracker"],
      ["Learner Mastery Tracker", "learner-mastery-tracker"]
    ]
  },
  {
    title: "7. COMMUNICATION",
    modules: [
      ["Parent Communication Center", "parent-comm"],
      ["Learner Communication Center", "learner-comm"],
      ["Teacher Communication Center", "teacher-comm"],
      ["SMS Results Publishing", "sms-results-publishing"],
      ["Email Results Publishing", "email-results-publishing"],
      ["Parent Results Portal", "parent-results-portal"]
    ]
  },
  {
    title: "8. ANALYTICS",
    modules: [
      ["Examination Analytics Center", "analytics"],
      ["Examination CBC Analytics", "cbc-analytics"],
      ["Examination Competency Analytics", "competency-analytics"],
      ["Institution Analytics", "institutional-analytics"],
      ["Department Analytics", "department-analytics"],
      ["Teacher Analytics", "teacher-analytics"],
      ["Learner Analytics", "learner-analytics"],
      ["Assessment Trend Analytics", "assessment-trend-analytics"],
      ["Risk Prediction Analytics", "risk-prediction-analytics"],
      ["County Analytics Center", "county-analytics"],
      ["National Analytics Center", "national-analytics"],
      ["National Benchmarking", "national-benchmarking"]
    ]
  },
  {
    title: "9. AI ACADEMIC INTELLIGENCE",
    modules: [
      ["AI Academic Intelligence Center", "ai-assistant"],
      ["AI Marking Assistant", "ai-marking"],
      ["AI Moderation Assistant", "ai-moderation"],
      ["AI Performance Predictor", "ai-predictor"],
      ["AI Risk Learner Detector", "ai-risk"],
      ["AI Comment Generator", "ai-comments"],
      ["AI Report Writer", "ai-report-writer"],
      ["AI Exam Blueprint Generator", "ai-blueprint-generator"],
      ["AI Competency Analyzer", "ai-competency-analyzer"],
      ["AI Intervention Generator", "ai-intervention-generator"]
    ]
  },
  {
    title: "10. EXAM ARCHIVES",
    modules: [
      ["Archives Center", "archives"],
      ["Exam Repository", "exam-repository"],
      ["Result Repository", "result-repository"],
      ["Assessment Repository", "assessment-repository"],
      ["Script Repository", "script-repository"]
    ]
  }
];

const BACKEND_MODULES = [
  ["Workflow Governance Center", "workflow", "Approval workflow rules and gate definitions"],
  ["Approval Matrix Center", "approval-matrix", "Who approves what per assessment type"],
  ["Dashboard Integration Center", "dashboard-integration", "Cross-module dashboard wiring"],
  ["Settings Center", "settings", "Institution examination policy and configuration"],
  ["Workflow Orchestration Engine", "workflow-orchestration", "Automated workflow routing"],
  ["Assessment Lifecycle Engine", "assessment-lifecycle", "End-to-end assessment state machine"],
  ["Competency Evidence Engine", "competency-evidence", "Evidence processing pipeline"],
  ["Data Quality Engine", "data-quality", "Data quality scans across exam records"],
  ["Assessment Dependency Engine", "dependency-engine", "CAT weights and assessment dependencies"],
  ["Examination Event Bus", "event-bus", "Cross-module event publishing/subscription"],
  ["Assessment Collaboration Engine", "collaboration", "Multi-user collaboration on assessments"],
  ["Smart Paper Balancing", "paper-balancing", "Auto-balance question difficulty in papers"],
  ["Exam Security Classification", "security-classification", "Classify exam security levels"],
  ["API Center", "api-center", "External API configuration"],
  ["Integration Center", "integration", "Third-party integrations"],
  ["Security Center", "security-center", "Exam security policies"],
  ["Backup Center", "backup-center", "Automated backups hourly/daily/weekly"],
  ["Recovery Center", "recovery", "Recovery point restoration"],
  ["Examination Audit Center", "audit-center", "Full audit trail console"],
  ["Assessment Factory Marketplace", "marketplace", "Shared assessment templates marketplace"],
  ["Examination Configuration", "configuration", "Master policy — sessions, grading, rules"],
  ["Curriculum Mapping", "curriculum-mapping", "CBC curriculum intelligence engine"],
  ["Assessment Framework", "assessment-framework", "Weightings, blueprints, rubrics"],
  ["Examination Operations Center", "operations-center", "Pipeline SLA and bottlenecks"],
  ["Enterprise Search Engine", "enterprise-search", "Search across all exam records"],
  ["Question Exposure Control", "exposure-control", "Prevent repeated question overuse"],
  ["Exam Version Control", "version-control", "Version history for exams"],
  ["Offline Assessment Center", "offline-assessment", "Offline sync for rural schools"],
  ["External Exam Integration", "external-exam-integration", "KPSEA/KJSEA/KCSE/Cambridge/IGCSE/IB adapters"]
];

function h1(text) {
  return new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text, bold: true })] });
}
function h2(text) {
  return new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text, bold: true })] });
}
function h3(text) {
  return new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun({ text, bold: true })] });
}
function p(text) {
  return new Paragraph({ spacing: { after: 120 }, children: [new TextRun({ text })] });
}
function labelLine(label, value) {
  return new Paragraph({
    spacing: { after: 80 },
    children: [
      new TextRun({ text: `${label}: `, bold: true }),
      new TextRun({ text: value || "—" })
    ]
  });
}

function moduleSection(name, tab) {
  const d = DETAILS[tab] || {
    purpose: `${name} — examination module (see system registry examTab: ${tab}).`,
    users: "Institution staff (role-scoped)",
    workflow: "Aligns to master examination pipeline",
    connects: "See enterprise module manifest",
    ui: "Enterprise workspace",
    editNotes: "Define purpose, CRUD, demo data, and production UI target."
  };
  return [
    h3(`${name}`),
    labelLine("System ID (examTab)", tab),
    labelLine("Purpose", d.purpose),
    labelLine("Primary users", d.users),
    labelLine("Workflow", d.workflow),
    labelLine("Connected modules", d.connects),
    labelLine("UI mode", d.ui),
    labelLine("Notes for editing / making it work", d.editNotes),
    p("")
  ];
}

async function main() {
  const children = [
    h1("IMIS Examination & Assessment Module"),
    h2("Comprehensive Submodule Reference Report"),
    p(`Document date: ${REPORT_DATE}`),
    p("Institution: Multi-tenant (scoped by institution_id)"),
    p(
      "This report lists every visible submodule in Examination & Assessment, organized by menu category. Use the 'Notes for editing' column to plan fixes so all modules work together through the shared pipeline: Planning → Creation → Marking → Results → CBC → Communication → Analytics → Archives."
    ),
    p("Approval workflow (results & content): Draft → Submitted → Returned → Approved → Published → Archived"),
    p("Roles: Teacher → HoD → Deputy Principal → Principal → Published"),
    new Paragraph({ children: [new TextRun({ text: "" })] })
  ];

  let moduleCount = 0;
  for (const cat of CATEGORIES) {
    children.push(h1(cat.title));
    children.push(p(`${cat.modules.length} submodules in this category.`));
    for (const [name, tab] of cat.modules) {
      children.push(...moduleSection(name, tab));
      moduleCount += 1;
    }
  }

  children.push(h1("APPENDIX A — BACKEND SERVICES (Hidden from sidebar)"));
  children.push(
    p(
      "These modules remain operational via API and workflow engines but are not shown in the sidebar to reduce menu clutter. They support the visible submodules above."
    )
  );
  for (const [name, tab, purpose] of BACKEND_MODULES) {
    children.push(h3(name));
    children.push(labelLine("System ID", tab));
    children.push(labelLine("Purpose", purpose));
    children.push(p(""));
  }

  children.push(h1("APPENDIX B — MASTER PIPELINE"));
  children.push(
    p(
      "1. Configure institution policy (Settings/Configuration — backend)\n2. Map curriculum (Curriculum Mapping — backend)\n3. Plan & register exams (Exam Planning)\n4. Generate papers (Exam Creation — especially Examination Generation)\n5. Conduct exams (Administration, Attendance)\n6. Enter & moderate marks (Marking & Entry)\n7. Process & validate results (Results Processing)\n8. Assess CBC competencies (CBC Assessment)\n9. Communicate to stakeholders (Communication)\n10. Analyze performance (Analytics)\n11. Use AI assistants (AI Academic Intelligence)\n12. Archive records (Exam Archives)"
    )
  );

  children.push(h1("APPENDIX C — EDIT CHECKLIST PER SUBMODULE"));
  children.push(
    p(
      "When making each submodule work and respond together, verify:\n• Functional CRUD operations\n• Demo data populated (no empty dashboards)\n• Institution_id scoping on all records\n• Correct production UI (legacy tab vs enterprise workspace)\n• Workflow status integration\n• Audit trail entries\n• Export / print where applicable\n• Mobile view for field modules\n• Links to upstream/downstream modules in pipeline"
    )
  );

  const doc = new Document({
    sections: [
      {
        properties: {},
        children
      }
    ]
  });

  const outPath = path.join(__dirname, "..", "EXAMINATION-ASSESSMENT-SUBMODULE-REPORT.docx");
  const buffer = await Packer.toBuffer(doc);
  fs.writeFileSync(outPath, buffer);
  console.log(`Written: ${outPath}`);
  console.log(`Visible submodules documented: ${moduleCount}`);
  console.log(`Backend services documented: ${BACKEND_MODULES.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

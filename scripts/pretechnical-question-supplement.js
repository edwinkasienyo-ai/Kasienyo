"use strict";

const { mcq, sectionB, expandMcq } = require("./pretechnical-question-factories.js");

function subStrandCategory(subStrand) {
  const s = String(subStrand).toLowerCase();
  if (/safety|fire|hazard|platform|substance/.test(s)) return "safety";
  if (/draw|sketch|geometry|dimension|scale|oblique|projection|ict|program/.test(s)) return "communication";
  if (/material|wood|metal|ceramic|composite|waste/.test(s)) return "materials";
  if (/tool|hardware|software|computer|cutting|holding|driving|project/.test(s)) return "tools";
  if (/entrepreneur|business|book|income|budget|market|distribut|financial|plan|production/.test(s)) return "business";
  return "foundations";
}

const SAFETY_EXTRA = [
  mcq("The FIRST action when you smell gas in the laboratory is to:", "Alert the teacher and avoid flames", ["Light a match to check", "Ignore it", "Open all gas taps"]),
  mcq("PPE for welding includes:", "Face shield and gloves", ["Open sandals", "Loose scarf", "No eye protection"]),
  mcq("An MSDS sheet tells you:", "How to handle a chemical safely", ["Sports scores", "Exam timetable", "School menu"]),
  mcq("Yellow floor marking in a workshop usually means:", "Caution or walkway guidance", ["Play area", "Storage of food", "Rest zone only"]),
  mcq("First aid for a small cut is:", "Clean, cover, report to teacher", ["Rub soil into wound", "Ignore bleeding", "Use unknown chemicals"]),
  mcq("A fire blanket is used to:", "Smother small fires on a person or bench", ["Polish floors", "Measure length", "Cut metal"]),
  mcq("Electrical safety includes:", "Dry hands before switching equipment", ["Pull cables from the wire", "Overload one socket", "Use frayed cords"]),
  mcq("Housekeeping prevents accidents by:", "Removing clutter and spills", ["Leaving tools on the floor", "Blocking exits", "Storing food near chemicals"])
];

const TOOLS_EXTRA = [
  mcq("A try square checks:", "90° angles", ["Volume of liquid", "Internet speed", "Sound pitch"]),
  mcq("A marking gauge is adjusted to:", "Set distance from edge to line", ["Weld metal", "Send email", "Print colour photos"]),
  mcq("Combination pliers can:", "Grip, bend and cut thin wire", ["Measure hectares", "Boil water", "Scan documents"]),
  mcq("A claw hammer pulls nails using:", "The curved claw end", ["The handle only", "The striking face only", "Oil reservoir"]),
  mcq("A spirit level shows when a surface is:", "Horizontal or vertical", ["Magnetic", "Radioactive", "Transparent"]),
  mcq("Allen keys fit:", "Hex socket screws", ["Round nails only", "Rivets only", "Paint brushes"]),
  mcq("A file removes material by:", "Cutting with hardened teeth", ["Melting with heat", "Gluing particles", "Freezing metal"]),
  mcq("A soldering iron joins metal using:", "Molten filler alloy", ["Wood glue", "Staples only", "Rubber bands"]),
  mcq("CPU stands for:", "Central Processing Unit", ["Computer Power Utility", "Central Program Upload", "Control Panel Unit"]),
  mcq("A router in networking:", "Directs data between networks", ["Cuts timber edges", "Measures mass", "Stores water"])
];

const DRAWING_EXTRA = [
  mcq("Orthographic drawing shows:", "Front, top and side views", ["Only colour shading", "Only text paragraphs", "Only bar charts"]),
  mcq("A title block on a drawing contains:", "Drawing title, scale, date", ["Learner lunch menu", "Sports teams", "Music lyrics"]),
  mcq("Scale 2:1 on a drawing means:", "Drawing is twice real size", ["Drawing is half size", "No scale used", "Drawing equals map of Kenya"]),
  mcq("Construction lines are drawn:", "Light and thin", ["Very thick black only", "In red pen only always", "Never erased in any stage"]),
  mcq("Isometric axes are typically at:", "120° to each other", ["45° only", "180° only", "0° only"]),
  mcq("Oblique drawing shows depth along:", "One axis at an angle", ["Three equal axes only", "No depth", "Only hidden lines"]),
  mcq("A block diagram in programming shows:", "Sequence of steps or modules", ["Wood joints", "Metal alloys", "Soil types"])
];

const MATERIALS_EXTRA = [
  mcq("Seasoning of timber reduces:", "Moisture content and warping", ["Strength always to zero", "Weight to zero", "Colour to white only"]),
  mcq("Knots in wood may:", "Weaken structure locally", ["Increase strength always", "Conduct electricity", "Dissolve in water"]),
  mcq("Thermoplastics:", "Soften when heated and can be reshaped", ["Never melt", "Are always metals", "Are only gases"]),
  mcq("Thermosetting plastics:", "Set permanently after heating once", ["Melt repeatedly like wax always", "Are natural stone", "Are only liquids"]),
  mcq("Corrosion on iron is:", "Oxidation in presence of moisture", ["Improvement of surface", "Painting technique", "Type of glue"]),
  mcq("Recycling metals saves:", "Energy and raw materials", ["Nothing", "Only water for plants", "Exam time"]),
  mcq("Biodegradable waste:", "Breaks down naturally over time", ["Never decomposes", "Is always metal", "Is only plastic forever"])
];

const BUSINESS_EXTRA = [
  mcq("Profit is calculated as:", "Revenue minus total costs", ["Revenue plus tax only", "Costs minus revenue", "Assets minus drawings only"]),
  mcq("A receipt is evidence of:", "Payment made", ["Future loan", "Drawing angle", "Fire drill"]),
  mcq("A cash flow statement tracks:", "Money in and out over time", ["Only school uniform sizes", "Only tool names", "Only angles"]),
  mcq("Break-even point is when:", "Total revenue equals total costs", ["Profit is maximum", "Loss is doubled", "Stock is zero always"]),
  mcq("Branding helps a business to:", "Be recognized by customers", ["Hide products", "Avoid all sales", "Stop production"]),
  mcq("A partnership shares:", "Profits, losses and responsibilities", ["Only holidays", "Only drawings", "Only sports duties"]),
  mcq("Consumer protection laws aim to:", "Prevent unfair trade practices", ["Ban all shops", "Remove all prices", "Stop advertising forever"])
];

const FOUNDATIONS_EXTRA = [
  mcq("CBC emphasizes competencies such as:", "Communication and collaboration", ["Only copying notes", "Only silence", "Only punishment"]),
  mcq("A portfolio in assessment collects:", "Evidence of learner work over time", ["Only one test mark", "Only attendance", "Only shoes"]),
  mcq("Peer assessment helps learners to:", "Reflect on quality of work", ["Avoid all feedback", "Skip safety", "Destroy tools"]),
  mcq("STEM careers include:", "Science, Technology, Engineering and Mathematics", ["Only arts", "Only dance", "Only debate only"]),
  mcq("Digital citizenship requires:", "Responsible and ethical online behaviour", ["Sharing all passwords", "Cyberbullying", "Ignoring privacy"])
];

const CATEGORY_POOLS = {
  safety: SAFETY_EXTRA,
  tools: TOOLS_EXTRA,
  communication: DRAWING_EXTRA,
  materials: MATERIALS_EXTRA,
  business: BUSINESS_EXTRA,
  foundations: FOUNDATIONS_EXTRA
};

function buildImageMcq(subStrand, imagePath, label) {
  const tag = label || "the item shown";
  return [
    mcq(`Study the diagram/image provided (${tag}). Which identification is correct for ${subStrand}?`, "Refer to teacher answer key for labelled diagram", [
      "Random guess without observation",
      "Ignore the image",
      "Skip the question"
    ]),
    mcq(`The illustration below relates to ${subStrand}. What should a learner observe first?`, "Scale, labels and safety cues", [
      "Only the page colour",
      "Only the margin",
      "Nothing"
    ])
  ].map((q) => ({ ...q, imagePath }));
}

function getSupplementQuestionsForSubStrand(grade, subStrand, targets = { mcq: 50, sectionB: 30 }, seedOffset = 5000) {
  const cat = subStrandCategory(subStrand);
  const pool = CATEGORY_POOLS[cat] || FOUNDATIONS_EXTRA;
  const contextual = pool.map((item) => ({
    stem: `[${grade}] ${item.stem}`,
    correct: item.correct,
    options: item.options
  }));

  const scenarios = [
    mcq(`Your group is tasked on ${subStrand}. Which approach follows CBC best practice?`, "Plan, practise safely, reflect and improve", [
      "Skip planning",
      "Ignore safety",
      "Avoid all teamwork"
    ]),
    mcq(`During formative assessment on ${subStrand}, the teacher expects learners to:`, "Demonstrate skills with evidence", [
      "Memorize unrelated facts only",
      "Refuse all tasks",
      "Leave tools scattered"
    ]),
    mcq(`A community project linked to ${subStrand} should:`, "Solve a real local problem ethically", [
      "Waste materials",
      "Break safety rules",
      "Copy answers online"
    ])
  ];

  const extraB = [
    sectionB(`With reference to ${subStrand}, analyse one hazard and one control measure. (4 marks)`, 4, "Hazard identified; control linked; practical example."),
    sectionB(`Draw and label a simple sketch illustrating a concept from ${subStrand}. (4 marks)`, 4, "Neat sketch; correct labels; proportion reasonable."),
    sectionB(`Describe how you would teach ${subStrand} to a peer in two steps. (2 marks)`, 2, "a. Demonstrate\nb. Guide practice"),
    sectionB(`Give two questions you would ask after a lesson on ${subStrand}. (2 marks)`, 2, "a. Check understanding\nb. Apply to real life"),
    sectionB(`State two ways technology supports learning of ${subStrand}. (2 marks)`, 2, "a. Simulations/videos\nb. Research and presentations"),
    sectionB(`Identify the tools/materials needed for a mini-task on ${subStrand}. (3 marks)`, 3, "List appropriate items with safe use."),
    sectionB(`Explain how ${subStrand} links to sustainable development. (3 marks)`, 3, "Resource care; waste reduction; safety."),
    sectionB(`Write two rubric criteria for assessing ${subStrand}. (2 marks)`, 2, "a. Accuracy\nb. Safety and neatness")
  ];

  const mcqOut = expandMcq([...contextual, ...scenarios], targets.mcq, seedOffset);
  const sectionBOut = [];
  let i = 0;
  while (sectionBOut.length < targets.sectionB) {
    const item = extraB[i % extraB.length];
    sectionBOut.push({
      ...item,
      stem: i < extraB.length ? item.stem : item.stem.replace(/\(\d+ marks\)/, `(extended ${i - extraB.length + 1}, ${item.marks} marks)`)
    });
    i++;
  }

  return { mcq: mcqOut, sectionB: sectionBOut.slice(0, targets.sectionB) };
}

module.exports = {
  getSupplementQuestionsForSubStrand,
  buildImageMcq,
  subStrandCategory
};

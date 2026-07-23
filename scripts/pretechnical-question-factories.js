"use strict";

/** Factories return { mcq: [{stem, correct, options}], sectionB: [{stem, marks, modelAnswer}] } */

function mcq(stem, correct, wrongs = []) {
  const pool = [correct, ...wrongs.filter((w) => w && w !== correct)];
  const uniq = [...new Set(pool)];
  while (uniq.length < 4) {
    uniq.push(`Option ${uniq.length + 1}`);
  }
  const options = uniq.slice(0, 4);
  while (options.length < 4) options.push("None of the above");
  return { stem, correct, options };
}

function shuffle(arr, seed = 0) {
  const a = [...arr];
  let s = seed;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const STEM_PREFIXES = [
  "",
  "In Pre-Technical Studies, ",
  "During a practical lesson, ",
  "According to CBC expectations, ",
  "Which statement is correct? "
];

function expandMcq(base, target = 80, seedBase = 0) {
  const out = [];
  const stems = new Set();
  let round = 0;
  while (out.length < target && round < 40) {
    base.forEach((item, idx) => {
      const options = shuffle(item.options, seedBase + round * 17 + idx);
      const prefix = STEM_PREFIXES[round % STEM_PREFIXES.length];
      let stem = item.stem;
      if (round > 0 && !stem.startsWith("Which")) {
        stem = `${prefix}${stem.charAt(0).toLowerCase()}${stem.slice(1)}`;
      } else if (round > 0) {
        stem = stem.replace(/^Which one/, "Which");
      }
      if (round % 5 === 4 && stem.includes("following")) {
        stem = stem.replace("Which one of the following", "Which of these");
      }
      const key = stem + "|" + options.join("|");
      if (!stems.has(key)) {
        stems.add(key);
        out.push({ stem, correct: item.correct, options });
      }
      if (round % 3 === 2) {
        const negStem = stem.replace(/\?$/, " — which option is LEAST appropriate?");
        const negKey = negStem + options.join("|");
        if (!stems.has(negKey) && out.length < target) {
          stems.add(negKey);
          const wrong = options.find((o) => o !== item.correct) || item.correct;
          out.push({
            stem: negStem,
            correct: wrong,
            options: shuffle([wrong, item.correct, ...options.filter((o) => o !== wrong && o !== item.correct)], seedBase + idx)
          });
        }
      }
    });
    round++;
  }
  return out.slice(0, target);
}

function sectionB(stem, marks, modelAnswer) {
  return { stem, marks, modelAnswer };
}

function listSectionB(topic, count, marks, examples) {
  return examples.map((ex, i) =>
    sectionB(
      `List any ${count} ${topic}. (${marks} marks)`,
      marks,
      ex.map((x, j) => `${String.fromCharCode(97 + j)}. ${x}`).join("\n")
    )
  );
}

// ---------- Grade 7 ----------
function grade7_1_1() {
  const components = [
    ["Technical Studies", "Practical skills, tools, materials and processes"],
    ["Computer Studies", "Digital literacy, hardware and software basics"],
    ["Business Studies", "Entrepreneurship, production and financial literacy"]
  ];
  const mcqs = [];
  components.forEach(([name, desc]) => {
    mcqs.push(
      mcq("Which one of the following is a component of Pre-Technical Studies?", name, [
        "Pure Mathematics only",
        "Religious Education only",
        "Foreign Language only"
      ]),
      mcq(`Pre-Technical Studies includes ${name}. What is its main focus?`, desc, [
        "Only sports activities",
        "Only memorizing dates",
        "Only singing and drama"
      ]),
      mcq("Which learning area in Pre-Technical Studies helps learners use ICT tools?", "Computer Studies", [
        "Technical Studies only",
        "Business Studies only",
        "Creative Arts only"
      ])
    );
  });
  const careers = ["Engineer", "Technician", "Entrepreneur", "ICT specialist", "Craftsperson"];
  careers.forEach((c) => {
    mcqs.push(
      mcq("Pre-Technical Studies prepares learners for careers such as:", c, [
        "Only professional football",
        "Only traditional dance",
        "Only poetry recitation"
      ])
    );
  });
  return {
    mcq: expandMcq(mcqs, 85, 71),
    sectionB: [
      sectionB("State three reasons why schools teach Pre-Technical Studies. (3 marks)", 3, "a. Develop practical skills\nb. Promote safety and creativity\nc. Prepare for further training and careers"),
      sectionB("Name two components of Pre-Technical Studies. (2 marks)", 2, "a. Technical Studies\nb. Computer Studies\nc. Business Studies (any two)"),
      sectionB("Explain the term Pre-Technical Studies. (2 marks)", 2, "Integrated learning of technical, computer and business competencies at junior secondary level."),
      ...listSectionB("careers linked to Pre-Technical Studies", 2, 2, [
        ["Engineer", "Entrepreneur"],
        ["Technician", "ICT specialist"],
        ["Craftsperson", "Electrician"]
      ])
    ]
  };
}

function grade7_1_2() {
  const hazards = [
    ["Slippery floor", "Fall injury"],
    ["Loose electrical wire", "Electric shock"],
    ["Unmarked hot surface", "Burns"],
    ["Sharp tool without guard", "Cuts"],
    ["Blocked fire exit", "Delayed evacuation"]
  ];
  const precautions = [
    "Wear appropriate personal protective equipment",
    "Keep walkways clear and dry",
    "Use tools only after instruction",
    "Report damaged equipment immediately",
    "Follow fire drill procedures",
    "Store chemicals in labelled containers",
    "Never run in the workshop",
    "Switch off machines when not in use"
  ];
  const mcqs = precautions.map((p) =>
    mcq("Which one of the following is a safety precaution in the immediate environment?", p, [
      "Running in corridors",
      "Leaving spills unattended",
      "Using broken tools"
    ])
  );
  hazards.forEach(([h, risk]) => {
    mcqs.push(
      mcq(`A ${h} is mainly a hazard because it may cause:`, risk, ["Improved fitness", "Better grades", "Longer breaks"]),
      mcq("Which hazard is associated with poor housekeeping?", h, ["Good ventilation", "Proper lighting", "Neat storage racks"])
    );
  });
  const symbols = [
    ["Flammable", "Fire risk"],
    ["Electrical", "Electric shock"],
    ["Toxic", "Poisoning"],
    ["Corrosive", "Skin damage"]
  ];
  symbols.forEach(([sym, meaning]) => {
    mcqs.push(mcq(`A warning symbol labelled ${sym} indicates:`, meaning, ["Free food", "Extra marks", "No homework"]));
  });
  return {
    mcq: expandMcq(mcqs, 90, 72),
    sectionB: [
      sectionB("List any two safety precautions in the immediate environment. (2 marks)", 2, "a. Clear walkways\nb. Use PPE\nc. Report hazards"),
      sectionB("State three examples of hazards in a school workshop. (3 marks)", 3, "a. Slippery floor\nb. Exposed wires\nc. Unmarked hot surfaces"),
      sectionB("Explain why learners should not run in laboratories. (2 marks)", 2, "Running increases risk of collisions, spills and serious injury."),
      sectionB("Give two ways to prevent fire accidents in school. (2 marks)", 2, "a. Safe storage of flammables\nb. No open flames near fuels\nc. Working fire extinguishers")
    ]
  };
}

function grade7_1_3() {
  const hw = [
    ["Monitor", "Output device"],
    ["Keyboard", "Input device"],
    ["CPU", "Processing unit"],
    ["Mouse", "Pointing input device"],
    ["Printer", "Output device"],
    ["Scanner", "Input device"],
    ["Speakers", "Output device"],
    ["Microphone", "Input device"]
  ];
  const sw = [
    ["Operating system", "Controls hardware resources"],
    ["Word processor", "Creates text documents"],
    ["Spreadsheet", "Organizes data in rows and columns"],
    ["Browser", "Accesses websites"]
  ];
  const mcqs = [];
  hw.forEach(([part, role]) => {
    mcqs.push(
      mcq(`Which computer hardware component is mainly an ${role.split(" ")[0]} device?`, part, ["Router only", "Chisel", "Hammer"]),
      mcq(`The ${part} is used to:`, role, ["Cut timber", "Measure angles", "Mix paint"])
    );
  });
  sw.forEach(([name, use]) => {
    mcqs.push(mcq(`Which software is used to ${use.toLowerCase()}?`, name, ["Hard disk", "Mouse pad", "Screwdriver"]));
  });
  mcqs.push(
    mcq("Which one stores data permanently in a computer?", "Hard disk drive", ["RAM only", "Cache only", "Monitor"]),
    mcq("Which memory is volatile?", "RAM", ["ROM", "Hard disk", "Flash drive when unplugged"])
  );
  return {
    mcq: expandMcq(mcqs, 88, 73),
    sectionB: [
      sectionB("List any two computer hardware components. (2 marks)", 2, "a. Monitor\nb. Keyboard\nc. CPU"),
      sectionB("Name two input devices. (2 marks)", 2, "a. Keyboard\nb. Mouse\nc. Scanner"),
      sectionB("State two differences between hardware and software. (2 marks)", 2, "a. Hardware is physical\nb. Software is programs\nc. Hardware can be touched"),
      sectionB("Mention two uses of a computer in school. (2 marks)", 2, "a. Research\nb. Typing documents\nc. Learning programming")
    ]
  };
}

function grade7_2_1() {
  const lines = [
    ["Outline", "Object outline"],
    ["Dimension", "Size of features"],
    ["Centre line", "Symmetry and holes"],
    ["Hidden line", "Features not visible"],
    ["Phantom line", "Alternate position"],
    ["Break line", "Shortened long parts"]
  ];
  const mcqs = lines.flatMap(([name, use]) => [
    mcq(`Which technical drawing line is used to show ${use}?`, name.includes("line") ? name : `${name} line`, [
      "Break line only",
      "Random scribble",
      "Colour fill"
    ]),
    mcq(`A drawing line used for ${use} is called:`, name, ["Hammer line", "Saw line", "Glue line"])
  ]);
  mcqs.push(
    mcq("Technical drawing helps learners to:", "Communicate size and shape clearly", [
      "Avoid all measurements",
      "Hide dimensions",
      "Skip labels"
    ]),
    mcq("Which instrument draws circles in technical drawing?", "Compass", ["Protractor", "Ruler", "Set square"])
  );
  return {
    mcq: expandMcq(mcqs, 86, 74),
    sectionB: [
      sectionB("Name two types of lines used in technical drawing. (2 marks)", 2, "a. Outline\nb. Dimension\nc. Centre line"),
      sectionB("State the purpose of dimension lines. (2 marks)", 2, "Show size and distances between features."),
      sectionB("List two drawing instruments used in the classroom. (2 marks)", 2, "a. Ruler\nb. Compass\nc. Protractor")
    ]
  };
}

function grade7_2_2() {
  const sketches = ["Isometric", "Oblique", "Perspective", "Pictorial"];
  const mcqs = sketches.map((s) =>
    mcq(`Which free-hand sketch type shows ${s.toLowerCase()} view characteristics?`, s, sketches.filter((x) => x !== s))
  );
  mcqs.push(
    mcq("Free-hand sketching is important because it:", "Allows quick visual ideas before formal drawing", [
      "Eliminates the need for safety",
      "Replaces all measurements forever",
      "Is only for decoration"
    ]),
    mcq("When sketching a box, which view shows length and width on a flat face?", "Front view", ["Top view only in all cases", "No view needed", "Hidden view only"])
  );
  return {
    mcq: expandMcq(mcqs, 82, 75),
    sectionB: [
      sectionB("State two advantages of free-hand sketching. (2 marks)", 2, "a. Fast\nb. Cheap materials\nc. Easy to correct"),
      sectionB("List two types of pictorial sketches. (2 marks)", 2, "a. Isometric\nb. Oblique\nc. Perspective"),
      sectionB("Explain one rule for neat free-hand sketches. (2 marks)", 2, "Use light construction lines before darkening final lines.")
    ]
  };
}

function grade7_2_3() {
  const tools = [
    ["Email", "Send messages electronically"],
    ["Presentation software", "Show slides to an audience"],
    ["Word processor", "Type and format documents"],
    ["Spreadsheet", "Calculate and chart values"],
    ["Video conferencing", "Meet people online"]
  ];
  const mcqs = tools.flatMap(([t, use]) => [
    mcq(`Which ICT tool is used to ${use.toLowerCase()}?`, t, ["Hand saw", "Chisel", "Anvil"]),
    mcq(`For ${use}, a learner should use:`, t, ["Measuring tape only", "Hammer only", "File only"])
  ]);
  return {
    mcq: expandMcq(mcqs, 84, 76),
    sectionB: [
      sectionB("Name two ICT tools used for communication. (2 marks)", 2, "a. Email\nb. Video conferencing\nc. Instant messaging"),
      sectionB("State two rules for responsible online communication. (2 marks)", 2, "a. Polite language\nb. Protect passwords\nc. Avoid sharing private data")
    ]
  };
}

function grade7_3_1() {
  const types = [
    ["Natural materials", "Found in nature with little processing", "Wood"],
    ["Processed materials", "Changed by manufacturing", "Plastic sheet"],
    ["Smart materials", "Respond to conditions", "Photochromic glass"]
  ];
  const mcqs = [];
  types.forEach(([cat, def, ex]) => {
    mcqs.push(
      mcq(`Which example is a ${cat.toLowerCase()}?`, ex, ["Concrete block only as metal", "Steel ore in ground as plastic", "Water vapour as timber"]),
      mcq(`${cat} are best described as materials that:`, def, ["Never used in school", "Only for cooking", "Banned in Kenya"])
    );
  });
  return {
    mcq: expandMcq(mcqs, 85, 77),
    sectionB: [
      sectionB("Define the term material. (2 marks)", 2, "Matter used to make products or structures."),
      sectionB("Give two reasons for classifying materials. (2 marks)", 2, "a. Choose correct material\nb. Safe handling\nc. Cost control"),
      sectionB("List two natural materials. (2 marks)", 2, "a. Wood\nb. Cotton\nc. Clay")
    ]
  };
}

function grade7_3_2() {
  const metals = [
    ["Iron", "Magnetic, used in steel"],
    ["Aluminium", "Light, resists corrosion"],
    ["Copper", "Good electrical conductor"],
    ["Steel", "Strong alloy of iron and carbon"],
    ["Brass", "Alloy of copper and zinc"]
  ];
  const mcqs = metals.flatMap(([m, prop]) => [
    mcq(`Which property is associated with ${m}?`, prop, ["Transparent like glass", "Soft like sponge only", "Edible like sugar"]),
    mcq(`Which metallic material is ${m}?`, m, metals.map(([x]) => x).filter((x) => x !== m))
  ]);
  return {
    mcq: expandMcq(mcqs, 88, 78),
    sectionB: [
      sectionB("List two metallic materials used in school projects. (2 marks)", 2, "a. Iron sheet\nb. Aluminium\nc. Copper wire"),
      sectionB("State two properties of metals. (2 marks)", 2, "a. Conduct heat/electricity\nb. Malleable\nc. Lustrous")
    ]
  };
}

function grade7_3_3() {
  const nonMetals = [
    ["Wood", "From trees, used in furniture"],
    ["Plastic", "Synthetic polymer"],
    ["Rubber", "Elastic polymer"],
    ["Glass", "Brittle, transparent"],
    ["Ceramic", "Hard, heat resistant"]
  ];
  const mcqs = nonMetals.flatMap(([m, use]) => [
    mcq(`Which non-metallic material is commonly used for ${use.split(",")[0].toLowerCase()}?`, m, ["Iron", "Copper", "Steel"]),
    mcq(`${m} is classified as:`, "Non-metallic material", ["Ferrous metal", "Pure gold", "Liquid metal"])
  ]);
  return {
    mcq: expandMcq(mcqs, 87, 79),
    sectionB: [
      sectionB("Name two non-metallic materials. (2 marks)", 2, "a. Wood\nb. Plastic\nc. Rubber"),
      sectionB("State one advantage of using wood in projects. (2 marks)", 2, "Easy to work, available locally, renewable if sourced sustainably.")
    ]
  };
}

function grade7_4_1() {
  const tools = [
    ["Ruler", "Measure straight lengths"],
    ["Tape measure", "Measure longer distances"],
    ["Protractor", "Measure and draw angles"],
    ["Try square", "Check right angles"],
    ["Marking gauge", "Mark lines parallel to edge"],
    ["Pencil", "Draw construction lines"],
    ["Divider", "Transfer arcs and distances"]
  ];
  const mcqs = tools.flatMap(([t, use]) => [
    mcq(`A tool used for ${use.toLowerCase()} is:`, t, tools.map(([x]) => x).filter((x) => x !== t)),
    mcq(`Which measuring or marking tool is the ${t}?`, t, ["Hammer", "Saw", "Screwdriver"])
  ]);
  return {
    mcq: expandMcq(mcqs, 92, 80),
    sectionB: [
      sectionB("Name the tools below (4 marks)", 4, "a. Ruler\nb. Tape measure\nc. Protractor\nd. Try square"),
      sectionB("List two measuring tools. (2 marks)", 2, "a. Ruler\nb. Tape measure"),
      sectionB("State the use of a protractor. (2 marks)", 2, "Measure and construct angles.")
    ]
  };
}

function grade7_4_2() {
  return grade7_1_3(); // shared computer hardware focus
}

function grade7_5_1() {
  const terms = [
    ["Entrepreneurship", "Process of identifying opportunities and creating value"],
    ["Entrepreneur", "Person who starts and manages a venture"],
    ["Innovation", "Introducing new or improved ideas"],
    ["Need", "Essential for survival"],
    ["Want", "Desired but not essential"]
  ];
  const mcqs = terms.flatMap(([term, def]) => [
    mcq(`What is a ${term.toLowerCase()}?`, def, ["Only a government tax", "A type of hammer", "A drawing line"]),
    mcq(`Which statement describes ${term}?`, def, terms.map(([t]) => t).filter((t) => t !== term))
  ]);
  mcqs.push(
    mcq("Which one is a need?", "Food", ["Luxury car", "Designer shoes", "Latest gaming console"]),
    mcq("Which one is a want?", "Expensive jewellery", ["Clean water", "Basic shelter", "Clothing for warmth"])
  );
  return {
    mcq: expandMcq(mcqs, 86, 81),
    sectionB: [
      sectionB("Define entrepreneurship. (2 marks)", 2, "Identifying opportunities and organizing resources to create goods or services."),
      sectionB("Give two characteristics of an entrepreneur. (2 marks)", 2, "a. Risk taker\nb. Creative\nc. Persistent"),
      sectionB("Differentiate between a need and a want. (2 marks)", 2, "Need is essential; want is optional desire.")
    ]
  };
}

function grade7_5_2() {
  const units = ["Land", "Labour", "Capital", "Entrepreneurship"];
  const mcqs = units.map((u) =>
    mcq("Which factor of production is described?", u, units.filter((x) => x !== u))
  );
  mcqs.push(
    mcq("A production unit converts inputs into:", "Outputs", ["Nothing", "Only losses", "Only drawings"]),
    mcq("Division of labour means:", "Tasks split among workers to increase efficiency", [
      "One person does everything slowly",
      "No planning",
      "Avoiding tools"
    ])
  );
  return {
    mcq: expandMcq(mcqs, 84, 82),
    sectionB: [
      sectionB("Name the four factors of production. (4 marks)", 4, "a. Land\nb. Labour\nc. Capital\nd. Entrepreneurship"),
      sectionB("State two benefits of division of labour. (2 marks)", 2, "a. Faster production\nb. Special skills\nc. Higher quality")
    ]
  };
}

function grade7_5_3() {
  const goals = ["Saving", "Budgeting", "Investing", "Controlling expenses"];
  const mcqs = goals.map((g) =>
    mcq(`Which financial goal focuses on ${g.toLowerCase()}?`, g, goals.filter((x) => x !== g))
  );
  return {
    mcq: expandMcq(mcqs, 82, 83),
    sectionB: [
      sectionB("List two financial goals for a school club. (2 marks)", 2, "a. Save for equipment\nb. Budget events"),
      sectionB("Explain the importance of budgeting. (2 marks)", 2, "Plans income and expenses to avoid debt and meet targets.")
    ]
  };
}

// ---------- Grade 8 ----------
function grade8_1_1() {
  const fire = [
    ["Fuel", "Material that burns"],
    ["Heat", "Raises temperature to ignition"],
    ["Oxygen", "Supports combustion"],
    ["Remove fuel", "Starve fire"],
    ["Cooling", "Remove heat"],
    ["Smothering", "Exclude oxygen"]
  ];
  const mcqs = [];
  fire.forEach(([item, role]) => {
    mcqs.push(mcq(`In fire safety, ${item} refers to:`, role, ["A type of pencil", "Musical note", "Sports score"]));
  });
  mcqs.push(
    mcq("Which extinguisher is suitable for electrical fires (if trained)?", "CO₂ extinguisher", ["Water on live circuits", "Paper only", "None ever"]),
    mcq("When you discover fire you should first:", "Raise alarm and evacuate safely", ["Hide", "Take photos only", "Add fuel"])
  );
  return { mcq: expandMcq(mcqs, 88, 84), sectionB: listSectionB("ways to extinguish fire", 2, 2, [["Starve", "Smother"], ["Cool", "Remove fuel"]]) };
}

function grade8_1_2() {
  const threats = ["Malware", "Phishing", "Weak passwords", "Unsecured Wi-Fi", "Data breach"];
  const mcqs = threats.flatMap((t) => [
    mcq(`Which is an example of ${t.toLowerCase()} risk?`, t, ["Wearing safety goggles", "Using a try square", "Sketching cubes"]),
    mcq("To improve data safety learners should:", "Use strong passwords and backups", ["Share passwords publicly", "Click unknown links", "Disable updates always"])
  ]);
  return {
    mcq: expandMcq(mcqs, 90, 85),
    sectionB: [
      sectionB("List two data safety practices. (2 marks)", 2, "a. Strong passwords\nb. Regular backups"),
      sectionB("Explain phishing. (2 marks)", 2, "Trick messages to steal personal or financial information.")
    ]
  };
}

function grade8_2_1() {
  const shapes = ["Triangle", "Square", "Rectangle", "Circle", "Hexagon"];
  const mcqs = shapes.map((s) =>
    mcq(`Which plane geometry figure has properties studied in ${s.toLowerCase()}?`, s, shapes.filter((x) => x !== s))
  );
  mcqs.push(
    mcq("Sum of interior angles of a triangle is:", "180°", ["90°", "360°", "45°"]),
    mcq("A quadrilateral has how many sides?", "4", ["3", "5", "6"])
  );
  return { mcq: expandMcq(mcqs, 86, 86), sectionB: [sectionB("State the sum of angles in a triangle. (1 mark)", 1, "180 degrees")] };
}

function grade8_2_2() {
  const mcqs = [
    mcq("Dimension lines show:", "Size of features", ["Colour only", "Smell", "Sound"]),
    mcq("Arrow heads on dimension lines indicate:", "Extent of measurement", ["Decoration", "Hidden lines", "Break lines"])
  ];
  return { mcq: expandMcq(mcqs, 84, 87), sectionB: [sectionB("List two rules of dimensioning. (2 marks)", 2, "a. Clear gap from outline\nb. Place dimensions outside view where possible")] };
}

function grade8_2_3() {
  const scales = ["1:1", "1:2", "2:1", "1:10"];
  const mcqs = scales.map((sc) =>
    mcq(`On a drawing, scale ${sc} means:`, sc === "1:1" ? "Full size" : sc.includes("2:1") ? "Enlarged" : "Reduced", scales.filter((x) => x !== sc))
  );
  return { mcq: expandMcq(mcqs, 85, 88), sectionB: [sectionB("Explain plain scale 1:10. (2 marks)", 2, "1 unit on drawing equals 10 units in reality.")] };
}

function grade8_2_4() {
  const blocks = ["Sequence", "Loop", "Decision", "Variable"];
  const mcqs = blocks.map((b) =>
    mcq(`In visual programming, a ${b} block is used for:`, b === "Loop" ? "Repeating actions" : b === "Decision" ? "Conditional choices" : b, blocks.filter((x) => x !== b))
  );
  return { mcq: expandMcq(mcqs, 88, 89), sectionB: [sectionB("Name two programming constructs. (2 marks)", 2, "a. Sequence\nb. Loop\nc. Decision")] };
}

function grade8_3_1() {
  const comps = ["Fibreglass", "Plywood", "Carbon fibre reinforced plastic", "Concrete with steel"];
  const mcqs = comps.map((c) => mcq("Which is a composite material?", c, ["Pure copper sheet", "Single glass pane", "Raw sand only"]));
  return { mcq: expandMcq(mcqs, 86, 90), sectionB: [sectionB("Define composite material. (2 marks)", 2, "Two or more materials combined to improve properties.")] };
}

function grade8_3_2() {
  const mcqs = [
    mcq("Ceramics are best described as:", "Hard, brittle, heat-resistant materials", ["Soft metals", "Liquid fuels", "Gases"]),
    mcq("Clay products after firing are:", "Ceramic", ["Plastic polymer", "Rubber sheet", "Steel wire"])
  ];
  return { mcq: expandMcq(mcqs, 84, 91), sectionB: [sectionB("Give two uses of ceramics. (2 marks)", 2, "a. Tiles\nb. Insulators\nc. Pottery")] };
}

function grade8_4_1() {
  const tools = ["Hacksaw", "Tenon saw", "Chisel", "Plane", "File", "Snips"];
  const mcqs = tools.flatMap((t) => [
    mcq(`Which cutting tool is the ${t}?`, t, tools.filter((x) => x !== t)),
    mcq(`For cutting or shaping workpieces, select:`, t, ["Protractor", "Ruler only", "Compass only"])
  ]);
  return { mcq: expandMcq(mcqs, 90, 92), sectionB: [sectionB("List two cutting tools. (2 marks)", 2, "a. Hacksaw\nb. Chisel")] };
}

function grade8_4_2() {
  const sw = ["MS Word", "MS Excel", "MS PowerPoint", "Antivirus", "Browser"];
  const mcqs = sw.map((s) => mcq(`Which software is ${s}?`, s, sw.filter((x) => x !== s)));
  return { mcq: expandMcq(mcqs, 88, 93), sectionB: [sectionB("Differentiate system software and application software. (2 marks)", 2, "System controls hardware; application helps user tasks.")] };
}

function grade8_5_1() {
  const mcqs = [
    mcq("Bookkeeping records:", "Financial transactions", ["Weather only", "Sports scores only", "Drawing lines"]),
    mcq("A ledger is used to:", "Classify accounts", ["Cut wood", "Measure angles", "Paint walls"])
  ];
  return { mcq: expandMcq(mcqs, 84, 94), sectionB: [sectionB("State two source documents. (2 marks)", 2, "a. Receipt\nb. Invoice")] };
}

function grade8_5_2() {
  const mcqs = [
    mcq("Income is:", "Money received", ["Only expenses", "Only loans always", "Only drawings"]),
    mcq("A budget helps to:", "Plan income and expenditure", ["Hide all records", "Avoid saving", "Increase waste"])
  ];
  return { mcq: expandMcq(mcqs, 85, 95), sectionB: [sectionB("List two items in a personal budget. (2 marks)", 2, "a. School fees\nb. Food")] };
}

function grade8_5_3() {
  const mcqs = [
    mcq("Marketing includes:", "Promoting products to customers", ["Only hiding products", "Only breaking tools", "Only sketching"]),
    mcq("Advertising is:", "Paid promotion", ["Free repair", "Safety drill", "Fire exit"])
  ];
  return { mcq: expandMcq(mcqs, 84, 96), sectionB: [sectionB("Name two marketing methods. (2 marks)", 2, "a. Posters\nb. Social media")] };
}

function grade8_5_4() {
  const channels = ["Retail shop", "Wholesaler", "Direct delivery", "Online store"];
  const mcqs = channels.map((c) => mcq("Which distribution channel?", c, channels.filter((x) => x !== c)));
  return { mcq: expandMcq(mcqs, 86, 97), sectionB: [sectionB("Explain distribution. (2 marks)", 2, "Moving goods from producer to consumer.")] };
}

// ---------- Grade 9 ----------
function grade9_1_1() {
  const mcqs = [
    mcq("On raised platforms learners should:", "Use guard rails and non-slip surfaces", ["Jump off", "Run", "Overload beyond limit"]),
    mcq("A safety harness is used when:", "Working at height", ["Sleeping", "Cooking only", "Drawing only"])
  ];
  return { mcq: expandMcq(mcqs, 88, 98), sectionB: [sectionB("List two safety measures on raised platforms. (2 marks)", 2, "a. Guard rails\nb. Harness\nc. Supervision")] };
}

function grade9_1_2() {
  const subs = ["Acids", "Solvents", "Pesticides", "Cleaning chemicals"];
  const mcqs = subs.map((s) =>
    mcq(`When handling ${s.toLowerCase()} you should:`, "Wear PPE and follow MSDS instructions", ["Taste them", "Mix unknown bottles", "Pour down drains carelessly"])
  );
  return { mcq: expandMcq(mcqs, 90, 99), sectionB: [sectionB("State two rules for hazardous substances. (2 marks)", 2, "a. Label containers\nb. Store securely\nc. Use PPE")] };
}

function grade9_1_3() {
  const careers = ["Engineering", "ICT", "Entrepreneurship", "Construction", "Automotive"];
  const mcqs = careers.map((c) => mcq(`Pre-Technical Studies can lead to a career in:`, c, careers.filter((x) => x !== c)));
  return { mcq: expandMcq(mcqs, 86, 100), sectionB: [sectionB("Name two career paths from Pre-Technical Studies. (2 marks)", 2, "a. Technician\nb. Entrepreneur")] };
}

function grade9_2_1() {
  const mcqs = [
    mcq("Oblique projection shows:", "Front face true shape with depth at angle", ["Only top view", "No depth", "Only hidden lines"]),
    mcq("Receding axis in oblique is often at:", "45° or 30°", ["180° only", "0° always", "Unknown always"])
  ];
  return { mcq: expandMcq(mcqs, 86, 101), sectionB: [sectionB("State two advantages of oblique projection. (2 marks)", 2, "a. Easy to draw\nb. Front face undistorted")] };
}

function grade9_2_2() {
  return grade8_2_4();
}

function grade9_3_1() {
  const wood = ["Hardwood", "Softwood", "Grain", "Knot", "Seasoning"];
  const mcqs = wood.map((w) => mcq(`Timber term: ${w}`, w, wood.filter((x) => x !== w)));
  return { mcq: expandMcq(mcqs, 88, 102), sectionB: [sectionB("List two properties of wood. (2 marks)", 2, "a. Grain direction\nb. Workability")] };
}

function grade9_3_2() {
  const mcqs = [
    mcq("Waste materials should be:", "Sorted and recycled or disposed safely", ["Burned indoors", "Dumped in rivers", "Ignored"]),
    mcq("3R principle includes:", "Reduce, Reuse, Recycle", ["Run, Race, Ride", "Read, Rest, Relax only", "None"])
  ];
  return { mcq: expandMcq(mcqs, 88, 103), sectionB: [sectionB("Give two ways to handle workshop waste. (2 marks)", 2, "a. Segregate\nb. Recycle scrap metal")] };
}

function grade9_4_1() {
  const tools = ["Bench vice", "G-clamp", "Mole grip", "C-clamp"];
  const mcqs = tools.map((t) => mcq(`Holding tool: ${t}`, t, tools.filter((x) => x !== t)));
  return { mcq: expandMcq(mcqs, 90, 104), sectionB: [sectionB("Name two holding tools. (2 marks)", 2, "a. Bench vice\nb. G-clamp")] };
}

function grade9_4_2() {
  const tools = ["Screwdriver", "Hammer", "Mallet", "Wrench"];
  const mcqs = tools.map((t) => mcq(`Driving tool: ${t}`, t, tools.filter((x) => x !== t)));
  mcqs.push(mcq("A tool used for driving screws is a:", "Screwdriver", ["Pliers", "File", "Protractor"]));
  return { mcq: expandMcq(mcqs, 92, 105), sectionB: [sectionB("State the use of a mallet. (2 marks)", 2, "Strike chisels or assemble joints without damaging surface like steel hammer might.")] };
}

function grade9_4_3() {
  const mcqs = [
    mcq("A project in Pre-Technical Studies should:", "Solve a real problem using planned steps", ["Skip safety", "Avoid documentation", "Ignore materials list"]),
    mcq("Project evaluation checks:", "Whether objectives were met", ["Only colour of shirt", "Only height of learner", "Only school name"])
  ];
  return { mcq: expandMcq(mcqs, 84, 106), sectionB: [sectionB("List three stages of a project. (3 marks)", 3, "a. Planning\nb. Implementation\nc. Evaluation")] };
}

function grade9_5_1() {
  const services = ["Banking", "Insurance", "Mobile money", "SACCO"];
  const mcqs = services.map((s) => mcq(`Financial service: ${s}`, s, services.filter((x) => x !== s)));
  return { mcq: expandMcq(mcqs, 86, 107), sectionB: [sectionB("Explain mobile money service. (2 marks)", 2, "Electronic transfer and payments using registered SIM/account.")] };
}

function grade9_5_2() {
  const mcqs = [
    mcq("Government supports business through:", "Licensing, standards and fair competition rules", ["Ignoring all laws", "Banning all trade", "Removing all safety"]),
    mcq("Taxes are used by government to:", "Fund public services", ["Destroy all schools", "Eliminate roads", "Stop health care"])
  ];
  return { mcq: expandMcq(mcqs, 85, 108), sectionB: [sectionB("State two roles of government in business. (2 marks)", 2, "a. Regulation\nb. Infrastructure\nc. Consumer protection")] };
}

function grade9_5_3() {
  const parts = ["Executive summary", "Market analysis", "Operations plan", "Financial plan"];
  const mcqs = parts.map((p) => mcq(`Business plan section: ${p}`, p, parts.filter((x) => x !== p)));
  return { mcq: expandMcq(mcqs, 86, 109), sectionB: [sectionB("List three components of a business plan. (3 marks)", 3, "a. Executive summary\nb. Marketing\nc. Financial plan")] };
}

const FACTORY_MAP = {
  "Grade 7|1.1 Introduction to Pre-Technical Studies": grade7_1_1,
  "Grade 7|1.2 Safety in the Immediate environment": grade7_1_2,
  "Grade 7|1.3 Computer Concepts": grade7_1_3,
  "Grade 7|2.1 Introduction to Drawing": grade7_2_1,
  "Grade 7|2.2 Free-hand sketching": grade7_2_2,
  "Grade 7|2.3 ICT tools in Communication": grade7_2_3,
  "Grade 7|3.1 Introduction to Materials": grade7_3_1,
  "Grade 7|3.2 Metallic Materials": grade7_3_2,
  "Grade 7|3.3 Non-Metallic Materials": grade7_3_3,
  "Grade 7|4.1 Measuring and Marking Out Tools": grade7_4_1,
  "Grade 7|4.2 computer hardware": grade7_4_2,
  "Grade 7|5.1 Introduction to Entrepreneurship": grade7_5_1,
  "Grade 7|5.2 Production Unit": grade7_5_2,
  "Grade 7|5.3 Financial Goals": grade7_5_3,
  "Grade 8|1.1 Fire Safety": grade8_1_1,
  "Grade 8|1.2 Data Safety": grade8_1_2,
  "Grade 8|2.1 Plane Geometry": grade8_2_1,
  "Grade 8|2.2 Dimensioning": grade8_2_2,
  "Grade 8|2.3 Plain scale drawing": grade8_2_3,
  "Grade 8|2.4 Visual programming": grade8_2_4,
  "Grade 8|3.1 Composite Materials": grade8_3_1,
  "Grade 8|3.2 Ceramics": grade8_3_2,
  "Grade 8|4.1 Cutting Tools": grade8_4_1,
  "Grade 8|4.2 Computer Software": grade8_4_2,
  "Grade 8|5.1 Bookkeeping": grade8_5_1,
  "Grade 8|5.2 Income and Budgeting": grade8_5_2,
  "Grade 8|5.3 Marketing goods and Services": grade8_5_3,
  "Grade 8|5.4 Distribution of Goods and Services": grade8_5_4,
  "Grade 9|1.1 Safety on Raised Platforms": grade9_1_1,
  "Grade 9|1.2 Handling Hazardous Substances": grade9_1_2,
  "Grade 9|1.3 Self-Exploration and Career Development": grade9_1_3,
  "Grade 9|2.1 Oblique Projection": grade9_2_1,
  "Grade 9|2.2 Visual Programming": grade9_2_2,
  "Grade 9|3.1 Wood": grade9_3_1,
  "Grade 9|3.2 Handling Waste Materials": grade9_3_2,
  "Grade 9|4.1 Holding Tools": grade9_4_1,
  "Grade 9|4.2 Driving Tools": grade9_4_2,
  "Grade 9|4.3 Project": grade9_4_3,
  "Grade 9|5.1 Financial Services": grade9_5_1,
  "Grade 9|5.2 Government and Business": grade9_5_2,
  "Grade 9|5.3 Business Plan": grade9_5_3
};

function getQuestionsForSubStrand(grade, subStrand, targets = { mcq: 80, sectionB: 45 }) {
  const key = `${grade}|${subStrand}`;
  const fn = FACTORY_MAP[key];
  const base = fn ? fn() : { mcq: [], sectionB: [] };
  const mcqOut = expandMcq(base.mcq.length ? base.mcq : [mcq(`Which topic is covered in ${subStrand}?`, subStrand, ["Unrelated topic", "Other grade only", "None"])], targets.mcq, key.length);
  const sectionBOut = [];
  const sb = base.sectionB || [];
  const genericB = [
    sectionB(`Explain key concepts in ${subStrand}. (3 marks)`, 3, "Learner gives accurate syllabus-aligned points with examples."),
    sectionB(`List three facts learners should know about ${subStrand}. (3 marks)`, 3, "a. Fact one\nb. Fact two\nc. Fact three"),
    sectionB(`Describe one practical activity for ${subStrand}. (2 marks)`, 2, "Guided demonstration, practice task, reflection."),
    sectionB(`State two assessment strategies for ${subStrand}. (2 marks)`, 2, "a. Observation checklist\nb. Written quiz"),
    sectionB(`Give two real-life applications of ${subStrand}. (2 marks)`, 2, "a. School project\nb. Community task"),
    sectionB(`Outline two safety practices related to ${subStrand}. (2 marks)`, 2, "a. Follow instructions\nb. Use tools and ICT responsibly")
  ];
  const pool = sb.length ? [...sb, ...genericB] : genericB;
  let i = 0;
  while (sectionBOut.length < targets.sectionB && i < pool.length * 15) {
    const item = pool[i % pool.length];
    const n = Math.floor(i / pool.length) + 1;
    sectionBOut.push(
      n === 1
        ? item
        : sectionB(
            item.stem.replace(/\(\d+ marks\)/, `(${item.marks} marks — item ${n})`),
            item.marks,
            item.modelAnswer
          )
    );
    i++;
  }
  return { mcq: mcqOut, sectionB: sectionBOut.slice(0, targets.sectionB) };
}

module.exports = {
  mcq,
  sectionB,
  expandMcq,
  getQuestionsForSubStrand,
  FACTORY_MAP
};

#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const BATCH_NUMBER = "26-27-02-ET-SEL-001";
const OUT_PATH = path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave3.json");

const SKIP_BLANK = [
  {
    "grade": "Grade 9",
    "stream": "Yellow",
    "subject": "pre_technical",
    "names": [
      "Boaz Abiya",
      "Edwin Odhiambo",
      "Rooney Ogutu",
      "Christian Omusina"
    ]
  }
];

function kiswahiliRows(rows) {
  return rows.map(([name, pp1, pp2]) => ({ name, pp1, pp2 }));
}

function markRows(rows) {
  return rows.map(([name, mark]) => ({ name, mark }));
}

const ORANGE_KISWAHILI = kiswahiliRows([["Alexander Peter",25,27],["Ann Lincy",24,22],["Agness Angila",27,4],["Angela Valencia",23,11],["Anslem Kizia",25,6],["Alex Otieno",20,18],["Bramy Warren",30,41],["Brenda Adhiambo",29,36],["Byron Odhiambo",12,10],["Collince Ochieng",19,16],["Chelsea Achieng",27,26],["Cindy Beril",28,26],["Diane Precious",25,42],["Evance Odhiambo",23,20],["Evance Osano",28,6],["Emmanuel Ochieng",30,20],["Elizabeth Atieno",29,25],["Emmy Achieng",23,39],["Euphemia Achieng",24,22],["Elshama Peter",33,38],["Florance Achieng",17,2],["Frank Odhiambo",36,46],["George Austine",23,15],["Glorine Anyango",29,27],["Hans Godwins",32,10],["Joan Pondo",33,45],["Judith Moraa",33,44],["Joyce Amondi",25,11],["John Brooks",20,18],["Joseph Kelly",24,28],["Kevin Oindo",32,29],["Kelly Ogutu",31,42],["Koffi Annan",30,35],["Leila Parrin",32,34],["Lenox Bildad",26,29],["Larenda Atieno",27,23],["Lincoln Sebastian",30,41],["Magrot Jael",22,17],["Maria Achieng",26,23],["Mike Omondi",33,33],["Miguel Omondi",31,41],["Princess Achieng",28,11],["Poul Okiryi",24,3],["Polycup Ochieng",27,26],["Rita Atieno",36,15],["Ronney Oduor",25,39],["Sheila Akinyi",28,34],["Shalate Akinyi",28,13],["Shalate Achieng",30,43],["Sharon Akinyi",26,19],["Sharon Atieno",28,37],["Samuel Baaibo",23,22],["Sylvia Spencer",21,16],["Soldry Akinyi",28,24],["Timothy Oorti",29,23],["Teddy Jecks",26,32],["Vendical Oteri",27,17],["Vivion Rosyl",30,21],["Victorine Amondi",29,30],["Wayne Juma",30,13],["Winnie Akinyi",27,25],["Walter Owino",31,24],["Nicole Braria",29,31]]);
const YELLOW_PRETECH = markRows([["Ashley Tim",65],["Agorot Mou",25],["Alison Adhiambo",73],["Allan Arthur",71],["Amelina Adhiambo",45],["Avril Cate",40],["Byron Dachi",33],["Ben fortune",49],["Brian Muchuma",39],["Bob Ralph",78],["Cecil John",51],["Cecile Tabitha",74],["Charlotte Akinyi",29],["Doreen Okotch",60],["Doreen Ochuodho",51],["David Ochieng",56],["Emmanuel Odhiambo",44],["Fidel Otieno",43],["Faith Achieng",53],["Faith Anyango",38],["Fredrick Batake",50],["Glory Achieng",53],["George Otieno",71],["Hilgard Atieno",63],["Hope Gloria",68],["Ivette Crystal",63],["Joyce Awuor",53],["Justine Randy",76],["Johannes Otieno",94],["James Torrence",54],["Kelly Dickson",75],["Lenox Adhiambo",73],["Lizzi Ann",66],["Matchello Khondy",51],["Miguel Otieno",84],["Maxwel Odhiambo",49],["Peace Neville",70],["Purity Awuor",45],["Patience Awinja",43],["Precious Naomi",75],["Rose Mary Atieno",67],["Rose Harriet",60],["Raymond Potter",48],["Stanley Darius",66],["Stanley Mark",58],["Sharlet Lohan",44],["Terah Omondi",45],["Tobby Renny",83],["Telma Adhiambo",49],["Tashley Atieno",48],["Talia Bitongo",60],["Vivian Atieno",53],["Yonia Vellar",55],["Victor Adidi",59],["Vidney Smith",63],["Wendy Achieng",34],["Wayne Rooney",60],["Lavender Christine",73],["Zaddock Otieno",65],["Samuel Awuonda",84],["Sarah Kwamboka",50],["Arion More",28],["Christine Lavender",73]]);
const VIOLET_PRETECH = markRows([["Angel Alieno",76],["Agline Adhiambo",53],["Anabel Anyango",65],["Bravin Odhiambo",58],["Brandy Otieno",77],["Blessing Natasha",54],["Brianna Kageha",64],["Bahati Florence",71],["Bennita Martina",79],["Beryl Akinyi",41],["Dennis Otieno",27],["Daniel Owiti",71],["Everline Adhiambo",61],["Ivy Marion",76],["Ezekiel Oketch",64],["Emmanuel Sopela",67],["Emmanuel Claude",75],["Faith Awino",56],["Fidel Ogada",49],["Ferdinand Otoyi",79],["Fabrigas Omondi",72],["Hillary Ojiwa",59],["Hail Ryan",57],["Hezzy Odhiambo",76],["Juliet Monet",64],["Jenifer Atieno",54],["Jimmy Owen",80],["John Otieno",10],["Jacob Otieno",58],["Joseph Oduor",70],["Joseph Elvis",60],["Joseph Onyango",44],["James Omondi",43],["Job Ochieng",94],["Keyshia Mingy",84],["Kayla Angie",75],["Lacrishian Atieno",76],["Martin Omondi",72],["Mitchelle Atieno",72],["Marvel Atieno",52],["Marion Shaniz",35],["Maximiliam Atieno",59],["Mary Achieng",68],["Mary Adhiambo",38],["Nicole Atieno",92],["Nelly Dovine",76],["Precious Avilia",52],["Phenia Akinyi",75],["Pauline Boyani",57],["Romick Wesley",65],["Ryan Odhiambo",77],["Ritona Achieng",63],["Loch Nyock",37],["Shantel Scarlet",64],["Sheryl Akinyi",95],["Standley Mulupi",56],["Tevia Tashley",35],["Trwayne Valine",60],["Victor Angatia",75],["Vincent Otieno",57],["Viola Akinyi",21],["Violet Kamene",27],["Trizer Achieng",55],["Rose Auma",80],["Kimberly Odhiambo",60],["Vidahwhite Azwina",79],["Wesley Francis",71],["Clinton Omondi",61],["Clinton Ochieng",33]]);
const BLUE_PRETECH = markRows([["Arnold Odhiambo",81],["Ashley Adhiambo",48],["Beatrice Angel",64],["Babra Atieno",19],["Brian Ochieng",73],["Bromine Obama",77],["Branam Brightone",63],["Clyde Amony",16],["Chris Owino",59],["Chrisphine Omondi",37],["Daniel Philip",93],["Dwayne Jamal",33],["Derick Okoth",35],["Evance Vallary",68],["Elizabeth Awinu",45],["Erick Obilo",16],["Eugene Otieno",72],["Ecau Ochieng",31],["Fidelis Omullo",19],["Frankline Abrahams",84],["Grannis Nyambeki",33],["Gloria Brenda",40],["Hillary Ooko",84],["Harun Ramsey",41],["Job Odhiambo",83],["Justus Barbonca",53],["Kennedy Ochieng",43],["Khan Otieno",44],["Kimberly Rhoda",76],["Lizah Christine",69],["Laura Adhiambo",67],["Leonhenry Omondi",51],["Michael Benoni",69],["Mark Nandola",69],["Monicah Akinyi",45],["Maryline Anyango",83],["Naomi Tanisha",56],["Nicole Atieno",61],["Naphtali Otieno",56],["Palek Mou A",27],["Precious Nyadida",72],["Phraxia Akinyi",35],["Queency Winslow",78],["Ruthonford Imani",88],["Rachael Akoth",49],["Raely Achieng",84],["Ruth Akinyi",44],["Stanley Ochieng",51],["Sheldon Okollo",41],["Shenan Portia",69],["Sheryl Christine",53],["Sheila Akinyi",56],["Stacy Akinyi",35],["Shanon Martha",64],["Sharlol Akinyi",69],["Sharon Wavinya",85],["Tamira Jumbo",56],["Trizah Agulu",73],["Trizah Makungu",31],["Victor Ndogo",61],["Viola Akinyi",47],["Vallary Achieng",63],["William Onyango",64],["Wendy Atieno",48],["Wesly Omondi",61]]);

const SECTIONS = [
  { grade: "Grade 9", stream: "Orange", subject: "kiswahili", learners: ORANGE_KISWAHILI },
  { grade: "Grade 9", stream: "Yellow", subject: "pre_technical", learners: YELLOW_PRETECH },
  { grade: "Grade 9", stream: "Violet", subject: "pre_technical", learners: VIOLET_PRETECH },
  { grade: "Grade 9", stream: "Blue", subject: "pre_technical", learners: BLUE_PRETECH },
];

function normName(name) {
  return String(name || "").trim().replace(/\s+/g, " ").toLowerCase();
}

function shouldSkip(section, learnerName) {
  const rule = SKIP_BLANK.find(
    (r) => r.grade === section.grade && r.stream === section.stream && r.subject === section.subject
  );
  if (!rule) return false;
  const n = normName(learnerName);
  return rule.names.some((x) => normName(x) === n);
}

function buildPayload() {
  const sectionsOut = SECTIONS.map((sec) => ({
    grade: sec.grade,
    stream: sec.stream,
    subject: sec.subject,
    learners: sec.learners.filter((row) => !shouldSkip(sec, row.name)),
  }));
  return { batch_number: BATCH_NUMBER, sections: sectionsOut };
}

function main() {
  const payload = buildPayload();
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log("Wrote " + OUT_PATH);
  let total = 0;
  for (const s of payload.sections) {
    console.log([s.grade, s.stream, s.subject, s.learners.length].join(" - "));
    total += s.learners.length;
  }
  console.log("Sections: " + payload.sections.length + ", total learners: " + total);
}

if (require.main === module) {
  main();
}

module.exports = { buildPayload, SECTIONS, BATCH_NUMBER, OUT_PATH };

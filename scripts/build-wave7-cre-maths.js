#!/usr/bin/env node
"use strict";
const fs = require("fs");
const path = require("path");

function sec(grade, stream, subject, pairs) {
  return {
    grade,
    stream,
    subject,
    learners: pairs.map(([name, mark]) => ({ name, mark }))
  };
}

const cre6Orange = [
  ["Antony Otieno", 66], ["Audry Eunice", 87], ["Brighton Onyango", 50], ["Breezy Akinyi", 71],
  ["Brenda Akinyi", 24], ["Blessing Amanda", 79], ["Christine Rose", 95], ["Cathrine Akinyi", 68],
  ["Candy Aluoch", 24], ["Cindy Laura", 50], ["Collins Kwoch", 82], ["Daniella Ajwang", 26],
  ["Daniella Mehema", 68], ["Doreen Achieng", 21], ["Daisy Akoth", 42], ["David Buckeveya", 18],
  ["David Omondi", 79], ["Esther Akinyi", 66], ["Faith Hairimu", 61], ["Francis Tooley", 71],
  ["Gracious Mwanika", 79], ["Griffins Ochieng", 76], ["Gurine Ainca", 63], ["Harrison Loyel", 100],
  ["Hillary Jack", 84], ["Hillary Ochieng", 100], ["Hyren Akoth", 61], ["Ian Joseph", 82],
  ["Joseph Omondi", 50], ["Joy Stacy", 74], ["Jennifer Esther", 66], ["Kendrick Manyala", 87],
  ["Leaky Johnson", 61], ["Lonex Odhiambo", 74], ["Leon Munayi", 47], ["Lucy Achieng", 32],
  ["Lavina Loice", 89], ["Mark Shavian", 47], ["Micheal Joseph", 50], ["Meshak Odhiambo", 37],
  ["Marion Awor", 74], ["Marie Slessor", 92], ["Mary Achieng", 66], ["Maya Adongo", 68],
  ["Merab Anyango", 82], ["Natalia Aywak", 16], ["Nicole Akinyi", 68], ["Missi Precious", 79],
  ["Nicole Ruth", 29], ["Nelvia Trinnie", 92], ["Prince Morinho", 89], ["Phabian Oduor", 82],
  ["Phabian Frenzy", 87], ["Phancy Joy", 87], ["Prudence Minayo", 58], ["Pretoria Anisha", 82],
  ["Phelisters Atieno", 92], ["Quincy Joy", 71], ["Rowel Odhiambo", 21], ["Richard Ochieng", 87],
  ["Raymond Ivanovich", 71], ["Rebecca Atela", 53], ["Rehema Ajumbo", 21], ["Samuel Odongo", 84],
  ["Shantel Alanyi", 68], ["Shantel Adhiambo", 66], ["Shantel Shaniz", 76], ["Shannel Adhiambo", 42],
  ["Sheryl Achieng", 63], ["Sharline Achieng", 16], ["Shaya Apiyo", 32], ["Sarah Christine", 74],
  ["Skylar Natasha", 39], ["Tamara Achieng", 66], ["Winnie Blair", 76], ["Whitney Atieno", 84],
  ["Najmah Keyla", 71]
];

const math7Blue = [
  ["Alcent Onyango", 67], ["Amir Alhamin", 27], ["Brighten Kusimba", 70], ["Brayden Trevour", 53],
  ["Brian Samuel", 14], ["Brunol Ochieng", 20], ["Booker Odhiambo", 26], ["Byron Junior", 43],
  ["Celia Naya", 41], ["Chol Acuil", 34], ["Churchill George", 21], ["Chillion Dick", 9],
  ["Dorcas Aketch", 40], ["Dorothy Olive", 33], ["Debra Dorah", 19], ["Eveline Adhiambo", 47],
  ["Esther Akoth", 46], ["Emmanuel Wamukoya", 27], ["Favour Victory", 44], ["Faith Lorenza", 26],
  ["Hellen Elmah", 81], ["Hellen Munira", 34], ["Happiness Achieng", 33], ["Israel Kenyatta", 19],
  ["Isaac Owino", 13], ["John Carlos", 30], ["Joseph Opee", 21], ["Joshua Omondi", 61],
  ["Jos Santos", 21], ["Kerry Opiyo", 16], ["Kevin Wafula", 23], ["Kelvince Amani", 16],
  ["Leon Kelvin", 19], ["Mercy Peres", 49], ["Miriam Jesca", 36], ["Mitchelle Akinyi", 37],
  ["Milan Terry", 70], ["Marbel Myra", 44], ["Maryann Akinyi", 20], ["Maryann Achieng", 59],
  ["Meshack Juma", 41], ["Michael Sharma", 36], ["Peter Otieno", 20], ["Patience Winnie", 57],
  ["Ruth Audrey", 81], ["Rowel Otieno", 23], ["Ryan Odongo", 54], ["Reynald Collins", 66],
  ["Scovia Achieng", 66], ["Shanique Rose", 73], ["Shannel Witney", 84], ["Sophy Anyango", 44],
  ["Tameem Aleli", 46], ["Trevour Omondi", 31], ["Trizah Achieng", 44], ["Vanvicker Levy", 39],
  ["Velma Atieno", 37], ["Wesley Williams", 21]
];

const math7Orange = [
  ["Adrian Opiyo", 59], ["Abraham Otieno", 33], ["Ashley Lyon", 30], ["Ann Samora", 37],
  ["Bravine Nelson", 70], ["Brandon Bruce", 60], ["Brandon Ochieng", 37], ["Britt Tarett", 34],
  ["Blessings Atieno", 61], ["Brenda Akinyi", 27], ["Beth Elishia", 73], ["Britone Alex", 50],
  ["Brightone Ochieng", 43], ["Collins Okinyi", 80], ["Celine Daniela", 53], ["Christine Clara", 19],
  ["Clara Anyango", 56], ["Caroline Atieno", 44], ["Dennis Otieno", 31], ["Dennis Shiro", 51],
  ["Dalia Faizah", 43], ["Edger Willis", 16], ["Euphine Wanjiru", 70], ["Eunice Beryl", 54],
  ["Felix Otieno", 29], ["Faith Akinyi", 39], ["Gift Barack", 54], ["Gloria Ashley", 39],
  ["Kimberly Scovia", 50], ["Larix Hendry", 16], ["Lindah Atieno", 39], ["Lucy Ann", 24],
  ["Lewinskey Jane", 49], ["Michael Odhiambo", 41], ["Meghan Nerrisa", 63], ["Meryl Faith", 37],
  ["Millicent Atieno", 40], ["Nymal Nyariki", 39], ["Pamela Atieno", 47], ["Patricia Busolo", 23],
  ["Purity Achieng", 54], ["Princess Shazile", 37], ["Prudence Muhonja", 17], ["Ryan Oscar", 66],
  ["Randy Mayers", 45], ["Rozina Adhiambo", 33], ["Shadrack Leon", 57], ["Sheila Malia", 20],
  ["Stacy Ann", 21], ["Shantel Juliet", 7], ["Sharon Akinyi", 43], ["Trecy Naitore", 36],
  ["Tillen Omondi", 16], ["Tyron Griffins", 24], ["Teddy Otieno", 26], ["Victor Modrick", 39],
  ["Vernan Shanzu", 19], ["Wesly Obrian", 39]
];

const math7Yellow = [
  ["Antony Odhiambo", 40], ["Alvin Oyaro", 13], ["Alvin Praise", 14], ["Allan Oduor", 41],
  ["Alvera Helidah", 46], ["Ashley Achieng", 34], ["Beatrice Adhiambo", 39], ["Belinda Atieno", 23],
  ["Briannah Amondi", 37], ["Brian Onyango", 43], ["Barack Sirengo", 27], ["Bravin Ochieng", 47],
  ["Candy Allan", 86], ["Christine Hellen", 47], ["Cindy Alice", 27], ["Chrisphine Owiti", 54],
  ["Christian Kay", 33], ["Denzel Benard", 24], ["Don Henry", 26], ["David William", 33],
  ["Emmaculate Achieng", 34], ["Enock Onyango", 43], ["Emmanuel Ochieng", 39], ["Emelda Atieno", 41],
  ["Emmy Aoko", 33], ["Enos Duma", 66], ["Grace Adhiambo", 64], ["Grace Akoth", 20],
  ["Gloria Akinyi", 41], ["George Ochieng", 20], ["Joy Precious", 37], ["Joy Esther", 19],
  ["John Greg", 24], ["Jayden Keith", 23], ["Joseph Levy", 49], ["John Bravin", 10],
  ["Joshua Omondi", 34], ["Kimberly Ruth", 64], ["Linet Achieng", 26], ["Mike Amolo", 53],
  ["Mark Oywa", 74], ["Micheal Ochieng", 30], ["Martina Ochieng", 36], ["Natalie Lamira", 64],
  ["Nashon Okello", 24], ["Octavian Billy", 31], ["Phency Phaustine", 86], ["Precious Juddy", 53],
  ["Robinson Onyango", 4], ["Ronald Otieno", 51], ["Stacy Akinyi", 20], ["Sedela Charles", 61],
  ["Samuel Kibore", 17], ["Stancelauce Ouma", 17], ["Shaddy Prestone", 33], ["Vincent Derick", 20],
  ["Vitalis Alwal", 24], ["Vicker Williams", 47], ["Wesley Otieno", 69], ["Whitney Ashley", 20],
  ["Nelson Mwakima", 37]
];

const math7Violet = [
  ["Alvin Asego", 30], ["Amir Jayden", 49], ["Brandon Otieno", 31], ["Brian Otieno", 29],
  ["Bridgit Bukachi", 19], ["Christine Misnik", 9], ["Christabel Carren", 47], ["Cyndy Scophine", 56],
  ["Cynthia Adhiambo", 16], ["Evans Modest", 40], ["Evaluna Hainga", 36], ["Eunice Kariri", 20],
  ["Faith Akinyi", 31], ["Favour Irine", 37], ["Fabiola Odhiambo", 16], ["Gerald Omondi", 39],
  ["Gregory Isack", 31], ["Grivine Mike", 29], ["Happy Agnes", 34], ["Hendry Odhiambo", 23],
  ["Jane Sheryl", 10], ["Jane Auma", 9], ["Jevis Bruno", 43], ["Jared Denga", 20],
  ["Kelly Huizberg", 34], ["Lavin Adhiambo", 26], ["Leon Onyango", 37], ["Luis Odiawo", 34],
  ["Macrine Cindy", 53], ["Mary Shalty", 19], ["Malon Mike", 17], ["Melanie Akinyi", 30],
  ["Mellisa Godlizen", 29], ["Maryane Atieno", 21], ["Mercy Akinyi", 26], ["Nickesh Jackton", 20],
  ["Nicholas Ochieng", 26], ["Rita Anyango", 40], ["Robert Ochieng", 21], ["Ryan Omondi", 37],
  ["Ryan Otieno", 30], ["Rachel Nekesa", 19], ["Scarlet Amondi", 66], ["Samuel Otieno", 21],
  ["Stacy Agunda", 29], ["Shantel Adhiambo", 39], ["Treezer Tamara", 30], ["Trizah Angela", 39],
  ["Trivia James", 49], ["Tammuza Omamo", 26], ["Vincent Otieno", 30], ["Vallary Christine", 43],
  ["Valentine Pendo", 23], ["Wayne Otieno", 29], ["Weland Barack", 24]
];

const math8Orange = [
  ["Alisha Joy", 13], ["Adelaide Iminza", 38], ["Angel Owano", 14], ["Alvin Wakiaga", 12],
  ["Alice Kate", 44], ["Becky Atieno", 32], ["Brighton Otieno", 27], ["Daisy Sarah", 20],
  ["Dave Winstone", 10], ["Derrick Gift", 30], ["Derrick Onzare", 5], ["Derrick Sydney", 76],
  ["Desmond Elliot Odhiambo", 31], ["Desmond Elliot Otieno", 13], ["Eugene Onyango", 30],
  ["Fidel Andy", 48], ["Fidel Castro", 24], ["Felix Hyden", 13], ["Francis Gerald", 20],
  ["Floyd Atieno", 15], ["Gift Akoth", 11], ["Gyllian Adhiambo", 20], ["Genevive Blessing", 25],
  ["Grace Makungu", 13], ["Geoffry Griffins", 9], ["Henry Ochola", 57], ["Hope Abigael", 13],
  ["Isaac Ouma", 18], ["Izaka Okinyi", 21], ["John Junior", 9], ["Joy Blessing", 53],
  ["Joy Mary", 10], ["Joy Anne", 36], ["Joy Rackel", 43], ["Keyla Addah", 23],
  ["Kennedy Otieno", 16], ["Katrina Akinyi", 20], ["Lavin Akoth", 27], ["Letisha Auma", 12],
  ["Leila Agnes", 19], ["Louise Charles", 64], ["Mary Moraa", 9], ["Meril Akinyi", 21],
  ["Martin Skirtel", 41], ["Michael Jackson", 11], ["Michael Ouda", 56], ["Mathias Trevis", 13],
  ["Nicole Liz", 17], ["Nadia Nertalia", 21], ["Olgah Mellany", 20], ["Precious Nyangasi", 13],
  ["Purity Achieng", 17], ["Rose Moraa", 37], ["Rehan Eryl", 15], ["Rayan Stevenson", 23],
  ["Scholarstica Atieno", 19], ["Scholar Ketrine", 67], ["Sandra Bahati", 28], ["Stacy Akinyi", 20],
  ["Shania Atieno", 36], ["Stephany Achieng", 29], ["Stephany Adhiambo", 8], ["Tashley Rachelle", 36]
];

const out = {
  batch_number: "26-27-02-ET-SEL-001",
  sections: [
    sec("Grade 6", "Orange", "cre", cre6Orange),
    sec("Grade 7", "Blue", "mathematics", math7Blue),
    sec("Grade 7", "Orange", "mathematics", math7Orange),
    sec("Grade 7", "Yellow", "mathematics", math7Yellow),
    sec("Grade 7", "Violet", "mathematics", math7Violet),
    sec("Grade 8", "Orange", "mathematics", math8Orange)
  ]
};

const target = path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave7.json");
fs.writeFileSync(target, JSON.stringify(out, null, 2));
out.sections.forEach((s) => console.log(`${s.grade} / ${s.stream} / ${s.subject}: ${s.learners.length} rows`));
console.log("Wrote", target);

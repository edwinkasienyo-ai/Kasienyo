#!/usr/bin/env node
"use strict";
const fs = require("fs");
const path = require("path");

const agri = [
  ["Angle Atieno", 84], ["Agline Adhiambo", 65], ["Anabel Anyango", 85], ["Blessing Natasha", 78],
  ["Brianah Kageha", 81], ["Bahati Florence", 87], ["Benito Matina", 99], ["Beryl Akinyi", 52],
  ["Brandy Otieno", 93], ["Bravin Odhiambo", 51], ["Clinton Ochieng", 48], ["Clinton Omondi", 64],
  ["Daniel Owiti", 90], ["Denis Otieno", 26], ["Everline Adhiambo", 80], ["Evy Marion Akinyi", 96],
  ["Ezekiel Okech", 65], ["Emmanuel Sonelo", 80], ["Emmanuel Claude", 87], ["Faith Awino", 67],
  ["Fidel Ogada", 70], ["Fedinand Otayi", 78], ["Fabrigas Omondi", 67], ["Hilory Ojiwa", 78],
  ["Hezzy Odhiambo", 90], ["Hail Rayan", 58], ["Juliet Monet", 84], ["Jenifer Atieno", 73],
  ["Jimmy Owen", 89], ["James Omondi", 58], ["Joseph Oduor", 68], ["Joseph Elvis", 55],
  ["Joseph Onyango", 49], ["John Otieno", 89], ["Jacob Otieno", 99], ["Job Ochieng", 99],
  ["Keyla Angie", 93], ["Keyshia Minoj", 89], ["Kimberly Odhiambo", 70], ["Koch Nyok", 18],
  ["Lacrishion Atieno", 86], ["Mitchel Atieno", 84], ["Marvel Atieno", 53], ["Marion Shariz", 48],
  ["Maximriam Atieno", 89], ["Mary Adhiambo", 46], ["Mary Achieng", 70], ["Martin Omondi", 92],
  ["Nelly Dovine", 93], ["Nicole Atieno", 96], ["Precious Avilio", 68], ["Phemia Atieno", 95],
  ["Pauline Boyoni", 89], ["Rose Auma", 93], ["Rihanna Achieng", 87], ["Romick Wesley", 89],
  ["Rayan Odhiambo", 78], ["Shanttel Scarlet", 96], ["Sheryl Akinyi", 96], ["Standly Mulupi", 56],
  ["Violet Kamene", 24], ["Viola Akinyi", 74], ["Vincent Otieno", 86], ["Victor Angatia", 77],
  ["Trizer Achieng", 68], ["Tavia Tashley", 56], ["Vidahwhite Azwina", 87], ["Wesley Fransis", 80],
  ["Twayne Valine", 83]
];

const sst = [
  ["Angel Atieno", 66], ["Agline Adhiambo", 63], ["Annabel Anyango", 77], ["Bravin Odhiambo", 54],
  ["Brandy Otieno", 79], ["Blessing Natasha", 68], ["Brianna Kageha", 79], ["Bahati Florence", 94],
  ["Benita Martina", 97], ["Beryl Akinyi", 49], ["Dennis Otieno", 36], ["Daniel Owiti", 82],
  ["Everlyne Adhiambo", 73], ["Evy Marion Akinyi", 91], ["Ezekiel Oketch", 63], ["Emmanuel Claude", 89],
  ["Emmanuel Sonela", 84], ["Faith Awino", 75], ["Fidel Ogada", 56], ["Ferdinand Otoyi", 80],
  ["Fabrigas Omondi", 67], ["Hillary Ojiwa", 70], ["Hail Ryan", 47], ["Hezzy Odhiambo", 92],
  ["Juliet Monet", 81], ["Jenifer Atieno", 68], ["Jimmy Owen", 88], ["John Otieno", 5],
  ["Jacob Otieno", 76], ["Joseph Oduor", 79], ["Joseph Elvis", 44], ["Joseph Onyango", 60],
  ["James Omondi", 52], ["Job Ochieng", 97], ["Keyshia Minaj", 87], ["Keyla Anjie", 96],
  ["Lachrishian Atieno", 82], ["Martin Omondi", 90], ["Mitchelle Atieno", 91], ["Marvel Atieno", 52],
  ["Marion Shaniz", 43], ["Maxmiriam Atieno", 79], ["Mary Achieng", 78], ["Mary Adhiambo", 44],
  ["Nicole Atieno", 99], ["Nelly Davine", 90], ["Precious Avilia", 72], ["Phemia Akinyi", 93],
  ["Pauline Boyani", 77], ["Romick Wesley", 86], ["Ryan Odhiambo", 69], ["Rihanna Achieng", 71],
  ["Kach Nyok", 15], ["Shantel Scarlet", 90], ["Sheryl Akinyi", 98], ["Standley Mulupi", 62],
  ["Tevia Tashley", 47], ["Twayne Valine", 85], ["Victor Angatia", 82], ["Vincent Otieno", 86],
  ["Viola Akinyi", 68], ["Violet Kamene", 12], ["Trizer Achieng", 78], ["Rose Auma", 90],
  ["Kimberly Odhiambo", 74], ["Vidahwhite Aquina", 83], ["Wesley Francis", 70],
  ["Clinton Omondi", 58], ["Clinton Ochieng", 51]
];

const out = {
  batch_number: "26-27-02-ET-SEL-001",
  sections: [
    {
      grade: "Grade 9",
      stream: "Violet",
      subject: "agriculture",
      learners: agri.map(([name, mark]) => ({ name, mark }))
    },
    {
      grade: "Grade 9",
      stream: "Violet",
      subject: "social_studies",
      learners: sst.map(([name, mark]) => ({ name, mark }))
    }
  ]
};

const target = path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave6.json");
fs.writeFileSync(target, JSON.stringify(out, null, 2));
console.log("Wrote", target, "agri=", agri.length, "sst=", sst.length);

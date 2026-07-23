#!/usr/bin/env node
"use strict";
/**
 * Regression tests — structured component TOTAL/JUMLA/TOT calculation (Mode B).
 * Covers PP1/PP2, GRM/READ, LUG/KUS — full and partial entry cases.
 */
const {
  sumComponentParts,
  reconcileJoelCompositeMarksInMap,
  getColumnGroups
} = require("../src/services/joelOminoLearningAreaGroups");

let passed = 0;
let failed = 0;

function assertEq(label, actual, expected) {
  const ok = actual === expected || (Number(actual) === Number(expected) && !Number.isNaN(Number(actual)));
  if (ok) {
    passed += 1;
    console.log(`  PASS ${label}: ${actual}`);
  } else {
    failed += 1;
    console.error(`  FAIL ${label}: expected ${expected}, got ${actual}`);
  }
}

function totalCompForGroup(group) {
  return group.components.find((c) => c.total);
}

function testSumComponentParts() {
  console.log("\n--- sumComponentParts (shared backend) ---");
  const totalComp = { sumKeys: ["PP1", "PP2"], total: true };
  assertEq("PP1=31 PP2=12 → 43", sumComponentParts(totalComp, { PP1: 31, PP2: 12 }, "Grade 7"), 43);
  assertEq("PP1=5 PP2=5 → 10", sumComponentParts(totalComp, { PP1: 5, PP2: 5 }, "Grade 7"), 10);
  assertEq("PP1 only → 31", sumComponentParts(totalComp, { PP1: 31 }, "Grade 7"), 31);
  assertEq("PP2 only → 12", sumComponentParts(totalComp, { PP2: 12 }, "Grade 7"), 12);
  assertEq("blank → null", sumComponentParts(totalComp, {}, "Grade 7"), null);

  const grmTot = { sumKeys: ["grm", "read"], total: true };
  assertEq("GRM=22 READ=12 → 34", sumComponentParts(grmTot, { grm: 22, read: 12 }, "Grade 1"), 34);
  assertEq("GRM only → 22", sumComponentParts(grmTot, { grm: 22 }, "Grade 1"), 22);

  const lugJum = { sumKeys: ["lug", "kus"], total: true };
  assertEq("LUG=18 KUS=15 → 33", sumComponentParts(lugJum, { lug: 18, kus: 15 }, "Grade 1"), 33);
  assertEq("LUG only → 18", sumComponentParts(lugJum, { lug: 18 }, "Grade 1"), 18);
}

function testReconcileGrade1Literacy() {
  console.log("\n--- reconcileJoelCompositeMarksInMap Grade 1 Literacy ---");
  const grade = "Grade 1";
  const groups = getColumnGroups(grade);
  const litGroup = groups.find((g) => g.key === "literacy" || g.parentLa === "Literacy");
  if (!litGroup) {
    console.warn("  SKIP: Literacy group not found for Grade 1");
    return;
  }
  const totalComp = totalCompForGroup(litGroup);
  const grmLa = litGroup.components.find((c) => c.key === "grm")?.entryLa || "English Grammar";
  const readLa = litGroup.components.find((c) => c.key === "read")?.entryLa || "English Reading";
  const totLa = totalComp?.entryLa || "English Literature";

  let m = { [grmLa]: 22, [readLa]: 12 };
  m = reconcileJoelCompositeMarksInMap(m, grade);
  assertEq("GRM+READ → TOT", m[totLa], 34);

  m = { [grmLa]: 22 };
  m = reconcileJoelCompositeMarksInMap(m, grade);
  assertEq("GRM only → TOT", m[totLa], 22);
  assertEq("READ stays blank", m[readLa], undefined);
}

function testReconcileGrade1Kiswahili() {
  console.log("\n--- reconcileJoelCompositeMarksInMap Grade 1 Kiswahili ---");
  const grade = "Grade 1";
  const groups = getColumnGroups(grade);
  const kisGroup = groups.find((g) => /kiswahili/i.test(g.parentLa || ""));
  if (!kisGroup) {
    console.warn("  SKIP: Kiswahili group not found");
    return;
  }
  const totalComp = totalCompForGroup(kisGroup);
  const lugLa = kisGroup.components.find((c) => c.key === "lug")?.entryLa || "Kiswahili Lugha";
  const kusLa = kisGroup.components.find((c) => c.key === "kus")?.entryLa || "Kiswahili Kusoma";
  const jumLa = totalComp?.entryLa || "Kiswahili Jumla";

  let m = { [lugLa]: 18, [kusLa]: 15 };
  m = reconcileJoelCompositeMarksInMap(m, grade);
  assertEq("LUG+KUS → Jumla", m[jumLa], 33);

  m = { [lugLa]: 18 };
  m = reconcileJoelCompositeMarksInMap(m, grade);
  assertEq("LUG only → Jumla", m[jumLa], 18);
}

function testReconcileGrade7EnglishComposite() {
  console.log("\n--- reconcileJoelCompositeMarksInMap Grade 7 English/KSL (GRM+COMP) ---");
  const grade = "Grade 7";
  const cfg = require("../src/services/joelOminoLearningAreaGroups").getCompositeEntryConfig("English/KSL", grade);
  if (!cfg) {
    console.warn("  SKIP: English/KSL composite config not found for G7");
    return;
  }
  const grm = cfg.components.find((c) => c.key === "grm")?.entryLa || "English Grammar";
  const comp = cfg.components.find((c) => c.key === "comp")?.entryLa || "English Composition";
  const totalLa = cfg.components.find((c) => c.total)?.entryLa || "English Literature";

  let m = { [grm]: 31, [comp]: 12 };
  m = reconcileJoelCompositeMarksInMap(m, grade);
  assertEq("GRM=31 COMP=12 → TOT", m[totalLa], 43);

  m = { [grm]: 31 };
  m = reconcileJoelCompositeMarksInMap(m, grade);
  assertEq("GRM only → TOT", m[totalLa], 31);
}

function testReconcileIntegratedSciencePP12() {
  console.log("\n--- reconcileJoelCompositeMarksInMap Integrated Science PP1+PP2 ---");
  const grade = "Grade 7";
  const cfg = require("../src/services/joelOminoLearningAreaGroups").getCompositeEntryConfig("Integrated Science", grade);
  if (!cfg) {
    console.warn("  SKIP: Integrated Science composite not found");
    return;
  }
  const pp1 = cfg.components.find((c) => c.key === "pp1")?.entryLa || "Integrated Science Paper 1";
  const pp2 = cfg.components.find((c) => c.key === "pp2")?.entryLa || "Integrated Science Paper 2";
  const totalLa = cfg.components.find((c) => c.total)?.entryLa || "Integrated Science";

  let m = { [pp1]: 5, [pp2]: 5 };
  m = reconcileJoelCompositeMarksInMap(m, grade);
  assertEq("PP1=5 PP2=5 → Total", m[totalLa], 10);

  m = { [pp1]: 31, [pp2]: 12 };
  m = reconcileJoelCompositeMarksInMap(m, grade);
  assertEq("PP1=31 PP2=12 → Total", m[totalLa], 43);
}

testSumComponentParts();
testReconcileGrade1Literacy();
testReconcileGrade1Kiswahili();
testReconcileGrade7EnglishComposite();
testReconcileIntegratedSciencePP12();

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed > 0 ? 1 : 0);

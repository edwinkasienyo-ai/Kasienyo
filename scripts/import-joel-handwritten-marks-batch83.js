#!/usr/bin/env node
"use strict";

/**
 * Import handwritten mark sheets (photos) for Joel Omino Comprehensive School
 * into batch 26-27-02-ET-SEL-001 (id 83).
 *
 * English: PP1 -> English Grammar, PP2 -> English Composition, TOT -> English Literature.
 * Agriculture: single mark -> Agriculture and Nutrition (+ Agriculture alias).
 *
 * Usage:
 *   node scripts/import-joel-handwritten-marks-batch83.js --dry-run
 *   node scripts/import-joel-handwritten-marks-batch83.js
 *   node scripts/import-joel-handwritten-marks-batch83.js --section="Grade 8 / Orange / english"
 */

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");
const { sumComponentParts } = require("../src/services/joelOminoLearningAreaGroups");
const { purgeImportSourceFiles } = require("./utils/purgeImportSourceFile");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const DATA_FILE = path.join(__dirname, "data", "joel-handwritten-marks-batch83.json");
const DATA_FILE_WAVE2 = path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave2.json");
const DATA_FILE_WAVE3 = path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave3.json");
const DATA_FILE_WAVE4 = path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave4.json");
const DATA_FILE_WAVE5 = path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave5.json");
const DATA_FILE_WAVE6 = path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave6.json");
const DATA_FILE_WAVE7 = path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave7.json");
const DATA_FILE_WAVE8 = path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave8.json");
const DATA_FILE_WAVE9 = path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave9.json");
const DATA_FILE_WAVE9_IMAGES = path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave9-images.json");
const DATA_FILE_WAVE10 = path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave10.json");
const DATA_FILE_WAVE11 = path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave11.json");
const DATA_FILE_EXT = path.join(__dirname, "data", "joel-handwritten-marks-batch83-ext.json");

const ENGLISH_LAS = {
  pp1: "English Grammar",
  pp2: "English Composition",
  tot: "English Literature"
};
const AGRI_LAS = ["Agriculture and Nutrition", "Agriculture"];
const KISWAHILI_LAS = {
  pp1: "Kiswahili Lugha",
  pp2: "Kiswahili Insha",
  jum: "Kiswahili Jumla"
};
const INT_SCI_LAS = {
  pp1: "Integrated Science Paper 1",
  pp2: "Integrated Science Paper 2",
  tot: "Integrated Science"
};
const PRETECH_LA = "Pre-Technical Studies";
const SST_LA = "Social Studies";
const MATH_LA = "Mathematics";
const CRE_LA = "Christian Religious Education Activities";
const CREATIVE_ARTS_LAS = ["Creative Arts and Sports", "Creative Arts"];

/** Handwritten sheet name -> official register spelling (grade|stream|sheet). */
const SHEET_DB_ALIASES = {
  "Grade 8|Orange|DERRICK GIFT": "DERICK GBIFT",
  "Grade 8|Orange|DERRRICK ONSAIRE": "DERRICK ONSARE",
  "Grade 8|Orange|FIDEL ANDY": "ANDY FIDEL",
  "Grade 8|Orange|FIDEL CASTRO": "FIDEL CASTRO OMONDI",
  "Grade 8|Orange|LOUISE CHARLS": "LUOIS CHARLES",
  "Grade 8|Orange|NADRA HORTALIA": "NADIA NATALIA",
  "Grade 8|Orange|OLGAH MELLANY": "LGAH MELANY",
  "Grade 8|Blue|ALBON BROWN": "ALISON BROWN",
  "Grade 8|Blue|HOLYFILD OPONDO": "HOLIFIELD EVANDER",
  "Grade 8|Blue|ISAYA OGOLA": "ISAIAH OGOLLA",
  "Grade 8|Blue|LOREEN MYANGASI": "LAURINE NYANGASI",
  "Grade 8|Blue|MARYANNE WHITNEY": "MARY ANN WHITNEY",
  "Grade 8|Blue|MOELA AKINYI": "NOELA AKINYI",
  "Grade 8|Blue|POLLET ADHIAMBO": "POLLET ADHIAMBO",
  "Grade 8|Blue|RONALD DUMA": "RONALD OUMA",
  "Grade 8|Blue|ROBIN OTIENO": "ROBINS OTIENO",
  "Grade 8|Blue|RONEY ORANGA": "RONNY ORANGA",
  "Grade 8|Blue|SHADRACK DUMA": "SHADRACK OUMA",
  "Grade 8|Blue|SHERYL ACHIENG": "SHERIL ACHIENG",
  "Grade 8|Blue|STANLY OCHIENG": "STANLEY OCHIENG",
  "Grade 8|Blue|DAVIS OTIENO": "DEVIS OTIENO",
  "Grade 8|Blue|QUETY AWUOR": "QUETTY AWUOR",
  "Grade 8|Blue|EUGINE MEDDONE": "EUGINE NEWTONE",
  "Grade 8|Blue|GRIFFIN OTIENO": "GRIFFINS OTIENO",
  "Grade 8|Blue|GLAZON DAMIAN": "GLAZONE DAMIAN",
  "Grade 8|Blue|HILLARY OCHIENG": "HILARY OCHIENG",
  "Grade 8|Blue|MARIKO KLECHULI": "MARIKO WECHULI",
  "Grade 8|Blue|MARY LALETI": "MARY LALETY",
  "Grade 8|Blue|MYROSLAVE KLOSE": "MYROSLOY KLOSE",
  "Grade 8|Blue|MOSES ATENGA": "MOSES ATENGA",
  "Grade 8|Blue|NATALY ATIENO": "NATALIE ATIENO",
  "Grade 8|Blue|SHALOM ACHIENG": "SHANTEL SHALOM",
  "Grade 9|Yellow|AVRIL CATE": "AVRIL CATE ACHIENG",
  "Grade 9|Yellow|DOREEN OKOTCH": "DORINE ATIENO OKEC",
  "Grade 9|Yellow|FREDERICK BARTUKO": "FREDRICK BATUKE",
  "Grade 9|Yellow|FREDRICK BARTUKO": "FREDRICK BATUKE",
  "Grade 9|Yellow|TERAH OMORDI": "TERRA OMONDI",
  "Grade 9|Yellow|YODAR VOLEAR": "VONIA VEALER",
  "Grade 9|Orange|LINCON SEBESTIAN": "LINCON SEBASTIAN",
  "Grade 9|Orange|KEVIN OKOTH": "KEVINE OINDO",
  "Grade 9|Orange|ALEX OTIENO": "ALEX OTIENO",
  "Grade 9|Blue|BRANAM BRIGHTONE": "RANNAM BRIGHTON",
  "Grade 9|Blue|CLIDE AMONY": "CLYDE ANTONY",
  "Grade 9|Blue|GRANNIS NYAMBEKI": "GRANIS NYAMBEKI",
  "Grade 9|Blue|PALEK MOU ATEM": "PALEK MOU",
  "Grade 9|Blue|ERICK JUNIOR O": "ERICK JUNIOR OBILO",
  "Grade 9|Blue|NAPHTALI OTIENO": "NAFTALLY OTIENO",
  "Grade 9|Blue|NICOLE JACKY A": "NICOLE ATIENO",
  "Grade 9|Violet|BRIANA KAGOHA": "RIANA KAGEHA",
  "Grade 9|Violet|BRIANA KAGEHA": "RIANA KAGEHA",
  "Grade 9|Violet|KOCH NYOK": "KOCH NYOK ABIEM",
  "Grade 9|Violet|VIDAHWHITE AZWINA": "IDAH WHITE",
  "Grade 9|Yellow|AGAROT MOU": "AGOROT ATEM",
  "Grade 9|Yellow|DOREEN OCHUODHO": "DORINE ATIENO OCHU",
  "Grade 9|Yellow|DOREEN OKOTH": "DORINE ATIENO OKEC",
  "Grade 9|Yellow|MITCHELLE KHANDY": "MITCHEL KHENDY",
  "Grade 9|Yellow|BRIAN MARAO": "ARION MOSE",
  "Grade 9|Yellow|CEAL JOHN": "CECIL JOHN",
  "Grade 9|Yellow|DAVID OCHIENG": "DAVID OCHIENG",
  "Grade 9|Yellow|BYRON DACHI": "BYRONE DACHI",
  "Grade 9|Yellow|FREDRICK BATUKO": "FREDRICK BATUKE",
  "Grade 9|Yellow|JAMES TERENCE": "JAMES TERRENCE",
  "Grade 9|Yellow|JOHANES OTIENO": "JOHANES OTIENO",
  "Grade 9|Yellow|MIGUEL BETH OTIENO": "MIGUEL OTIENO",
  "Grade 9|Yellow|PEACE MURILLO": "PEACE NEVILE",
  "Grade 9|Yellow|ROSY OGUTU": "ROONEY OGUTU",
  "Grade 9|Yellow|SHARLOT LOHAN": "SHARLET LOHAN",
  "Grade 9|Yellow|TOBBY RONNY": "TOBBY RENNY",
  "Grade 9|Yellow|TERAH OMONDI": "TERRA OMONDI",
  "Grade 9|Yellow|VICTOR ADIDI": "VICTORY ADIDI",
  "Grade 9|Yellow|VOTE VIDNEY SMITH": "VIDNEY SMITH",
  "Grade 9|Yellow|VONIA VOLEAR": "VONIA VEALER",
  "Grade 9|Yellow|ZELMA ADHIAMBO": "TELMA ADHIAMBO",
  "Grade 9|Orange|BRAMY WAREN": "BRAMMY WARREN",
  "Grade 9|Orange|FRANCE OSANA": "EVANS OMONDI",
  "Grade 9|Orange|FRANCE ODHIAMBO": "EVANS ODHIAMBO",
  "Grade 9|Orange|KEVIN OLOTH": "KEVINE OINDO",
  "Grade 9|Orange|LEILO DAVINE": "LEILA PAVINE AKINYI",
  "Grade 9|Orange|MAGRET JOEL": "MARGARET JAEL",
  "Grade 9|Orange|COLLIENCE OCHIENG": "COLLINS OCHIENG",
  "Grade 9|Orange|BRAVLO NICOLE": "BRAVIA NICOLE",
  "Grade 9|Orange|CINDY BERYL": "CINDY BERYL",
  "Grade 9|Orange|JUDITH MORRA": "JUDITH MORAA",
  "Grade 9|Orange|GILOUNE ANYANGO": "GLORINE ANYANGO",
  "Grade 9|Orange|HANS GODWIN": "HANNS GODWIN",
  "Grade 9|Orange|KOFI ANNAN": "KOFFI ANNAN",
  "Grade 9|Orange|LAVENDO ATIENO": "LAVENDER ATIENO",
  "Grade 9|Orange|POLICAP OCHIENG": "POLICUP OCHIENG",
  "Grade 9|Orange|PAUL OCHIENG": "PAUL OKINYI",
  "Grade 9|Orange|RONNEY ODUOR": "RONNY ODUOR",
  "Grade 9|Orange|SELFIY AKINYI": "SELFRY AKINYI",
  "Grade 9|Orange|SHARLET ACHIENG": "SHALATE ACHIENG",
  "Grade 9|Orange|TEDDY TECKS": "TEDDY JECKS",
  "Grade 9|Orange|VIVIEN ROXY": "VIVIEN ROZYL",
  "Grade 9|Orange|VONDROL OTERI": "VANDICAL OTERI",
  "Grade 9|Orange|WAYNE JUMO": "WAYNE JUMA",
  "Grade 9|Orange|WINNEY AKINYI": "WINNIE AKINYI",
  "Grade 9|Orange|ANGELA VALENCIA": "ANGELA VALENCIA",
  "Grade 9|Orange|AGNES ANGILA": "ANGNES ANGILA",
  "Grade 9|Orange|ANSELM KISIA": "ANSLEM KIZIA",
  "Grade 9|Orange|ANSELM KIZIAH": "ANSLEM KIZIA",
  "Grade 9|Orange|ANSLEM KIZIA": "ANSLEM KIZIA",
  "Grade 9|Orange|KEVIN GADO": "KEVINE OINDO",
  "Grade 9|Orange|KEVIN DINDO": "KEVINE OINDO",
  "Grade 9|Orange|KEVIN OINDO": "KEVINE OINDO",
  "Grade 9|Orange|EVANCE OSANO": "EVANS OMONDI",
  "Grade 9|Orange|EVANCE ODHIAMBO": "EVANS ODHIAMBO",
  "Grade 9|Orange|ANN LINCY": "ANN LINCY",
  "Grade 9|Orange|LEILA PARRIN": "LEILA PAVINE AKINYI",
  "Grade 9|Orange|LEILA PAVINE": "LEILA PAVINE AKINYI",
  "Grade 9|Orange|MAGROT JAEL": "MARGARET JAEL",
  "Grade 9|Orange|POUL OKIRYI": "PAUL OKINYI",
  "Grade 9|Orange|POLYCUP OCHIENG": "POLICUP OCHIENG",
  "Grade 9|Orange|SAMUEL BAAIBO": "SAMUEL BAZIBO",
  "Grade 9|Orange|SELDRY AKINYI": "SELFRY AKINYI",
  "Grade 9|Orange|TIMOTHY OORTI": "TIMOTHY OWITI",
  "Grade 9|Orange|VIVION ROSYL": "VIVIEN ROZYL",
  "Grade 9|Orange|VENDICAL OTERI": "VANDICAL OTERI",
  "Grade 9|Orange|JOAN PONDO": "JOAN PENDO",
  "Grade 9|Orange|CINDY BERIL": "CINDY BERYL",
  "Grade 9|Orange|FLORANCE ACHIENG": "FLORENCE ACHIENG",
  "Grade 9|Orange|HANS GODWINS": "HANNS GODWIN",
  "Grade 9|Violet|LOCH NYOCK": "KOCH NYOK ABIEM",
  "Grade 9|Blue|TRIZAH AGULU": "TRIZA AGUTU",
  "Grade 9|Violet|KEYLA ANIE": "KEILA ANGIE",
  "Grade 9|Violet|KAYLA ANGIE": "KEILA ANGIE",
  "Grade 9|Violet|VIDAHWHITE ASWINA": "VIDAH WHITE",
  "Grade 9|Violet|EMANUEL CLOUDE": "EMMANUEL CLAUDE",
  "Grade 9|Violet|ANGLE ATIENO": "ANGEL ATIENO",
  "Grade 9|Violet|ANGEL ATIENO": "ANGEL ATIENO",
  "Grade 9|Violet|ANABEL ANYANGO": "ANNABEL ANYANGO",
  "Grade 9|Violet|BRIANAH KAGEHA": "BRIANNA KAGEHA",
  "Grade 9|Violet|BENITO MATINA": "BENITA MARTINA",
  "Grade 9|Violet|DENIS OTIENO": "DENNIS OTIENO",
  "Grade 9|Violet|EVERLINE ADHIAMBO": "EVERLYNE ADHIAMBO",
  "Grade 9|Violet|EMMANUEL TONELA": "EMMANUEL SONELA",
  "Grade 9|Violet|EMMANUEL SONELO": "EMMANUEL SONELA",
  "Grade 9|Violet|EZEKIEL OKECH": "EZEKIEL OKETCH",
  "Grade 9|Violet|FEDINAND OTAYI": "FERDINAND OTOYI",
  "Grade 9|Violet|HILORY OJIWA": "HILLARY OJIWA",
  "Grade 9|Violet|HAIL RAYAN": "HAIL RYAN",
  "Grade 9|Violet|KEYLA ANGIE": "KEILA ANGIE",
  "Grade 9|Violet|KEYSHIA MINOJ": "KEYSHIA MINAJ",
  "Grade 9|Violet|KACH NYOK": "KOCH NYOK ABIEM",
  "Grade 9|Violet|LACRISHION ATIENO": "LACRISHIAN ATIENO",
  "Grade 9|Violet|LACHRISHIAN ATIENO": "LACRISHIAN ATIENO",
  "Grade 9|Violet|MITCHEL ATIENO": "MITCHELLE ATIENO",
  "Grade 9|Violet|MARION SHARIZ": "MARION SHANIZ",
  "Grade 9|Violet|MAXIMRIAM ATIENO": "MAXMIRIAM ATIENO",
  "Grade 9|Violet|NELLY DOVINE": "NELLY DAVINE",
  "Grade 9|Violet|PRECIOUS AVILIO": "PRECIOUS AVILIA",
  "Grade 9|Violet|PHEMIA ATIENO": "PHEMIA AKINYI",
  "Grade 9|Violet|PAULINE BOYONI": "PAULINE BOYANI",
  "Grade 9|Violet|RAYAN ODHIAMBO": "RYAN ODHIAMBO",
  "Grade 9|Violet|SHANTTEL SCARLET": "SHANTEL SCARLET",
  "Grade 9|Violet|STANDLY MULUPI": "STANDLEY MULUPI",
  "Grade 9|Violet|TRIZER ACHIENG": "TRIZER ACHIENG",
  "Grade 9|Violet|TAVIA TASHLEY": "TEVIA TASHLEY",
  "Grade 9|Violet|VIDAHWHITE AQUINA": "IDAH WHITE",
  "Grade 9|Violet|EVY MARION AKINYI": "EVY MARION",
  "Grade 9|Violet|FABRIGRAS OMANDI": "FABRIGAS OMONDI",
  "Grade 9|Violet|IVY MARIAN": "EVY MARION",
  "Grade 9|Violet|KEISHIA MINAGI": "KEYSHIA MINAJ",
  "Grade 9|Violet|TRACYNE VALINA": "TWAYNE VALINE",
  "Grade 9|Violet|VIOLETTE AWOIRA": "VIOLET KAMENE",
  "Grade 9|Violet|WESLEY FRANSIS": "WESLEY FRANCIS",
  "Grade 9|Violet|KEYLA ANJIE": "KEILA ANGIE",
  "Grade 9|Violet|EVY MARION": "EVY MARION",
  "Grade 8|Orange|DERRICK ONZARE": "DERRICK ONSARE",
  "Grade 8|Orange|DERRICK GIFT": "DERICK GBIFT",
  "Grade 8|Orange|FIDEL ANDY": "ANDY FIDEL",
  "Grade 8|Orange|LOUISE CHARLES": "LUOIS CHARLES",
  "Grade 8|Orange|NADIA NERTALIA": "NADIA NATALIA",
  "Grade 8|Orange|OLGAH MELLANY": "LGAH MELANY",
  "Grade 8|Orange|MICHAEL OUDA": "MICHAEL OUDA",
  "Grade 7|Blue|MESHACK JUMA": "MESHACK JUMA",
  "Grade 7|Violet|HENDRY ODHIAMBO": "HENDRY ODHIAMBO",
  "Grade 6|Orange|MESHAK ODHIAMBO": "MESHAK ODHIAMBO",
  "Grade 6|Orange|CATHRINE AKINYI": "CATHERINE AKINYI",
  "Grade 6|Orange|MICHEAL JOSEPH": "MICHAEL JOSEPH",
  "Grade 6|Orange|GURINE AINCA": "GURINE AINCA",
  "Grade 6|Orange|DAVID BUCKEVEYA": "DAVID BUCKEVEYA",
  "Grade 8|Orange|DERRRICK ONSAIRE": "DERRICK ONSARE",
  "Grade 9|Yellow|AGOROL MA": "AGOROT ATEM",
  "Grade 9|Yellow|AGOROT MOU": "AGOROT ATEM",
  "Grade 9|Yellow|LIZI AM": "LIZI AM",
  "Grade 9|Yellow|LIZZI ANN": "LIZI AM",
  "Grade 9|Yellow|ARION MORE": "ARION MOSE",
  "Grade 9|Yellow|CHRISTINE LAVENDER": "CHRISTINE LAVENDAR",
  "Grade 9|Yellow|MATCHELLO KHONDY": "MITCHEL KHENDY",
  "Grade 9|Yellow|MAXWEL ODHIAMBO": "MAXWELL ODHIAMBO",
  "Grade 9|Yellow|ROSE MARY ATIENO": "ROSEMARY ATIENO",
  "Grade 9|Yellow|RAYMOND POTTER": "RAYMOND PETER",
  "Grade 9|Yellow|YONIA VELLAR": "VONIA VEALER",
  "Grade 9|Yellow|LAVENDER CHRISTINE": "CHRISTINE LAVENDAR",
  "Grade 9|Yellow|ZADDOCK OTIENO": "ZADOCK OTIENO",
  "Grade 9|Yellow|JAMES TORRENCE": "JAMES TERRENCE",
  "Grade 9|Blue|GRANNIS NYAMBEKI": "GRANIS NYAMBEKI",
  "Grade 9|Blue|BRONINE OBAMA": "BROMINE OBAMA",
  "Grade 9|Blue|LEONHENRY OMONDI": "LEON HENRY OMONDI",
  "Grade 9|Blue|FIDELIS OMULLO": "FIDELIS OMULO",
  "Grade 9|Violet|BRARIN ODHIAMBO": "BRAVIN ODHIAMBO",
  "Grade 9|Violet|BRIANA KAGOHA": "RIANA KAGEHA",
  "Grade 9|Violet|BRIANA KAGEHA": "RIANA KAGEHA",
  "Grade 9|Violet|BLESSING NANTASHA": "BLESSING NATASHA",
  "Grade 9|Violet|BENITO MATINA": "BENITA MARTINA",
  "Grade 9|Violet|DENIS OTIENO": "DENNIS OTIENO",
  "Grade 9|Violet|EMMANUEL JONELA": "EMMANUEL SONELA",
  "Grade 9|Violet|EVMARION AKINYI": "EVY MARION",
  "Grade 9|Violet|EVYMARION AKINYI": "EVY MARION",
  "Grade 9|Violet|FERDINAND OTOYI": "FERDINAND OTOYI",
  "Grade 9|Violet|KEYRHIA MINAJ": "KEYSHIA MINAJ",
  "Grade 9|Violet|KEYLA ANGIO": "KEYLA ANJIE",
  "Grade 9|Violet|LORISHIAN ATIENO": "LACRISHIAN ATIENO",
  "Grade 9|Violet|MARREL ATIENO": "MARVEL ATIENO",
  "Grade 9|Violet|MAXMIRIAM ATIENO": "MAXMIRIAM ATIENO",
  "Grade 9|Violet|NELLY DARINE": "NELLY DAVINE",
  "Grade 9|Violet|PHANIA AKINYI": "PHEMIA AKINYI",
  "Grade 9|Violet|RIHANA ACHIENG": "RIHANNA ACHIENG",
  "Grade 9|Violet|STANLEY MULUPI": "STANDLEY MULUPI",
  "Grade 9|Violet|TEVIA TARHLEY": "TEVIA TASHLEY",
  "Grade 9|Yellow|AGORET MAU": "AGOROT ATEM",
  "Grade 9|Yellow|AGORAL MAU": "AGOROT ATEM",
  "Grade 9|Yellow|AGARET MARU": "AGOROT ATEM",
  "Grade 9|Yellow|AGARAT MOU": "AGOROT ATEM",
  "Grade 9|Yellow|AVARIL CARTE": "AVRIL CATE ACHIENG",
  "Grade 9|Yellow|APRIL CATE": "AVRIL CATE ACHIENG",
  "Grade 9|Yellow|BRIAN MUTUMA": "BRIAN MUCHUMA",
  "Grade 9|Yellow|BOAZ ABLYA": "BOAZ OTIENO",
  "Grade 9|Yellow|BOAZ ABIYA": "BOAZ OTIENO",
  "Grade 9|Yellow|BYRON SACHI": "BYRONE DACHI",
  "Grade 9|Yellow|DOREEN ATIENO OCHUALHO": "DORINE ATIENO OCHU",
  "Grade 9|Yellow|DOREEN ATIENO OKETCH": "DORINE ATIENO OKEC",
  "Grade 9|Yellow|DOREEN OCHUONTHO": "DORINE ATIENO OCHU",
  "Grade 9|Yellow|DOREEN OKETCH": "DORINE ATIENO OKEC",
  "Grade 9|Yellow|LIZI ANN ACHIENG": "LIZI AM",
  "Grade 9|Yellow|MITCHELLE KHENDY ODHIAMBO": "MITCHEL KHENDY",
  "Grade 9|Yellow|MITCHELLE KHERDY": "MITCHEL KHENDY",
  "Grade 9|Yellow|MITCHELLE KHONDY": "MITCHEL KHENDY",
  "Grade 9|Yellow|MITCHOLLE KHANDY": "MITCHEL KHENDY",
  "Grade 9|Yellow|NONIA VILLEAR": "VONIA VEALER",
  "Grade 9|Yellow|RONNY OGUTA": "ROONEY OGUTU",
  "Grade 9|Yellow|TEDDY RONNY": "TOBBY RENNY",
  "Grade 9|Yellow|VANIA VELEAR": "VONIA VEALER",
  "Grade 9|Yellow|VETE VIDNEY SMITH": "VIDNEY SMITH",
  "Grade 9|Yellow|VICTOR ADADI": "VICTORY ADIDI",
  "Grade 9|Yellow|VONCIA VELEAR": "VONIA VEALER",
  "Grade 9|Yellow|YODAR VOLCAR": "VONIA VEALER",
  "Grade 9|Yellow|CHRISTIAN OMURINA": "CHRISTIAN OMUSINA",
  "Grade 9|Yellow|ALLAN AURTHER": "ALLAN ARTHUR",
  "Grade 9|Yellow|CEALE TABITHA": "CECIL TABITHA",
  "Grade 9|Yellow|LIZI JAMES TERENCE": "JAMES TERRENCE",
  "Grade 9|Orange|ACE IRREG": "ACE IRREG.",
  "Grade 9|Orange|AGNES ANGILIA": "ANGNES ANGILA",
  "Grade 9|Orange|ANALEM KRAIA": "ANSLEM KIZIA",
  "Grade 9|Orange|ANCELM KIERA": "ANSLEM KIZIA",
  "Grade 9|Orange|ANGELA VALERIAN": "ANGELA VALENCIA",
  "Grade 9|Orange|ANDICAL OTERI": "VANDICAL OTERI",
  "Grade 9|Orange|IVIEN ROZYL": "VIVIEN ROZYL",
  "Grade 9|Orange|RAMMY WARREN": "BRAMMY WARREN",
  "Grade 9|Violet|VICTOR ANATIA": "VICTOR ANGATIA",
  "Grade 9|Violet|VIDAH AZWINA": "IDAH WHITE",
  "Grade 9|Violet|VIDAHWHITE ARROINA": "IDAH WHITE",
  "Grade 9|Violet|VIDAWHITE AZVINA": "IDAH WHITE",
  "Grade 9|Violet|VINCENT DHENO": "VINCENT OTIENO",
  "Grade 9|Violet|VIOLET KAMERE": "VIOLET KAMENE",
  "Grade 9|Violet|BENITA MATINA": "BENITA MARTINA",
  "Grade 9|Violet|BRIANA KAGEMA": "BRIANNA KAGEHA",
  "Grade 9|Violet|KEYCHIA MINGI": "KEYSHIA MINAJ",
  "Grade 9|Violet|SHERYL AKINIYI": "SHERYL AKINYI",
  "Grade 9|Violet|ROCH NYOCK": "KOCH NYOK ABIEM",
  "Grade 9|Blue|PALEX MOU ATEM": "PALEK MOU ATEM",
  "Grade 9|Yellow|AGORAT MAU": "AGOROT ATEM",
  "Grade 9|Yellow|AGORET MOU": "AGOROT ATEM",
  "Grade 9|Yellow|LIZI AM": "LIZI AM",
  "Grade 9|Yellow|ARRON MORE": "ARION MOSE",
  "Grade 9|Blue|BRANAM BRIGHTONE": "RANNAM BRIGHTON",
  "Grade 9|Blue|NICOLE JACKY A": "NICOLE ATIENO",
  "Grade 9|Blue|ERICK JUNIOR O": "ERICK JUNIOR OBILO",
  "Grade 9|Blue|FIDELLIS OMULLO": "FIDELIS OMULO"
};

function numOrNull(v) {
  if (v == null || v === "" || v === "-") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function englishTotal(pp1, pp2, grade) {
  const resolved = {};
  if (numOrNull(pp1) != null) resolved.grm = numOrNull(pp1);
  if (numOrNull(pp2) != null) resolved.comp = numOrNull(pp2);
  return sumComponentParts(
    { sumKeys: ["grm", "comp"] },
    resolved,
    grade
  );
}

function kiswahiliTotal(pp1, pp2, grade) {
  const resolved = {};
  if (numOrNull(pp1) != null) resolved.lug = numOrNull(pp1);
  if (numOrNull(pp2) != null) resolved.ins = numOrNull(pp2);
  return sumComponentParts({ sumKeys: ["lug", "ins"] }, resolved, grade);
}

function intSciTotal(pp1, pp2, grade) {
  const resolved = {};
  if (numOrNull(pp1) != null) resolved.pp1 = numOrNull(pp1);
  if (numOrNull(pp2) != null) resolved.pp2 = numOrNull(pp2);
  return sumComponentParts({ sumKeys: ["pp1", "pp2"] }, resolved, grade);
}

function tokens(name) {
  return normalizeName(name).split(/\s+/).filter((t) => t.length > 1);
}

function scoreNameMatch(want, cand) {
  const a = tokens(want);
  const b = tokens(cand);
  if (!a.length || !b.length) return 0;
  if (normalizeName(want) === normalizeName(cand)) return 1;
  const set = new Set(a);
  let shared = 0;
  b.forEach((t) => { if (set.has(t)) shared += 1; });
  let score = shared / Math.max(a.length, b.length);
  if (a[a.length - 1] === b[b.length - 1]) score += 0.15;
  if (a[0] === b[0]) score += 0.1;
  return Math.min(1, score);
}

function aliasKey(grade, stream, name) {
  return `${grade}|${stream}|${normalizeName(name)}`;
}

function resolveSheetName(name, grade, stream) {
  return SHEET_DB_ALIASES[aliasKey(grade, stream, name)] || name;
}

function matchLearner(name, stream, grade, pool) {
  const resolvedName = resolveSheetName(name, grade, stream);
  const parsed = { full_name: resolvedName, stream, grade };
  let exact = matchParsedLearnerToDb(parsed, pool);
  if (exact) {
    return { learner: exact, how: resolvedName !== name ? "alias" : "exact", score: 1, resolvedName };
  }

  const rev = resolvedName.split(/\s+/);
  if (rev.length >= 2) {
    const reversed = `${rev[rev.length - 1]} ${rev.slice(0, -1).join(" ")}`;
    exact = matchParsedLearnerToDb({ full_name: reversed, stream, grade }, pool);
    if (exact) return { learner: exact, how: "reversed", score: 1, resolvedName: reversed };
  }

  const wantLast = tokens(resolvedName).slice(-1)[0];
  let best = null;
  let bestScore = 0;
  for (const l of pool) {
    const candLast = tokens(l.full_name).slice(-1)[0];
    if (wantLast && candLast && wantLast !== candLast) continue;
    let s = scoreNameMatch(resolvedName, l.full_name);
    if (String(l.stream || "").toLowerCase() === String(stream).toLowerCase()) s += 0.08;
    if (s > bestScore) {
      bestScore = s;
      best = l;
    }
  }
  if (best && bestScore >= 0.68) {
    return { learner: best, how: "fuzzy", score: bestScore, resolvedName };
  }
  return { learner: null, how: "unmatched", score: bestScore, resolvedName };
}

function titleCaseName(name) {
  return String(name || "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

async function createMissingLearner(institutionId, name, grade, stream, dryRun) {
  const fullName = titleCaseName(name);
  const tk = normalizeName(name).split(/\s+/).filter(Boolean);
  const gNum = String(grade).replace(/\D/g, "") || "0";
  const streamCode = String(stream || "Blue").charAt(0).toUpperCase();
  const adm = `JOC/G${gNum}/${streamCode}/${String(Date.now()).slice(-6)}`;
  const base = {
    institution_id: institutionId,
    full_name: fullName,
    first_name: titleCaseName(tk[0] || ""),
    middle_name: tk.length > 2 ? titleCaseName(tk.slice(1, -1).join(" ")) : "",
    last_name: titleCaseName(tk[tk.length - 1] || tk[0] || ""),
    admission_number: adm,
    birth_certificate_number: `BC/${adm}`,
    date_of_admission: "2026-01-06",
    grade,
    form_name: grade,
    stream,
    nationality: "Kenyan",
    status: "Active",
    year_joined: 2026,
    term_joined: "Term 1"
  };
  if (dryRun) return { id: 0, full_name: fullName, admission_number: adm, grade, stream, created: true };
  const { filterRowByTableColumns } = require("../src/utils/tableColumns");
  const insertRow = await filterRowByTableColumns("learners", base);
  const cols = Object.keys(insertRow);
  const res = await query(
    `INSERT INTO learners (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    cols.map((c) => insertRow[c])
  );
  return { id: Number(res.insertId), full_name: fullName, admission_number: adm, grade, stream, created: true };
}

async function resolveBatch(institutionId, batchNumber) {
  const forcedId = Number(process.env.JOEL_ET_BATCH_ID || 56);
  if (forcedId) {
    const byId = await query(
      `SELECT id, batch_number, grade, term, exam_session, academic_year
       FROM exam_batch_numbers WHERE institution_id=? AND id=? LIMIT 1`,
      [institutionId, forcedId]
    );
    if (byId[0]?.id) return byId[0];
  }
  const rows = await query(
    `SELECT id, batch_number, grade, term, exam_session, academic_year
     FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [institutionId, batchNumber]
  );
  if (!rows[0]?.id) {
    const { resolveBatchRow } = require("../src/utils/batchNumberFormat");
    const alt = await resolveBatchRow(query, institutionId, batchNumber);
    if (alt?.id) return alt;
    throw new Error(`Batch not found: ${batchNumber}`);
  }
  return rows[0];
}

async function loadLearners(institutionId) {
  return query(
    `SELECT id, full_name, admission_number, grade, form_name, stream
     FROM learners WHERE institution_id=? AND status='Active'`,
    [institutionId]
  );
}

async function ensureRegistration(institutionId, batchId, learner, grade, stream) {
  const byBatch = await query(
    `SELECT id FROM exam_candidate_registrations
     WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
    [institutionId, batchId, learner.id]
  );
  if (byBatch[0]?.id) return Number(byBatch[0].id);

  const bySession = await query(
    `SELECT id, batch_id FROM exam_candidate_registrations
     WHERE institution_id=? AND learner_id=? AND session_id=1 LIMIT 1`,
    [institutionId, learner.id]
  );
  if (bySession[0]?.id) {
    const regId = Number(bySession[0].id);
    if (Number(bySession[0].batch_id) !== Number(batchId)) {
      await query(
        `UPDATE exam_candidate_registrations
         SET batch_id=?, grade=?, stream=?, learner_name=?, status='registered', updated_at=NOW()
         WHERE id=? AND institution_id=?`,
        [batchId, grade, stream, learner.full_name, regId, institutionId]
      );
    }
    return regId;
  }

  try {
    const res = await query(
      `INSERT INTO exam_candidate_registrations
       (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [
        institutionId, batchId, learner.id, learner.full_name,
        learner.admission_number || "", grade, stream, "registered", 1
      ]
    );
    return Number(res.insertId);
  } catch (e) {
    if (/duplicate/i.test(String(e?.message || e))) {
      const again = await query(
        `SELECT id FROM exam_candidate_registrations
         WHERE institution_id=? AND learner_id=? AND session_id=1 LIMIT 1`,
        [institutionId, learner.id]
      );
      if (again[0]?.id) return Number(again[0].id);
    }
    throw e;
  }
}

async function upsertMark(institutionId, batchId, learnerId, regId, la, marks, dryRun, meta) {
  if (dryRun || marks == null) return;
  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=NULL, entered_by=VALUES(entered_by),
       status='entered', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [
      institutionId, batchId, learnerId, regId, la, marks, null, USER_ID, "entered",
      JSON.stringify({ source: "import-joel-handwritten-marks-batch83", ...meta })
    ]
  );
}

function sectionKey(sec) {
  return `${sec.grade} / ${sec.stream} / ${sec.subject}`;
}

function filterPool(all, grade, stream) {
  return all.filter((l) => {
    const g = l.grade || l.form_name || "";
    if (g !== grade && !String(g).startsWith(grade.replace("Grade ", "Grade "))) return false;
    return String(l.stream || "").toLowerCase() === String(stream).toLowerCase();
  });
}

async function importSection(sec, ctx) {
  const { institutionId, batchId, allLearners, dryRun } = ctx;
  const pool = filterPool(allLearners, sec.grade, sec.stream);
  const summary = {
    section: sectionKey(sec),
    grade: sec.grade,
    stream: sec.stream,
    subject: sec.subject,
    rows: sec.learners.length,
    matched: 0,
    fuzzy: 0,
    unmatched: [],
    created: [],
    marks_written: 0,
    skipped_blank: 0
  };

  for (const row of sec.learners) {
    let m = matchLearner(row.name, sec.stream, sec.grade, pool);
    let learner = m.learner;
    if (!learner && !dryRun && !process.argv.includes("--no-create")) {
      const created = await createMissingLearner(institutionId, row.name, sec.grade, sec.stream, false);
      learner = created;
      pool.push(learner);
      summary.created.push({ sheet: row.name, db: created.full_name, id: created.id });
      m = { how: "created", score: 1, resolvedName: created.full_name };
    } else if (!learner && dryRun) {
      summary.unmatched.push({
        name: row.name,
        resolved: m.resolvedName,
        best_score: Math.round((m.score || 0) * 100) / 100,
        note: "will create on apply"
      });
      continue;
    } else if (!learner) {
      summary.unmatched.push({ name: row.name, resolved: m.resolvedName, best_score: Math.round((m.score || 0) * 100) / 100 });
      continue;
    }
    if (m.how === "fuzzy" || m.how === "alias" || m.how === "reversed") summary.fuzzy += 1;
    summary.matched += 1;

    const regId = dryRun ? 0 : await ensureRegistration(
      institutionId, batchId, learner, sec.grade, sec.stream
    );
    const meta = { section: sectionKey(sec), sheet_name: row.name, db_name: learner.full_name, match: m.how };

    if (sec.subject === "english") {
      const pp1 = numOrNull(row.pp1);
      const pp2 = numOrNull(row.pp2);
      if (pp1 == null && pp2 == null) {
        summary.skipped_blank += 1;
        continue;
      }
      if (pp1 != null) {
        await upsertMark(institutionId, batchId, learner.id, regId, ENGLISH_LAS.pp1, pp1, dryRun, meta);
        summary.marks_written += 1;
      }
      if (pp2 != null) {
        await upsertMark(institutionId, batchId, learner.id, regId, ENGLISH_LAS.pp2, pp2, dryRun, meta);
        summary.marks_written += 1;
      }
      const tot = englishTotal(pp1, pp2, sec.grade);
      if (tot != null) {
        await upsertMark(institutionId, batchId, learner.id, regId, ENGLISH_LAS.tot, tot, dryRun, meta);
        summary.marks_written += 1;
      }
    } else if (sec.subject === "agriculture") {
      const mark = numOrNull(row.mark);
      if (mark == null) {
        summary.skipped_blank += 1;
        continue;
      }
      for (const la of AGRI_LAS) {
        await upsertMark(institutionId, batchId, learner.id, regId, la, mark, dryRun, meta);
        summary.marks_written += 1;
      }
    } else if (sec.subject === "kiswahili") {
      const pp1 = numOrNull(row.pp1);
      const pp2 = numOrNull(row.pp2);
      if (pp1 == null && pp2 == null) {
        summary.skipped_blank += 1;
        continue;
      }
      if (pp1 != null) {
        await upsertMark(institutionId, batchId, learner.id, regId, KISWAHILI_LAS.pp1, pp1, dryRun, meta);
        summary.marks_written += 1;
      }
      if (pp2 != null) {
        await upsertMark(institutionId, batchId, learner.id, regId, KISWAHILI_LAS.pp2, pp2, dryRun, meta);
        summary.marks_written += 1;
      }
      const jum = numOrNull(row.jum) ?? kiswahiliTotal(pp1, pp2, sec.grade);
      if (jum != null) {
        await upsertMark(institutionId, batchId, learner.id, regId, KISWAHILI_LAS.jum, jum, dryRun, meta);
        summary.marks_written += 1;
      }
    } else if (sec.subject === "integrated_science") {
      const pp1 = numOrNull(row.pp1);
      const pp2 = numOrNull(row.pp2);
      if (pp1 == null && pp2 == null) {
        summary.skipped_blank += 1;
        continue;
      }
      if (pp1 != null) {
        await upsertMark(institutionId, batchId, learner.id, regId, INT_SCI_LAS.pp1, pp1, dryRun, meta);
        summary.marks_written += 1;
      }
      if (pp2 != null) {
        await upsertMark(institutionId, batchId, learner.id, regId, INT_SCI_LAS.pp2, pp2, dryRun, meta);
        summary.marks_written += 1;
      }
      const tot = intSciTotal(pp1, pp2, sec.grade);
      if (tot != null) {
        await upsertMark(institutionId, batchId, learner.id, regId, INT_SCI_LAS.tot, tot, dryRun, meta);
        summary.marks_written += 1;
      }
    } else if (sec.subject === "pre_technical") {
      const mark = numOrNull(row.mark);
      if (mark == null) {
        summary.skipped_blank += 1;
        continue;
      }
      await upsertMark(institutionId, batchId, learner.id, regId, PRETECH_LA, mark, dryRun, meta);
      summary.marks_written += 1;
    } else if (sec.subject === "social_studies") {
      const mark = numOrNull(row.mark);
      if (mark == null) {
        summary.skipped_blank += 1;
        continue;
      }
      await upsertMark(institutionId, batchId, learner.id, regId, SST_LA, mark, dryRun, meta);
      summary.marks_written += 1;
    } else if (sec.subject === "mathematics") {
      const mark = numOrNull(row.mark);
      if (mark == null) {
        summary.skipped_blank += 1;
        continue;
      }
      await upsertMark(institutionId, batchId, learner.id, regId, MATH_LA, mark, dryRun, meta);
      summary.marks_written += 1;
    } else if (sec.subject === "cre") {
      const mark = numOrNull(row.mark);
      if (mark == null) {
        summary.skipped_blank += 1;
        continue;
      }
      await upsertMark(institutionId, batchId, learner.id, regId, CRE_LA, mark, dryRun, meta);
      summary.marks_written += 1;
    } else if (sec.subject === "creative_arts") {
      const mark = numOrNull(row.mark);
      if (mark == null) {
        summary.skipped_blank += 1;
        continue;
      }
      for (const la of CREATIVE_ARTS_LAS) {
        await upsertMark(institutionId, batchId, learner.id, regId, la, mark, dryRun, meta);
        summary.marks_written += 1;
      }
    }
  }

  return summary;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const sectionFilter = process.argv.find((a) => a.startsWith("--section="))?.split("=").slice(1).join("=") || "";
  const gradeFilter = process.argv.find((a) => a.startsWith("--grade="))?.split("=").slice(1).join("=") || "";
  const waveOnly = process.argv.find((a) => a.startsWith("--wave="))?.split("=")[1] || "";

  let data = { batch_number: "26-27-02-ET-SEL-001", sections: [] };
  if (waveOnly === "9" && fs.existsSync(DATA_FILE_WAVE9)) {
    data = JSON.parse(fs.readFileSync(DATA_FILE_WAVE9, "utf8"));
  } else if (waveOnly === "10" && fs.existsSync(DATA_FILE_WAVE10)) {
    data = JSON.parse(fs.readFileSync(DATA_FILE_WAVE10, "utf8"));
  } else if (waveOnly === "11" && fs.existsSync(DATA_FILE_WAVE11)) {
    data = JSON.parse(fs.readFileSync(DATA_FILE_WAVE11, "utf8"));
  } else if (fs.existsSync(DATA_FILE)) {
    data = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } else if (!waveOnly) {
    throw new Error(`Data file missing: ${DATA_FILE}`);
  }
  let sections = [...(data.sections || [])];
  if (waveOnly === "6" && fs.existsSync(DATA_FILE_WAVE6)) {
    sections = JSON.parse(fs.readFileSync(DATA_FILE_WAVE6, "utf8")).sections || [];
  } else if (waveOnly === "7" && fs.existsSync(DATA_FILE_WAVE7)) {
    sections = JSON.parse(fs.readFileSync(DATA_FILE_WAVE7, "utf8")).sections || [];
  } else if (waveOnly === "8" && fs.existsSync(DATA_FILE_WAVE8)) {
    sections = JSON.parse(fs.readFileSync(DATA_FILE_WAVE8, "utf8")).sections || [];
  } else if (waveOnly === "9" && fs.existsSync(DATA_FILE_WAVE9)) {
    sections = JSON.parse(fs.readFileSync(DATA_FILE_WAVE9, "utf8")).sections || [];
  } else if (waveOnly === "10" && fs.existsSync(DATA_FILE_WAVE10)) {
    sections = JSON.parse(fs.readFileSync(DATA_FILE_WAVE10, "utf8")).sections || [];
  } else if (waveOnly === "11" && fs.existsSync(DATA_FILE_WAVE11)) {
    sections = JSON.parse(fs.readFileSync(DATA_FILE_WAVE11, "utf8")).sections || [];
  } else {
  if (fs.existsSync(DATA_FILE_WAVE2)) {
    const wave2 = JSON.parse(fs.readFileSync(DATA_FILE_WAVE2, "utf8"));
    sections = sections.concat(wave2.sections || []);
  }
  if (fs.existsSync(DATA_FILE_WAVE3)) {
    const wave3 = JSON.parse(fs.readFileSync(DATA_FILE_WAVE3, "utf8"));
    sections = sections.concat(wave3.sections || []);
  }
  if (fs.existsSync(DATA_FILE_WAVE4)) {
    const wave4 = JSON.parse(fs.readFileSync(DATA_FILE_WAVE4, "utf8"));
    sections = sections.concat(wave4.sections || []);
  }
  if (fs.existsSync(DATA_FILE_WAVE5)) {
    const wave5 = JSON.parse(fs.readFileSync(DATA_FILE_WAVE5, "utf8"));
    sections = sections.concat(wave5.sections || []);
  }
  if (fs.existsSync(DATA_FILE_WAVE6)) {
    const wave6 = JSON.parse(fs.readFileSync(DATA_FILE_WAVE6, "utf8"));
    sections = sections.concat(wave6.sections || []);
  }
  if (fs.existsSync(DATA_FILE_WAVE7)) {
    const wave7 = JSON.parse(fs.readFileSync(DATA_FILE_WAVE7, "utf8"));
    sections = sections.concat(wave7.sections || []);
  }
  if (fs.existsSync(DATA_FILE_WAVE8)) {
    const wave8 = JSON.parse(fs.readFileSync(DATA_FILE_WAVE8, "utf8"));
    sections = sections.concat(wave8.sections || []);
  }
  if (fs.existsSync(DATA_FILE_WAVE9)) {
    const wave9 = JSON.parse(fs.readFileSync(DATA_FILE_WAVE9, "utf8"));
    sections = sections.concat(wave9.sections || []);
  }
  if (fs.existsSync(DATA_FILE_WAVE10)) {
    const wave10 = JSON.parse(fs.readFileSync(DATA_FILE_WAVE10, "utf8"));
    sections = sections.concat(wave10.sections || []);
  }
  if (fs.existsSync(DATA_FILE_WAVE11)) {
    const wave11 = JSON.parse(fs.readFileSync(DATA_FILE_WAVE11, "utf8"));
    sections = sections.concat(wave11.sections || []);
  }
  if (fs.existsSync(DATA_FILE_EXT)) {
    const ext = JSON.parse(fs.readFileSync(DATA_FILE_EXT, "utf8"));
    sections = sections.concat(ext.sections || []);
  }
  // Photo sheets (Jul 2026) — highest priority overrides for G9 Maths/CRE/Pre-tech/SST
  if (fs.existsSync(DATA_FILE_WAVE9_IMAGES)) {
    const wave9img = JSON.parse(fs.readFileSync(DATA_FILE_WAVE9_IMAGES, "utf8"));
    sections = sections.concat(wave9img.sections || []);
  }
  }
  if (gradeFilter) {
    sections = sections.filter((s) => String(s.grade || "") === gradeFilter);
    if (!sections.length) throw new Error(`No sections for grade: ${gradeFilter}`);
  }
  if (sectionFilter) {
    sections = sections.filter((s) => sectionKey(s).toLowerCase() === sectionFilter.toLowerCase());
    if (!sections.length) throw new Error(`No section matching: ${sectionFilter}`);
  }

  console.log(`[IMIS] Handwritten marks import — batch ${data.batch_number}, institution #${JOEL_INST} (${dryRun ? "DRY-RUN" : "APPLY"})`);
  console.log(`[IMIS] Sections: ${sections.length}, total rows: ${sections.reduce((n, s) => n + s.learners.length, 0)}`);

  const batch = await resolveBatch(JOEL_INST, data.batch_number);
  const batchId = Number(batch.id);
  console.log(`[IMIS] Batch #${batchId}: ${batch.batch_number}`);

  const allLearners = await loadLearners(JOEL_INST);
  console.log(`[IMIS] Active learners in DB: ${allLearners.length}`);

  const ctx = { institutionId: JOEL_INST, batchId, allLearners, dryRun };
  const results = [];
  for (const sec of sections) {
    const r = await importSection(sec, ctx);
    results.push(r);
    console.log(`\n--- ${r.section} ---`);
    console.log(`  Rows: ${r.rows}  Matched: ${r.matched}  Alias/Fuzzy: ${r.fuzzy}  Created: ${(r.created || []).length}  Pending: ${r.unmatched.length}`);
    console.log(`  Marks to write: ${r.marks_written}  Skipped blank: ${r.skipped_blank}`);
    if (r.created?.length) r.created.forEach((c) => console.log(`  + CREATED: ${c.sheet} -> ${c.db}`));
    if (r.unmatched.length) {
      r.unmatched.forEach((u) => console.log(`  ! PENDING: ${u.name} (${u.note || u.resolved || ""} best=${u.best_score})`));
    }
  }

  const totalUnmatched = results.reduce((n, r) => n + r.unmatched.length, 0);
  if (totalUnmatched && dryRun) {
    console.log(`\n[IMIS] ${totalUnmatched} learner(s) will be created on apply (unless --no-create).`);
  }
  if (totalUnmatched && !dryRun && process.argv.includes("--no-create") && sectionFilter) {
    throw new Error(`${totalUnmatched} unmatched learners — aborting (--no-create).`);
  }

  const reportPath = path.join(__dirname, "data", `joel-handwritten-import-report${dryRun ? "-dryrun" : ""}.json`);
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify({ batch_id: batchId, dry_run: dryRun, results }, null, 2));
  console.log(`\n[IMIS] Report: ${reportPath}`);

  if (dryRun) {
    console.log("\n[IMIS] DRY-RUN complete — re-run without --dry-run to apply.");
    process.exit(0);
  }

  if (waveOnly) {
    console.log("\n[IMIS] Wave import complete (post-sync skipped for isolated wave).");
    process.exit(0);
  }

  if (!process.argv.includes("--skip-audit")) {
  console.log("[IMIS] Running composite audit (apply totals)…");
  const { spawnSync } = require("child_process");
  const audit = spawnSync(
    process.execPath,
    [path.join(__dirname, "audit-joel-composite-full.js"), "--apply", "--active-batch"],
    { cwd: path.join(__dirname, ".."), stdio: "inherit", env: process.env }
  );
  if (audit.status !== 0) console.warn("[IMIS] Composite audit exited with code", audit.status);
  } else {
    console.log("[IMIS] Composite audit skipped (--skip-audit).");
  }

  console.log("[IMIS] Incremental moderation + merit…");
  if (!process.argv.includes("--skip-moderation")) {
    try {
      const wf = require("../src/services/examWorkflowPipelineService");
      await wf.processModeration(query, JOEL_INST, batchId, { incremental: true }, USER_ID).catch((e) => {
        console.warn("  moderation:", e?.message || e);
      });
      await wf.generateMeritList(query, JOEL_INST, batchId, USER_ID).catch((e) => {
        console.warn("  merit:", e?.message || e);
      });
    } catch (e) {
      console.warn("[IMIS] Skipped moderation/merit sync:", e?.message || e);
    }
  } else {
    console.log("  (skipped — run moderation/merit from dashboard or omit --skip-moderation)");
  }

  console.log("\n[IMIS] DONE.");
  const sourceFiles = process.argv
    .filter((a) => /^(?:--pdf=|--photo=|--image=|--source=)/.test(a))
    .map((a) => a.split("=").slice(1).join("="))
    .filter(Boolean);
  if (sourceFiles.length) {
    purgeImportSourceFiles({ files: sourceFiles, dryRun: false });
  }
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Import failed:", err.message || err);
  process.exit(1);
});

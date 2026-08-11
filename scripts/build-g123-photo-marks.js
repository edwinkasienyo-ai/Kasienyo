#!/usr/bin/env node
"use strict";
/**
 * Build G1–3 handwritten end-term photo marks JSON for batch 26-27-02-ET-SEL-001.
 * Transcribed from Joel Omino Primary School mark sheets (Jul 2026).
 *
 * Usage: node scripts/build-g123-photo-marks.js
 * Output: scripts/data/g123-photo-marks-et2026.json
 */
const fs = require("fs");
const path = require("path");
const { normalizeName } = require("../src/services/joelOminoPdfParser");

const OUT = path.join(__dirname, "data", "g123-photo-marks-et2026.json");

function numOrNull(v) {
  if (v == null || v === "" || v === "*") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : null;
}

/** sixth → env when opts.env; omit env/hyg for HYG-only sheets (G1 Violet, G3 Orange) */
function L(name, gra, com, lug, insh, mat, sixth, opts = {}) {
  const row = { name: String(name).trim() };
  for (const [k, v] of [
    ["gra", gra],
    ["com", com],
    ["lug", lug],
    ["insh", insh],
    ["mat", mat]
  ]) {
    const n = numOrNull(v);
    if (n != null) row[k] = n;
  }
  if (opts.env) {
    const e = numOrNull(sixth);
    if (e != null) row.env = e;
  }
  return row;
}

function parseBlock(text, opts) {
  return String(text || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split("|");
      const name = parts[0];
      const marks = parts.slice(1).map((p) => (p === "*" ? null : p === "" ? null : p));
      while (marks.length < 6) marks.push(null);
      return L(name, ...marks, opts);
    });
}

function dedupeSection(learners) {
  const seen = new Map();
  for (const row of learners) {
    const k = normalizeName(row.name);
    if (!k) continue;
    seen.set(k, row);
  }
  return [...seen.values()];
}

function buildSection(grade, stream, blocks, opts) {
  return { grade, stream, learners: dedupeSection(blocks.flatMap((b) => parseBlock(b, opts))) };
}


const G1V = `
ANTONIO OTIENO|52|40|58|38|91
ALVIN ONDICHO|54|38|60|40|91
ADRIAN SAMUEL|40|38|48|28|67
ALVIN OCHIENG|54|38|58|36|97
ANDREW WILES|50|38|54|38|82
BRIAN ONYANGO|50|38|60|34|82
BECKY GIWAN|46|40|58|40|73
BLESSING RADELIA|52|34|56|36|88
BLESSING PAMELA|52|38|58|32|82
CATHERINE AKINYI|50|36|58|38|82
CLARENCE GEORGE|24|24|20|6|64
CONCLATE JOY|50|38|52|38|85
CALEB SAM|40|32|44|34|88
DESMOND PETER|46|16|34|16|67
DAVID HANINGTON|42|30|40|12|82
DAVID ODHIAMBO|42|12|26|12|52
ENOCK DALVINE|20|30|50|26|45
ELOHIM AZOR|12|20|32|24|36
EVELYNE TALIA|46|34|60|40|73
GRACIOUS JOY|40|34|58|34|61
GYSEL ATIENO|40|38|44|18|52
GIANNE ARIEL|48|38|50|32|76
HILLARY RONALD|28|24|28|14|39
HURLEY NYAMACHE|46|38|38|22|82
HENRY ISAAC|30|38|36|30|55
HIMAYA KATIBA|48|30|44|12|61
IAN KIRAINI|42|40|58|40|91
JENIPHER APIYO|48|38|56|38|88
JANE SCORVIA|38|34|40|30|55
JOHN TERRY|46|32|50|26|67
JOUVIN ODHIAMBO|24|32|38|22|88
JEACON WAILER|52|32|56|28|91
JOSEPH OMONDI|16|6|6|4|42
JAMES WILLIAM|48|38|58|36|94
JACKSON OTIENO|36|26|34|6|67
JABALI PEDAN|46|36|50|36|85
JAKE HILLARY|58|38|60|36|100
JOY PRECIOUS|42|34|52|30|70
KIMBERLY SHARLET|8|32|20|16|48
LUPEDE IRAM|46|32|32|10|64
LUCY DAVINE|52|28|50|26|91
LISA HARRIET|12|20|14|4|30
MAYA LIZ|50|40|60|38|82
MARBLINE CARLINE|48|32|52|18|88
MARION APEL|32|38|58|36|82
MARLIN KEILAH|46|35|44|38|61
MARY BAHATI|48|38|54|34|64
MARY AWUOR|40|32|48|6|73
MICHAEL JOSEPH|38|22|28|8|67
NICOLE DREXLER|56|40|60|38|91
OCTAVIO VALARIA|42|38|44|36|76
PARTRIC JERRY|34|20|18|12|55
PATIENCE LAWRENCE|6|12|12|14|18
RUEBEN OTIENO|30|38|56|38|85
RAYAN DIVIA|26|24|14|16|21
RICHARD JAYDEN|14|8|14|10|27
RAY MICHAEL|56|40|54|34|100
SHANTEL NYAMBEKI|52|40|58|40|100
SHEY MITCHEL|56|40|60|40|94
SHIRLEY ANNE|60|40|60|40|97
SIMON PETER|38|38|54|36|73
SOPHY PRECIOUS|48|28|52|6|70
SHANTY MAYA|46|38|56|40|91
TALIA AUMA|32|32|52|8|76
TEMMY JOY|54|40|58|40|94
TAVLEEN JERRENY|36|26|36|8|67
TAMARA ESTHER|48|28|32|18|70
WINSTON OMONDI|48|38|58|34|61
WESLEY KINGS|52|38|52|28|64
`;

const G1Y = `
AMRIT ZAWADI|50|38|36|38|73|82
BERNICE MAYA|30|24|12|30|52|52
BILLY JAYDEN|*|4|*|6|*|*
BLACKSTONES SALOME|40|34|24|38|55|82
BLESSING ATIENO|48|40|44|40|67|96
BRENDA ATIENO|36|28|36|22|32|58
BRIGHTON BAHATI|42|22|26|12|37|48
CATE BEATRICE|22|28|16|12|34|54
CATHERINE ACHIENG|*|6|*|4|*|*
CHARLES DAWIN|30|4|54|2|55|58
DAVIS TITO|46|38|44|38|79|96
DEBRA STEPHANY|*|28|*|14|*|*
DIVA DIVINE|38|38|36|36|81|68
ELAVELZEN VERA|32|32|32|30|31|78
ELLY KELVIN|30|30|18|38|22|32
EUNICE ACHIENG|44|36|38|38|61|68
EURALIA AKIRTI|42|36|44|38|46|84
FIDEL CASTRO|30|40|10|32|34|50
FLORENCE BLESSING|48|40|46|40|37|72
GABRIEL HAGI|*|14|*|12|*|*
GAVIN DECLAN|42|32|40|32|40|76
GIFT EMERIZA|32|20|14|8|22|44
IAN RYAN|8|4|6|4|25|38
IVINITA ANYANGO|40|24|32|12|43|60
JACKY KEYLER|52|36|56|40|52|86
JAYDEN MARK|1|14|6|6|1|8
JEREMY PHILIP|20|34|28|18|37|64
JERETIN RENNER|32|32|36|28|40|78
JESMIN JENTRIX|48|38|52|36|67|92
JOAN ADHIAMBO|34|36|40|40|35|62
JOSHUA OMONDI|58|38|52|38|94|100
KIM FIDELIA|46|34|46|40|64|88
KIMBERLY SOLEY|20|24|28|2|37|76
LIAM SIMON|54|40|50|38|85|96
LISA IMANI|34|36|52|10|49|66
MARK TYLER|30|36|26|12|34|52
MARY PRECIOUS|*|4|*|2|*|*
MEGHAN ACHIENG|48|40|46|38|76|76
MELVITS DEBRA|34|32|38|12|52|76
MERCY CATHERINE|12|34|10|10|22|44
MILDRED ACHIENO|30|28|34|14|46|64
MORGAN ONYANGO|26|26|22|4|19|30
MOSES OKIDA|46|38|48|40|79|98
NASHON OCHIENG|44|38|46|38|70|100
NATALI GRACE|*|34|*|38|*|*
NEEMA HADASSAH|54|38|50|36|58|88
NEVILE JOEL|36|38|32|34|58|62
PRECIOUS GIFT|10|20|18|4|34|58
PRINCESS ATIN|44|38|24|40|73|88
PRINCESS NATASHA|44|40|44|38|37|64
RASHFORD MACHIO|32|34|22|16|34|52
RAY FAVOUR|42|30|40|36|46|78
RUTHELIZABETH ACHIENG|28|14|8|12|25|22
SALA LETICIA|32|40|34|38|40|84
SALIMA TARATI|58|40|56|40|85|100
SAMUEL OTIENO|2|26|6|12|10|10
SHALICE TRATA|1|10|10|8|16|6
SHANTEL AKINYI|40|34|32|36|43|70
SHANTEL PRECIOUS|36|30|38|12|88|84
TALIA PRECIOUS|46|38|44|38|82|98
TALIA CHARLICE|30|28|44|6|37|62
TEDDY REMMY|38|37|28|34|43|54
TRAVIS WILLSTANLEY|12|12|8|8|22|32
TIBIATIAN ACHIENG|20|16|22|22|16|32
VELVIN VENDOR|38|36|46|40|61|80
WAYNE ONYANGO|48|38|50|40|67|98
SYPROSE ATIENO|40|28|30|10|49|56
ADAMS ODHIAMBO|32|16|22|16|37|50
`;

const G2Y = `
Aldone Manasseh|46|32|36|36|85
Allison Atieno|54|36|38|36|58
Angella Mogaka|52|36|44|34|73
Annette Atieno|20|34|12|18|43
Arvin Poulsen|16|30|18|14|25
Ashley Bianca|48|38|46|32|79
Audrey Stephanie|32|20|20|24|31
Blaise Trevor|14|16|18|10|31
Blessing Audrey|50|36|34|32|70
Blessing Shallel|58|40|52|40|70
Bob Omondi|10|22|12|8|22
Brenda Adhiambo|28|18|24|20|52
Bruno Skatel|56|38|40|32|67
Benedict Otieno|54|40|44|26|82
Claudia Queen|6|26|12|10|10
Daniel Ochieng|24|18|14|6|43
Darrell Alphine|58|40|46|38|52
Davine Sweema|22|2|4|2|19
Edward Munuka|22|24|12|12|37
Edwin Hazard|42|32|32|32|67
Elijah Jayram|58|40|44|36|82
Emmanuel Ochieng|48|38|40|38|73
Emmanuel Williams|30|34|26|34|31
Ephrahim Johnson|24|28|18|4|28
Eshan Opijo|30|30|26|30|31
Esther Amani|36|6|22|2|55
Favia Candy|14|12|8|12|31
Falcon Ochieng|38|30|38|32|61
Felix Junior|4|8|18|2|10
Festus Clause|48|40|42|34|85
Gabriella Gift|40|32|14|24|46
Gemlex Odhiambo|38|28|24|22|49
Gift Arian|50|36|44|30|64
Hellen Adisa|34|34|24|32|31
Hydrine Helline|58|38|50|38|97
Humphrey Tilian|42|38|46|36|58
Habil Kendra|36|30|24|12|64
Jasmine Salma|52|32|38|34|94
Joseph Nirel|26|8|16|10|31
Joseph Otieno|8|2|10|6|25
Joshua Onyango|16|26|14|24|25
Junior Akadonit|40|34|38|32|79
Kyla Jacqueen|42|36|20|36|37
Lebron Oketch|40|32|20|30|64
Liam Jayden|24|30|34|30|34
Lucy Adhiambo|4|2|6|16|16
Macos Milan|52|40|34|34|67
Martina Abuge|16|22|14|20|25
Mary Atieno|26|36|24|30|49
Mary Magdalene|40|34|32|32|55
Maryanne Akinyi|4|16|10|24|25
Maryanne Apondi|40|32|28|34|49
Maxwel Ochieng|32|32|28|24|64
Merceline Adhiambo|48|40|28|30|79
Mercy Camila|40|32|20|32|28
Micheal Ryan|50|34|40|34|67
Mirriam Kemunto|54|34|40|30|73
Moses Collins|46|40|42|28|88
Patience Shantel|46|28|28|16|61
Rachel Christine|16|30|22|34|34
Roseline Achieng|34|26|18|30|46
Ronzo Mellanie|56|38|44|34|73
Ruth Blessing|50|36|42|34|82
Sharlot Sue|54|40|40|34|85
Sheldrick Mikel|44|28|24|16|49
Stacy Adhiambo|22|30|22|22|34
Sydney Brilliant|38|26|16|12|55
Tiffany Adhiambo|4|4|8|4|16
Tiffany Georgette|50|34|24|26|64
Van Kamau|34|2|6|2|55
Velsie Akinyi|38|22|32|22|55
Whitney Akinyi|54|36|40|36|85
Whitney Tricia|56|36|38|26|79
Yanick Kimick|52|32|38|32|76
`;

const G2O = `
Alicia Akinyi Kim|52|36|34|34|72|84
Ashley Joy|46|36|46|32|58|74
Amelia Akinyi|22|32|28|10|31|50
Atlanta Bruna|58|40|52|38|79|88
Adrian Ochieng|32|36|36|34|70|74
Andy Nashon|4|4|0|4|13|16
Belinda Brania|42|18|18|16|34|52
Brighton Dickens|44|32|30|30|61|68
Brandon Slendy|36|32|30|30|49|62
Benter Adongo|54|24|34|22|55|70
catherine Adhiambo|40|36|24|28|28|66
Cecilia carol|22|26|14|26|19|86
Cecil Odhiambo|22|30|10|16|43|34
collins Mike|40|38|42|26|88|80
Darren Blessing|50|34|36|34|72|68
Dean Denzel|56|38|40|34|97|86
faith Emmy Barak|52|36|46|34|67|90
faith suzzan|54|40|44|34|82|74
Felicia Anyango|44|24|18|8|49|52
Grace Hope|32|13|10|10|25|60
Georgina Achieno|54|40|48|36|91|88
Garvin Keter|42|28|26|26|49|74
Isaac Sheltone|12|20|6|4|25|16
Jael Akinyi|26|26|22|2|31|34
Janet Natasha|10|6|14|0|19|32
James Rico|12|4|6|4|43|48
James Japheth|38|38|38|34|79|78
John Henry|4|2|0|4|10|20
Justine Narilan|36|34|30|34|76|64
Jibtil Radous|12|2|8|0|85|36
Jemelhaius Racer|44|34|26|34|49|58
Kelly Owino|14|16|4|6|7|10
Kingsley Angelo|24|10|14|12|25|32
Linda Branice|56|38|50|34|79|86
Leticia Amanda|56|36|42|26|85|96
Lindsay Amara|50|34|46|36|79|90
Liz Crecencia|44|36|46|36|58|76
Leris Miltone|38|38|12|28|55|44
Mary Pamela|18|8|12|6|43|36
Mitchell Purity|58|38|38|38|79|82
Marion Jenipher|58|36|38|36|64|82
Menzel Recheal|44|34|28|30|40|62
Micheal Odhiambo|22|30|12|20|31|38
Natasha Atieno|56|20|24|28|67|54
Natalie Wairimu|58|36|50|32|70|90
Neema Kibali|56|32|36|36|43|72
Nesta charles|52|38|50|38|88|84
Nimrod Kieran|28|26|18|22|49|34
Princess Gloria|44|32|28|34|52|54
Patrick Favour|46|36|40|36|82|80
Pharel Klicklife|16|34|12|24|28|38
Richard Odhiambo|46|40|40|34|79|80
Rexin Bravin|40|34|42|38|46|66
Ryan Babu H|36|30|24|36|49|60
Sandra Mitchell|14|2|14|0|40|34
Sunny Angel|28|8|18|2|46|30
Shannel Breffy|42|32|38|38|61|78
Shannice Angella|46|36|34|32|49|80
Snowline Marla|48|38|36|34|55|72
Stephanie Shania|34|32|26|38|52|58
Shauna Angella|42|30|28|34|55|74
Samuel Otieno|14|14|14|12|43|24
Shalim John|38|10|12|8|76|50
Scerer Dwayne|46|36|38|34|67|86
Titania Kennedy|50|40|44|36|85|76
Talia Marion|54|34|44|38|82|84
Tommy Alvin|8|20|8|4|16|30
Vincent Ochieng|56|34|38|34|72|76
Zanet Akoth|56|36|40|36|58|84
Zwena Tasha|50|18|18|2|25|36
Zachary Zawadi|56|40|50|38|88|98
Zeph Salma|44|32|22|34|61|66
`;

const G3Y_A = `
MARY VALARY|40|30|38|36|82|94
NIVIA AWINO|26|6|12|12|34|56
MAURICE OCHIENG|50|26|50|32|79|86
PATIENCE VICTORIA|46|28|30|32|67|76
POLICAP JUNIOR|36|32|24|30|73|88
PETER JUNIOR|46|36|46|34|94|94
REBECCA ROSE|16|20|14|10|31|38
RANNY RIYA|34|34|26|24|70|54
REAGAN ANUNGA|34|36|38|36|79|90
SHALLET HELLEN|36|40|46|40|67|96
SELIN DION|46|36|44|36|85|92
STEPHANY EDITH|42|30|36|28|70|90
SHANIM ACHIENG|20|2|20|4|70|82
SHAMIM MELISSA|44|28|36|30|61|84
SEREANA ACHIENG|40|30|36|32|76|90
STACY HELLENA|48|36|52|38|91|90
SHELIAN ATIENO|36|24|46|26|82|60
SHALIN DALI|16|6|8|6|28|46
SHANTEL ACHIENG|38|38|50|36|76|86
SUNRISE DAVID|44|34|44|40|91|92
STANLEY WILLIAM|48|38|50|36|82|88
TALIA MALLEN|46|36|48|40|85|86
TRIZA AMINA|38|34|36|34|64|94
TRISHIA FATIMA|26|16|20|14|37|60
TYRA MARY|16|18|20|30|46|40
VALLARY ACHIENG|44|32|48|40|82|84
WESLY CENICK|46|26|48|32|96|74
ZARY AKINYI|6|8|26|18|46|82
MELANY ACHIENG|50|38|54|38|91|92
`;

const G3Y_B = `
ALICE OGIECHI|52|40|46|38|70|86
ANDY ASHLEY|52|38|50|40|85|94
ALWEL ACUEL|34|34|34|38|55|84
ASHLEY NOEL|46|38|54|40|88|92
ADRIANA AUDRY|32|38|36|38|52|76
ALICIA SHALLEI|38|26|38|32|46|64
ASHLEY ACHIENG. O|40|24|42|34|52|88
APRIL ADHIAMBO|30|24|20|34|55|58
ASHAVIN DAVID|14|18|26|24|49|60
BENTAZEL NASI|48|34|32|40|91|96
BLESSING TIFFANY|40|24|36|32|73|86
BARACK POLO|48|38|46|40|37|80
CAROL AMANDA|36|24|28|34|88|58
CARLOS FERNANDO|48|36|56|40|61|90
CHRISTIAN ODERO|26|32|20|28|58|56
DAPHINE BILLWIZ|46|26|46|34|82|90
DENZEL JAVU|42|20|32|30|70|80
DANIEL ANDREU|32|24|46|32|67|72
ESTER JAEL|50|40|46|40|70|84
EDWIN ZEDEKIAH|40|30|42|36|58|82
DANIEL OCHIENG. OYI|42|24|46|30|67|82
EMMANUEL OMONDI|50|36|48|40|79|90
FAVOUR KADZO|52|38|56|38|88|94
FAITH MERAB|52|28|52|36|91|94
ELORA JENIFA|30|26|40|36|73|76
FAIDA VIOLA|46|32|44|36|82|92
FERDINAND ISAAC|36|26|50|34|61|82
FRANK OMONDI|16|20|16|28|46|54
FAVOUR ERNESTUS|30|32|36|36|64|80
GILBERT INONDA|48|34|48|38|82|92
GEORGE FRANCIS|42|28|46|28|64|88
MELANY AKINYI|50|38|54|38|91|92
IBRAHIM OTIENO|54|36|50|38|85|90
KARISHA TIBERIOUS|8|22|2|10|58|40
JOY NATECHO|42|32|50|40|82|96
JOY NYABOKE|52|34|52|38|91|92
JOY PRECIOUS|14|12|20|24|43|42
JUNE AKINYI|50|30|40|40|67|90
JANE GRACE|56|36|54|40|88|96
JANEL HARRIET|36|28|26|34|64|82
JEREMY OCHIENG|18|12|22|34|55|38
JARED MARAGA|40|28|42|36|70|74
JOHNSON OCHIENG|34|30|34|34|79|88
JOHN MILTON|32|30|40|36|49|86
JAYDEN HENRY|18|18|12|28|31|34
KATE KELLY|46|32|44|40|76|84
KERRY YVET|22|22|20|20|70|74
LEAH SHANIZ|40|28|50|28|73|86
LENCER BRENDA|36|30|44|38|90|88
MERLIN WHITNEY|46|34|46|40|70|84
`;

const G3V_A = `
Adriana Sandra|50|30|52|26|87|40
Angeline Hellen|50|30|56|36|100|88
Amelia Ajumbo|34|20|40|32|73|62
Angie Flavian|44|30|58|34|97|96
Alex Barasa|42|38|36|38|76|80
Barbra Sosa|32|24|34|28|79|56
Bravin Okoth|40|28|52|34|82|86
Bright Goodwill|34|20|54|36|94|82
Bravine Sheldon|44|28|50|34|58|78
Brighten Williams|44|20|40|28|79|54
Brian Jones|56|38|58|36|97|92
Christine Marion|40|18|44|30|44|52
Cindy Nafula|40|26|50|32|73|80
Courtney Blessing|48|20|44|26|82|62
Dalia Zahra|48|40|60|34|82|92
Derrick James|40|16|26|26|91|56
Deymon Cliff|40|32|44|36|82|80
Daniel Odhiambo|30|12|18|4|61|36
Emmy Shantel|52|22|54|34|76|90
Everlyne Malia|44|32|54|30|100|92
Emmanuel Musi|46|22|36|30|82|62
Easton Jayden|42|24|40|30|88|76
Emmanuel Omandi|54|32|56|36|85|100
Felix Okwiri|40|38|58|36|97|92
Fidel Peter|50|30|56|40|97|90
Hibrahim Omandi|28|18|36|32|58|52
Henry Ryan|46|30|48|38|85|88
Immaculate Blessing|56|34|52|36|88|90
Javine Achieng|36|24|38|34|40|48
Joywhitney Adhiambo|34|34|52|36|85|92
Jesca Hayley|56|34|52|36|88|74
Joyce Candy|50|30|56|38|85|92
Joy Maveleous|48|26|26|26|88|78
James Maurice|38|22|42|30|82|40
Joshua Ochuodho|54|28|50|34|88|92
Jeremy Charles|44|30|50|36|67|92
Joshua Ochieng|56|34|56|36|97|96
Jeremy Baldwin|12|4|8|2|16|32
Javan Clinton|46|34|58|28|85|98
Jim Andrew|48|22|54|32|79|92
Jayden Mich|38|30|44|36|85|87
Kate Winslate|28|2|14|0|43|44
Keylen Akinyi|60|40|58|40|97|96
Kimberly Florence|56|36|58|40|88|98
Korah Sasha|46|28|52|26|82|90
Kevin Omandi|38|28|42|34|55|46
Kelly Roy|46|36|52|36|91|86
Ladasha Precious|46|18|52|28|88|88
Ladasha Atieno|40|32|58|34|79|64
Laysha Benny|52|36|60|38|91|90
`;

const G3V_B = `
Malkia Celyne|50|32|58|38|88|94
Marvel Seraphine|46|28|44|30|82|80
Molly Akinyi|40|10|36|16|64|72
Mirabbel Makokha|50|34|54|36|97|94
Moses Onyango|28|8|26|12|21|38
Meshack Onyango|34|26|52|36|61|76
Nivah Atieno|44|20|50|26|73|80
Nadia Achieng|42|20|38|30|79|70
Precious Natalia|56|36|54|36|97|92
Patience Adhiambo|52|24|44|18|79|82
Patrick Odhiambo|54|34|56|36|67|84
Reynell Atieno|48|22|50|34|88|80
Reuben Omondi|38|36|48|34|79|92
Sherly Blessing|42|20|28|26|56|40
Shannon Kerry|34|20|46|34|74|74
Scott Nganga|38|28|54|34|64|78
Sebastian Syrell|48|34|48|34|94|92
Sheivren Omondi|44|32|58|34|76|84
Tamira Ann|44|32|54|36|82|94
Tiffany Esther|44|36|56|34|70|86
Talia Leila|44|24|42|34|70|76
Vera Carah|42|30|48|34|76|82
Nessy Bianca|32|30|56|34|58|86
Vallencia Julie|48|32|50|34|73|86
Winnie Adhiambo|40|18|30|22|34|60
William Baraka|60|36|56|34|94|98
Zaitune Brandy|16|4|12|6|22|36
Sylvester Onyango|18|16|16|14|37|44
`;

const G3O_A = `
Avril Kasichana|46|36|44|40|79
Abraham Melcheo|12|8|14|6|16
Adrian Javance|48|24|34|32|73
Anjel Sao|50|36|40|36|82
Arshly Tishdel|46|22|38|34|65
Carvins Marshal|46|26|30|32|67
Cathrine Adhiambo|42|22|36|34|82
Costa Shedric|28|22|18|30|34
Caple Joseph|36|14|18|14|61
Cynthia Imkloh|16|8|24|20|49
David Benayun|52|40|50|40|73
Denisel Odhiambo|42|22|26|26|43
Dilan Okwaro|18|18|32|26|40
Didan Washington|30|23|30|28|67
Elizabeth Akinyi|50|40|44|40|91
Elizabeth Achiamho|50|12|36|34|79
Eric Donalson|18|10|20|12|37
Esther Becky|46|24|44|20|85
Fredric Wesonga|32|8|28|28|58
Faith Awinja|44|34|20|38|64
Gavin Blea|46|28|36|38|88
Grifton Adrian|34|14|42|36|70
Grivins Otieno|20|24|2|6|22
Hope Arshly|50|36|48|34|88
Hunnington Lawrence|46|38|46|30|64
Jane Blessing|34|16|28|18|49
James Treva|34|12|12|10|28
Jeremy Okoth|8|4|2|8|16
John Emmanuel|38|20|22|28|73
Joshua Odhiambo|40|26|40|38|55
Jovin Kelly|48|36|42|30|70
Joyvin Akinyi|44|32|46|36|76
Jane Gloria|20|10|20|24|58
Ketty Winslate|66|30|40|32|91
Kevin Ochieng|8|14|12|20|34
Kimberly Shama|28|16|26|32|76
Keila Jones|50|40|38|38|100
Lexi Gweth|34|22|32|30|70
Lyn Precious|52|36|48|34|82
Madison Halong|20|22|10|20|34
Mark Riziki|36|32|26|38|58
Mary Ann Achieng|20|16|12|28|37
Maxwel Warren|38|24|30|36|40
Mirriam Khanze|52|40|50|40|88
Mitchy Odhiambo|30|16|24|22|34
Nadia Blessing|44|30|32|30|61
Najim Alamin|12|12|8|12|4
Nancy Mboga|40|34|28|30|64
Nicolete Venessa|42|38|50|38|82
Penina Noah|40|30|36|32|61
Gavin Trevor H|8|36|||
`;

const G3O_B = `
Precious Tamaro|46|14|26|34|82
Rhyan Riaz|44|28|46|38|79
Ridna Adhiambo|42|24|36|38|85
Rina Ayiera|36|20|26|20|70
Rose Akinyi|4|4|0|8|10
Sabastrian Luke|42|34|46|32|79
Sandra phemia|34|4|12|4|43
Shaniz Jenipher|48|30|36|36|61
Shanton odhiambo|14|0|10|4|10
Sharon Whitney|42|28|24|32|46
Silvester Rashford|20|16|34|26|55
Shadrac Ngambwa|36|20|34|32|73
Stephany Donald|26|16|16|16|22
Terry Awino|42|28|36|30|67
Torrence Francis|12|10|4|4|13
Valentine Nahwaine|18|8|8|2|16
Vena Adhiambo|48|40|36|40|73
Veron precious|48|32|48|34|88
Warren Gilbert|52|38|46|36|82
Wendy Ariana|32|12|12|28|64
Wisdom patience|46|36|26|34|67
Gavin Irera|42|36|46|30|70
Malcom Lincolin|42|34|42|32|40
Rolex Daele|14|4|2|8|40
Wyne Francis|10|18|8|14|25
Kate Joseph|36|17|34|14|40
`;


function main() {
  const sections = [
    buildSection("Grade 1", "Violet", [G1V], {}),
    buildSection("Grade 1", "Yellow", [G1Y], { env: true }),
    buildSection("Grade 2", "Yellow", [G2Y], {}),
    buildSection("Grade 2", "Orange", [G2O], { env: true }),
    buildSection("Grade 3", "Yellow", [G3Y_A, G3Y_B], { env: true }),
    buildSection("Grade 3", "Violet", [G3V_A, G3V_B], { env: true }),
    buildSection("Grade 3", "Orange", [G3O_A, G3O_B], {})
  ];
  const payload = {
    meta: {
      batch: "26-27-02-ET-SEL-001",
      term: 2,
      year: 2026,
      school: "Joel Omino Primary School"
    },
    sections
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log("Wrote", OUT);
  for (const s of sections) {
    console.log(`  ${s.grade} ${s.stream}: ${s.learners.length} learners`);
  }
}

main();

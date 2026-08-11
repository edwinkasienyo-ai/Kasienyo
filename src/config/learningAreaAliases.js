"use strict";

/**
 * Learning area alias + composite rollup config for Joel merit mark matching.
 * directAliases: normalized expected name -> canonical mark-map key (case-insensitive lookup applied at runtime).
 * composites: parent LA computed from component mark keys when parent key absent.
 */
module.exports = {
  directAliases: {
    "religious education": "Christian Religious Education Activities",
    "religious education activities": "Christian Religious Education Activities",
    cre: "Christian Religious Education Activities",
    "christian religious education": "Christian Religious Education Activities",
    "christian religious education activities": "Christian Religious Education Activities",
    mathematics: "Mathematical Activities",
    "mathematical activities": "Mathematical Activities",
    "creative arts and sports": "Creative Arts",
    "creative arts & sports": "Creative Arts",
    "agriculture and nutrition": "Agriculture",
    "agriculture & nutrition": "Agriculture",
    "social studies/cas": "Social Studies",
    sst: "Social Studies",
    sstre: "Social Studies",
    "english/kiswahili": "English",
    "kiswahili/ksl": "Kiswahili",
    "science and technology": "Integrated Science",
    "science & technology": "Integrated Science"
  },

  composites: {
    "integrated science": {
      components: [
        "Integrated Science Paper 1",
        "Integrated Science Paper 2",
        "Integrated Science Paper 3",
        "Integrated Science"
      ],
      combine: "average"
    },
    "pre-technical studies": {
      components: [
        "Pre-Technical Studies",
        "Pre-Technical Studies 2",
        "Pre Technical Studies",
        "Pre-Technical Studies Paper 1",
        "Pre-Technical Studies Paper 2"
      ],
      combine: "average"
    },
    english: {
      components: [
        "English Grammar",
        "English Composition",
        "English Literature",
        "English Reading",
        "English"
      ],
      combine: "average"
    },
    kiswahili: {
      components: [
        "Kiswahili Lugha",
        "Kiswahili Insha",
        "Kiswahili Kusoma",
        "Kiswahili Jumla",
        "Kiswahili"
      ],
      combine: "average"
    }
  }
};

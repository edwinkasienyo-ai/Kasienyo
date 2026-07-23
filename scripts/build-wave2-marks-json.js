#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const BATCH_NUMBER = "26-27-02-ET-SEL-001";
const OUT_PATH = path.join(__dirname, "data", "joel-handwritten-marks-batch83-wave2.json");

const SKIP_BLANK = [
  { grade: "Grade 8", stream: "Orange", subject: "agriculture", names: ["Derrick Orware"] },
  { grade: "Grade 9", stream: "Yellow", subject: "kiswahili", names: ["Boaz Abiya", "Edwin Odhiambo"] }
];

const SECTIONS = [
  {
    "grade": "Grade 8",
    "stream": "Orange",
    "subject": "agriculture",
    "learners": [
      {
        "name": "Alisha Joy",
        "mark": 63
      },
      {
        "name": "Alice Kate",
        "mark": 83
      },
      {
        "name": "Alvon Wakraga",
        "mark": 43
      },
      {
        "name": "Angel Owano",
        "mark": 44
      },
      {
        "name": "Adelaide Iminza",
        "mark": 76
      },
      {
        "name": "Becky Atieno",
        "mark": 99
      },
      {
        "name": "Brighton Otieno",
        "mark": 91
      },
      {
        "name": "Derrick Gift",
        "mark": 87
      },
      {
        "name": "Derrick Sydney",
        "mark": 93
      },
      {
        "name": "Daisy Sarah",
        "mark": 77
      },
      {
        "name": "Dave Winstone",
        "mark": 20
      },
      {
        "name": "Desmond Elliot Odhiambo",
        "mark": 77
      },
      {
        "name": "Desmond Elliot Otieno",
        "mark": 40
      },
      {
        "name": "Eugene Onyango",
        "mark": 76
      },
      {
        "name": "Fidel Castro",
        "mark": 56
      },
      {
        "name": "Fidel Andy",
        "mark": 93
      },
      {
        "name": "Floyd Atieno",
        "mark": 64
      },
      {
        "name": "Francis Jerald",
        "mark": 59
      },
      {
        "name": "Felix Hyder",
        "mark": 46
      },
      {
        "name": "Gyllian Adhiambo",
        "mark": 73
      },
      {
        "name": "Grace Makungo",
        "mark": 69
      },
      {
        "name": "Gift Akoth",
        "mark": 85
      },
      {
        "name": "Geoffry Griffins",
        "mark": 50
      },
      {
        "name": "Geneviva Blessing",
        "mark": 80
      },
      {
        "name": "Henry Ochola",
        "mark": 80
      },
      {
        "name": "Hope Abigael",
        "mark": 53
      },
      {
        "name": "Isaac Ouma",
        "mark": 83
      },
      {
        "name": "Izaka Okinyi",
        "mark": 69
      },
      {
        "name": "John Junior",
        "mark": 60
      },
      {
        "name": "Joy Blessing",
        "mark": 94
      },
      {
        "name": "Joy Rachael",
        "mark": 80
      },
      {
        "name": "Joy Mary",
        "mark": 64
      },
      {
        "name": "Joy Anne",
        "mark": 83
      },
      {
        "name": "Kennedy Otieno",
        "mark": 56
      },
      {
        "name": "Keyla Addah",
        "mark": 60
      },
      {
        "name": "Katrina Akinyi",
        "mark": 76
      },
      {
        "name": "Lavin Akoth",
        "mark": 90
      },
      {
        "name": "Leila Agnes",
        "mark": 56
      },
      {
        "name": "Louise Charles",
        "mark": 86
      },
      {
        "name": "Leticia Auma",
        "mark": 36
      },
      {
        "name": "Michael Duda",
        "mark": 93
      },
      {
        "name": "Michael Jackson",
        "mark": 50
      },
      {
        "name": "Martin Skirtel",
        "mark": 90
      },
      {
        "name": "Meril Akinyi",
        "mark": 51
      },
      {
        "name": "Mary Moraa",
        "mark": 47
      },
      {
        "name": "Mathias Trevis",
        "mark": 44
      },
      {
        "name": "Nicole Liz",
        "mark": 67
      },
      {
        "name": "Nadia Natalia",
        "mark": 66
      },
      {
        "name": "Olgah Mellany",
        "mark": 64
      },
      {
        "name": "Precious Nyangasi",
        "mark": 27
      },
      {
        "name": "Purity Achieng",
        "mark": 70
      },
      {
        "name": "Rose Moraa",
        "mark": 89
      },
      {
        "name": "Rehan Eryl",
        "mark": 59
      },
      {
        "name": "Scholarstica Atieno",
        "mark": 85
      },
      {
        "name": "Scholar Ketrine",
        "mark": 99
      },
      {
        "name": "Sandra Bahati",
        "mark": 71
      },
      {
        "name": "Shania Whitney",
        "mark": 94
      },
      {
        "name": "Stacy Akinyi",
        "mark": 84
      },
      {
        "name": "Stephany Achieng",
        "mark": 83
      },
      {
        "name": "Stephany Adhiambo",
        "mark": 19
      },
      {
        "name": "Tashley Rachelle",
        "mark": 83
      },
      {
        "name": "Ryan Stevenson",
        "mark": 76
      }
    ]
  },
  {
    "grade": "Grade 9",
    "stream": "Orange",
    "subject": "pre_technical",
    "learners": [
      {
        "name": "Alexandar Peter",
        "mark": 60
      },
      {
        "name": "Alex Otieno",
        "mark": 36
      },
      {
        "name": "Ann Lincy",
        "mark": 75
      },
      {
        "name": "Angela Valencia",
        "mark": 36
      },
      {
        "name": "Anslem Kizia",
        "mark": 51
      },
      {
        "name": "Agness Angila",
        "mark": 45
      },
      {
        "name": "Brenda Adhiambo",
        "mark": 69
      },
      {
        "name": "Brammy Warren",
        "mark": 65
      },
      {
        "name": "Bravia Nicole",
        "mark": 75
      },
      {
        "name": "Byron Odhiambo",
        "mark": 38
      },
      {
        "name": "Collince Ochieng",
        "mark": 38
      },
      {
        "name": "Cindy Beryl",
        "mark": 65
      },
      {
        "name": "Chelsea Achieng",
        "mark": 53
      },
      {
        "name": "Diane Precious",
        "mark": 79
      },
      {
        "name": "Elizabeth Atieno",
        "mark": 82
      },
      {
        "name": "Elshama Peter",
        "mark": 79
      },
      {
        "name": "Emmy Achieng",
        "mark": 73
      },
      {
        "name": "Emmanuel Ochieng",
        "mark": 70
      },
      {
        "name": "Evans Omondi",
        "mark": 49
      },
      {
        "name": "Evans Odhiambo",
        "mark": 52
      },
      {
        "name": "Euphemia Achieng",
        "mark": 27
      },
      {
        "name": "Florence Achieng",
        "mark": 8
      },
      {
        "name": "Frank Odhiambo",
        "mark": 81
      },
      {
        "name": "George Austine",
        "mark": 68
      },
      {
        "name": "Glorine Anyango",
        "mark": 34
      },
      {
        "name": "Hans Godwin",
        "mark": 58
      },
      {
        "name": "Judith Moraa",
        "mark": 92
      },
      {
        "name": "Joyce Amondi",
        "mark": 55
      },
      {
        "name": "Joan Pendo",
        "mark": 77
      },
      {
        "name": "John Brooks",
        "mark": 53
      },
      {
        "name": "Joseph Kelly",
        "mark": 58
      },
      {
        "name": "Kelly Ogutu",
        "mark": 91
      },
      {
        "name": "Kevin Oindo",
        "mark": 79
      },
      {
        "name": "Koffi Annan",
        "mark": 81
      },
      {
        "name": "Lenor Bildad",
        "mark": 68
      },
      {
        "name": "Leila Parine",
        "mark": 71
      },
      {
        "name": "Lavenda Atieno",
        "mark": 55
      },
      {
        "name": "Lincoln Sebastian",
        "mark": 81
      },
      {
        "name": "Maria Achieng",
        "mark": 34
      },
      {
        "name": "Margaret Jael",
        "mark": 55
      },
      {
        "name": "Miguel Omondi",
        "mark": 64
      },
      {
        "name": "Mike Omondi",
        "mark": 69
      },
      {
        "name": "Policap Ochieng",
        "mark": 69
      },
      {
        "name": "Paul Okinyi",
        "mark": 38
      },
      {
        "name": "Princess Achieng",
        "mark": 65
      },
      {
        "name": "Ronny Oduor",
        "mark": 81
      },
      {
        "name": "Rita Atieno",
        "mark": 45
      },
      {
        "name": "Sharlate Achieng",
        "mark": 71
      },
      {
        "name": "Sharlate Akinyi",
        "mark": 49
      },
      {
        "name": "Samuel Bazibo",
        "mark": 52
      },
      {
        "name": "Sylvia Spencer",
        "mark": 53
      },
      {
        "name": "Sheila Akinyi",
        "mark": 44
      },
      {
        "name": "Sharon Atieno",
        "mark": 60
      },
      {
        "name": "Sharon Akinyi",
        "mark": 43
      },
      {
        "name": "Timothy Owiti",
        "mark": 53
      },
      {
        "name": "Teddy Jecks",
        "mark": 52
      },
      {
        "name": "Vivien Rozy",
        "mark": 68
      },
      {
        "name": "Vandecal Oteri",
        "mark": 35
      },
      {
        "name": "Victorine Amondi",
        "mark": 69
      },
      {
        "name": "Winnie Akinyi",
        "mark": 48
      },
      {
        "name": "Walter Owino",
        "mark": 47
      },
      {
        "name": "Wayne Juma",
        "mark": 62
      },
      {
        "name": "Selfry Akinyi",
        "mark": 58
      }
    ]
  },
  {
    "grade": "Grade 9",
    "stream": "Orange",
    "subject": "integrated_science",
    "learners": [
      {
        "name": "Agness Angila",
        "pp1": 37
      },
      {
        "name": "Angela Valenaa",
        "pp1": 26
      },
      {
        "name": "Ann Lucy",
        "pp1": 43
      },
      {
        "name": "Barry Warren",
        "pp1": 43
      },
      {
        "name": "Brenda Adhiambo",
        "pp1": 64
      },
      {
        "name": "Bravin Nicole",
        "pp1": 48
      },
      {
        "name": "Alexander Peter",
        "pp1": 43
      },
      {
        "name": "Alex Otieno",
        "pp1": 37
      },
      {
        "name": "Anselm Kisia",
        "pp1": 38
      },
      {
        "name": "Byron Odhiambo",
        "pp1": 26
      },
      {
        "name": "Chelsea Achieng",
        "pp1": 37
      },
      {
        "name": "Cindy Beryl",
        "pp1": 45
      },
      {
        "name": "Colince Ochieng",
        "pp1": 26
      },
      {
        "name": "Diane Precious",
        "pp1": 65
      },
      {
        "name": "Enrance Odhiambo",
        "pp1": 41
      },
      {
        "name": "Evans Osano",
        "pp1": 40
      },
      {
        "name": "Emmanuel Ochieng",
        "pp1": 46
      },
      {
        "name": "Elshama Peter",
        "pp1": 60
      },
      {
        "name": "Elizabeth Atieno",
        "pp1": 61
      },
      {
        "name": "Euphemia Achieng",
        "pp1": 27
      },
      {
        "name": "Emmy Achieng",
        "pp1": 37
      },
      {
        "name": "Frank Odhiambo",
        "pp1": 65
      },
      {
        "name": "Florence Achieng",
        "pp1": 8
      },
      {
        "name": "George Austine",
        "pp1": 49
      },
      {
        "name": "Glorine Anyango",
        "pp1": 33
      },
      {
        "name": "Hans Godwin",
        "pp1": 36
      },
      {
        "name": "Judith Morga",
        "pp1": 61
      },
      {
        "name": "Joyce Amondi",
        "pp1": 32
      },
      {
        "name": "Joan Perdo",
        "pp1": 52
      },
      {
        "name": "John Brooks",
        "pp1": 45
      },
      {
        "name": "Joseph Kelly",
        "pp1": 30
      },
      {
        "name": "Kelly Ogutu",
        "pp1": 62
      },
      {
        "name": "Kevin Gado",
        "pp1": 57
      },
      {
        "name": "Koffi Annan",
        "pp1": 62
      },
      {
        "name": "Leila Pavine",
        "pp1": 50
      },
      {
        "name": "Lavenda Atieno",
        "pp1": 39
      },
      {
        "name": "Lenox Bildad",
        "pp1": 48
      },
      {
        "name": "Lincoln Sebastian",
        "pp1": 60
      },
      {
        "name": "Margaret Jael",
        "pp1": 49
      },
      {
        "name": "Maria Achieng",
        "pp1": 38
      },
      {
        "name": "Miguel Omondi",
        "pp1": 59
      },
      {
        "name": "Mike Omondi",
        "pp1": 63
      },
      {
        "name": "Princess Achieng",
        "pp1": 42
      },
      {
        "name": "Policarp Ochieng",
        "pp1": 40
      },
      {
        "name": "Paul Okinyi",
        "pp1": 48
      },
      {
        "name": "Rita Atieno",
        "pp1": 45
      },
      {
        "name": "Ronny Oduor",
        "pp1": 63
      },
      {
        "name": "Velfery Akinyi",
        "pp1": 41
      },
      {
        "name": "Sharon Akinyi",
        "pp1": 47
      },
      {
        "name": "Sharon Atieno",
        "pp1": 34
      },
      {
        "name": "Shalet Achieng",
        "pp1": 56
      },
      {
        "name": "Shalate Akinyi",
        "pp1": 36
      },
      {
        "name": "Sheila Akinyi",
        "pp1": 49
      },
      {
        "name": "Sylvia Spencer",
        "pp1": 39
      },
      {
        "name": "Samuel Bazibo",
        "pp1": 38
      },
      {
        "name": "Timothy Owiti",
        "pp1": 37
      },
      {
        "name": "Teddy Jecks",
        "pp1": 40
      },
      {
        "name": "Vivien Rozyl",
        "pp1": 44
      },
      {
        "name": "Victorine Amondi",
        "pp1": 57
      },
      {
        "name": "Vandical Oteri",
        "pp1": 32
      },
      {
        "name": "Winnie Akinyi",
        "pp1": 35
      },
      {
        "name": "Walter Owiro",
        "pp1": 41
      },
      {
        "name": "Wayne Juma",
        "pp1": 44
      }
    ]
  },
  {
    "grade": "Grade 9",
    "stream": "Violet",
    "subject": "integrated_science",
    "learners": [
      {
        "name": "Aglino Adhiambo",
        "pp1": 49,
        "pp2": 14
      },
      {
        "name": "Angel Atieno",
        "pp1": 38,
        "pp2": 15
      },
      {
        "name": "Anabel Anyango",
        "pp1": 65,
        "pp2": 18
      },
      {
        "name": "Brianna Kageha",
        "pp1": 54,
        "pp2": 14
      },
      {
        "name": "Benita Martina",
        "pp1": 65,
        "pp2": 18
      },
      {
        "name": "Beryl Akinyi",
        "pp1": 27,
        "pp2": 5
      },
      {
        "name": "Blessing Natasha",
        "pp1": 42,
        "pp2": 10
      },
      {
        "name": "Bahati Florence",
        "pp1": 60,
        "pp2": 17
      },
      {
        "name": "Brandy Otieno",
        "pp1": 57,
        "pp2": 22
      },
      {
        "name": "Bravin Odhiambo",
        "pp1": 20,
        "pp2": 12
      },
      {
        "name": "Clinton Ochieng",
        "pp1": 34,
        "pp2": 7
      },
      {
        "name": "Clinton Omondi",
        "pp1": 31,
        "pp2": 12
      },
      {
        "name": "Daniel Owiti",
        "pp1": 47,
        "pp2": 15
      },
      {
        "name": "Dennis Otieno",
        "pp1": 24,
        "pp2": 4
      },
      {
        "name": "Ezekiel Oketch",
        "pp1": 32,
        "pp2": 6
      },
      {
        "name": "Emmanuel Claude",
        "pp1": 56,
        "pp2": 11
      },
      {
        "name": "Emmanuel Sonela",
        "pp1": 42,
        "pp2": 11
      },
      {
        "name": "Everlyne Adhiambo",
        "pp1": 49,
        "pp2": 9
      },
      {
        "name": "Evy Marion",
        "pp1": 58,
        "pp2": 16
      },
      {
        "name": "Faith Awino",
        "pp1": 40,
        "pp2": 8
      },
      {
        "name": "Fidel Ogada",
        "pp1": 39,
        "pp2": 11
      },
      {
        "name": "Ferdinand Otoyi",
        "pp1": 42,
        "pp2": 12
      },
      {
        "name": "Fabrigas Omondi",
        "pp1": 41,
        "pp2": 9
      },
      {
        "name": "Juliet Monet",
        "pp1": 46,
        "pp2": 19
      },
      {
        "name": "Jenifer Atieno",
        "pp1": 42,
        "pp2": 8
      },
      {
        "name": "Jimmy Owon",
        "pp1": 62,
        "pp2": 24
      },
      {
        "name": "Jacob Otieno",
        "pp1": 45,
        "pp2": 11
      },
      {
        "name": "John Otieno",
        "pp1": 8,
        "pp2": 1
      },
      {
        "name": "James Omondi",
        "pp1": 29,
        "pp2": 7
      },
      {
        "name": "Joseph Oduor",
        "pp1": 44,
        "pp2": 7
      },
      {
        "name": "Joseph Onyango",
        "pp1": 34,
        "pp2": 6
      },
      {
        "name": "Joseph Elvis",
        "pp1": 27,
        "pp2": 9
      },
      {
        "name": "Job Ochieng",
        "pp1": 68,
        "pp2": 27
      },
      {
        "name": "Keyla Anie",
        "pp1": 61,
        "pp2": 14
      },
      {
        "name": "Keyshia Minaj",
        "pp1": 53,
        "pp2": 13
      },
      {
        "name": "Kach Nyok",
        "pp1": 18,
        "pp2": 5
      },
      {
        "name": "Kimberly Odhiambo",
        "pp1": 38,
        "pp2": 14
      },
      {
        "name": "Lacrishiah Atieno",
        "pp1": 48,
        "pp2": 16
      },
      {
        "name": "Martin Omondi",
        "pp1": 55,
        "pp2": 16
      },
      {
        "name": "Mitchello Atieno",
        "pp1": 61,
        "pp2": 21
      },
      {
        "name": "Marvel Atieno",
        "pp1": 29,
        "pp2": 2
      },
      {
        "name": "Marion Shaniz",
        "pp1": 34,
        "pp2": 3
      },
      {
        "name": "Maxmilian Atieno",
        "pp1": 52,
        "pp2": 12
      },
      {
        "name": "Mary Achieng",
        "pp1": 54,
        "pp2": 12
      },
      {
        "name": "Mary Adhiambo",
        "pp1": 27,
        "pp2": 8
      },
      {
        "name": "Nelly Davine",
        "pp1": 57,
        "pp2": 14
      },
      {
        "name": "Nicole Atieno",
        "pp1": 66,
        "pp2": 24
      },
      {
        "name": "Pauline Boyani",
        "pp1": 39,
        "pp2": 5
      },
      {
        "name": "Precious Avila",
        "pp1": 32,
        "pp2": 8
      },
      {
        "name": "Phomia Akinyi",
        "pp1": 56,
        "pp2": 25
      },
      {
        "name": "Rose Auma",
        "pp1": 62,
        "pp2": 21
      },
      {
        "name": "Rihanna Achieng",
        "pp1": 45,
        "pp2": 9
      },
      {
        "name": "Romick Wesley",
        "pp1": 41,
        "pp2": 14
      },
      {
        "name": "Ryan Odhiambo",
        "pp1": 44,
        "pp2": 9
      },
      {
        "name": "Shantel Scarlet",
        "pp1": 58,
        "pp2": 10
      },
      {
        "name": "Sheryl Akinyi",
        "pp1": 68,
        "pp2": 26
      },
      {
        "name": "Stanley Mulupi",
        "pp1": 38,
        "pp2": 9
      },
      {
        "name": "Tevia Tashley",
        "pp1": 31,
        "pp2": 8
      },
      {
        "name": "Trizor Achieng",
        "pp1": 44,
        "pp2": 14
      },
      {
        "name": "Twayne Valine",
        "pp1": 49,
        "pp2": 16
      },
      {
        "name": "Vincent Otieno",
        "pp1": 42,
        "pp2": 10
      },
      {
        "name": "Victor Angatia",
        "pp1": 53,
        "pp2": 14
      },
      {
        "name": "Viola Akinyi",
        "pp1": 30,
        "pp2": 4
      },
      {
        "name": "Violet Kamene",
        "pp1": 21,
        "pp2": 2
      },
      {
        "name": "Vidahwhite Aswina",
        "pp1": 59,
        "pp2": 17
      },
      {
        "name": "Wesley Francis",
        "pp1": 33,
        "pp2": 10
      },
      {
        "name": "Hillary Ojiwa",
        "pp1": 41,
        "pp2": 9
      },
      {
        "name": "Hezzy Odhiambo",
        "pp1": 65,
        "pp2": 23
      },
      {
        "name": "Hail Ryan",
        "pp1": 31,
        "pp2": 5
      }
    ]
  },
  {
    "grade": "Grade 9",
    "stream": "Yellow",
    "subject": "kiswahili",
    "learners": [
      {
        "name": "Ashley Tim",
        "pp1": 27,
        "pp2": 24,
        "jum": 51
      },
      {
        "name": "Agorol Ma",
        "pp1": 16,
        "pp2": 6,
        "jum": 22
      },
      {
        "name": "Avril Carto",
        "pp1": 28,
        "pp2": 11,
        "jum": 39
      },
      {
        "name": "Amelina Adhiambo",
        "pp1": 20,
        "pp2": 22,
        "jum": 42
      },
      {
        "name": "Allan Arthur",
        "pp1": 31,
        "pp2": 31,
        "jum": 62
      },
      {
        "name": "Alison Adhiambo",
        "pp1": 27,
        "pp2": 39,
        "jum": 66
      },
      {
        "name": "Arion Moso",
        "pp1": 21,
        "pp2": 17,
        "jum": 38
      },
      {
        "name": "Brian Muchuma",
        "pp1": 25,
        "pp2": 21,
        "jum": 46
      },
      {
        "name": "Byron Dachi",
        "pp1": 24,
        "pp2": 14,
        "jum": 38
      },
      {
        "name": "Bob Ralph",
        "pp1": 31,
        "pp2": 39,
        "jum": 70
      },
      {
        "name": "Cecil John",
        "pp1": 27,
        "pp2": 23,
        "jum": 50
      },
      {
        "name": "Christine Lavendar",
        "pp1": 27,
        "pp2": 26,
        "jum": 53
      },
      {
        "name": "Cecile Tabitha",
        "pp1": 32,
        "pp2": 35,
        "jum": 67
      },
      {
        "name": "Charlotte Akinyi",
        "pp1": 29,
        "pp2": 18,
        "jum": 47
      },
      {
        "name": "Doreen Ochwedho",
        "pp1": 25,
        "pp2": 30,
        "jum": 55
      },
      {
        "name": "Doreen Okotch",
        "pp1": 21,
        "pp2": 31,
        "jum": 52
      },
      {
        "name": "David Ochieng",
        "pp1": 24,
        "pp2": 26,
        "jum": 50
      },
      {
        "name": "Emmanuel Odhiambo",
        "pp1": 29,
        "pp2": 12,
        "jum": 41
      },
      {
        "name": "Faith Achieng",
        "pp1": 26,
        "pp2": 27,
        "jum": 53
      },
      {
        "name": "Faith Anyango",
        "pp1": 18,
        "pp2": 12,
        "jum": 30
      },
      {
        "name": "Fidel Otieno",
        "pp1": 29,
        "pp2": 17,
        "jum": 46
      },
      {
        "name": "Fredrick Batuko",
        "pp1": 27,
        "pp2": 23,
        "jum": 50
      },
      {
        "name": "George Otieno",
        "pp1": 32,
        "pp2": 36,
        "jum": 68
      },
      {
        "name": "Glory Achieng",
        "pp1": 26,
        "pp2": 39,
        "jum": 65
      },
      {
        "name": "Hilgard Atieno",
        "pp1": 25,
        "pp2": 33,
        "jum": 58
      },
      {
        "name": "Hope Gloria",
        "pp1": 31,
        "pp2": 46,
        "jum": 77
      },
      {
        "name": "Ivy Crystal",
        "pp1": 28,
        "pp2": 37,
        "jum": 65
      },
      {
        "name": "Justine Randy",
        "pp1": 31,
        "pp2": 43,
        "jum": 74
      },
      {
        "name": "Johanes Otieno",
        "pp1": 32,
        "pp2": 46,
        "jum": 78
      },
      {
        "name": "James Terence",
        "pp1": 21,
        "pp2": 17,
        "jum": 38
      },
      {
        "name": "Joyce Aouvor",
        "pp1": 28,
        "pp2": 25,
        "jum": 53
      },
      {
        "name": "Kelly Dickson",
        "pp1": 25,
        "pp2": 37,
        "jum": 62
      },
      {
        "name": "Lizi Am",
        "pp1": 20,
        "pp2": 42,
        "jum": 62
      },
      {
        "name": "Lenox Odhiambo",
        "pp1": 28,
        "pp2": 26,
        "jum": 54
      },
      {
        "name": "Maxwell Odhiambo",
        "pp1": 26,
        "pp2": 13,
        "jum": 39
      },
      {
        "name": "Miguel Otieno",
        "pp1": 33,
        "pp2": 45,
        "jum": 78
      },
      {
        "name": "Mitchelle Khendy",
        "pp1": 26,
        "pp2": 27,
        "jum": 53
      },
      {
        "name": "Peace Neville",
        "pp1": 27,
        "pp2": 34,
        "jum": 61
      },
      {
        "name": "Purity Awuor",
        "pp1": 27,
        "pp2": 34,
        "jum": 61
      },
      {
        "name": "Patience Awinja",
        "pp1": 24,
        "pp2": 22,
        "jum": 46
      },
      {
        "name": "Precious Naomi",
        "pp1": 28,
        "pp2": 39,
        "jum": 67
      },
      {
        "name": "Rosemary Atieno",
        "pp1": 23,
        "pp2": 34,
        "jum": 57
      },
      {
        "name": "Rose Harriet",
        "pp1": 32,
        "pp2": 39,
        "jum": 71
      },
      {
        "name": "Ronny Ogutu",
        "pp1": 21,
        "pp2": 6,
        "jum": 27
      },
      {
        "name": "Raymond Peter",
        "pp1": 25,
        "pp2": 23,
        "jum": 48
      },
      {
        "name": "Sarah Kwamboka",
        "pp1": 31,
        "pp2": 28,
        "jum": 59
      },
      {
        "name": "Samuel Awuonda",
        "pp1": 29,
        "pp2": 40,
        "jum": 69
      },
      {
        "name": "Sharlot Lohan",
        "pp1": 28,
        "pp2": 33,
        "jum": 61
      },
      {
        "name": "Stanley Dairus",
        "pp1": 27,
        "pp2": 34,
        "jum": 61
      },
      {
        "name": "Stanley Mark",
        "pp1": 21,
        "pp2": 35,
        "jum": 56
      },
      {
        "name": "Terah Omondi",
        "pp1": 23,
        "pp2": 19,
        "jum": 42
      },
      {
        "name": "Tobby Renny",
        "pp1": 29,
        "pp2": 43,
        "jum": 72
      },
      {
        "name": "Talia Bitengo",
        "pp1": 28,
        "pp2": 36,
        "jum": 64
      },
      {
        "name": "Tashley Atieno",
        "pp1": 22,
        "pp2": 18,
        "jum": 40
      },
      {
        "name": "Telma Adhiambo",
        "pp1": 29,
        "pp2": 25,
        "jum": 54
      },
      {
        "name": "Vivian Atieno",
        "pp1": 19,
        "pp2": 27,
        "jum": 46
      },
      {
        "name": "Nonia Velear",
        "pp1": 16,
        "pp2": 23,
        "jum": 39
      },
      {
        "name": "Victor Adidi",
        "pp1": 31,
        "pp2": 35,
        "jum": 66
      },
      {
        "name": "Vidney Smith",
        "pp1": 28,
        "pp2": 35,
        "jum": 63
      },
      {
        "name": "Wendy Achieng",
        "pp1": 26,
        "pp2": 21,
        "jum": 47
      },
      {
        "name": "Wayne Rooney",
        "pp1": 29,
        "pp2": 32,
        "jum": 61
      },
      {
        "name": "Zadock Otieno",
        "pp1": 26,
        "pp2": 28,
        "jum": 54
      },
      {
        "name": "Christian Omusina",
        "pp1": 26,
        "pp2": 21,
        "jum": 47
      },
      {
        "name": "Ben Fortune",
        "pp1": 22,
        "pp2": 27,
        "jum": 49
      }
    ]
  },
  {
    "grade": "Grade 9",
    "stream": "Violet",
    "subject": "kiswahili",
    "learners": [
      {
        "name": "Angel Atieno",
        "pp1": 22,
        "pp2": 28,
        "jum": 50
      },
      {
        "name": "Agline Adhiambo",
        "pp1": 24,
        "pp2": 30,
        "jum": 54
      },
      {
        "name": "Anabel Anyango",
        "pp1": 30,
        "pp2": 30,
        "jum": 60
      },
      {
        "name": "Briana Kagema",
        "pp1": 27,
        "pp2": 36,
        "jum": 63
      },
      {
        "name": "Blessing Natasha",
        "pp1": 23,
        "pp2": 21,
        "jum": 44
      },
      {
        "name": "Bahati Florence",
        "pp1": 35,
        "pp2": 34,
        "jum": 69
      },
      {
        "name": "Benita Martina",
        "pp1": 29,
        "pp2": 45,
        "jum": 74
      },
      {
        "name": "Beryl Akinyi",
        "pp1": 23,
        "pp2": 27,
        "jum": 50
      },
      {
        "name": "Brandy Otieno",
        "pp1": 24,
        "pp2": 36,
        "jum": 60
      },
      {
        "name": "Bravin Odhiambo",
        "pp1": 21,
        "pp2": 19,
        "jum": 40
      },
      {
        "name": "Clinton Ochieng",
        "pp1": 20,
        "pp2": 15,
        "jum": 35
      },
      {
        "name": "Clinton Omondi",
        "pp1": 22,
        "pp2": 30,
        "jum": 52
      },
      {
        "name": "Daniel Owiti",
        "pp1": 25,
        "pp2": 39,
        "jum": 64
      },
      {
        "name": "Dennis Otieno",
        "pp1": 15,
        "pp2": 14,
        "jum": 29
      },
      {
        "name": "Everline Adhiambo",
        "pp1": 19,
        "pp2": 33,
        "jum": 52
      },
      {
        "name": "Envymarion Akinyi",
        "pp1": 30,
        "pp2": 46,
        "jum": 76
      },
      {
        "name": "Ezekiel Oketch",
        "pp1": 27,
        "pp2": 28,
        "jum": 55
      },
      {
        "name": "Emmanuel Sonela",
        "pp1": 24,
        "pp2": 30,
        "jum": 54
      },
      {
        "name": "Emanuel Cloude",
        "pp1": 31,
        "pp2": 35,
        "jum": 66
      },
      {
        "name": "Faith Awino",
        "pp1": 21,
        "pp2": 30,
        "jum": 51
      },
      {
        "name": "Fidel Ogada",
        "pp1": 21,
        "pp2": 30,
        "jum": 51
      },
      {
        "name": "Fedinard Otoyi",
        "pp1": 32,
        "pp2": 32,
        "jum": 64
      },
      {
        "name": "Fabrigas Omondi",
        "pp1": 28,
        "pp2": 20,
        "jum": 48
      },
      {
        "name": "Hillary Ojiwa",
        "pp1": 30,
        "pp2": 7,
        "jum": 37
      },
      {
        "name": "Hezzy Odhiambo",
        "pp1": 32,
        "pp2": 43,
        "jum": 75
      },
      {
        "name": "Hail Ryan",
        "pp1": 23,
        "pp2": 19,
        "jum": 42
      },
      {
        "name": "Juliet Monet",
        "pp1": 30,
        "pp2": 37,
        "jum": 67
      },
      {
        "name": "Tenifer Atieno",
        "pp1": 25,
        "pp2": 25,
        "jum": 50
      },
      {
        "name": "Jimmy Owen",
        "pp1": 32,
        "pp2": 37,
        "jum": 69
      },
      {
        "name": "James Omondi",
        "pp1": 18,
        "pp2": 16,
        "jum": 34
      },
      {
        "name": "Joseph Oduor",
        "pp1": 26,
        "pp2": 30,
        "jum": 56
      },
      {
        "name": "Joseph Elvis",
        "pp1": 29,
        "pp2": 23,
        "jum": 52
      },
      {
        "name": "Joseph Onyango",
        "pp1": 8,
        "pp2": 15,
        "jum": 23
      },
      {
        "name": "John Otieno",
        "pp1": 14,
        "pp2": 4,
        "jum": 18
      },
      {
        "name": "Jacob Otieno",
        "pp1": 28,
        "pp2": 24,
        "jum": 52
      },
      {
        "name": "Job Ochieng",
        "pp1": 34,
        "pp2": 47,
        "jum": 81
      },
      {
        "name": "Keyla Angie",
        "pp1": 30,
        "pp2": 41,
        "jum": 71
      },
      {
        "name": "Keyshia Minaj",
        "pp1": 29,
        "pp2": 40,
        "jum": 69
      },
      {
        "name": "Kimberly Odhiambo",
        "pp1": 19,
        "pp2": 19,
        "jum": 38
      },
      {
        "name": "Koch Nyok",
        "pp1": 16,
        "pp2": 3,
        "jum": 19
      },
      {
        "name": "Lackrishian Atieno",
        "pp1": 29,
        "pp2": 41,
        "jum": 70
      },
      {
        "name": "Mitchelle Atieno",
        "pp1": 27,
        "pp2": 30,
        "jum": 57
      },
      {
        "name": "Marvel Atieno",
        "pp1": 23,
        "pp2": 19,
        "jum": 42
      },
      {
        "name": "Marion Shaniz",
        "pp1": 13,
        "pp2": 16,
        "jum": 29
      },
      {
        "name": "Maxmiriam Atieno",
        "pp1": 24,
        "pp2": 37,
        "jum": 61
      },
      {
        "name": "Mary Adhiambo",
        "pp1": 21,
        "pp2": 30,
        "jum": 51
      },
      {
        "name": "Mary Achieng",
        "pp1": 26,
        "pp2": 34,
        "jum": 60
      },
      {
        "name": "Martin Omondi",
        "pp1": 29,
        "pp2": 39,
        "jum": 68
      },
      {
        "name": "Nicole Atieno",
        "pp1": 28,
        "pp2": 45,
        "jum": 73
      },
      {
        "name": "Nelly Davine",
        "pp1": 28,
        "pp2": 45,
        "jum": 73
      },
      {
        "name": "Precious Avilia",
        "pp1": 21,
        "pp2": 36,
        "jum": 57
      },
      {
        "name": "Phemia Akinyi",
        "pp1": 33,
        "pp2": 45,
        "jum": 78
      },
      {
        "name": "Pauline Boyani",
        "pp1": 25,
        "pp2": 29,
        "jum": 54
      },
      {
        "name": "Rose Auma",
        "pp1": 30,
        "pp2": 42,
        "jum": 72
      },
      {
        "name": "Rihana Achieng",
        "pp1": 19,
        "pp2": 30,
        "jum": 49
      },
      {
        "name": "Romick Wesley",
        "pp1": 23,
        "pp2": 30,
        "jum": 53
      },
      {
        "name": "Ryan Odhiambo",
        "pp1": 24,
        "pp2": 25,
        "jum": 49
      },
      {
        "name": "Shantel Scarlet",
        "pp1": 31,
        "pp2": 37,
        "jum": 68
      },
      {
        "name": "Sheryl Akinyi",
        "pp1": 31,
        "pp2": 47,
        "jum": 78
      },
      {
        "name": "Stanley Mulupi",
        "pp1": 24,
        "pp2": 17,
        "jum": 41
      },
      {
        "name": "Tevia Tashley",
        "pp1": 19,
        "pp2": 20,
        "jum": 39
      },
      {
        "name": "Twayne Valine",
        "pp1": 29,
        "pp2": 34,
        "jum": 63
      },
      {
        "name": "Trizer Achieng",
        "pp1": 25,
        "pp2": 26,
        "jum": 51
      },
      {
        "name": "Violet Kamene",
        "pp1": 20,
        "pp2": 10,
        "jum": 30
      },
      {
        "name": "Viola Akinyi",
        "pp1": 26,
        "pp2": 27,
        "jum": 53
      },
      {
        "name": "Vidah Azwina",
        "pp1": 26,
        "pp2": 42,
        "jum": 68
      },
      {
        "name": "Victor Anatia",
        "pp1": 26,
        "pp2": 34,
        "jum": 60
      },
      {
        "name": "Vincent Otieno",
        "pp1": 26,
        "pp2": 37,
        "jum": 63
      },
      {
        "name": "Wesley Francis",
        "pp1": 22,
        "pp2": 26,
        "jum": 48
      }
    ]
  },
  {
    "grade": "Grade 9",
    "stream": "Orange",
    "subject": "social_studies",
    "learners": [
      {
        "name": "Angela Valencia",
        "mark": 40
      },
      {
        "name": "Anselm Kiziah",
        "mark": 51
      },
      {
        "name": "Agnes Angila",
        "mark": 25
      },
      {
        "name": "Annlincy Atieno",
        "mark": 57
      },
      {
        "name": "Alexander Peter",
        "mark": 67
      },
      {
        "name": "Alex Otieno",
        "mark": 35
      },
      {
        "name": "Byron Odhiambo",
        "mark": 25
      },
      {
        "name": "Brenda Adhiambo",
        "mark": 81
      },
      {
        "name": "Brammy Warren",
        "mark": 74
      },
      {
        "name": "Bravia Nicole",
        "mark": 76
      },
      {
        "name": "Collince Ochieng",
        "mark": 54
      },
      {
        "name": "Cindy Beryl",
        "mark": 64
      },
      {
        "name": "Chelsea Achieng",
        "mark": 55
      },
      {
        "name": "Diane Precious",
        "mark": 81
      },
      {
        "name": "Elizabeth Atieno",
        "mark": 86
      },
      {
        "name": "Emmy Achieng",
        "mark": 73
      },
      {
        "name": "Emmanuel Ochieng",
        "mark": 69
      },
      {
        "name": "Evance Odhiambo",
        "mark": 50
      },
      {
        "name": "Evance Osano",
        "mark": 63
      },
      {
        "name": "Euphemia Achieng",
        "mark": 43
      },
      {
        "name": "Elshamah Peter",
        "mark": 84
      },
      {
        "name": "Frank Odhiambo",
        "mark": 94
      },
      {
        "name": "Florence Achieng",
        "mark": 8
      },
      {
        "name": "Glorine Anyango",
        "mark": 50
      },
      {
        "name": "George Austine",
        "mark": 74
      },
      {
        "name": "Hans Godwin",
        "mark": 51
      },
      {
        "name": "John Brooks",
        "mark": 76
      },
      {
        "name": "Joseph Kelly",
        "mark": 65
      },
      {
        "name": "Judith Moraa",
        "mark": 94
      },
      {
        "name": "Joan Pendo",
        "mark": 82
      },
      {
        "name": "Joyce Amondi",
        "mark": 50
      },
      {
        "name": "Leila Pavine",
        "mark": 72
      },
      {
        "name": "Kelly Ogutu",
        "mark": 91
      },
      {
        "name": "Kevin Dindo",
        "mark": 78
      },
      {
        "name": "Koffi Anan",
        "mark": 80
      },
      {
        "name": "Lenox Bildad",
        "mark": 73
      },
      {
        "name": "Lincoln Sebastian",
        "mark": 76
      },
      {
        "name": "Lavenda Atieno",
        "mark": 50
      },
      {
        "name": "Miguel Omondi",
        "mark": 94
      },
      {
        "name": "Mike Omondi",
        "mark": 82
      },
      {
        "name": "Margret Jael",
        "mark": 64
      },
      {
        "name": "Maria Achieng",
        "mark": 60
      },
      {
        "name": "Princess Achieng",
        "mark": 44
      },
      {
        "name": "Policup Ochieng",
        "mark": 63
      },
      {
        "name": "Paul Okinyi",
        "mark": 57
      },
      {
        "name": "Ronney Oduor",
        "mark": 90
      },
      {
        "name": "Rita Atieno",
        "mark": 80
      },
      {
        "name": "Samuel Bazibo",
        "mark": 44
      },
      {
        "name": "Selfry Akinyi",
        "mark": 58
      },
      {
        "name": "Sharon Akinyi",
        "mark": 59
      },
      {
        "name": "Sharon Atieno",
        "mark": 56
      },
      {
        "name": "Sharlet Achieng",
        "mark": 84
      },
      {
        "name": "Shalate Akinyi",
        "mark": 64
      },
      {
        "name": "Sylvia Spencer",
        "mark": 53
      },
      {
        "name": "Timothy Owiti",
        "mark": 55
      },
      {
        "name": "Teddy Jecks",
        "mark": 66
      },
      {
        "name": "Vandical Oteri",
        "mark": 48
      },
      {
        "name": "Victorine Amondi",
        "mark": 81
      },
      {
        "name": "Vivien Rozyl",
        "mark": 74
      },
      {
        "name": "Walter Owino",
        "mark": 68
      },
      {
        "name": "Wayne Jumaa",
        "mark": 71
      },
      {
        "name": "Winnie Akinyi",
        "mark": 43
      },
      {
        "name": "Sheila Akinyi",
        "mark": 75
      }
    ]
  }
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
    learners: sec.learners.filter((row) => !shouldSkip(sec, row.name))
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

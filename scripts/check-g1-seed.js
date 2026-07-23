const b = require("./scripts/data/joel-omino-endterm2-timetable-slots");
const s = b.buildScheduleJson().slots.filter((x) => x.grade === "Grade 1");
console.log("count", s.length);
s.forEach((x) => console.log(x.date, x.time_start, x.learning_area));

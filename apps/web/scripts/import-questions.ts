import { getDb, closeDb } from "../src/db/client";
import { importQuestions } from "../src/lib/import-questions";

getDb();
const report = importQuestions();
console.log(
  `Imported ${report.giLiver} GI/liver, ${report.breast} breast, ${report.dermatopathology} dermatopathology, ${report.hematopathology} hematopathology (${report.total} total). Topic URLs: ${report.topicUrls}.`,
);
closeDb();

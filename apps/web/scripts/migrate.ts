import { getDb, closeDb } from "../src/db/client";

getDb();
console.log("Migrations applied.");
closeDb();

import { describe, expect, it } from "vitest";
import { getDb } from "../src/db/client";
import { importQuestions, importReport } from "../src/lib/import-questions";
import { withDatabase } from "./helpers";
import { createUser } from "../src/lib/auth";
import { startQuizSession, submitPractice } from "../src/lib/quiz";

describe("question import", () => {
  it("imports 917 GI/liver questions and 932 total", async () => {
    await withDatabase(() => {
      const report = importQuestions();
      expect(report.giLiver).toBe(917);
      expect(report.breast).toBe(5);
      expect(report.dermatopathology).toBe(5);
      expect(report.hematopathology).toBe(5);
      expect(report.total).toBe(932);
      expect(report.topicUrls).toBe(916);
      expect(report.ready).toBe(true);

      const db = getDb();
      const missing = db.prepare("SELECT topic_url, po_chapter FROM questions WHERE id = ?").get("po-1512834") as {
        topic_url: string | null;
      };
      expect(missing.topic_url).toBeNull();
      const casePage = db.prepare("SELECT topic_url FROM questions WHERE id = ?").get("po-3499284") as { topic_url: string };
      expect(casePage.topic_url).toBe("https://www.pathologyoutlines.com/caseofweek/case531.htm");

      const three = db.prepare("SELECT option_key FROM question_options WHERE question_id = ? ORDER BY position").all("po-2219293") as Array<{ option_key: string }>;
      expect(three.map((row) => row.option_key)).toEqual(["A", "B", "C"]);
      const threeB = db.prepare("SELECT COUNT(*) AS n FROM question_options WHERE question_id = ?").get("po-2123507") as { n: number };
      expect(threeB.n).toBe(3);

      const five = db.prepare("SELECT option_key FROM question_options WHERE question_id = ? ORDER BY position").all("po-2384228") as Array<{ option_key: string }>;
      expect(five.map((row) => row.option_key)).toContain("E");
      expect(five).toHaveLength(5);

      const sharedA = db.prepare("SELECT stem FROM questions WHERE id = ?").get("po-1440044") as { stem: string };
      const sharedB = db.prepare("SELECT stem FROM questions WHERE id = ?").get("po-2440046") as { stem: string };
      expect(sharedA.stem).toBe(sharedB.stem);
      expect(db.prepare("SELECT id FROM questions WHERE id = ?").get("po-1440044")).toBeTruthy();
      expect(db.prepare("SELECT id FROM questions WHERE id = ?").get("po-2440046")).toBeTruthy();
      expect(db.prepare("SELECT id FROM questions WHERE id = ?").get("po-1384226")).toBeTruthy();
      expect(db.prepare("SELECT id FROM questions WHERE id = ?").get("po-2384228")).toBeTruthy();

      for (const id of ["po-2540231", "po-1396345", "po-1595705"]) {
        expect(db.prepare("SELECT id FROM questions WHERE id = ?").get(id)).toBeTruthy();
      }

      const bad = db
        .prepare(
          `SELECT question_id FROM question_options GROUP BY question_id HAVING SUM(is_correct) != 1`,
        )
        .all();
      expect(bad).toHaveLength(0);
    });
  });

  it("re-imports by id and leaves attempts in place", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("owner", "long-enough-password", "owner");
      const session = startQuizSession(user.id, { mode: "practice", sid: 6, qid: "po-1623579" });
      expect(session?.questions).toHaveLength(1);
      const result = submitPractice(user.id, session!.id, "po-1623579", "B");
      expect(result.ok).toBe(true);
      const before = getDb().prepare("SELECT COUNT(*) AS n FROM attempts").get() as { n: number };
      expect(before.n).toBe(1);
      getDb().prepare("UPDATE questions SET stem = ? WHERE id = ?").run("stale stem", "po-1623579");
      const again = importQuestions();
      expect(again.total).toBe(932);
      const stem = getDb().prepare("SELECT stem FROM questions WHERE id = ?").get("po-1623579") as { stem: string };
      expect(stem.stem).not.toBe("stale stem");
      const after = getDb().prepare("SELECT COUNT(*) AS n FROM attempts").get() as { n: number };
      expect(after.n).toBe(1);
      expect(importReport().ready).toBe(true);
    });
  });
});

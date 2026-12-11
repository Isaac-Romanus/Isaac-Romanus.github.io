import { describe, expect, it } from "vitest";
import { getDb } from "../src/db/client";
import { createUser, createSession, sessionUser } from "../src/lib/auth";
import { importQuestions } from "../src/lib/import-questions";
import { dashboard, startQuizSession, stillWrong, submitPractice, toggleBookmark } from "../src/lib/quiz";
import { importProfileBackup } from "../src/lib/progress-import";
import { withDatabase } from "./helpers";

function correctKey(questionId: string): string {
  return (getDb().prepare("SELECT option_key FROM question_options WHERE question_id = ? AND is_correct = 1").get(questionId) as { option_key: string }).option_key;
}

function wrongKey(questionId: string): string {
  return (getDb().prepare("SELECT option_key FROM question_options WHERE question_id = ? AND is_correct = 0 LIMIT 1").get(questionId) as { option_key: string }).option_key;
}

describe("progress and incorrect review", () => {
  it("saves an incorrect answer for the signed-in user and lists it as still wrong", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("isaac", "owner-password-1", "owner");
      const other = await createUser("member", "owner-password-1", "member");
      const session = startQuizSession(user.id, { mode: "practice", sid: 6, qid: "po-1623579" });
      const result = submitPractice(user.id, session!.id, "po-1623579", wrongKey("po-1623579"));
      expect(result.ok && !result.correct).toBe(true);

      const wrong = stillWrong(user.id);
      expect(wrong.some((row) => row.questionId === "po-1623579")).toBe(true);
      expect(wrong.find((row) => row.questionId === "po-1623579")?.bank).toBe("gi-liver");
      expect(stillWrong(other.id)).toHaveLength(0);

      const review = startQuizSession(user.id, { mode: "review", sid: 6 });
      expect(review!.questions.some((question) => question.id === "po-1623579")).toBe(true);

      const token = createSession(user.id);
      expect(sessionUser(token)?.id).toBe(user.id);
      expect(stillWrong(user.id).some((row) => row.questionId === "po-1623579")).toBe(true);
    });
  });

  it("removes a question from still wrong after a later correct answer", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("isaac", "owner-password-1", "owner");
      const first = startQuizSession(user.id, { mode: "practice", sid: 6, qid: "po-1623579" });
      submitPractice(user.id, first!.id, "po-1623579", wrongKey("po-1623579"));
      expect(stillWrong(user.id).some((row) => row.questionId === "po-1623579")).toBe(true);

      const second = startQuizSession(user.id, { mode: "review", sid: 6, qid: "po-1623579" });
      expect(second!.questions).toHaveLength(1);
      const corrected = submitPractice(user.id, second!.id, "po-1623579", correctKey("po-1623579"));
      expect(corrected.ok && corrected.correct).toBe(true);
      expect(stillWrong(user.id).some((row) => row.questionId === "po-1623579")).toBe(false);
      expect(dashboard(user.id).stillWrong).toBe(0);
    });
  });

  it("keeps flags and Leitner state for the user", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("isaac", "owner-password-1", "owner");
      expect(toggleBookmark(user.id, "po-1623579")).toBe(true);
      const flagged = startQuizSession(user.id, { mode: "flagged" });
      expect(flagged!.questions.some((question) => question.id === "po-1623579")).toBe(true);

      const session = startQuizSession(user.id, { mode: "leitner", sid: 6, qid: "po-1623579" });
      expect(session!.questions).toHaveLength(1);
      submitPractice(user.id, session!.id, "po-1623579", correctKey("po-1623579"));
      const box = getDb().prepare("SELECT box FROM leitner WHERE user_id = ? AND question_id = ?").get(user.id, "po-1623579") as { box: number };
      expect(box.box).toBe(2);
      const token = createSession(user.id);
      expect(sessionUser(token)?.id).toBe(user.id);
      const stillFlagged = getDb().prepare("SELECT question_id FROM bookmarks WHERE user_id = ?").all(user.id) as Array<{ question_id: string }>;
      expect(stillFlagged.map((row) => row.question_id)).toContain("po-1623579");
    });
  });

  it("imports one profile from a version 1 backup", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("isaac", "owner-password-1", "owner");
      const backup = {
        version: 1,
        profiles: [
          { id: "p1", name: "Alpha" },
          { id: "p2", name: "Beta" },
        ],
        attempts: [
          { profileId: "p1", questionId: "po-1623579", correct: false, selectedKey: "B", mode: "practice", ts: Date.now() },
          { profileId: "p2", questionId: "po-br-0001", correct: false, selectedKey: "A", mode: "practice", ts: Date.now() },
          { profileId: "p1", questionId: "missing-question", correct: false, selectedKey: "A", mode: "practice", ts: Date.now() },
        ],
        bookmarks: [{ profileId: "p1", questionId: "po-1623579", ts: Date.now() }],
        leitner: [{ profileId: "p1", questionId: "po-1623579", box: 2, sid: 6, updatedAt: Date.now() }],
        examSessions: [{ profileId: "p1", total: 1, correct: 0, pct: 0, questionIds: ["po-1623579"], ts: Date.now() }],
        customQuestions: [],
      };
      const result = importProfileBackup(user.id, JSON.stringify(backup), "p1", false);
      expect(result.ok).toBe(true);
      expect(stillWrong(user.id).some((row) => row.questionId === "po-1623579")).toBe(true);
      expect(stillWrong(user.id).some((row) => row.questionId === "po-br-0001")).toBe(false);
      const unknown = getDb().prepare("SELECT COUNT(*) AS n FROM attempts WHERE question_id = ?").get("missing-question") as { n: number };
      expect(unknown.n).toBe(0);
    });
  });
});

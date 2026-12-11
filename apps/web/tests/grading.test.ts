import { describe, expect, it } from "vitest";
import { getDb } from "../src/db/client";
import { createUser } from "../src/lib/auth";
import { importQuestions } from "../src/lib/import-questions";
import { finishExam, getQuizSession, startQuizSession, submitExamAnswer, submitPractice } from "../src/lib/quiz";
import { withDatabase } from "./helpers";

function correctKey(questionId: string): string {
  const row = getDb()
    .prepare("SELECT option_key FROM question_options WHERE question_id = ? AND is_correct = 1")
    .get(questionId) as { option_key: string };
  return row.option_key;
}

function wrongKey(questionId: string): string {
  const row = getDb()
    .prepare("SELECT option_key FROM question_options WHERE question_id = ? AND is_correct = 0 ORDER BY position LIMIT 1")
    .get(questionId) as { option_key: string };
  return row.option_key;
}

describe("server-side grading", () => {
  it("omits correct answers from the session start payload", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("grader", "long-enough-password", "owner");
      const session = startQuizSession(user.id, { mode: "practice", sid: 6, count: 8 });
      const payload = JSON.stringify(session);
      expect(payload).not.toMatch(/"correct"\s*:/);
      expect(payload).not.toMatch(/"is_correct"\s*:/);
      expect(payload).not.toMatch(/"correctKey"\s*:/);
      expect(payload).not.toMatch(/"explanations"\s*:/);
      for (const question of session!.questions) {
        expect(question.options.every((option) => !("correct" in option))).toBe(true);
        expect(question.reveal).toBeNull();
      }
    });
  });

  it("grades on the server and rejects a second reveal", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("grader", "long-enough-password", "owner");
      const session = startQuizSession(user.id, { mode: "practice", sid: 6, qid: "po-1623579" });
      const right = submitPractice(user.id, session!.id, "po-1623579", correctKey("po-1623579"));
      expect(right.ok).toBe(true);
      if (right.ok) {
        expect(right.correct).toBe(true);
        expect(right.correctKey).toBe(correctKey("po-1623579"));
        expect(right.explanations.length).toBeGreaterThan(0);
      }
      const again = submitPractice(user.id, session!.id, "po-1623579", wrongKey("po-1623579"));
      expect(again.ok).toBe(false);
    });
  });

  it("answers a 3-option question and a 5-option question including option E", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("grader", "long-enough-password", "owner");
      const three = startQuizSession(user.id, { mode: "practice", sid: 6, qid: "po-2219293" });
      expect(three?.questions[0].options).toHaveLength(3);
      const threeResult = submitPractice(user.id, three!.id, "po-2219293", correctKey("po-2219293"));
      expect(threeResult.ok && threeResult.correct).toBe(true);

      const fiveId = (
        getDb()
          .prepare(
            `SELECT question_id FROM question_options GROUP BY question_id HAVING COUNT(*) = 5 AND SUM(CASE WHEN option_key = 'E' AND is_correct = 1 THEN 1 ELSE 0 END) = 1 LIMIT 1`,
          )
          .get() as { question_id: string }
      ).question_id;
      const five = startQuizSession(user.id, { mode: "practice", sid: 6, qid: fiveId });
      expect(five?.questions[0].options.map((option) => option.key)).toContain("E");
      const fiveResult = submitPractice(user.id, five!.id, fiveId, "E");
      expect(fiveResult.ok).toBe(true);
      if (fiveResult.ok) expect(fiveResult.correct).toBe(true);
    });
  });

  it("keeps exam answers hidden until finish and grades the last stored key", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("grader", "long-enough-password", "owner");
      const session = startQuizSession(user.id, { mode: "exam", sid: 3, count: 2 });
      expect(session!.questions.length).toBeGreaterThan(0);
      const first = session!.questions[0];
      const stored = submitExamAnswer(user.id, session!.id, first.id, wrongKey(first.id));
      expect(stored.ok).toBe(true);
      const changed = submitExamAnswer(user.id, session!.id, first.id, correctKey(first.id));
      expect(changed.ok).toBe(true);
      const mid = getQuizSession(user.id, session!.id);
      expect(JSON.stringify(mid)).not.toMatch(/"correctKey"\s*:/);
      expect(mid!.questions[0].reveal).toBeNull();
      const finished = finishExam(user.id, session!.id);
      expect(finished.ok).toBe(true);
      if (finished.ok) {
        expect(finished.review[0].selected).toBe(correctKey(first.id));
        expect(finished.review[0].correct).toBe(true);
        expect(finished.correct).toBeGreaterThanOrEqual(1);
      }
    });
  });

  it("uses only complete GI questions in exam mode", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("grader", "long-enough-password", "owner");
      const session = startQuizSession(user.id, { mode: "exam", sid: 6, count: 200 });
      expect(session!.questions.length).toBe(98);
      const partial = getDb()
        .prepare("SELECT id FROM questions WHERE bank_slug = 'gi-liver' AND explanation_status = 'partial' LIMIT 1")
        .get() as { id: string };
      const practice = startQuizSession(user.id, { mode: "practice", sid: 6, qid: partial.id });
      expect(practice!.questions).toHaveLength(1);
    });
  });

  it("can start a mixed session across GI/liver and breast", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("grader", "long-enough-password", "owner");
      const session = startQuizSession(user.id, { mode: "practice", sids: "6,3", count: 12 });
      expect(session!.questions.length).toBe(12);
      const banks = new Set(
        session!.questions.map((question) => {
          const row = getDb().prepare("SELECT bank_slug FROM questions WHERE id = ?").get(question.id) as { bank_slug: string };
          return row.bank_slug;
        }),
      );
      expect(banks.has("gi-liver") || banks.has("breast")).toBe(true);
    });
  });
});

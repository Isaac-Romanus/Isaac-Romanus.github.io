import { describe, expect, it } from "vitest";
import { getDb } from "../src/db/client";
import { createUser, createSession, sessionUser } from "../src/lib/auth";
import { importQuestions } from "../src/lib/import-questions";
import { dashboard, startQuizSession, stillWrong, submitPractice, toggleBookmark } from "../src/lib/quiz";
import fs from "node:fs";
import path from "node:path";
import { deleteProgress, exportProgress, importProfileBackup } from "../src/lib/progress-import";
import { shouldResumeSavedSession } from "../src/lib/quiz-resume";
import { storeCustomImage } from "../src/lib/custom-questions";
import { endQuizSession, finishExam, getQuizSession, startQuizSession as startSession, submitExamAnswer } from "../src/lib/quiz";
import { saveCustomQuestion } from "../src/lib/custom-questions";
import { formatExamTime } from "../src/lib/exam-time";
import { clientKey } from "../src/lib/client-key";
import { acceptedImageMime } from "../src/lib/image-bytes";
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
      const stored = getDb().prepare("SELECT correct, selected_key FROM attempts WHERE user_id = ? AND question_id = ?").get(user.id, "po-1623579") as {
        correct: number;
        selected_key: string;
      };
      const expected = stored.selected_key === correctKey("po-1623579") ? 1 : 0;
      expect(stored.correct).toBe(expected);
    });
  });

  it("starts a new review after ending a session and keeps current still-wrong questions", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("isaac", "owner-password-1", "owner");
      const practice = startQuizSession(user.id, { mode: "practice", sid: 6, qid: "po-1623579" });
      submitPractice(user.id, practice!.id, "po-1623579", wrongKey("po-1623579"));
      const otherWrong = startQuizSession(user.id, { mode: "practice", sid: 6, qid: "po-2219293" });
      submitPractice(user.id, otherWrong!.id, "po-2219293", wrongKey("po-2219293"));

      const review = startQuizSession(user.id, { mode: "review", sid: 6 });
      expect(review!.questions.some((question) => question.id === "po-1623579")).toBe(true);
      const resumed = getQuizSession(user.id, review!.id);
      expect(resumed?.finished).toBe(false);
      expect(resumed?.id).toBe(review!.id);

      submitPractice(user.id, review!.id, "po-1623579", correctKey("po-1623579"));
      expect(endQuizSession(user.id, review!.id).ok).toBe(true);
      expect(getQuizSession(user.id, review!.id)?.finished).toBe(true);

      const again = startQuizSession(user.id, { mode: "review", sid: 6 });
      expect(again!.id).not.toBe(review!.id);
      expect(again!.questions.some((question) => question.id === "po-1623579")).toBe(false);
      expect(again!.questions.some((question) => question.id === "po-2219293")).toBe(true);
    });
  });

  it("does not resume a review-wrong session after leaving, and a new start uses current progress", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("isaac", "owner-password-1", "owner");
      const practice = startQuizSession(user.id, { mode: "practice", sid: 6, qid: "po-1623579" });
      submitPractice(user.id, practice!.id, "po-1623579", wrongKey("po-1623579"));
      const otherWrong = startQuizSession(user.id, { mode: "practice", sid: 6, qid: "po-2219293" });
      submitPractice(user.id, otherWrong!.id, "po-2219293", wrongKey("po-2219293"));

      const review = startQuizSession(user.id, { mode: "review", sid: 6 });
      expect(review!.questions.some((question) => question.id === "po-1623579")).toBe(true);
      expect(shouldResumeSavedSession(review!, "reload", false)).toBe(true);
      expect(shouldResumeSavedSession(review!, "navigate", false)).toBe(false);
      expect(shouldResumeSavedSession(review!, "reload", true)).toBe(false);

      const unfinished = getQuizSession(user.id, review!.id);
      expect(unfinished?.finished).toBe(false);
      expect(unfinished?.questions.some((question) => question.id === "po-1623579")).toBe(true);

      const later = startQuizSession(user.id, { mode: "practice", sid: 6, qid: "po-1623579" });
      submitPractice(user.id, later!.id, "po-1623579", correctKey("po-1623579"));
      expect(getQuizSession(user.id, review!.id)?.questions.some((question) => question.id === "po-1623579")).toBe(true);

      const restarted = startQuizSession(user.id, { mode: "review", sid: 6 });
      expect(restarted!.id).not.toBe(review!.id);
      expect(restarted!.questions.some((question) => question.id === "po-1623579")).toBe(false);
      expect(restarted!.questions.some((question) => question.id === "po-2219293")).toBe(true);
    });
  });

  it("resumes finished exam results only when the results page is reloaded", async () => {
    expect(
      shouldResumeSavedSession({ finished: true, mode: "exam", examResult: { total: 1 } }, "reload", false),
    ).toBe(true);
    expect(
      shouldResumeSavedSession({ finished: true, mode: "exam", examResult: { total: 1 } }, "navigate", false),
    ).toBe(false);
    expect(shouldResumeSavedSession({ finished: true, mode: "practice", examResult: null }, "reload", false)).toBe(false);
  });

  it("keeps another user's custom question when the same id is imported", async () => {
    await withDatabase(async () => {
      importQuestions();
      const owner = await createUser("isaac", "owner-password-1", "owner");
      const member = await createUser("member", "owner-password-1", "member");
      const saved = saveCustomQuestion(owner.id, {
        stem: "Owner stem",
        sid: 6,
        options: [
          { key: "A", text: "Owner A", correct: true, explanation: "Owner explanation" },
          { key: "B", text: "Owner B", correct: false },
        ],
      });
      const backup = {
        version: 1,
        profiles: [{ id: "p1", name: "Member" }],
        attempts: [],
        bookmarks: [],
        leitner: [],
        examSessions: [],
        customQuestions: [
          {
            id: saved.id,
            stem: "Member stem",
            po_subspecialty_id: 6,
            options: [
              { key: "A", text: "Member A", correct: false },
              { key: "B", text: "Member B", correct: true },
            ],
          },
        ],
      };
      const imported = importProfileBackup(member.id, JSON.stringify(backup), "p1", false);
      expect(imported.ok).toBe(true);
      const ownerRow = getDb().prepare("SELECT stem FROM custom_questions WHERE user_id = ? AND id = ?").get(owner.id, saved.id) as { stem: string };
      const memberRow = getDb().prepare("SELECT stem FROM custom_questions WHERE user_id = ? AND id = ?").get(member.id, saved.id) as { stem: string };
      expect(ownerRow.stem).toBe("Owner stem");
      expect(memberRow.stem).toBe("Member stem");
      const ownerOption = getDb()
        .prepare("SELECT text FROM custom_options WHERE user_id = ? AND question_id = ? AND option_key = ?")
        .get(owner.id, saved.id, "A") as { text: string };
      expect(ownerOption.text).toBe("Owner A");
    });
  });

  it("exports progress that can be imported again", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("isaac", "owner-password-1", "owner");
      const session = startQuizSession(user.id, { mode: "practice", sid: 6, qid: "po-1623579" });
      submitPractice(user.id, session!.id, "po-1623579", wrongKey("po-1623579"));
      toggleBookmark(user.id, "po-1623579");
      saveCustomQuestion(user.id, {
        stem: "Exported stem",
        sid: 6,
        options: [
          { key: "A", text: "Yes", correct: true },
          { key: "B", text: "No", correct: false },
        ],
      });
      const exported = exportProgress(user.id);
      const other = await createUser("member", "owner-password-1", "member");
      const imported = importProfileBackup(other.id, JSON.stringify(exported), "account", false);
      expect(imported.ok).toBe(true);
      expect(stillWrong(other.id).some((row) => row.questionId === "po-1623579")).toBe(true);
      const custom = getDb().prepare("SELECT stem FROM custom_questions WHERE user_id = ?").get(other.id) as { stem: string };
      expect(custom.stem).toBe("Exported stem");
    });
  });

  it("records a practice answer once and finishes an exam once", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("isaac", "owner-password-1", "owner");
      const session = startQuizSession(user.id, { mode: "practice", sid: 6, qid: "po-1623579" });
      submitPractice(user.id, session!.id, "po-1623579", correctKey("po-1623579"));
      const again = submitPractice(user.id, session!.id, "po-1623579", wrongKey("po-1623579"));
      expect(again.ok).toBe(false);
      const attempts = getDb().prepare("SELECT COUNT(*) AS n FROM attempts WHERE user_id = ?").get(user.id) as { n: number };
      expect(attempts.n).toBe(1);

      const exam = startSession(user.id, { mode: "exam", sid: 3, count: 2 });
      const first = exam!.questions[0];
      submitExamAnswer(user.id, exam!.id, first.id, correctKey(first.id));
      expect(finishExam(user.id, exam!.id).ok).toBe(true);
      expect(finishExam(user.id, exam!.id).ok).toBe(true);
      const examAttempts = getDb().prepare("SELECT COUNT(*) AS n FROM attempts WHERE user_id = ? AND mode = 'exam'").get(user.id) as { n: number };
      expect(examAttempts.n).toBe(exam!.questions.length);
    });
  });

  it("uses the later attempt when timestamps are equal", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("isaac", "owner-password-1", "owner");
      const now = Date.now();
      getDb()
        .prepare("INSERT INTO attempts (id, user_id, question_id, selected_key, correct, mode, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .run("a1", user.id, "po-1623579", wrongKey("po-1623579"), 0, "practice", now);
      getDb()
        .prepare("INSERT INTO attempts (id, user_id, question_id, selected_key, correct, mode, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .run("a2", user.id, "po-1623579", correctKey("po-1623579"), 1, "practice", now);
      expect(stillWrong(user.id).some((row) => row.questionId === "po-1623579")).toBe(false);
    });
  });

  it("removes custom questions missing from a replacement backup, including image files", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("isaac", "owner-password-1", "owner");
      const other = await createUser("member", "owner-password-1", "member");
      const kept = saveCustomQuestion(user.id, {
        stem: "Keep me",
        sid: 6,
        options: [
          { key: "A", text: "Yes", correct: true },
          { key: "B", text: "No", correct: false },
        ],
      });
      const dropped = saveCustomQuestion(user.id, {
        stem: "Drop me",
        sid: 6,
        options: [
          { key: "A", text: "Yes", correct: true },
          { key: "B", text: "No", correct: false },
        ],
      });
      const otherQuestion = saveCustomQuestion(other.id, {
        stem: "Other user",
        sid: 6,
        options: [
          { key: "A", text: "Yes", correct: true },
          { key: "B", text: "No", correct: false },
        ],
      });
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
      const stored = storeCustomImage(user.id, dropped.id, "image/png", png, "drop", "drop");
      const imagePath = (
        getDb().prepare("SELECT file_path FROM custom_images WHERE id = ? AND user_id = ?").get(stored.id, user.id) as {
          file_path: string;
        }
      ).file_path;
      expect(fs.existsSync(imagePath)).toBe(true);

      const backup = {
        version: 1,
        profiles: [{ id: "account", name: "Account" }],
        attempts: [],
        bookmarks: [],
        leitner: [],
        examSessions: [],
        customQuestions: [
          {
            id: kept.id,
            stem: "Keep me",
            po_subspecialty_id: 6,
            options: [
              { key: "A", text: "Yes", correct: true },
              { key: "B", text: "No", correct: false },
            ],
          },
        ],
      };
      const replaced = importProfileBackup(user.id, JSON.stringify(backup), "account", true);
      expect(replaced.ok).toBe(true);
      const remaining = getDb().prepare("SELECT id, stem FROM custom_questions WHERE user_id = ?").all(user.id) as Array<{
        id: string;
        stem: string;
      }>;
      expect(remaining.map((row) => row.id)).toEqual([kept.id]);
      expect(getDb().prepare("SELECT id FROM custom_questions WHERE user_id = ? AND id = ?").get(user.id, dropped.id)).toBeUndefined();
      expect(fs.existsSync(imagePath)).toBe(false);
      expect(
        getDb().prepare("SELECT stem FROM custom_questions WHERE user_id = ? AND id = ?").get(other.id, otherQuestion.id),
      ).toEqual({ stem: "Other user" });
      expect(path.basename(imagePath).length).toBeGreaterThan(0);
    });
  });

  it("deletes custom questions and uploaded images with progress", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("isaac", "owner-password-1", "owner");
      const other = await createUser("member", "owner-password-1", "member");
      const saved = saveCustomQuestion(user.id, {
        stem: "Delete me",
        sid: 6,
        options: [
          { key: "A", text: "Yes", correct: true },
          { key: "B", text: "No", correct: false },
        ],
      });
      const otherQuestion = saveCustomQuestion(other.id, {
        stem: "Keep other",
        sid: 6,
        options: [
          { key: "A", text: "Yes", correct: true },
          { key: "B", text: "No", correct: false },
        ],
      });
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
      const stored = storeCustomImage(user.id, saved.id, "image/png", png, "delete", "delete");
      const imagePath = (
        getDb().prepare("SELECT file_path FROM custom_images WHERE id = ? AND user_id = ?").get(stored.id, user.id) as {
          file_path: string;
        }
      ).file_path;
      deleteProgress(user.id);
      expect(getDb().prepare("SELECT COUNT(*) AS n FROM custom_questions WHERE user_id = ?").get(user.id)).toEqual({ n: 0 });
      expect(getDb().prepare("SELECT COUNT(*) AS n FROM custom_images WHERE user_id = ?").get(user.id)).toEqual({ n: 0 });
      expect(fs.existsSync(imagePath)).toBe(false);
      expect(
        getDb().prepare("SELECT stem FROM custom_questions WHERE user_id = ? AND id = ?").get(other.id, otherQuestion.id),
      ).toEqual({ stem: "Keep other" });
    });
  });

  it("formats a full minute without showing 60 seconds", async () => {
    expect(formatExamTime(60000)).toBe("1:00");
    expect(formatExamTime(59000)).toBe("0:59");
    expect(formatExamTime(1000)).toBe("0:01");
  });

  it("does not use the first forwarded address as the client key", async () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.9, 198.51.100.4" });
    expect(clientKey(headers)).toBe("198.51.100.4");
    const fly = new Headers({ "fly-client-ip": "192.0.2.8", "x-forwarded-for": "203.0.113.9" });
    expect(clientKey(fly)).toBe("192.0.2.8");
  });

  it("rejects an image whose declared type does not match its bytes", async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
    expect(acceptedImageMime(png, "image/png")).toBe("image/png");
    expect(acceptedImageMime(png, "image/jpeg")).toBeNull();
    expect(acceptedImageMime(Buffer.from("not-an-image"), "image/png")).toBeNull();
  });
});

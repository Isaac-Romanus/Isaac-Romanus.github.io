import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { getDb } from "../src/db/client";
import { createUser } from "../src/lib/auth";
import { importQuestions } from "../src/lib/import-questions";
import { startQuizSession, submitPractice } from "../src/lib/quiz";
import { buildReadingPanel, shouldOpenReadingPanel } from "../src/lib/reading-panel";
import { withDatabase } from "./helpers";

describe("reading panel", () => {
  it("opens after an incorrect practice answer and includes attribution and the stored topic link", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("isaac", "owner-password-1", "owner");
      const session = startQuizSession(user.id, { mode: "practice", sid: 6, qid: "po-1623579" });
      const wrong = (getDb().prepare("SELECT option_key FROM question_options WHERE question_id = ? AND is_correct = 0 LIMIT 1").get("po-1623579") as { option_key: string }).option_key;
      const result = submitPractice(user.id, session!.id, "po-1623579", wrong);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.correct).toBe(false);
      expect(result.openReadingPanel).toBe(true);
      expect(result.reading.attribution).toBe("Courtesy of PathologyOutlines.com");
      expect(result.reading.title).toBe("Further reading");
      expect(result.reading.topicUrl).toBe("https://www.pathologyoutlines.com/topic/appendixfeatures.html");
      expect(result.reading.reviewUrl).toContain("pathologyoutlines.com");
      expect(result.reading.ownershipNote).toMatch(/not reproduced/);
      expect(result.reading.explanations.length).toBeGreaterThan(0);
      expect(JSON.stringify(result.reading)).not.toMatch(/<html/i);
    });
  });

  it("does not open automatically after a correct answer, and still works without a topic URL", async () => {
    await withDatabase(async () => {
      importQuestions();
      const user = await createUser("isaac", "owner-password-1", "owner");
      const session = startQuizSession(user.id, { mode: "practice", sid: 6, qid: "po-1623579" });
      const right = (getDb().prepare("SELECT option_key FROM question_options WHERE question_id = ? AND is_correct = 1").get("po-1623579") as { option_key: string }).option_key;
      const result = submitPractice(user.id, session!.id, "po-1623579", right);
      expect(result.ok && result.correct).toBe(true);
      if (result.ok) expect(result.openReadingPanel).toBe(false);

      const missing = startQuizSession(user.id, { mode: "practice", sid: 6, qid: "po-1512834" });
      const wrong = (getDb().prepare("SELECT option_key FROM question_options WHERE question_id = ? AND is_correct = 0 LIMIT 1").get("po-1512834") as { option_key: string }).option_key;
      const missed = submitPractice(user.id, missing!.id, "po-1512834", wrong);
      expect(missed.ok).toBe(true);
      if (missed.ok) {
        expect(missed.reading.topicUrl).toBeNull();
        expect(missed.reading.reviewUrl).toBeTruthy();
        expect(missed.reading.attribution).toBe("Courtesy of PathologyOutlines.com");
      }
    });
  });

  it("builds link-only panel content and the client component keeps the dialog contract", () => {
    const panel = buildReadingPanel({
      chapter: "Appendix",
      explanations: [{ key: "A", correct: true, selected: false, text: "Stored explanation." }],
      topicUrl: "https://www.pathologyoutlines.com/topic/appendixfeatures.html",
      sourceUrl: "https://www.pathologyoutlines.com/review-questions?sid=6",
    });
    expect(panel.attribution).toBe("Courtesy of PathologyOutlines.com");
    expect(panel.topicUrl).toContain("/topic/");
    expect(shouldOpenReadingPanel(false, "practice", false)).toBe(true);
    expect(shouldOpenReadingPanel(true, "practice", false)).toBe(false);
    expect(shouldOpenReadingPanel(false, "exam", false)).toBe(false);

    const source = fs.readFileSync(path.join(__dirname, "../src/components/ReadingPanel.tsx"), "utf8");
    expect(source).toContain('aria-modal="true"');
    expect(source).toContain("Further reading");
    expect(source).toContain('rel="noopener noreferrer"');
    expect(source).toContain("Escape");
    expect(source).not.toMatch(/fetch\(/);
    expect(source).not.toMatch(/iframe/i);

    const rejected = buildReadingPanel({
      chapter: "",
      explanations: [],
      topicUrl: "http://example.com/not-allowed",
      sourceUrl: "https://www.pathologyoutlines.com/review-questions?sid=3",
    });
    expect(rejected.topicUrl).toBeNull();
    expect(rejected.topicLabel).toBe("");
  });
});

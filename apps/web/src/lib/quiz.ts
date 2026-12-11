import type Database from "better-sqlite3";
import { getDb } from "@/db/client";
import { newId } from "@/lib/ids";
import { slugForSid } from "@/lib/banks";
import {
  getQuestionForUser,
  loadAllImported,
  loadCustomQuestions,
  loadImportedBySlugs,
  publicQuestion,
  type LoadedQuestion,
} from "@/lib/questions";
import { explanationsForDisplay } from "@/lib/explanations";
import { buildReadingPanel, shouldOpenReadingPanel } from "@/lib/reading-panel";
import { acceptedTopicUrl } from "@/lib/images";

export type StartInput = {
  mode?: string;
  sid?: string | number | null;
  sids?: string | string[] | number[] | null;
  count?: number | string | null;
  tag?: string | null;
  field?: string | null;
  related?: string | null;
  qid?: string | null;
  timer?: number | string | null;
};

type Reveal = {
  selectedKey: string;
  correct: boolean;
  correctKey: string;
  explanations: ReturnType<typeof explanationsForDisplay>;
};

type SessionState = {
  index: number;
  answers: Record<string, string>;
  reveals: Record<string, Reveal>;
  finished: boolean;
  timerMinutes: number;
  startedAt: number;
  params: Record<string, string | null>;
  examResult?: ExamResult;
};

type ExamResult = {
  total: number;
  correct: number;
  pct: number;
  review: Array<{
    id: string;
    stem: string;
    selected: string | null;
    correct: boolean;
    correctKey: string | null;
    explanations: ReturnType<typeof explanationsForDisplay>;
    reading: ReturnType<typeof buildReadingPanel> | null;
  }>;
};

const LEITNER_DAYS: Record<number, number> = { 1: 0, 2: 1, 3: 3, 4: 7, 5: 14 };
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;

function dbOr(db?: Database.Database): Database.Database {
  return db || getDb();
}

function shuffle<T>(items: T[]): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function parseSids(input: StartInput): string[] {
  const raw = input.sids ?? input.sid ?? [];
  if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
  return String(raw)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseCount(value: StartInput["count"]): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : parseInt(String(value), 10);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

function latestAttempts(db: Database.Database, userId: string): Map<string, { correct: boolean; selected: string | null; at: number }> {
  const rows = db
    .prepare("SELECT question_id, correct, selected_key, created_at, rowid AS rid FROM attempts WHERE user_id = ? ORDER BY created_at ASC, rowid ASC")
    .all(userId) as Array<{ question_id: string; correct: number; selected_key: string | null; created_at: number; rid: number }>;
  const map = new Map<string, { correct: boolean; selected: string | null; at: number; rid: number }>();
  for (const row of rows) {
    const previous = map.get(row.question_id);
    if (!previous || row.created_at > previous.at || (row.created_at === previous.at && row.rid >= previous.rid)) {
      map.set(row.question_id, {
        correct: row.correct === 1,
        selected: row.selected_key,
        at: row.created_at,
        rid: row.rid,
      });
    }
  }
  return map;
}

function answeredIds(db: Database.Database, userId: string): Set<string> {
  const rows = db.prepare("SELECT DISTINCT question_id FROM attempts WHERE user_id = ?").all(userId) as Array<{
    question_id: string;
  }>;
  return new Set(rows.map((row) => row.question_id));
}

function bookmarkIds(db: Database.Database, userId: string): Set<string> {
  const rows = db.prepare("SELECT question_id FROM bookmarks WHERE user_id = ?").all(userId) as Array<{
    question_id: string;
  }>;
  return new Set(rows.map((row) => row.question_id));
}

function leitnerMap(db: Database.Database, userId: string): Map<string, { box: number; updatedAt: number }> {
  const rows = db.prepare("SELECT question_id, box, updated_at FROM leitner WHERE user_id = ?").all(userId) as Array<{
    question_id: string;
    box: number;
    updated_at: number;
  }>;
  return new Map(rows.map((row) => [row.question_id, { box: row.box || 1, updatedAt: row.updated_at || 0 }]));
}

function isDue(entry: { box: number; updatedAt: number } | undefined): boolean {
  if (!entry) return true;
  const days = LEITNER_DAYS[entry.box] ?? 0;
  if (days === 0) return true;
  return Date.now() >= entry.updatedAt + days * 24 * 60 * 60 * 1000;
}

function pickLeitner(questions: LoadedQuestion[], entries: Map<string, { box: number; updatedAt: number }>): LoadedQuestion[] {
  const due: Array<{ question: LoadedQuestion; box: number }> = [];
  const fresh: LoadedQuestion[] = [];
  for (const question of questions) {
    const entry = entries.get(question.id);
    if (!entry) fresh.push(question);
    else if (isDue(entry)) due.push({ question, box: entry.box || 1 });
  }
  due.sort((a, b) => a.box - b.box);
  return due.map((item) => item.question).concat(fresh);
}

function filterByTag(questions: LoadedQuestion[], tag: string | null | undefined): LoadedQuestion[] {
  if (!tag) return questions;
  const needle = tag.toLowerCase();
  return questions.filter((question) => question.tags.some((item) => String(item).toLowerCase() === needle));
}

function purgeOldSessions(db: Database.Database): void {
  db.prepare("DELETE FROM quiz_sessions WHERE updated_at < ? AND state_json NOT LIKE '%\"finished\":true%'").run(
    Date.now() - SESSION_TTL_MS,
  );
}

export function startQuizSession(userId: string, input: StartInput, db?: Database.Database) {
  const database = dbOr(db);
  try {
    purgeOldSessions(database);
  } catch {
    database
      .prepare("DELETE FROM quiz_sessions WHERE updated_at < ?")
      .run(Date.now() - SESSION_TTL_MS);
  }

  let mode = input.mode || "practice";
  if (mode === "mixed") mode = "practice";
  const sids = parseSids(input);
  const sidNumbers = sids.map((sid) => Number(sid)).filter((sid) => Number.isFinite(sid));
  const slugs = sids.map((sid) => slugForSid(sid)).filter((slug): slug is string => Boolean(slug));
  const uniqueSlugs = slugs.filter((slug, index) => slugs.indexOf(slug) === index);

  const flaggedWithoutBanks = mode === "flagged" && sids.length === 0;
  const imported = flaggedWithoutBanks ? loadAllImported(database) : loadImportedBySlugs(uniqueSlugs, database);
  const custom = loadCustomQuestions(userId, flaggedWithoutBanks ? null : sidNumbers, database);

  const mergedMap = new Map<string, LoadedQuestion>();
  for (const question of imported) mergedMap.set(question.id, question);
  for (const question of custom) mergedMap.set(question.id, question);
  let pool = Array.from(mergedMap.values());
  pool = filterByTag(pool, input.tag || null);

  if (mode === "exam") {
    pool = pool.filter((question) => question.explanationStatus === "complete");
  }

  const latest = latestAttempts(database, userId);
  if (mode === "review") {
    pool = pool.filter((question) => {
      const last = latest.get(question.id);
      return Boolean(last && !last.correct);
    });
  } else if (mode === "unanswered") {
    const answered = answeredIds(database, userId);
    pool = pool.filter((question) => !answered.has(question.id));
  } else if (mode === "flagged") {
    const marks = bookmarkIds(database, userId);
    pool = pool.filter((question) => marks.has(question.id));
  }

  if (mode === "leitner") {
    pool = pickLeitner(pool, leitnerMap(database, userId));
  } else if (mode !== "flagged") {
    pool = shuffle(pool);
  }

  const qid = input.qid || null;
  const count = parseCount(input.count);
  if (qid) {
    pool = pool.filter((question) => question.id === qid);
  } else if (count) {
    pool = pool.slice(0, count);
  }

  const timerMinutes = Math.max(0, Number(input.timer || 0) || 0);
  const now = Date.now();
  const state: SessionState = {
    index: 0,
    answers: {},
    reveals: {},
    finished: false,
    timerMinutes: mode === "exam" ? timerMinutes : 0,
    startedAt: now,
    params: {
      mode,
      sid: input.sid ? String(input.sid) : null,
      sids: sids.join(",") || null,
      count: count ? String(count) : null,
      tag: input.tag || null,
      field: input.field || null,
      related: input.related || null,
      qid,
      timer: timerMinutes ? String(timerMinutes) : null,
    },
  };
  const id = newId();
  database
    .prepare(
      `INSERT INTO quiz_sessions (id, user_id, mode, question_ids_json, state_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(id, userId, mode, JSON.stringify(pool.map((question) => question.id)), JSON.stringify(state), now, now);

  return presentSession(database, userId, id);
}

function loadSession(db: Database.Database, userId: string, sessionId: string) {
  const row = db
    .prepare("SELECT * FROM quiz_sessions WHERE id = ? AND user_id = ?")
    .get(sessionId, userId) as
    | {
        id: string;
        user_id: string;
        mode: string;
        question_ids_json: string;
        state_json: string;
        created_at: number;
        updated_at: number;
      }
    | undefined;
  if (!row) return null;
  return {
    ...row,
    questionIds: JSON.parse(row.question_ids_json) as string[],
    state: JSON.parse(row.state_json) as SessionState,
  };
}

function saveState(db: Database.Database, sessionId: string, state: SessionState): void {
  db.prepare("UPDATE quiz_sessions SET state_json = ?, updated_at = ? WHERE id = ?").run(
    JSON.stringify(state),
    Date.now(),
    sessionId,
  );
}

function timerExpired(state: SessionState, mode: string): boolean {
  if (mode !== "exam" || !state.timerMinutes || state.finished) return false;
  return Date.now() >= state.startedAt + state.timerMinutes * 60 * 1000;
}

function remainingMs(state: SessionState, mode: string): number | null {
  if (mode !== "exam" || !state.timerMinutes) return null;
  return Math.max(0, state.startedAt + state.timerMinutes * 60 * 1000 - Date.now());
}

function replacementFor(db: Database.Database, chapter: string | null): string | null {
  if (!chapter) return null;
  const row = db.prepare("SELECT topic_url FROM topic_links WHERE chapter_name = ?").get(chapter) as
    | { topic_url: string }
    | undefined;
  return row ? acceptedTopicUrl(row.topic_url) : null;
}

function readingFor(db: Database.Database, question: LoadedQuestion, explanations: Reveal["explanations"]) {
  return buildReadingPanel({
    chapter: question.chapter,
    explanations,
    topicUrl: question.topicUrl,
    replacementUrl: replacementFor(db, question.chapter),
    sourceUrl: question.sourceUrl,
  });
}

function gradeQuestion(question: LoadedQuestion, selectedKey: string | null) {
  const correctOption = question.options.find((option) => option.correct);
  const correctKey = correctOption?.key || "";
  const correct = Boolean(selectedKey && correctKey && selectedKey === correctKey);
  return { correct, correctKey };
}

function recordAttempt(
  db: Database.Database,
  userId: string,
  questionId: string,
  selectedKey: string | null,
  correct: boolean,
  mode: string,
): void {
  db.prepare(
    "INSERT INTO attempts (id, user_id, question_id, selected_key, correct, mode, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run(newId(), userId, questionId, selectedKey, correct ? 1 : 0, mode, Date.now());
}

function updateLeitner(
  db: Database.Database,
  userId: string,
  question: LoadedQuestion,
  correct: boolean,
): void {
  const existing = db
    .prepare("SELECT box FROM leitner WHERE user_id = ? AND question_id = ?")
    .get(userId, question.id) as { box: number } | undefined;
  const current = existing?.box || 1;
  const next = correct ? Math.min(5, current + 1) : 1;
  db.prepare(
    `INSERT INTO leitner (user_id, question_id, box, sid, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, question_id) DO UPDATE SET box = excluded.box, sid = excluded.sid, updated_at = excluded.updated_at`,
  ).run(userId, question.id, next, question.sid, Date.now());
}

export function presentSession(db: Database.Database, userId: string, sessionId: string) {
  const session = loadSession(db, userId, sessionId);
  if (!session) return null;
  if (timerExpired(session.state, session.mode) && !session.state.finished) {
    finishExam(userId, sessionId, db);
    return presentSession(db, userId, sessionId);
  }
  const questions = session.questionIds
    .map((id) => getQuestionForUser(userId, id, db))
    .filter((question): question is LoadedQuestion => Boolean(question));
  const marks = bookmarkIds(db, userId);
  const revealed = session.mode !== "exam" || session.state.finished;
  return {
    id: session.id,
    mode: session.mode,
    index: session.state.index,
    finished: session.state.finished,
    remainingMs: remainingMs(session.state, session.mode),
    timerMinutes: session.state.timerMinutes,
    params: session.state.params,
    examResult: session.state.finished ? session.state.examResult || null : null,
    questions: questions.map((question) => {
      const base = publicQuestion(question);
      const reveal = session.state.reveals[question.id];
      const answer = session.state.answers[question.id] || null;
      return {
        ...base,
        flagged: marks.has(question.id),
        selectedKey: session.mode === "exam" && !session.state.finished ? answer : reveal?.selectedKey || answer,
        reveal:
          revealed && reveal
            ? {
                correct: reveal.correct,
                correctKey: reveal.correctKey,
                selectedKey: reveal.selectedKey,
                explanations: reveal.explanations,
                reading: readingFor(db, question, reveal.explanations),
                openReadingPanel: shouldOpenReadingPanel(reveal.correct, session.mode, session.state.finished),
              }
            : null,
      };
    }),
  };
}

export function getQuizSession(userId: string, sessionId: string, db?: Database.Database) {
  return presentSession(dbOr(db), userId, sessionId);
}

export function saveQuizProgress(
  userId: string,
  sessionId: string,
  index: number,
  db?: Database.Database,
) {
  const database = dbOr(db);
  const session = loadSession(database, userId, sessionId);
  if (!session) return { ok: false as const, error: "Session not found.", status: 404 };
  const max = Math.max(0, session.questionIds.length - 1);
  session.state.index = Math.min(max, Math.max(0, Math.floor(index)));
  saveState(database, sessionId, session.state);
  return { ok: true as const };
}

export function submitPractice(
  userId: string,
  sessionId: string,
  questionId: string,
  selectedKey: string,
  db?: Database.Database,
) {
  const database = dbOr(db);
  return database.transaction(() => {
    const session = loadSession(database, userId, sessionId);
    if (!session) return { ok: false as const, error: "Session not found.", status: 404 };
    if (session.mode === "exam") return { ok: false as const, error: "Exam answers use the exam submit route.", status: 400 };
    if (session.state.finished) return { ok: false as const, error: "This session is finished.", status: 409 };
    if (!session.questionIds.includes(questionId)) {
      return { ok: false as const, error: "Question is not in this session.", status: 400 };
    }
    if (session.state.reveals[questionId]) {
      return { ok: false as const, error: "This answer has already been revealed.", status: 409 };
    }
    const question = getQuestionForUser(userId, questionId, database);
    if (!question) return { ok: false as const, error: "Question not found.", status: 404 };
    if (!question.options.some((option) => option.key === selectedKey)) {
      return { ok: false as const, error: "That option is not part of this question.", status: 400 };
    }
    const graded = gradeQuestion(question, selectedKey);
    recordAttempt(database, userId, questionId, selectedKey, graded.correct, session.mode);
    if (session.mode === "leitner") updateLeitner(database, userId, question, graded.correct);
    const explanations = explanationsForDisplay(question.options, selectedKey);
    const reveal: Reveal = {
      selectedKey,
      correct: graded.correct,
      correctKey: graded.correctKey,
      explanations,
    };
    session.state.answers[questionId] = selectedKey;
    session.state.reveals[questionId] = reveal;
    saveState(database, sessionId, session.state);
    return {
      ok: true as const,
      correct: graded.correct,
      correctKey: graded.correctKey,
      selectedKey,
      explanations,
      reading: readingFor(database, question, explanations),
      openReadingPanel: shouldOpenReadingPanel(graded.correct, session.mode, false),
    };
  })();
}

export function submitExamAnswer(
  userId: string,
  sessionId: string,
  questionId: string,
  selectedKey: string,
  db?: Database.Database,
) {
  const database = dbOr(db);
  const session = loadSession(database, userId, sessionId);
  if (!session) return { ok: false as const, error: "Session not found.", status: 404 };
  if (session.mode !== "exam") return { ok: false as const, error: "This session is not an exam.", status: 400 };
  if (timerExpired(session.state, session.mode)) {
    const result = finishExam(userId, sessionId, database);
    return { ok: true as const, finished: true, result };
  }
  if (session.state.finished) return { ok: false as const, error: "This exam is finished.", status: 409 };
  if (!session.questionIds.includes(questionId)) {
    return { ok: false as const, error: "Question is not in this session.", status: 400 };
  }
  const question = getQuestionForUser(userId, questionId, database);
  if (!question) return { ok: false as const, error: "Question not found.", status: 404 };
  if (!question.options.some((option) => option.key === selectedKey)) {
    return { ok: false as const, error: "That option is not part of this question.", status: 400 };
  }
  session.state.answers[questionId] = selectedKey;
  saveState(database, sessionId, session.state);
  return { ok: true as const, stored: true, finished: false };
}

export function finishExam(userId: string, sessionId: string, db?: Database.Database) {
  const database = dbOr(db);
  return database.transaction(() => {
    const session = loadSession(database, userId, sessionId);
    if (!session) return { ok: false as const, error: "Session not found.", status: 404 };
    if (session.mode !== "exam") return { ok: false as const, error: "This session is not an exam.", status: 400 };
    if (session.state.finished && session.state.examResult) {
      return { ok: true as const, ...session.state.examResult };
    }

    const review: ExamResult["review"] = [];
    let correctCount = 0;
    for (const questionId of session.questionIds) {
      const question = getQuestionForUser(userId, questionId, database);
      if (!question) continue;
      const selected = session.state.answers[questionId] || null;
      const graded = gradeQuestion(question, selected);
      if (graded.correct) correctCount += 1;
      recordAttempt(database, userId, questionId, selected, graded.correct, "exam");
      const explanations = explanationsForDisplay(question.options, selected);
      session.state.reveals[questionId] = {
        selectedKey: selected || "",
        correct: graded.correct,
        correctKey: graded.correctKey,
        explanations,
      };
      review.push({
        id: question.id,
        stem: question.stem,
        selected,
        correct: graded.correct,
        correctKey: graded.correctKey,
        explanations,
        reading: readingFor(database, question, explanations),
      });
    }
    const total = session.questionIds.length;
    const pct = total ? Math.round((correctCount / total) * 100) : 0;
    const examResult: ExamResult = { total, correct: correctCount, pct, review };
    session.state.finished = true;
    session.state.examResult = examResult;
    saveState(database, sessionId, session.state);
    database
      .prepare(
        "INSERT INTO exam_sessions (id, user_id, total, correct, pct, question_ids_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .run(newId(), userId, total, correctCount, pct, JSON.stringify(session.questionIds), Date.now());
    return { ok: true as const, ...examResult };
  })();
}

export function endQuizSession(userId: string, sessionId: string, db?: Database.Database) {
  const database = dbOr(db);
  const session = loadSession(database, userId, sessionId);
  if (!session) return { ok: false as const, error: "Session not found.", status: 404 };
  if (session.mode === "exam" && !session.state.finished) {
    finishExam(userId, sessionId, database);
  }
  const latest = loadSession(database, userId, sessionId);
  if (!latest) return { ok: false as const, error: "Session not found.", status: 404 };
  latest.state.finished = true;
  saveState(database, sessionId, latest.state);
  return { ok: true as const };
}

export function toggleBookmark(userId: string, questionId: string, db?: Database.Database): boolean {
  const database = dbOr(db);
  const existing = database
    .prepare("SELECT question_id FROM bookmarks WHERE user_id = ? AND question_id = ?")
    .get(userId, questionId);
  if (existing) {
    database.prepare("DELETE FROM bookmarks WHERE user_id = ? AND question_id = ?").run(userId, questionId);
    return false;
  }
  database
    .prepare("INSERT INTO bookmarks (user_id, question_id, created_at) VALUES (?, ?, ?)")
    .run(userId, questionId, Date.now());
  return true;
}

export function stillWrong(userId: string, db?: Database.Database) {
  const database = dbOr(db);
  const latest = latestAttempts(database, userId);
  const rows: Array<{
    questionId: string;
    bank: string;
    chapter: string | null;
    selectedKey: string | null;
    sid: number | null;
    stem: string;
  }> = [];
  for (const [questionId, last] of latest) {
    if (last.correct) continue;
    const question = getQuestionForUser(userId, questionId, database);
    if (!question) continue;
    rows.push({
      questionId,
      bank: question.bankSlug,
      chapter: question.chapter,
      selectedKey: last.selected,
      sid: question.sid,
      stem: question.stem,
    });
  }
  rows.sort((a, b) => a.questionId.localeCompare(b.questionId));
  return rows;
}

export function dashboard(userId: string, db?: Database.Database) {
  const database = dbOr(db);
  const attempts = database
    .prepare("SELECT question_id, selected_key, correct, mode, created_at FROM attempts WHERE user_id = ? ORDER BY created_at DESC")
    .all(userId) as Array<{
    question_id: string;
    selected_key: string | null;
    correct: number;
    mode: string;
    created_at: number;
  }>;
  const correct = attempts.filter((row) => row.correct === 1).length;
  const flagged = (
    database.prepare("SELECT COUNT(*) AS n FROM bookmarks WHERE user_id = ?").get(userId) as { n: number }
  ).n;
  const leitnerRows = database.prepare("SELECT box FROM leitner WHERE user_id = ?").all(userId) as Array<{ box: number }>;
  const boxes = [0, 0, 0, 0, 0];
  for (const row of leitnerRows) {
    const box = Math.max(1, Math.min(5, row.box || 1));
    boxes[box - 1] += 1;
  }
  const bySid: Record<string, { total: number; correct: number }> = {};
  for (const attempt of attempts) {
    const question = getQuestionForUser(userId, attempt.question_id, database);
    const sid = String(question?.sid ?? "custom");
    if (!bySid[sid]) bySid[sid] = { total: 0, correct: 0 };
    bySid[sid].total += 1;
    if (attempt.correct === 1) bySid[sid].correct += 1;
  }
  const wrong = stillWrong(userId, database);
  return {
    attempts: attempts.length,
    accuracy: attempts.length ? Math.round((correct / attempts.length) * 100) : null,
    stillWrong: wrong.length,
    flagged,
    leitner: boxes,
    bySid,
    recent: attempts.slice(0, 15).map((row) => ({
      questionId: row.question_id,
      correct: row.correct === 1,
      mode: row.mode,
      selectedKey: row.selected_key,
      createdAt: row.created_at,
    })),
    wrong,
  };
}

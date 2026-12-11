import type Database from "better-sqlite3";
import { getDb } from "@/db/client";
import { normalizeImages, type QuestionImage } from "@/lib/images";
import type { StoredOption } from "@/lib/explanations";

export type LoadedQuestion = {
  id: string;
  bankSlug: string;
  sourceUrl: string | null;
  sid: number | null;
  chapter: string | null;
  fields: string[];
  tags: string[];
  stem: string;
  images: QuestionImage[];
  relatedDisease: string | null;
  explanationStatus: string | null;
  topicUrl: string | null;
  custom: boolean;
  options: StoredOption[];
};

type QuestionRow = {
  id: string;
  bank_slug: string;
  source_url: string | null;
  po_subspecialty_id: number | null;
  po_chapter: string | null;
  fields_json: string;
  tags_json: string;
  stem: string;
  images_json: string;
  related_disease: string | null;
  explanation_status: string | null;
  topic_url: string | null;
};

type OptionRow = {
  question_id: string;
  option_key: string;
  text: string;
  is_correct: number;
  explanation: string | null;
  position: number;
};

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function attachOptions(
  db: Database.Database,
  rows: QuestionRow[],
  custom: boolean,
  userId?: string,
): LoadedQuestion[] {
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const placeholders = ids.map(() => "?").join(",");
  const options = custom
    ? (db
        .prepare(
          `SELECT question_id, option_key, text, is_correct, explanation, position
           FROM custom_options WHERE user_id = ? AND question_id IN (${placeholders}) ORDER BY position ASC`,
        )
        .all(userId || "", ...ids) as OptionRow[])
    : (db
        .prepare(
          `SELECT question_id, option_key, text, is_correct, explanation, position
           FROM question_options WHERE question_id IN (${placeholders}) ORDER BY position ASC`,
        )
        .all(...ids) as OptionRow[]);
  const byId = new Map<string, StoredOption[]>();
  for (const option of options) {
    const list = byId.get(option.question_id) || [];
    list.push({
      key: option.option_key,
      text: option.text,
      correct: option.is_correct === 1,
      explanation: option.explanation || "",
    });
    byId.set(option.question_id, list);
  }
  return rows.map((row) => ({
    id: row.id,
    bankSlug: row.bank_slug,
    sourceUrl: row.source_url,
    sid: row.po_subspecialty_id,
    chapter: row.po_chapter,
    fields: parseJson<string[]>(row.fields_json, []),
    tags: parseJson<string[]>(row.tags_json, []),
    stem: row.stem,
    images: normalizeImages({ images: parseJson(row.images_json, []) }),
    relatedDisease: row.related_disease,
    explanationStatus: row.explanation_status,
    topicUrl: row.topic_url,
    custom,
    options: byId.get(row.id) || [],
  }));
}

export function loadImportedBySlugs(slugs: string[], db?: Database.Database): LoadedQuestion[] {
  if (!slugs.length) return [];
  const database = db || getDb();
  const placeholders = slugs.map(() => "?").join(",");
  const rows = database
    .prepare(
      `SELECT id, bank_slug, source_url, po_subspecialty_id, po_chapter, fields_json, tags_json,
              stem, images_json, related_disease, explanation_status, topic_url
       FROM questions WHERE bank_slug IN (${placeholders})
       ORDER BY bank_slug ASC, id ASC`,
    )
    .all(...slugs) as QuestionRow[];
  return attachOptions(database, rows, false);
}

export function loadAllImported(db?: Database.Database): LoadedQuestion[] {
  const database = db || getDb();
  const rows = database
    .prepare(
      `SELECT id, bank_slug, source_url, po_subspecialty_id, po_chapter, fields_json, tags_json,
              stem, images_json, related_disease, explanation_status, topic_url
       FROM questions ORDER BY bank_slug ASC, id ASC`,
    )
    .all() as QuestionRow[];
  return attachOptions(database, rows, false);
}

export function loadCustomQuestions(
  userId: string,
  sids: number[] | null,
  db?: Database.Database,
): LoadedQuestion[] {
  const database = db || getDb();
  const rows = database
    .prepare(
      `SELECT id, 'custom' AS bank_slug, source_url, po_subspecialty_id, po_chapter, fields_json, tags_json,
              stem, images_json, related_disease, explanation_status, topic_url
       FROM custom_questions WHERE user_id = ? ORDER BY created_at ASC`,
    )
    .all(userId) as QuestionRow[];
  const filtered = sids && sids.length
    ? rows.filter((row) => sids.includes(Number(row.po_subspecialty_id)))
    : rows;
  return attachOptions(database, filtered, true, userId);
}

export function getQuestionForUser(
  userId: string,
  questionId: string,
  db?: Database.Database,
): LoadedQuestion | null {
  const database = db || getDb();
  const imported = database
    .prepare(
      `SELECT id, bank_slug, source_url, po_subspecialty_id, po_chapter, fields_json, tags_json,
              stem, images_json, related_disease, explanation_status, topic_url
       FROM questions WHERE id = ?`,
    )
    .get(questionId) as QuestionRow | undefined;
  if (imported) return attachOptions(database, [imported], false)[0] || null;
  const custom = database
    .prepare(
      `SELECT id, 'custom' AS bank_slug, source_url, po_subspecialty_id, po_chapter, fields_json, tags_json,
              stem, images_json, related_disease, explanation_status, topic_url
       FROM custom_questions WHERE id = ? AND user_id = ?`,
    )
    .get(questionId, userId) as QuestionRow | undefined;
  if (!custom) return null;
  return attachOptions(database, [custom], true, userId)[0] || null;
}

export function displayImageSrc(src: string): string {
  if (src.startsWith("http://www.jpgmonline.com/") || src.startsWith("http://jpgmonline.com/")) {
    return `https://${src.slice("http://".length)}`;
  }
  return src;
}

export function publicQuestion(question: LoadedQuestion) {
  return {
    id: question.id,
    stem: question.stem,
    images: question.images.map((image) => ({
      ...image,
      src: displayImageSrc(image.src),
      originalSrc: image.src,
    })),
    chapter: question.chapter,
    sourceUrl: question.sourceUrl,
    relatedDisease: question.relatedDisease,
    bankSlug: question.bankSlug,
    sid: question.sid,
    options: question.options.map((option) => ({ key: option.key, text: option.text })),
  };
}

export function relatedQuestions(slug: string, db?: Database.Database) {
  const database = db || getDb();
  const rows = database
    .prepare(
      `SELECT id, bank_slug, source_url, po_subspecialty_id, po_chapter, fields_json, tags_json,
              stem, images_json, related_disease, explanation_status, topic_url
       FROM questions WHERE related_disease = ? ORDER BY id ASC LIMIT 8`,
    )
    .all(slug) as QuestionRow[];
  return attachOptions(database, rows, false).map((question) => ({
    id: question.id,
    stem: question.stem,
    sid: question.sid,
  }));
}

export function bankCounts(db?: Database.Database): Record<string, number> {
  const database = db || getDb();
  const rows = database
    .prepare("SELECT bank_slug AS slug, COUNT(*) AS n FROM questions GROUP BY bank_slug")
    .all() as Array<{ slug: string; n: number }>;
  const counts: Record<string, number> = {};
  for (const row of rows) counts[row.slug] = row.n;
  return counts;
}

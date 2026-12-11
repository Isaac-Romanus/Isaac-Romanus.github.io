import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { getDb } from "@/db/client";
import { newId } from "@/lib/ids";
import { uploadDir } from "@/lib/paths";
import { acceptedImageMime, detectImageMime, IMAGE_EXT } from "@/lib/image-bytes";

const MAX_BYTES = 8 * 1024 * 1024;
const EXPORT_PROFILE_ID = "account";

type Backup = {
  version?: number;
  profiles?: Array<{ id: string; name?: string }>;
  attempts?: Array<{
    profileId?: string;
    questionId?: string;
    sid?: number;
    mode?: string;
    correct?: boolean;
    selectedKey?: string | null;
    ts?: number;
  }>;
  bookmarks?: Array<{ profileId?: string; questionId?: string; ts?: number }>;
  leitner?: Array<{ profileId?: string; questionId?: string; box?: number; sid?: number; updatedAt?: number }>;
  examSessions?: Array<{
    profileId?: string;
    total?: number;
    correct?: number;
    pct?: number;
    questionIds?: string[];
    ts?: number;
  }>;
  customQuestions?: Array<{
    id?: string;
    source?: string;
    source_url?: string | null;
    po_subspecialty_id?: number;
    po_chapter?: string;
    fields?: string[];
    tags?: string[];
    stem?: string;
    images?: Array<{ src?: string; alt?: string; caption?: string }>;
    image?: string | null;
    options?: Array<{ key: string; text: string; correct: boolean; explanation?: string }>;
    related_disease?: string | null;
    explanation_status?: string;
  }>;
};

export function listBackupProfiles(raw: string): { ok: true; profiles: Array<{ id: string; name: string }> } | { ok: false; error: string } {
  if (Buffer.byteLength(raw, "utf8") > MAX_BYTES) return { ok: false, error: "Backup file is larger than 8 MB." };
  let data: Backup;
  try {
    data = JSON.parse(raw) as Backup;
  } catch {
    return { ok: false, error: "Backup file is not valid JSON." };
  }
  if (data.version !== 1) return { ok: false, error: "Unsupported backup version." };
  const profiles = (data.profiles || []).map((profile) => ({
    id: profile.id,
    name: profile.name || profile.id,
  }));
  return { ok: true, profiles };
}

function knownQuestion(db: Database.Database, userId: string, questionId: string): boolean {
  const imported = db.prepare("SELECT id FROM questions WHERE id = ?").get(questionId);
  if (imported) return true;
  const custom = db.prepare("SELECT id FROM custom_questions WHERE id = ? AND user_id = ?").get(questionId, userId);
  return Boolean(custom);
}

function decodeDataUrl(src: string): { mime: string; bytes: Buffer } | null {
  const match = /^data:([^;]+);base64,(.+)$/i.exec(src);
  if (!match) return null;
  const declared = match[1].toLowerCase();
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length > 2 * 1024 * 1024) return null;
  const mime = acceptedImageMime(bytes, declared);
  if (!mime) return null;
  return { mime, bytes };
}

function gradedCorrect(
  db: Database.Database,
  userId: string,
  questionId: string,
  selectedKey: string | null | undefined,
): number {
  const imported = db
    .prepare("SELECT option_key FROM question_options WHERE question_id = ? AND is_correct = 1")
    .get(questionId) as { option_key: string } | undefined;
  const custom = imported
    ? undefined
    : (db
        .prepare(
          "SELECT option_key FROM custom_options WHERE user_id = ? AND question_id = ? AND is_correct = 1",
        )
        .get(userId, questionId) as { option_key: string } | undefined);
  const correctKey = imported?.option_key || custom?.option_key;
  return selectedKey && correctKey && selectedKey === correctKey ? 1 : 0;
}

function imageFilesForUser(database: Database.Database, userId: string, questionId?: string): string[] {
  const rows = questionId
    ? (database
        .prepare("SELECT file_path FROM custom_images WHERE user_id = ? AND question_id = ?")
        .all(userId, questionId) as Array<{ file_path: string }>)
    : (database.prepare("SELECT file_path FROM custom_images WHERE user_id = ?").all(userId) as Array<{ file_path: string }>);
  return rows.map((row) => row.file_path).filter(Boolean);
}

function removeUserUploadFiles(userId: string): void {
  const root = path.resolve(uploadDir(), userId);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) return;
  for (const name of fs.readdirSync(root)) {
    const full = path.join(root, name);
    if (fs.statSync(full).isFile()) fs.unlinkSync(full);
  }
}

function removeImageFiles(userId: string, files: string[]): void {
  const root = path.resolve(uploadDir(), userId);
  for (const file of files) {
    const full = path.resolve(file);
    if (full !== root && !full.startsWith(root + path.sep)) continue;
    if (fs.existsSync(full) && fs.statSync(full).isFile()) fs.unlinkSync(full);
  }
}

function deleteCustomQuestion(database: Database.Database, userId: string, questionId: string): string[] {
  const files = imageFilesForUser(database, userId, questionId);
  database.prepare("DELETE FROM custom_images WHERE user_id = ? AND question_id = ?").run(userId, questionId);
  database.prepare("DELETE FROM custom_options WHERE user_id = ? AND question_id = ?").run(userId, questionId);
  database.prepare("DELETE FROM custom_questions WHERE user_id = ? AND id = ?").run(userId, questionId);
  return files;
}

function exportCustomImages(
  database: Database.Database,
  userId: string,
  questionId: string,
  imagesJson: string,
): Array<{ src: string; alt: string; caption: string }> {
  let images: Array<{ src?: string; alt?: string; caption?: string }> = [];
  try {
    images = JSON.parse(imagesJson) as Array<{ src?: string; alt?: string; caption?: string }>;
  } catch {
    images = [];
  }
  return images.map((image) => {
    const src = image.src || "";
    const match = /^\/api\/custom-images\/([^/]+)\/?$/.exec(src);
    if (!match) return { src, alt: image.alt || "", caption: image.caption || "" };
    const row = database
      .prepare("SELECT file_path FROM custom_images WHERE id = ? AND user_id = ? AND question_id = ?")
      .get(match[1], userId, questionId) as { file_path: string } | undefined;
    if (!row || !fs.existsSync(row.file_path)) {
      return { src, alt: image.alt || "", caption: image.caption || "" };
    }
    const bytes = fs.readFileSync(row.file_path);
    const mime = detectImageMime(bytes);
    if (!mime) return { src, alt: image.alt || "", caption: image.caption || "" };
    return {
      src: `data:${mime};base64,${bytes.toString("base64")}`,
      alt: image.alt || "",
      caption: image.caption || "",
    };
  });
}

export function importProfileBackup(
  userId: string,
  raw: string,
  profileId: string,
  replaceExisting: boolean,
  db?: Database.Database,
): { ok: true; imported: Record<string, number>; skippedImages: string[] } | { ok: false; error: string } {
  const listed = listBackupProfiles(raw);
  if (!listed.ok) return listed;
  const data = JSON.parse(raw) as Backup;
  if (!listed.profiles.some((profile) => profile.id === profileId)) {
    return { ok: false, error: "That profile is not in this backup." };
  }
  const database = db || getDb();
  const existing = (
    database
      .prepare(
        `SELECT
          (SELECT COUNT(*) FROM attempts WHERE user_id = ?) +
          (SELECT COUNT(*) FROM bookmarks WHERE user_id = ?) +
          (SELECT COUNT(*) FROM leitner WHERE user_id = ?) +
          (SELECT COUNT(*) FROM exam_sessions WHERE user_id = ?) +
          (SELECT COUNT(*) FROM custom_questions WHERE user_id = ?) AS n`,
      )
      .get(userId, userId, userId, userId, userId) as { n: number }
  ).n;
  if (existing > 0 && !replaceExisting) {
    return { ok: false, error: "This account already has progress. Confirm replacement to continue." };
  }

  const skippedImages: string[] = [];
  const removedFiles: string[] = [];
  const counts = { attempts: 0, bookmarks: 0, leitner: 0, examSessions: 0, customQuestions: 0 };

  const run = database.transaction(() => {
    if (replaceExisting) {
      database.prepare("DELETE FROM attempts WHERE user_id = ?").run(userId);
      database.prepare("DELETE FROM bookmarks WHERE user_id = ?").run(userId);
      database.prepare("DELETE FROM leitner WHERE user_id = ?").run(userId);
      database.prepare("DELETE FROM exam_sessions WHERE user_id = ?").run(userId);
      const keep = new Set((data.customQuestions || []).map((question) => question.id).filter((id): id is string => Boolean(id)));
      const existingQuestions = database.prepare("SELECT id FROM custom_questions WHERE user_id = ?").all(userId) as Array<{ id: string }>;
      for (const row of existingQuestions) {
        if (keep.has(row.id)) continue;
        removedFiles.push(...deleteCustomQuestion(database, userId, row.id));
      }
    }

    for (const custom of data.customQuestions || []) {
      const id = custom.id || `custom-${newId()}`;
      removedFiles.push(...imageFilesForUser(database, userId, id));
      database.prepare("DELETE FROM custom_images WHERE user_id = ? AND question_id = ?").run(userId, id);
      const images = Array.isArray(custom.images) ? custom.images.slice(0, 4) : [];
      const storedImages: Array<{ src: string; alt: string; caption: string }> = [];
      fs.mkdirSync(path.join(uploadDir(), userId), { recursive: true });
      for (const image of images) {
        const src = image.src || "";
        if (src.startsWith("data:")) {
          const decoded = decodeDataUrl(src);
          if (!decoded) {
            skippedImages.push(id);
            continue;
          }
          const fileId = newId();
          const filePath = path.join(uploadDir(), userId, `${fileId}${IMAGE_EXT[decoded.mime]}`);
          fs.writeFileSync(filePath, decoded.bytes);
          database
            .prepare(
              "INSERT INTO custom_images (id, user_id, question_id, file_path, alt, caption) VALUES (?, ?, ?, ?, ?, ?)",
            )
            .run(fileId, userId, id, filePath, image.alt || "", image.caption || "");
          storedImages.push({
            src: `/api/custom-images/${fileId}/`,
            alt: image.alt || image.caption || "Question image",
            caption: image.caption || "",
          });
        } else if (/^https?:\/\//i.test(src)) {
          storedImages.push({
            src,
            alt: image.alt || image.caption || "Question image",
            caption: image.caption || "",
          });
        } else if (src) {
          skippedImages.push(id);
        }
      }
      database
        .prepare(
          `INSERT INTO custom_questions (
            id, user_id, source, source_url, po_subspecialty_id, po_chapter, fields_json, tags_json,
            stem, images_json, related_disease, explanation_status, topic_url, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
          ON CONFLICT(user_id, id) DO UPDATE SET
            stem = excluded.stem,
            images_json = excluded.images_json,
            po_chapter = excluded.po_chapter,
            fields_json = excluded.fields_json,
            tags_json = excluded.tags_json,
            source = excluded.source,
            source_url = excluded.source_url,
            po_subspecialty_id = excluded.po_subspecialty_id,
            related_disease = excluded.related_disease,
            explanation_status = excluded.explanation_status
          WHERE custom_questions.user_id = excluded.user_id`,
        )
        .run(
          id,
          userId,
          custom.source || "custom",
          custom.source_url || null,
          custom.po_subspecialty_id ?? null,
          custom.po_chapter || null,
          JSON.stringify(custom.fields || []),
          JSON.stringify(custom.tags || []),
          custom.stem || "",
          JSON.stringify(storedImages),
          custom.related_disease || null,
          custom.explanation_status || "complete",
          Date.now(),
        );
      database.prepare("DELETE FROM custom_options WHERE user_id = ? AND question_id = ?").run(userId, id);
      (custom.options || []).forEach((option, index) => {
        database
          .prepare(
            "INSERT INTO custom_options (user_id, question_id, option_key, text, is_correct, explanation, position) VALUES (?, ?, ?, ?, ?, ?, ?)",
          )
          .run(userId, id, option.key, option.text, option.correct ? 1 : 0, option.explanation || "", index);
      });
      counts.customQuestions += 1;
    }

    for (const attempt of data.attempts || []) {
      if (attempt.profileId !== profileId || !attempt.questionId) continue;
      if (!knownQuestion(database, userId, attempt.questionId)) continue;
      database
        .prepare(
          "INSERT INTO attempts (id, user_id, question_id, selected_key, correct, mode, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        )
        .run(
          newId(),
          userId,
          attempt.questionId,
          attempt.selectedKey || null,
          gradedCorrect(database, userId, attempt.questionId, attempt.selectedKey),
          attempt.mode || "practice",
          attempt.ts || Date.now(),
        );
      counts.attempts += 1;
    }

    for (const bookmark of data.bookmarks || []) {
      if (bookmark.profileId !== profileId || !bookmark.questionId) continue;
      if (!knownQuestion(database, userId, bookmark.questionId)) continue;
      database
        .prepare(
          `INSERT INTO bookmarks (user_id, question_id, created_at) VALUES (?, ?, ?)
           ON CONFLICT(user_id, question_id) DO NOTHING`,
        )
        .run(userId, bookmark.questionId, bookmark.ts || Date.now());
      counts.bookmarks += 1;
    }

    for (const row of data.leitner || []) {
      if (row.profileId !== profileId || !row.questionId) continue;
      if (!knownQuestion(database, userId, row.questionId)) continue;
      database
        .prepare(
          `INSERT INTO leitner (user_id, question_id, box, sid, updated_at) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(user_id, question_id) DO UPDATE SET box = excluded.box, sid = excluded.sid, updated_at = excluded.updated_at`,
        )
        .run(userId, row.questionId, row.box || 1, row.sid ?? null, row.updatedAt || Date.now());
      counts.leitner += 1;
    }

    for (const exam of data.examSessions || []) {
      if (exam.profileId !== profileId) continue;
      database
        .prepare(
          "INSERT INTO exam_sessions (id, user_id, total, correct, pct, question_ids_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        )
        .run(
          newId(),
          userId,
          exam.total || 0,
          exam.correct || 0,
          exam.pct || 0,
          JSON.stringify(exam.questionIds || []),
          exam.ts || Date.now(),
        );
      counts.examSessions += 1;
    }
  });

  run();
  removeImageFiles(userId, removedFiles);
  return { ok: true, imported: counts, skippedImages };
}

export function exportProgress(userId: string, db?: Database.Database) {
  const database = db || getDb();
  const attempts = database
    .prepare("SELECT question_id AS questionId, selected_key AS selectedKey, correct, mode, created_at AS ts FROM attempts WHERE user_id = ?")
    .all(userId);
  const bookmarks = database
    .prepare("SELECT question_id AS questionId, created_at AS ts FROM bookmarks WHERE user_id = ?")
    .all(userId);
  const leitner = database
    .prepare("SELECT question_id AS questionId, box, sid, updated_at AS updatedAt FROM leitner WHERE user_id = ?")
    .all(userId);
  const examSessions = database
    .prepare("SELECT total, correct, pct, question_ids_json, created_at AS ts FROM exam_sessions WHERE user_id = ?")
    .all(userId) as Array<{ total: number; correct: number; pct: number; question_ids_json: string; ts: number }>;
  const customRows = database.prepare("SELECT * FROM custom_questions WHERE user_id = ?").all(userId) as Array<{
    id: string;
    source: string | null;
    source_url: string | null;
    po_subspecialty_id: number | null;
    po_chapter: string | null;
    fields_json: string;
    tags_json: string;
    stem: string;
    images_json: string;
    related_disease: string | null;
    explanation_status: string | null;
  }>;
  const customQuestions = customRows.map((row) => {
    const options = database
      .prepare(
        "SELECT option_key AS key, text, is_correct, explanation FROM custom_options WHERE user_id = ? AND question_id = ? ORDER BY position ASC",
      )
      .all(userId, row.id) as Array<{ key: string; text: string; is_correct: number; explanation: string | null }>;
    return {
      id: row.id,
      source: row.source || "custom",
      source_url: row.source_url,
      po_subspecialty_id: row.po_subspecialty_id ?? undefined,
      po_chapter: row.po_chapter || undefined,
      fields: JSON.parse(row.fields_json || "[]") as string[],
      tags: JSON.parse(row.tags_json || "[]") as string[],
      stem: row.stem,
      images: exportCustomImages(database, userId, row.id, row.images_json),
      related_disease: row.related_disease,
      explanation_status: row.explanation_status || "complete",
      options: options.map((option) => ({
        key: option.key,
        text: option.text,
        correct: option.is_correct === 1,
        explanation: option.explanation || "",
      })),
    };
  });
  const withProfile = <T extends object>(rows: T[]) => rows.map((row) => ({ ...row, profileId: EXPORT_PROFILE_ID }));
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    profiles: [{ id: EXPORT_PROFILE_ID, name: "Account" }],
    attempts: withProfile(
      (attempts as Array<{ questionId: string; selectedKey: string | null; correct: number; mode: string; ts: number }>).map(
        (row) => ({
          questionId: row.questionId,
          selectedKey: row.selectedKey,
          correct: row.correct === 1,
          mode: row.mode,
          ts: row.ts,
        }),
      ),
    ),
    bookmarks: withProfile(bookmarks as object[]),
    leitner: withProfile(leitner as object[]),
    examSessions: withProfile(
      examSessions.map((row) => ({
        total: row.total,
        correct: row.correct,
        pct: row.pct,
        questionIds: JSON.parse(row.question_ids_json) as string[],
        ts: row.ts,
      })),
    ),
    customQuestions,
  };
}

export function deleteProgress(userId: string, db?: Database.Database): void {
  const database = db || getDb();
  const files = imageFilesForUser(database, userId);
  const remove = database.transaction(() => {
    database.prepare("DELETE FROM attempts WHERE user_id = ?").run(userId);
    database.prepare("DELETE FROM bookmarks WHERE user_id = ?").run(userId);
    database.prepare("DELETE FROM leitner WHERE user_id = ?").run(userId);
    database.prepare("DELETE FROM exam_sessions WHERE user_id = ?").run(userId);
    database.prepare("DELETE FROM quiz_sessions WHERE user_id = ?").run(userId);
    database.prepare("DELETE FROM custom_images WHERE user_id = ?").run(userId);
    database.prepare("DELETE FROM custom_options WHERE user_id = ?").run(userId);
    database.prepare("DELETE FROM custom_questions WHERE user_id = ?").run(userId);
  });
  remove();
  removeImageFiles(userId, files);
  removeUserUploadFiles(userId);
}

import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { getDb } from "@/db/client";
import { newId } from "@/lib/ids";
import { uploadDir } from "@/lib/paths";

const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_IMAGE = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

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
  const mime = match[1].toLowerCase();
  if (!ALLOWED_IMAGE.has(mime)) return null;
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length > 2 * 1024 * 1024) return null;
  return { mime, bytes };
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
    database.prepare("SELECT COUNT(*) AS n FROM attempts WHERE user_id = ?").get(userId) as { n: number }
  ).n;
  if (existing > 0 && !replaceExisting) {
    return { ok: false, error: "This account already has progress. Confirm replacement to continue." };
  }

  const skippedImages: string[] = [];
  const counts = { attempts: 0, bookmarks: 0, leitner: 0, examSessions: 0, customQuestions: 0 };

  const run = database.transaction(() => {
    if (replaceExisting) {
      database.prepare("DELETE FROM attempts WHERE user_id = ?").run(userId);
      database.prepare("DELETE FROM bookmarks WHERE user_id = ?").run(userId);
      database.prepare("DELETE FROM leitner WHERE user_id = ?").run(userId);
      database.prepare("DELETE FROM exam_sessions WHERE user_id = ?").run(userId);
    }

    for (const custom of data.customQuestions || []) {
      const id = custom.id || `custom-${newId()}`;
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
          const filePath = path.join(uploadDir(), userId, `${fileId}${EXT[decoded.mime]}`);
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
          ON CONFLICT(id) DO UPDATE SET
            stem = excluded.stem,
            images_json = excluded.images_json,
            po_chapter = excluded.po_chapter`,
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
      database.prepare("DELETE FROM custom_options WHERE question_id = ?").run(id);
      (custom.options || []).forEach((option, index) => {
        database
          .prepare(
            "INSERT INTO custom_options (question_id, option_key, text, is_correct, explanation, position) VALUES (?, ?, ?, ?, ?, ?)",
          )
          .run(id, option.key, option.text, option.correct ? 1 : 0, option.explanation || "", index);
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
          attempt.correct ? 1 : 0,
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
  const customQuestions = database.prepare("SELECT * FROM custom_questions WHERE user_id = ?").all(userId);
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    attempts,
    bookmarks,
    leitner,
    examSessions: examSessions.map((row) => ({
      total: row.total,
      correct: row.correct,
      pct: row.pct,
      questionIds: JSON.parse(row.question_ids_json),
      ts: row.ts,
    })),
    customQuestions,
  };
}

export function deleteProgress(userId: string, db?: Database.Database): void {
  const database = db || getDb();
  database.prepare("DELETE FROM attempts WHERE user_id = ?").run(userId);
  database.prepare("DELETE FROM bookmarks WHERE user_id = ?").run(userId);
  database.prepare("DELETE FROM leitner WHERE user_id = ?").run(userId);
  database.prepare("DELETE FROM exam_sessions WHERE user_id = ?").run(userId);
  database.prepare("DELETE FROM quiz_sessions WHERE user_id = ?").run(userId);
}

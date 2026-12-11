import fs from "node:fs";
import path from "node:path";
import { getDb } from "@/db/client";
import { newId } from "@/lib/ids";
import { uploadDir } from "@/lib/paths";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

export type CustomInput = {
  stem: string;
  chapter?: string;
  sid: number;
  fields?: string[];
  tags?: string[];
  relatedDisease?: string | null;
  options: Array<{ key: string; text: string; correct: boolean; explanation?: string }>;
  imageUrls?: Array<{ src: string; alt?: string; caption?: string }>;
};

export function saveCustomQuestion(userId: string, input: CustomInput): { id: string } {
  if (!input.stem?.trim()) throw new Error("A stem is required.");
  const options = input.options || [];
  if (options.filter((option) => option.correct).length !== 1) {
    throw new Error("Choose exactly one correct option.");
  }
  const id = `custom-${newId()}`;
  const images = (input.imageUrls || [])
    .filter((image) => /^https?:\/\//i.test(image.src))
    .slice(0, 4)
    .map((image) => ({
      src: image.src,
      alt: image.alt || image.caption || "Question image",
      caption: image.caption || "",
    }));
  const db = getDb();
  db.prepare(
    `INSERT INTO custom_questions (
      id, user_id, source, source_url, po_subspecialty_id, po_chapter, fields_json, tags_json,
      stem, images_json, related_disease, explanation_status, topic_url, created_at
    ) VALUES (?, ?, 'custom', NULL, ?, ?, ?, ?, ?, ?, ?, 'complete', NULL, ?)`,
  ).run(
    id,
    userId,
    input.sid,
    input.chapter || null,
    JSON.stringify(input.fields || []),
    JSON.stringify(input.tags || []),
    input.stem.trim(),
    JSON.stringify(images),
    input.relatedDisease || null,
    Date.now(),
  );
  options.forEach((option, index) => {
    db.prepare(
      "INSERT INTO custom_options (question_id, option_key, text, is_correct, explanation, position) VALUES (?, ?, ?, ?, ?, ?)",
    ).run(id, option.key, option.text, option.correct ? 1 : 0, option.explanation || "", index);
  });
  return { id };
}

export function storeCustomImage(
  userId: string,
  questionId: string,
  mime: string,
  bytes: Buffer,
  alt: string,
  caption: string,
): { id: string; src: string } {
  if (!ALLOWED.has(mime)) throw new Error("Images must be JPEG, PNG, WebP, or GIF.");
  if (bytes.length > 2 * 1024 * 1024) throw new Error("Each image must be 2 MB or smaller.");
  const db = getDb();
  const owned = db.prepare("SELECT id, images_json FROM custom_questions WHERE id = ? AND user_id = ?").get(questionId, userId) as
    | { id: string; images_json: string }
    | undefined;
  if (!owned) throw new Error("Question not found.");
  const count = (
    db.prepare("SELECT COUNT(*) AS n FROM custom_images WHERE question_id = ? AND user_id = ?").get(questionId, userId) as {
      n: number;
    }
  ).n;
  if (count >= 4) throw new Error("A question can have at most 4 uploaded images.");
  const id = newId();
  const dir = path.join(uploadDir(), userId);
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, `${id}${EXT[mime]}`);
  fs.writeFileSync(filePath, bytes);
  db.prepare(
    "INSERT INTO custom_images (id, user_id, question_id, file_path, alt, caption) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(id, userId, questionId, filePath, alt, caption);
  const images = JSON.parse(owned.images_json || "[]") as Array<{ src: string; alt: string; caption: string }>;
  images.push({ src: `/api/custom-images/${id}/`, alt: alt || caption || "Question image", caption });
  db.prepare("UPDATE custom_questions SET images_json = ? WHERE id = ? AND user_id = ?").run(
    JSON.stringify(images),
    questionId,
    userId,
  );
  return { id, src: `/api/custom-images/${id}/` };
}

export function readCustomImage(userId: string, imageId: string): { bytes: Buffer; mime: string } | null {
  const db = getDb();
  const row = db
    .prepare("SELECT file_path FROM custom_images WHERE id = ? AND user_id = ?")
    .get(imageId, userId) as { file_path: string } | undefined;
  if (!row || !fs.existsSync(row.file_path)) return null;
  const ext = path.extname(row.file_path).toLowerCase();
  const mime =
    ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : ext === ".gif" ? "image/gif" : "image/jpeg";
  return { bytes: fs.readFileSync(row.file_path), mime };
}

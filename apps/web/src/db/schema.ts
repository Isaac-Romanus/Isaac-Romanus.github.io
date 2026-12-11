/**
 * Drizzle table definitions matching the SQLite migrations.
 * Runtime queries use better-sqlite3 directly; these definitions document the schema.
 */
import { sqliteTable, text, integer, primaryKey, index } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull(),
  createdAt: integer("created_at").notNull(),
  failedLoginCount: integer("failed_login_count").notNull(),
  lockedUntil: integer("locked_until"),
});

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: integer("expires_at").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const recoveryCodes = sqliteTable("recovery_codes", {
  userId: text("user_id").notNull(),
  codeHash: text("code_hash").notNull(),
  usedAt: integer("used_at"),
  createdAt: integer("created_at").notNull(),
});

export const questions = sqliteTable(
  "questions",
  {
    id: text("id").primaryKey(),
    bankSlug: text("bank_slug").notNull(),
    source: text("source"),
    sourceUrl: text("source_url"),
    poSubspecialtyId: integer("po_subspecialty_id"),
    poChapter: text("po_chapter"),
    fieldsJson: text("fields_json").notNull(),
    tagsJson: text("tags_json").notNull(),
    stem: text("stem").notNull(),
    imagesJson: text("images_json").notNull(),
    relatedDisease: text("related_disease"),
    explanationStatus: text("explanation_status"),
    topicUrl: text("topic_url"),
  },
  (table) => [
    index("idx_questions_bank").on(table.bankSlug),
    index("idx_questions_sid").on(table.poSubspecialtyId),
  ],
);

export const questionOptions = sqliteTable(
  "question_options",
  {
    questionId: text("question_id").notNull(),
    optionKey: text("option_key").notNull(),
    text: text("text").notNull(),
    isCorrect: integer("is_correct").notNull(),
    explanation: text("explanation"),
    position: integer("position").notNull(),
  },
  (table) => [primaryKey({ columns: [table.questionId, table.optionKey] })],
);

export const attempts = sqliteTable("attempts", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  questionId: text("question_id").notNull(),
  selectedKey: text("selected_key"),
  correct: integer("correct").notNull(),
  mode: text("mode").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const bookmarks = sqliteTable(
  "bookmarks",
  {
    userId: text("user_id").notNull(),
    questionId: text("question_id").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.questionId] })],
);

export const leitner = sqliteTable(
  "leitner",
  {
    userId: text("user_id").notNull(),
    questionId: text("question_id").notNull(),
    box: integer("box").notNull(),
    sid: integer("sid"),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.questionId] })],
);

export const examSessions = sqliteTable("exam_sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  total: integer("total").notNull(),
  correct: integer("correct").notNull(),
  pct: integer("pct").notNull(),
  questionIdsJson: text("question_ids_json").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const quizSessions = sqliteTable("quiz_sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  mode: text("mode").notNull(),
  questionIdsJson: text("question_ids_json").notNull(),
  stateJson: text("state_json").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const customQuestions = sqliteTable(
  "custom_questions",
  {
  id: text("id").notNull(),
  userId: text("user_id").notNull(),
  source: text("source"),
  sourceUrl: text("source_url"),
  poSubspecialtyId: integer("po_subspecialty_id"),
  poChapter: text("po_chapter"),
  fieldsJson: text("fields_json").notNull(),
  tagsJson: text("tags_json").notNull(),
  stem: text("stem").notNull(),
  imagesJson: text("images_json").notNull(),
  relatedDisease: text("related_disease"),
  explanationStatus: text("explanation_status"),
  topicUrl: text("topic_url"),
  createdAt: integer("created_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.id] })],
);

export const customOptions = sqliteTable(
  "custom_options",
  {
    userId: text("user_id").notNull(),
    questionId: text("question_id").notNull(),
    optionKey: text("option_key").notNull(),
    text: text("text").notNull(),
    isCorrect: integer("is_correct").notNull(),
    explanation: text("explanation"),
    position: integer("position").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.questionId, table.optionKey] })],
);

export const customImages = sqliteTable("custom_images", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  questionId: text("question_id").notNull(),
  filePath: text("file_path").notNull(),
  alt: text("alt"),
  caption: text("caption"),
});

export const topicLinks = sqliteTable("topic_links", {
  chapterName: text("chapter_name").primaryKey(),
  topicUrl: text("topic_url").notNull(),
});

export const imageHosts = sqliteTable("image_hosts", {
  host: text("host").primaryKey(),
});

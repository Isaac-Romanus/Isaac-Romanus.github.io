import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { getDb } from "@/db/client";
import { repoRoot } from "@/lib/paths";
import { parseCsv } from "@/lib/csv";
import { acceptedTopicUrl, hostFromUrl, normalizeImages } from "@/lib/images";

type JsonOption = {
  key: string;
  text: string;
  correct: boolean;
  explanation?: string;
};

type JsonQuestion = {
  id: string;
  source?: string;
  source_url?: string;
  po_subspecialty_id?: number;
  po_chapter?: string | null;
  fields?: string[];
  tags?: string[];
  stem: string;
  image?: string | null;
  images?: unknown[];
  options: JsonOption[];
  related_disease?: string | null;
  explanation_status?: string;
};

export type ImportReport = {
  giLiver: number;
  breast: number;
  dermatopathology: number;
  hematopathology: number;
  total: number;
  topicUrls: number;
  ready: boolean;
};

const BANKS: Array<{ slug: string; file: string; expected: number }> = [
  { slug: "gi-liver", file: "gi-liver.json", expected: 917 },
  { slug: "breast", file: "breast.json", expected: 5 },
  { slug: "dermatopathology", file: "dermatopathology.json", expected: 5 },
  { slug: "hematopathology", file: "hematopathology.json", expected: 5 },
];

function loadBank(file: string): JsonQuestion[] {
  const full = path.join(repoRoot(), "assets/data/questions", file);
  const parsed = JSON.parse(fs.readFileSync(full, "utf8")) as JsonQuestion[] | { questions: JsonQuestion[] };
  return Array.isArray(parsed) ? parsed : parsed.questions || [];
}

function loadTopicUrls(): Map<string, string | null> {
  const full = path.join(repoRoot(), "data/questionbanks/gi-liver_questions.csv");
  const rows = parseCsv(fs.readFileSync(full, "utf8"));
  const header = rows[0] || [];
  const idIndex = header.indexOf("question_id");
  const urlIndex = header.indexOf("topic_url");
  const map = new Map<string, string | null>();
  for (const row of rows.slice(1)) {
    const id = row[idIndex];
    if (!id) continue;
    map.set(id, acceptedTopicUrl(row[urlIndex]));
  }
  return map;
}

function validateBank(slug: string, questions: JsonQuestion[], expected: number): void {
  if (questions.length !== expected) {
    throw new Error(`${slug} import expected ${expected} questions, found ${questions.length}.`);
  }
  const ids = new Set<string>();
  for (const question of questions) {
    if (!question.id) throw new Error(`${slug} has a question without an id.`);
    if (ids.has(question.id)) throw new Error(`${slug} has duplicate id ${question.id}.`);
    ids.add(question.id);
    const correct = (question.options || []).filter((option) => option.correct);
    if (correct.length !== 1) {
      throw new Error(`${question.id} must have exactly one correct option.`);
    }
  }
}

export function importQuestions(db?: Database.Database): ImportReport {
  const database = db || getDb();
  const topics = loadTopicUrls();
  const loaded = BANKS.map((bank) => ({ ...bank, questions: loadBank(bank.file) }));
  for (const bank of loaded) validateBank(bank.slug, bank.questions, bank.expected);

  const upsertQuestion = database.prepare(`
    INSERT INTO questions (
      id, bank_slug, source, source_url, po_subspecialty_id, po_chapter,
      fields_json, tags_json, stem, images_json, related_disease, explanation_status, topic_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      bank_slug = excluded.bank_slug,
      source = excluded.source,
      source_url = excluded.source_url,
      po_subspecialty_id = excluded.po_subspecialty_id,
      po_chapter = excluded.po_chapter,
      fields_json = excluded.fields_json,
      tags_json = excluded.tags_json,
      stem = excluded.stem,
      images_json = excluded.images_json,
      related_disease = excluded.related_disease,
      explanation_status = excluded.explanation_status,
      topic_url = excluded.topic_url
  `);
  const deleteOptions = database.prepare("DELETE FROM question_options WHERE question_id = ?");
  const insertOption = database.prepare(`
    INSERT INTO question_options (question_id, option_key, text, is_correct, explanation, position)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const insertHost = database.prepare("INSERT OR IGNORE INTO image_hosts (host) VALUES (?)");

  const run = database.transaction(() => {
    database.prepare("INSERT OR REPLACE INTO import_meta (key, value) VALUES ('ready', '0')").run();
    for (const bank of loaded) {
      for (const question of bank.questions) {
        const images = normalizeImages(question as Parameters<typeof normalizeImages>[0]);
        for (const image of images) {
          const host = hostFromUrl(image.src);
          if (host) insertHost.run(host);
        }
        const topicUrl = bank.slug === "gi-liver" ? topics.get(question.id) ?? null : null;
        upsertQuestion.run(
          question.id,
          bank.slug,
          question.source || null,
          question.source_url || null,
          question.po_subspecialty_id ?? null,
          question.po_chapter ?? null,
          JSON.stringify(question.fields || []),
          JSON.stringify(question.tags || []),
          question.stem,
          JSON.stringify(images),
          question.related_disease || null,
          question.explanation_status || null,
          topicUrl,
        );
        deleteOptions.run(question.id);
        (question.options || []).forEach((option, index) => {
          insertOption.run(
            question.id,
            option.key,
            option.text,
            option.correct ? 1 : 0,
            option.explanation || "",
            index,
          );
        });
      }
    }

    const counts = {
      giLiver: countBank(database, "gi-liver"),
      breast: countBank(database, "breast"),
      dermatopathology: countBank(database, "dermatopathology"),
      hematopathology: countBank(database, "hematopathology"),
    };
    const total = counts.giLiver + counts.breast + counts.dermatopathology + counts.hematopathology;
    if (counts.giLiver !== 917 || counts.breast !== 5 || counts.dermatopathology !== 5 || counts.hematopathology !== 5) {
      throw new Error("Import counts did not match the expected banks.");
    }
    const topicUrls = (
      database
        .prepare("SELECT COUNT(*) AS n FROM questions WHERE bank_slug = 'gi-liver' AND topic_url IS NOT NULL")
        .get() as { n: number }
    ).n;
    if (topicUrls !== 916) {
      throw new Error(`Import expected 916 GI/liver topic URLs, found ${topicUrls}.`);
    }
    const missingTopic = database.prepare("SELECT topic_url FROM questions WHERE id = ?").get("po-1512834") as
      | { topic_url: string | null }
      | undefined;
    if (!missingTopic || missingTopic.topic_url !== null) {
      throw new Error("po-1512834 must keep an empty topic URL.");
    }
    const casePage = database.prepare("SELECT topic_url FROM questions WHERE id = ?").get("po-3499284") as
      | { topic_url: string | null }
      | undefined;
    if (casePage?.topic_url !== "https://www.pathologyoutlines.com/caseofweek/case531.htm") {
      throw new Error("po-3499284 must keep its case-of-the-week topic URL.");
    }
    database.prepare("INSERT OR REPLACE INTO import_meta (key, value) VALUES ('ready', '1')").run();
    return { ...counts, total, topicUrls, ready: true };
  });

  return run();
}

function countBank(db: Database.Database, slug: string): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM questions WHERE bank_slug = ?").get(slug) as { n: number }).n;
}

export function importReport(db?: Database.Database): ImportReport {
  const database = db || getDb();
  const giLiver = countBank(database, "gi-liver");
  const breast = countBank(database, "breast");
  const dermatopathology = countBank(database, "dermatopathology");
  const hematopathology = countBank(database, "hematopathology");
  const topicUrls = (
    database
      .prepare("SELECT COUNT(*) AS n FROM questions WHERE bank_slug = 'gi-liver' AND topic_url IS NOT NULL")
      .get() as { n: number }
  ).n;
  const readyRow = database.prepare("SELECT value FROM import_meta WHERE key = 'ready'").get() as
    | { value: string }
    | undefined;
  return {
    giLiver,
    breast,
    dermatopathology,
    hematopathology,
    total: giLiver + breast + dermatopathology + hematopathology,
    topicUrls,
    ready: readyRow?.value === "1",
  };
}

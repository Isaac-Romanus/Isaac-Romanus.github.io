CREATE TABLE custom_questions_scoped (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source TEXT,
  source_url TEXT,
  po_subspecialty_id INTEGER,
  po_chapter TEXT,
  fields_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  stem TEXT NOT NULL,
  images_json TEXT NOT NULL DEFAULT '[]',
  related_disease TEXT,
  explanation_status TEXT,
  topic_url TEXT,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);

INSERT INTO custom_questions_scoped (
  id, user_id, source, source_url, po_subspecialty_id, po_chapter, fields_json, tags_json,
  stem, images_json, related_disease, explanation_status, topic_url, created_at
)
SELECT
  id, user_id, source, source_url, po_subspecialty_id, po_chapter, fields_json, tags_json,
  stem, images_json, related_disease, explanation_status, topic_url, created_at
FROM custom_questions;

CREATE TABLE custom_options_scoped (
  user_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  option_key TEXT NOT NULL,
  text TEXT NOT NULL,
  is_correct INTEGER NOT NULL,
  explanation TEXT,
  position INTEGER NOT NULL,
  PRIMARY KEY (user_id, question_id, option_key),
  FOREIGN KEY (user_id, question_id) REFERENCES custom_questions_scoped(user_id, id) ON DELETE CASCADE
);

INSERT INTO custom_options_scoped (
  user_id, question_id, option_key, text, is_correct, explanation, position
)
SELECT cq.user_id, co.question_id, co.option_key, co.text, co.is_correct, co.explanation, co.position
FROM custom_options co
JOIN custom_questions cq ON cq.id = co.question_id;

DROP TABLE custom_options;
DROP TABLE custom_questions;
ALTER TABLE custom_questions_scoped RENAME TO custom_questions;
ALTER TABLE custom_options_scoped RENAME TO custom_options;
CREATE INDEX IF NOT EXISTS idx_custom_questions_user ON custom_questions(user_id);

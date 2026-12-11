import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { marked } from "marked";
import katex from "katex";
import YAML from "yaml";
import { repoRoot } from "@/lib/paths";

export type Field = {
  slug: string;
  name: string;
  short: string;
  description: string;
  accent: string;
  icon: string;
};

export type TagDef = {
  slug: string;
  name: string;
  description: string;
};

export type DiseaseImage = {
  src: string;
  caption?: string;
  stain?: string;
  magnification?: string;
  alt?: string;
};

export type Disease = {
  slug: string;
  title: string;
  field: string;
  updated?: string;
  synonyms: string[];
  tags: string[];
  summary?: string;
  quickFacts: Array<{ label: string; value: string }>;
  images: DiseaseImage[];
  galleryPosition?: string;
  ihc: Array<{ marker: string; result: string; notes?: string }>;
  ddx: Array<{ entity: string; favors?: string; against?: string }>;
  body: string;
  published: boolean;
};

function readYaml<T>(relative: string): T {
  const full = path.join(repoRoot(), relative);
  return YAML.parse(fs.readFileSync(full, "utf8")) as T;
}

export function loadFields(): Field[] {
  return readYaml<Field[]>("_data/fields.yml") || [];
}

export function loadTags(): TagDef[] {
  return readYaml<TagDef[]>("_data/tags.yml") || [];
}

function asList(value: unknown): string[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(String);
  return [String(value)];
}

export function loadDiseases(includeUnpublished = false): Disease[] {
  const dir = path.join(repoRoot(), "_diseases");
  if (!fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir).filter((name) => name.endsWith(".md"));
  const diseases: Disease[] = [];
  for (const file of files) {
    const raw = fs.readFileSync(path.join(dir, file), "utf8");
    const parsed = matter(raw);
    const data = parsed.data as Record<string, unknown>;
    const published = data.published !== false;
    if (!published && !includeUnpublished) continue;
    diseases.push({
      slug: file.replace(/\.md$/, ""),
      title: String(data.title || file),
      field: String(data.field || ""),
      updated: data.updated ? String(data.updated) : undefined,
      synonyms: asList(data.synonyms),
      tags: asList(data.tags),
      summary: data.summary ? String(data.summary) : undefined,
      quickFacts: Array.isArray(data.quick_facts)
        ? (data.quick_facts as Array<{ label: string; value: string }>)
        : [],
      images: Array.isArray(data.images) ? (data.images as DiseaseImage[]) : [],
      galleryPosition: data.gallery_position ? String(data.gallery_position) : undefined,
      ihc: Array.isArray(data.ihc) ? (data.ihc as Disease["ihc"]) : [],
      ddx: Array.isArray(data.ddx) ? (data.ddx as Disease["ddx"]) : [],
      body: parsed.content,
      published,
    });
  }
  return diseases;
}

export function getDisease(slug: string): Disease | null {
  return loadDiseases().find((disease) => disease.slug === slug) || null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderIncludes(markdown: string, disease: Disease): string {
  let text = markdown.replace(
    /\{%\s*include\s+callout\.html\s+kind="([^"]+)"\s+text="([^"]*)"\s*%\}/g,
    (_match, kind: string, body: string) => {
      const titles: Record<string, string> = {
        pearl: "Pearl",
        pitfall: "Pitfall",
        grading: "Grading",
        note: "Note",
      };
      const title = titles[kind] || "Pearl";
      const rendered = marked.parseInline(escapeHtml(body), { async: false }) as string;
      return `\n\n<aside class="callout callout-${escapeHtml(kind)}" role="note"><p class="callout-title">${title}</p><div class="callout-body">${rendered}</div></aside>\n\n`;
    },
  );
  text = text.replace(/\{%\s*include\s+ihc-table\.html\s+rows=page\.ihc\s*%\}/g, () => {
    if (!disease.ihc.length) return "";
    const rows = disease.ihc
      .map(
        (row) =>
          `<tr><td>${escapeHtml(row.marker)}</td><td>${escapeHtml(row.result)}</td><td>${escapeHtml(row.notes || "—")}</td></tr>`,
      )
      .join("");
    return `<div class="prose-table-wrap"><table class="ihc-table"><thead><tr><th scope="col">Marker / stain</th><th scope="col">Result</th><th scope="col">Notes</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  });
  text = text.replace(/\{%\s*include\s+ddx-table\.html\s+rows=page\.ddx\s*%\}/g, () => {
    if (!disease.ddx.length) return "";
    const rows = disease.ddx
      .map(
        (row) =>
          `<tr><td>${escapeHtml(row.entity)}</td><td>${escapeHtml(row.favors || "—")}</td><td>${escapeHtml(row.against || "—")}</td></tr>`,
      )
      .join("");
    return `<div class="prose-table-wrap"><table class="ddx-table"><thead><tr><th scope="col">Entity</th><th scope="col">Favors</th><th scope="col">Against</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  });
  return text;
}

function renderMath(html: string): string {
  if (!html.includes("$")) return html;
  return html.replace(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g, (_match, block: string, inline: string) => {
    const source = block || inline;
    try {
      return katex.renderToString(source, { displayMode: Boolean(block), throwOnError: false });
    } catch {
      return escapeHtml(source);
    }
  });
}

export function renderDiseaseHtml(disease: Disease): string {
  const prepared = renderIncludes(disease.body, disease);
  const html = marked.parse(prepared, { async: false }) as string;
  return renderMath(html);
}

export function searchIndex() {
  const fields = loadFields();
  return loadDiseases().map((disease) => {
    const field = fields.find((item) => item.slug === disease.field);
    const facts = disease.quickFacts.map((fact) => `${fact.label} ${fact.value}`).join(" ");
    return {
      title: disease.title,
      url: `/diseases/${disease.slug}/`,
      field: field?.name || disease.field,
      fieldSlug: disease.field,
      synonyms: disease.synonyms.join(" "),
      tags: disease.tags.join(" "),
      summary: disease.summary || "",
      facts,
      body: disease.body.replace(/<[^>]+>/g, " "),
    };
  });
}

export function tagLabel(raw: string, tags: TagDef[]): string {
  const needle = raw.trim().toLowerCase();
  const match = tags.find((tag) => tag.slug.toLowerCase() === needle || tag.name.toLowerCase() === needle);
  return match ? match.name : raw;
}

export function fieldForSlug(slug: string): Field | undefined {
  return loadFields().find((field) => field.slug === slug);
}

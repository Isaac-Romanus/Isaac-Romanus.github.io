export type QuestionImage = {
  src: string;
  alt: string;
  caption: string;
  sourceUrl: string;
};

type RawImage = {
  src?: string;
  alt?: string;
  caption?: string;
  source_url?: string;
};

export function normalizeImages(question: {
  images?: Array<RawImage | string> | null;
  image?: string | null;
  image_alt?: string | null;
  image_caption?: string | null;
}): QuestionImage[] {
  const list: QuestionImage[] = [];
  if (Array.isArray(question.images)) {
    for (const item of question.images) {
      if (!item) continue;
      if (typeof item === "string") {
        if (item) {
          list.push({ src: item, alt: "", caption: "", sourceUrl: "" });
        }
        continue;
      }
      if (item.src) {
        list.push({
          src: item.src,
          alt: item.alt || "",
          caption: item.caption || "",
          sourceUrl: item.source_url || "",
        });
      }
    }
  }
  if (!list.length && question.image) {
    list.push({
      src: question.image,
      alt: question.image_alt || "",
      caption: question.image_caption || "",
      sourceUrl: "",
    });
  }
  return list.map((item) => ({
    ...item,
    alt: item.alt || item.caption || "Question image",
  }));
}

export function hostFromUrl(src: string): string | null {
  try {
    const url = new URL(src);
    if (url.protocol === "http:" || url.protocol === "https:") return url.hostname;
  } catch {
    return null;
  }
  return null;
}

export function acceptedTopicUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === "nan") return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:") return null;
    if (url.hostname !== "www.pathologyoutlines.com" && url.hostname !== "pathologyoutlines.com") {
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
}

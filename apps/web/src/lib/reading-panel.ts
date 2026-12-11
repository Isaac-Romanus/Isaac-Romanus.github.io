import { acceptedTopicUrl } from "@/lib/images";
import type { ShownExplanation } from "@/lib/explanations";

export type ReadingPanelContent = {
  title: string;
  chapter: string;
  explanations: ShownExplanation[];
  topicUrl: string | null;
  topicLabel: string;
  reviewUrl: string | null;
  attribution: string;
  ownershipNote: string;
};

export function buildReadingPanel(input: {
  chapter: string | null;
  explanations: ShownExplanation[];
  topicUrl: string | null;
  replacementUrl?: string | null;
  sourceUrl: string | null;
}): ReadingPanelContent {
  const chapter = input.chapter || "";
  const replacement = acceptedTopicUrl(input.replacementUrl || null);
  const stored = acceptedTopicUrl(input.topicUrl);
  const topicUrl = replacement || stored;
  const reviewUrl = input.sourceUrl || null;
  return {
    title: "Further reading",
    chapter,
    explanations: input.explanations,
    topicUrl,
    topicLabel: chapter || topicUrl || "",
    reviewUrl,
    attribution: "Courtesy of PathologyOutlines.com",
    ownershipNote:
      "The linked material belongs to PathologyOutlines.com and is not reproduced on this site.",
  };
}

export function shouldOpenReadingPanel(correct: boolean, mode: string, examFinished: boolean): boolean {
  if (mode === "exam" && !examFinished) return false;
  return !correct;
}

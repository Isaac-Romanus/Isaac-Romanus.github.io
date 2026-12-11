export type StoredOption = {
  key: string;
  text: string;
  correct: boolean;
  explanation: string;
};

export type ShownExplanation = {
  key: string;
  correct: boolean;
  selected: boolean;
  text: string;
};

const GENERIC_EXPL_RE = /this option is incorrect\. review the correct-answer|see pathologyoutlines\.com for/i;

export function isMeaningfulExplanation(text: string | null | undefined): boolean {
  const value = String(text || "").trim();
  if (!value) return false;
  if (GENERIC_EXPL_RE.test(value)) return false;
  return true;
}

export function explanationsForDisplay(
  options: StoredOption[],
  selectedKey: string | null,
): ShownExplanation[] {
  const shown: ShownExplanation[] = [];
  for (const option of options) {
    const meaningful = isMeaningfulExplanation(option.explanation);
    const isSelectedWrong = selectedKey === option.key && !option.correct;
    if (!option.correct && !meaningful && !isSelectedWrong) continue;
    const body = meaningful
      ? option.explanation
      : option.explanation || "No explanation provided.";
    shown.push({
      key: option.key,
      correct: option.correct,
      selected: selectedKey === option.key,
      text: body,
    });
  }
  return shown;
}

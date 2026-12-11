export type ResumeCandidate = {
  finished: boolean;
  mode: string;
  examResult?: unknown;
};

/** Refresh is the only visit that may resume a saved quiz session. */
export function isRefreshNavigation(navigationType: string | undefined): boolean {
  return navigationType === "reload";
}

export function currentNavigationType(): string | undefined {
  if (typeof performance === "undefined" || typeof performance.getEntriesByType !== "function") {
    return undefined;
  }
  const entry = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  return entry?.type;
}

/**
 * Resume an unfinished session only on refresh.
 * Finished exam results may also be shown again on refresh.
 * A later visit after leaving the quiz starts from current progress.
 */
export function shouldResumeSavedSession(
  saved: ResumeCandidate | null,
  navigationType: string | undefined,
  leftQuiz: boolean,
): boolean {
  if (!saved || leftQuiz || !isRefreshNavigation(navigationType)) return false;
  if (!saved.finished) return true;
  return saved.mode === "exam" && Boolean(saved.examResult);
}

export const QUIZ_LEFT_PREFIX = "pn-quiz-left:";

export function leftMarkerKey(search: string): string {
  return `${QUIZ_LEFT_PREFIX}${search}`;
}

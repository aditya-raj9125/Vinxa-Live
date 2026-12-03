export interface WerResult {
  wer: number;
  substitutions: number;
  insertions: number;
  deletions: number;
  referenceWords: number;
  hypothesisWords: number;
}

/** Lowercase, strip punctuation, collapse whitespace, split to words. */
export function normalizeWords(text: string): string[] {
  const normalized = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s']/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return normalized.length === 0 ? [] : normalized.split(' ');
}

function at(matrix: number[][], row: number, column: number): number {
  return matrix[row]?.[column] ?? 0;
}

/** Word error rate with substitution/insertion/deletion counts. */
export function wordErrorRate(reference: string, hypothesis: string): WerResult {
  const ref = normalizeWords(reference);
  const hyp = normalizeWords(hypothesis);
  const rows = ref.length + 1;
  const columns = hyp.length + 1;
  const dp: number[][] = Array.from({ length: rows }, () => new Array<number>(columns).fill(0));

  for (let row = 0; row < rows; row += 1) {
    const current = dp[row];
    if (current !== undefined) current[0] = row;
  }
  for (let column = 0; column < columns; column += 1) {
    const first = dp[0];
    if (first !== undefined) first[column] = column;
  }

  for (let row = 1; row < rows; row += 1) {
    for (let column = 1; column < columns; column += 1) {
      const cost = ref[row - 1] === hyp[column - 1] ? 0 : 1;
      const value = Math.min(
        at(dp, row - 1, column) + 1,
        at(dp, row, column - 1) + 1,
        at(dp, row - 1, column - 1) + cost,
      );
      const current = dp[row];
      if (current !== undefined) current[column] = value;
    }
  }

  let row = ref.length;
  let column = hyp.length;
  let substitutions = 0;
  let insertions = 0;
  let deletions = 0;

  while (row > 0 || column > 0) {
    if (
      row > 0 &&
      column > 0 &&
      ref[row - 1] === hyp[column - 1] &&
      at(dp, row, column) === at(dp, row - 1, column - 1)
    ) {
      row -= 1;
      column -= 1;
      continue;
    }
    if (
      row > 0 &&
      column > 0 &&
      at(dp, row, column) === at(dp, row - 1, column - 1) + 1
    ) {
      substitutions += 1;
      row -= 1;
      column -= 1;
      continue;
    }
    if (column > 0 && at(dp, row, column) === at(dp, row, column - 1) + 1) {
      insertions += 1;
      column -= 1;
      continue;
    }
    deletions += 1;
    row -= 1;
  }

  const referenceWords = ref.length;
  const errors = substitutions + insertions + deletions;
  const wer =
    referenceWords === 0 ? (hyp.length === 0 ? 0 : 1) : errors / referenceWords;

  return { wer, substitutions, insertions, deletions, referenceWords, hypothesisWords: hyp.length };
}

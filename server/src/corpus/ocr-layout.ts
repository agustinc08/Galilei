type Word = {
  line: string;
  left: number;
  right: number;
  top: number;
  height: number;
  text: string;
};
type OcrReading = {
  text: string;
  confidence: number | null;
  layoutNeedsReview?: boolean;
};

function render(words: Word[]) {
  const lines = new Map<string, string[]>();
  for (const word of words) {
    const group = lines.get(word.line) ?? [];
    group.push(word.text);
    lines.set(word.line, group);
  }
  return [...lines.values()]
    .map((line) => line.join(' '))
    .join('\n')
    .trim();
}

// Split only on continuous vertical whitespace spanning parallel prose blocks.
// Tables, indents and isolated side notes should keep the engine's row order.
function proseColumns(words: Word[]) {
  if (words.length < 10 || words.length > 20000) return;
  const heights = words.map((w) => w.height).sort((a, b) => a - b);
  const em = heights[Math.floor(words.length / 2)];
  if (!em) return;
  const gaps: number[] = [];
  let end = -1;
  for (const word of [...words].sort((a, b) => a.left - b.left)) {
    if (end >= 0 && word.left - end > em * 2.35)
      gaps.push((end + word.left) / 2);
    end = Math.max(end, word.right);
  }
  if (gaps.length < 1 || gaps.length > 2) return;
  const groups: Word[][] = Array.from({ length: gaps.length + 1 }, () => []);
  for (const word of words) {
    const index = gaps.findIndex((x) => x > word.left);
    groups[index < 0 ? gaps.length : index].push(word);
  }
  let latestStart = 0,
    earliestEnd = Infinity;
  for (const group of groups) {
    if (
      group.filter((w) => /\p{L}{2}/u.test(w.text)).length < 4 ||
      new Set(group.map((w) => w.line)).size < 2
    )
      return;
    const ys = group.map((w) => w.top);
    latestStart = Math.max(latestStart, Math.min(...ys));
    earliestEnd = Math.min(earliestEnd, Math.max(...ys));
  }
  if (earliestEnd - latestStart < em) return;
  return groups;
}

type LayoutWord = Word & { confidence: number };

function widestProseGutter(words: LayoutWord[], em: number) {
  const ordered = [...words].sort((a, b) => a.left - b.left);
  const letterWords = ordered.map((word) => /\p{L}{2}/u.test(word.text));
  const total = letterWords.filter(Boolean).length;
  let widest: { left: number; right: number } | undefined;
  let leftWords = 0;
  let rightEdge = -Infinity;
  for (const [index, word] of ordered.entries()) {
    const width = word.left - rightEdge;
    if (
      leftWords >= 2 &&
      total - leftWords >= 2 &&
      width > 4 * em &&
      (!widest || width > widest.right - widest.left)
    ) {
      widest = { left: rightEdge, right: word.left };
    }
    leftWords += Number(letterWords[index]);
    rightEdge = Math.max(rightEdge, word.right);
  }
  return widest;
}

function layoutNeedsReview(words: LayoutWord[], reconstructed: boolean) {
  if (words.length < 10 || words.length > 20000) return false;
  const rows = new Map<string, LayoutWord[]>();
  for (const word of words) {
    const row = rows.get(word.line) ?? [];
    row.push(word);
    rows.set(word.line, row);
  }
  // Averages can hide severely uncertain spans in otherwise confident OCR.
  const rowsWithUncertainSpans = [...rows.values()].filter((row) =>
    row.some(
      (word) =>
        word.confidence >= 0 &&
        word.confidence < 50 &&
        (word.text.match(/\p{L}/gu)?.length ?? 0) >= 14,
    ),
  ).length;
  if (rowsWithUncertainSpans >= 2) return true;
  if (reconstructed) return false;

  // An isolated heading can cross the gutter and defeat the global split.
  // Repeated gaps inside engine rows are an advisory signal, not a new order.
  const heights = words
    .map((word) => word.height)
    .filter((value) => value > 0)
    .sort((a, b) => a - b);
  const em = heights[Math.floor(heights.length / 2)];
  if (!em) return false;
  const events: [number, number][] = [];
  for (const row of rows.values()) {
    const gap = widestProseGutter(row, em);
    if (gap) events.push([gap.left + em / 2, 1], [gap.right - em / 2, -1]);
  }
  let overlap = 0;
  for (const [, change] of events.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    overlap += change;
    if (overlap >= 3) return true;
  }
  return false;
}

export function readLayout(tsv: string) {
  const words: LayoutWord[] = [];
  let sum = 0,
    count = 0;
  for (const row of tsv.split(/\r?\n/u)) {
    const c = row.split('\t');
    if (c[0] !== '5' || c.length < 12) continue;
    const text = c.slice(11).join('\t').trim();
    if (!text) continue;
    const confidence = Number(c[10]);
    if (Number.isFinite(confidence) && confidence >= 0) {
      sum += confidence;
      count++;
    }
    words.push({
      line: c.slice(1, 5).join(':'),
      left: Number(c[6]),
      right: Number(c[6]) + Number(c[8]),
      top: Number(c[7]),
      height: Number(c[9]),
      confidence,
      text,
    });
  }
  const columns = proseColumns(words);
  return {
    text: columns ? columns.map(render).join('\n') : render(words),
    confidence: count ? sum / count : null,
    columns: columns?.length ?? 1,
    layoutNeedsReview: layoutNeedsReview(words, Boolean(columns)),
  };
}

/** Advisory only. Moderately confident photocopies still lost whole words. */
export function needsOcrComparison(confidence: number | null) {
  return confidence === null || !Number.isFinite(confidence) || confidence < 90;
}

// Punctuation inside a case number or a split currency fraction can be lost
// even on confident pages. Keep the original reading, score and retry policy.
function ambiguousNumbers(text: string) {
  const splitFraction =
    /[$€£][ \t]{0,8}\d[\d.,]{0,30}[.,][ \t]{1,8}\d{2}(?!\d)/u;
  const ambiguousYear =
    /(?:^|[^\p{L}\d])\p{L}{1,12}[-–]\d{2,12}[,.](?:19|20|21)\d{2}(?!\d)/u;
  return splitFraction.test(text) || ambiguousYear.test(text);
}

export function readingQuality(reading: OcrReading) {
  const { text, confidence } = reading;
  const symbols = text.replace(/\s/gu, '');
  const alnum = symbols.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
  const ratio = alnum / Math.max(1, symbols.length);
  const words = text.match(/\p{L}{3,}/gu) ?? [];
  const suspicious = words.filter((w) => !/[aeiouáéíóúü]/iu.test(w)).length;
  const risk = words.length >= 5 && suspicious > words.length / 4;
  const doubtful = ratio < 0.66 || risk;
  const score =
    (confidence ?? 55) * 0.72 +
    Math.min(1, words.length / 8) * 12 +
    ratio * 16 -
    (risk ? 15 : 0);
  const retry = (confidence !== null && confidence < 65) || !alnum || doubtful;
  const review =
    retry ||
    needsOcrComparison(confidence) ||
    Boolean(reading.layoutNeedsReview) ||
    ambiguousNumbers(text);
  return { score, retry, review };
}

type Candidate = OcrReading & {
  rotation: number;
  retry: boolean;
  score: number;
};
export async function selectReading<T extends Candidate>(
  sideways: boolean,
  read: (rotation: number, psm: number) => Promise<T>,
): Promise<T> {
  const first = await read(sideways ? 90 : 0, 4);
  if (!first.retry && (first.confidence === null || first.confidence >= 83))
    return first;
  const second = first.retry
    ? await read(sideways ? 270 : 180, 4)
    : await read(first.rotation, 11);
  return second.score > first.score &&
    second.text.length >= first.text.length * 0.55
    ? second
    : first;
}

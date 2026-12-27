type Word = {
  line: string;
  left: number;
  right: number;
  top: number;
  height: number;
  text: string;
};
type OcrReading = { text: string; confidence: number | null };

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

export function readLayout(tsv: string) {
  const words: Word[] = [];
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
      text,
    });
  }
  const columns = proseColumns(words);
  return {
    text: columns ? columns.map(render).join('\n') : render(words),
    confidence: count ? sum / count : null,
    columns: columns?.length ?? 1,
  };
}

/** Advisory only. Moderately confident photocopies still lost whole words. */
export function needsOcrComparison(confidence: number | null) {
  return confidence === null || !Number.isFinite(confidence) || confidence < 90;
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
  const review = retry || needsOcrComparison(confidence);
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

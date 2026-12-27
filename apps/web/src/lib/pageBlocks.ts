/**
 * A page's stored text as headings, paragraphs and tables. The API keeps one line per line of the file, with
 * table cells split by " | ", so a paragraph from a PDF arrives as several lines and is joined again here.
 */
export type Block = { t: "title" | "h" | "p"; text: string } | { t: "table"; rows: string[][] };

const isRow = (line: string) => line.includes(" | ");
const BULLET = /^(?:[•▪◦‣·*–—-]|\(?[a-z\d]{1,3}[.)])\s/i;
const ENDS = /[.!?:;]["')\]”’]?$/;

/** "3. Fees", "Section 5", "# Leave" or a short line in capitals (as isHeading in the API's chunk.ts). */
function isHeading(line: string): boolean {
  if (line.length > 80 || isRow(line) || /[.;,]$/.test(line)) return false;
  const words = line.split(/\s+/).length;
  if (/^#{1,6}\s+\S/.test(line) || /^Sheet: \S/.test(line) || /^Slide \d+$/.test(line)) return true;
  if (/^\d+(?:\.\d+)*\.?\s+\p{Lu}/u.test(line) && words <= 10) return true;
  if (/^(?:section|article|clause|schedule|annex|appendix|part|chapter)\s+[\w.]+\b/i.test(line) && words <= 10) return true;
  return /\p{L}{3}/u.test(line) && line === line.toUpperCase() && /\p{Lu}/u.test(line) && words <= 8;
}

export function toBlocks(text: string, first = false): Block[] {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const plain = lines.filter((l) => !isRow(l) && !isHeading(l)).map((l) => l.length);
  // The width lines were wrapped at. Longer lines than this mean the file already has whole paragraphs.
  const widest = Math.max(0, ...plain);
  const wrapped = widest <= 160;
  const blocks: Block[] = [];
  let previous = "";
  for (const [i, line] of lines.entries()) {
    const last = blocks[blocks.length - 1];
    if (isRow(line)) {
      const cells = line.split(" | ");
      if (last?.t === "table") last.rows.push(cells);
      else blocks.push({ t: "table", rows: [cells] });
    } else if (i === 0 && first && line.length <= 80 && !ENDS.test(line) && lines.length > 1) {
      blocks.push({ t: "title", text: line.replace(/^#+\s*/, "") });
    } else if (isHeading(line)) {
      blocks.push({ t: "h", text: line.replace(/^#+\s*/, "") });
    } else if (last?.t === "p" && wrapped && !BULLET.test(line) && previous.length >= widest * (ENDS.test(previous) ? 0.9 : 0.7)) {
      last.text += `\n${line}`;
    } else blocks.push({ t: "p", text: line });
    previous = line;
  }
  return blocks;
}

const flat = (s: string) => s.replace(/[\s|]+/g, " ").trim();

/** One pattern per quote. It forgives what the API's quote check forgives: spacing, table pipes, curly quotes and dashes. */
const pattern = (quote: string) =>
  flat(quote)
    .split(" ")
    .filter(Boolean)
    .map((word) =>
      word
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        .replace(/['‘’]/g, "['‘’]")
        .replace(/["“”]/g, '["“”]')
        .replace(/[-–—]/g, "[-–—]"),
    )
    .join("[\\s|]+");

export interface Mark {
  quote: number;
  from: number;
  to: number;
}

/** The text a quote is looked for in: one piece per paragraph, heading or table row. */
export const pieces = (b: Block): string[] => (b.t === "table" ? b.rows.map((r) => r.join(" | ")) : [b.text]);

/**
 * Where each quote sits: for every piece of every block, the marks in it, in order and never overlapping.
 * A quote that runs over several paragraphs or table rows is marked in each one it touches.
 */
export function findQuotes(blocks: Block[], quotes: string[]): Mark[][][] {
  const texts = blocks.map(pieces);
  const all = texts.flat().join("\n");
  const found: Mark[] = quotes.flatMap((q, quote) => {
    const words = pattern(q);
    return words ? Array.from(all.matchAll(new RegExp(words, "giu")), (m) => ({ quote, from: m.index, to: m.index + m[0].length })) : [];
  });
  let start = 0;
  return texts.map((block) =>
    block.map((text) => {
      const from = start;
      start += text.length + 1;
      let end = 0;
      return found
        .filter((m) => m.from < from + text.length && m.to > from)
        .map((m) => ({ quote: m.quote, from: Math.max(0, m.from - from), to: Math.min(text.length, m.to - from) }))
        .sort((a, b) => a.from - b.from || b.to - a.to)
        .flatMap((m) => {
          // Two quotes that share words: the second keeps only what the first didn't take.
          const rest = { ...m, from: Math.max(m.from, end) };
          if (rest.from >= rest.to) return [];
          end = rest.to;
          return [rest];
        });
    }),
  );
}

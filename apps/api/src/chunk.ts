import type { ExtractedPage } from "./extract/index.js";

export interface Chunk {
  ordinal: number;
  pageStart: number;
  pageEnd: number;
  text: string;
}

interface Line {
  page: number;
  text: string;
  isRow: boolean;
}

export const TARGET_CHARS = 1200;
const OVERLAP_CHARS = 200;
const isTableRow = (text: string) => text.includes(" | ");

/** Splits a single over-long line on sentence boundaries, then hard-wraps as a last resort. */
function splitLongLine(text: string, max: number): string[] {
  if (text.length <= max) return [text];
  const parts: string[] = [];
  let cur = "";
  for (const sentence of text.split(/(?<=[.!?;:])\s+/)) {
    if (cur && cur.length + sentence.length + 1 > max) {
      parts.push(cur);
      cur = "";
    }
    if (sentence.length > max) {
      for (let i = 0; i < sentence.length; i += max) parts.push(sentence.slice(i, i + max));
    } else {
      cur = cur ? `${cur} ${sentence}` : sentence;
    }
  }
  if (cur) parts.push(cur);
  return parts;
}

/**
 * Line-aware chunking across pages.
 * - Chunks never split a line, so a table row always stays whole.
 * - When a chunk starts in the middle of a table, the table's header row is
 *   repeated at the top, so "INR 1,200" still sits next to "Monthly fee".
 * - A chunk never spans two pages, so a citation names the exact page.
 */
export function chunkPages(pages: ExtractedPage[], target = TARGET_CHARS): Chunk[] {
  const lines: Line[] = [];
  for (const p of pages) {
    for (const raw of p.text.split("\n")) {
      const text = raw.trim();
      if (!text) continue;
      for (const piece of splitLongLine(text, target)) lines.push({ page: p.page, text: piece, isRow: isTableRow(piece) });
    }
  }

  // Header row of the table each line belongs to (the first row of a run of rows).
  const headers: (string | undefined)[] = [];
  let header: string | undefined;
  lines.forEach((line, i) => {
    if (!line.isRow) header = undefined;
    else if (i === 0 || !lines[i - 1].isRow) header = line.text;
    headers.push(header);
  });

  const chunks: Chunk[] = [];
  let start = 0;
  while (start < lines.length) {
    let end = start;
    let size = 0;
    const prefix = lines[start].isRow && headers[start] && headers[start] !== lines[start].text ? `${headers[start]}\n` : "";
    size += prefix.length;
    // Never cross a page boundary, so every citation points at exactly one page.
    while (
      end < lines.length &&
      (end === start || (lines[end].page === lines[start].page && size + lines[end].text.length + 1 <= target))
    ) {
      size += lines[end].text.length + 1;
      end++;
    }
    const slice = lines.slice(start, end);
    chunks.push({
      ordinal: chunks.length,
      pageStart: slice[0].page,
      pageEnd: slice[slice.length - 1].page,
      text: prefix + slice.map((l) => l.text).join("\n"),
    });
    if (end >= lines.length) break;
    // Step back a few lines for overlap, but always move forward.
    let next = end;
    let overlap = 0;
    while (
      next - 1 > start &&
      lines[next - 1].page === lines[end].page &&
      overlap + lines[next - 1].text.length <= OVERLAP_CHARS
    ) {
      next--;
      overlap += lines[next].text.length + 1;
    }
    start = next;
  }
  return chunks;
}

/**
 * A line that reads like a section heading: "3. Fees", "4.2 Service levels", "Section 5",
 * "# Leave", "Sheet: Pricing", "Slide 3", or a short ALL-CAPS line. Table rows and sentences ending in a full stop aren't.
 */
export function isHeading(line: string): boolean {
  const t = line.trim();
  if (!t || t.length > 80 || isTableRow(t) || /[.;,]$/.test(t)) return false;
  if (/^#{1,6}\s+\S/.test(t)) return true;
  // The lines the spreadsheet and slide extractors start each page with.
  if (/^Sheet: \S/.test(t) || /^Slide \d+$/.test(t)) return true;
  if (/^\d+(?:\.\d+)*\.?\s+\p{Lu}/u.test(t) && t.split(/\s+/).length <= 10) return true;
  if (/^(?:section|article|clause|schedule|annex|appendix|part|chapter)\s+[\w.]+\b/i.test(t) && t.split(/\s+/).length <= 10) return true;
  return /\p{L}{3}/u.test(t) && t === t.toUpperCase() && /\p{Lu}/u.test(t) && t.split(/\s+/).length <= 8;
}

/**
 * The section heading each chunk sits under, in order: the chunk's own first line when that
 * is a heading, else the last heading before the chunk, else the first heading inside it.
 * Works from chunk text alone, so stored documents can be re-indexed without the file.
 */
export function chunkHeadings(chunks: { text: string }[]): (string | undefined)[] {
  let current: string | undefined;
  return chunks.map((c) => {
    const headings = c.text.split("\n").filter(isHeading).map((h) => h.trim().replace(/^#+\s*/, ""));
    const firstLine = c.text.split("\n")[0] ?? "";
    const heading = isHeading(firstLine) ? firstLine.trim().replace(/^#+\s*/, "") : (current ?? headings[0]);
    if (headings.length > 0) current = headings[headings.length - 1];
    return heading;
  });
}

/**
 * "northwind-msa.pdf · 3. Fees": what each chunk is indexed with besides its own text, so a
 * passage that says only "INR 48,000" is still found for "Northwind fees". Used for search
 * and embeddings only; quotes are checked against the chunk's own text.
 */
export function contextHeader(documentName: string, heading: string | undefined): string {
  return heading ? `${documentName} · ${heading.slice(0, 120)}` : documentName;
}

/**
 * The text a page was cut from: chunkPages' chunks of one page, in order, put back together. Drops
 * the lines a chunk repeats from the one before it and the table header chunkPages puts back on top.
 */
export function joinChunks(texts: string[]): string {
  const out: string[] = [];
  let previous: string[] = [];
  for (const text of texts) {
    let lines = text.split("\n");
    if (previous.length > 0) {
      // chunkPages steps back whole lines while they fit in OVERLAP_CHARS, and never the whole chunk.
      let repeated = 0;
      let size = 0;
      while (repeated < previous.length - 1 && size + previous[previous.length - 1 - repeated].length <= OVERLAP_CHARS) {
        size += previous[previous.length - 1 - repeated].length + 1;
        repeated++;
      }
      const starts = (from: number, count: number) => previous.slice(previous.length - count).every((line, i) => lines[from + i] === line);
      // The header put back on top is that of the table the chunk's first own line is in.
      const headed = (count: number) =>
        lines.length > 1 && isTableRow(lines[1]) && lines[0] === tableHeader(count ? out.slice(0, out.length - count + 1) : out) && starts(1, count);
      while (repeated > 0 && !starts(0, repeated) && !headed(repeated)) repeated--;
      if (!(repeated > 0 && starts(0, repeated)) && headed(repeated)) lines = lines.slice(1);
      out.push(...lines.slice(repeated));
    } else out.push(...lines);
    previous = lines;
  }
  return out.join("\n");
}

/** The first row of the table the text ends in, or undefined when it doesn't end in one. */
function tableHeader(lines: string[]): string | undefined {
  let i = lines.length;
  while (i > 0 && isTableRow(lines[i - 1])) i--;
  return lines[i];
}

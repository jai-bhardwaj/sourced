"use client";

import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from "@astryxdesign/core/Table";
import { type ReactNode, useLayoutEffect, useMemo, useRef } from "react";
import { type Block, findQuotes, type Mark } from "@/lib/pageBlocks";

/**
 * One page of a file, set as a page: its headings, paragraphs and tables, with the open quote
 * highlighted, the file's other quotes underlined, and the text around them set back.
 */
export function Page({ blocks, quotes, active }: { blocks: Block[]; quotes: string[]; active: number }) {
  const sheet = useRef<HTMLDivElement>(null);
  const marks = useMemo(() => findQuotes(blocks, quotes), [blocks, quotes]);
  const found = marks.some((b) => b.some((piece) => piece.some((m) => m.quote === active)));
  useLayoutEffect(() => {
    const mark = sheet.current?.querySelector<HTMLElement>("[data-active]");
    const box = sheet.current?.closest<HTMLElement>(".svbody");
    if (!mark || !box) return;
    // A quote already in view from the top of the page needs no scrolling, so the title stays on show.
    const at = box.scrollTop + mark.getBoundingClientRect().top - box.getBoundingClientRect().top;
    // On a phone the sheet opens at half height, so only this much of the page shows.
    const shows = window.innerWidth < 768 ? window.innerHeight * 0.4 : box.clientHeight;
    box.scrollTop = at < shows * 0.6 ? 0 : at - shows * 0.35;
  }, [active, marks]);

  const marked = (text: string, list: Mark[]) => {
    const out: ReactNode[] = [];
    let at = 0;
    for (const m of list) {
      const on = m.quote === active;
      out.push(
        text.slice(at, m.from),
        <mark key={m.from} className={on ? "pmark on" : "pmark"} data-active={on || undefined}>
          {text.slice(m.from, m.to)}
        </mark>,
      );
      at = m.to;
    }
    out.push(text.slice(at));
    return out;
  };

  return (
    <div className={found ? "paper found" : "paper"} ref={sheet}>
      {blocks.map((b, i) => {
        if (b.t === "table") {
          const row = (cells: string[], j: number) => {
            const list = marks[i][j];
            const on = list.some((m) => m.quote === active);
            return (
              <TableRow key={j} className={on ? "quoted on" : list.length ? "quoted" : undefined} data-active={on || undefined}>
                {cells.map((c, k) => (
                  <TableCell key={k}>{c}</TableCell>
                ))}
              </TableRow>
            );
          };
          // A quoted first row is shown as a row, so it can be highlighted like any other.
          const head = b.rows.length > 1 && !marks[i][0].length;
          return (
            <div key={i} className="ptable">
              <Table>
                {head && (
                  <TableHeader>
                    <TableRow>
                      {b.rows[0].map((c, k) => (
                        <TableHeaderCell key={k}>{c}</TableHeaderCell>
                      ))}
                    </TableRow>
                  </TableHeader>
                )}
                <TableBody>{b.rows.map((cells, j) => (head && j === 0 ? null : row(cells, j)))}</TableBody>
              </Table>
            </div>
          );
        }
        const list = marks[i][0];
        if (b.t !== "p") {
          return (
            <h3 key={i} className={b.t === "title" ? "ptitle" : undefined}>
              {marked(b.text, list)}
            </h3>
          );
        }
        return (
          <p key={i} className={list.some((m) => m.quote === active) ? "on" : undefined}>
            {marked(b.text, list)}
          </p>
        );
      })}
    </div>
  );
}

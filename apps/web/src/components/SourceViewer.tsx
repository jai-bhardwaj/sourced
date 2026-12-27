"use client";

import { Btn } from "./ax";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSheetDrag } from "@/lib/sheet";
import { api, partUnit } from "@/lib/api";
import { toBlocks, findQuotes } from "@/lib/pageBlocks";
import type { PageText, Source } from "@/lib/types";
import { CheckIcon, ChevronIcon, CloseIcon } from "./icons";
import { Page } from "./Page";

const NO_QUOTES: string[] = [];

/**
 * The right-hand source viewer: it exists only while a source is open (a citation number or a source
 * chip opens it). At 1200 px and up it is a third column that pushes the chat narrower; from 768 to
 * 1199 px it slides over the chat from the right with a light scrim; on phones it is a bottom sheet with
 * a grab handle, rendered at the end of <body> so no ancestor's transform can trap it. The phone sheet
 * opens at half height and can be pulled up to full height, and
 * pulling it down or flicking it closes it (useSheetDrag). It keeps its last source, and its scrim,
 * while it animates shut. Closes with its X, the scrim, a drag down or Escape (AppView).
 */
export function SourceViewer({
  source,
  quote,
  onQuote,
  phone,
  wide,
  onClose,
}: {
  /** The open source, or null when the viewer is shut. */
  source: Source | null;
  /** The quote that is open, counted from 0. */
  quote: number;
  onQuote: (quote: number) => void;
  phone: boolean;
  /** At least 1200 px wide: the viewer sits beside the chat, so focus stays where it was. */
  wide: boolean;
  onClose: () => void;
}) {
  const open = !!source;
  const [last, setLast] = useState<Source | null>(source);
  if (source && source !== last) setLast(source);
  const shown = source ?? last;
  const closeBtn = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const dim = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useSheetDrag({ open, sheet, dim, half: true, onDismiss: onClose });
  const key = shown ? `${shown.documentId}-${shown.version}-${shown.pageStart}-${quote}` : "";
  // The page on show: the quote's own page until the person turns it; opening a quote turns it back.
  const [turned, setTurned] = useState<{ key: string; page: number } | null>(null);
  const page = turned?.key === key ? turned.page : (shown?.pageStart ?? 1);
  // An older version's text is deleted, and a passage with no quote is shown by itself, not lost in its page.
  const paged = !!shown && !shown.outdated;
  const at = shown && paged ? `${shown.documentId}/pages/${page}?v${shown.version}` : "";
  const [pages, setPages] = useState<Record<string, PageText | "failed">>({});
  const got = pages[at];
  useEffect(() => {
    if (!open || !at || got) return;
    let live = true;
    api<PageText>(`/documents/${at.split("?")[0]}`).then(
      (text) => live && setPages((all) => ({ ...all, [at]: text })),
      () => live && setPages((all) => ({ ...all, [at]: "failed" })),
    );
    return () => {
      live = false;
    };
  }, [open, at, got]);
  const atQuote = page === shown?.pageStart;
  const text = got && got !== "failed" && got.version === shown?.version ? got : null;
  // The passage kept with the answer stands in until the page arrives, and whenever the page can't be used.
  const blocks = useMemo(() => {
    const whole = text ? toBlocks(text.text, text.page === 1) : [];
    if (!atQuote) return whole;
    const quotes = shown?.quotes ?? [];
    const has = quotes.length > 0 && findQuotes(whole, quotes).some((b) => b.some((piece) => piece.length > 0));
    return has ? whole : toBlocks(shown?.excerpt ?? "");
  }, [text, atQuote, shown]);
  const total = Object.entries(pages).reduce((n, [k, p]) => (shown && k.startsWith(shown.documentId) && p !== "failed" && p.version === shown.version ? p.pages : n), 1);
  const unit = shown ? partUnit(shown.documentName) : undefined;
  const count = shown?.quotes.length ?? 0;
  const turn = (n: number) => {
    setTurned({ key, page: n });
    if (body.current) body.current.scrollTop = 0;
  };

  // Below 1200 px the viewer covers the chat, so focus moves into it, and back again when it shuts.
  useEffect(() => {
    if (!open || wide) return;
    const before = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => closeBtn.current?.focus(), 80);
    return () => {
      clearTimeout(t);
      if (before && document.contains(before)) before.focus();
    };
  }, [open, wide]);

  const viewer = (
    <>
      <Btn ref={dim} type="button" className={`svscrim${open ? " on" : ""}`} aria-label="Close source" tabIndex={-1} onClick={onClose} />
      <aside ref={sheet} id="source-panel" className={`sv${open ? " open" : ""}`} aria-label="Source" aria-hidden={!open} inert={!open}>
        <div className="svpanel">
          <div className="svhead" data-sheet-handle="">
            <div className="svgrab">
              <span className="grab" aria-hidden />
            </div>
            <div className="svbar">
              <div className="svname">
                <h2 className="ell" title={shown?.documentName}>
                  {shown?.documentName ?? ""}
                </h2>
                <span>{shown?.outdated ? `Version ${shown.version}, replaced` : `Version ${shown?.version ?? 1}`}</span>
              </div>
              {unit && total > 1 && (
                <div className="svpages" role="group" aria-label="Pages">
                  <Btn type="button" className="btn ib prev" aria-label="Previous page" title="Previous page" disabled={page <= 1} onClick={() => turn(page - 1)}>
                    <ChevronIcon size={14} />
                  </Btn>
                  <span aria-live="polite">
                    {page} of {total}
                  </span>
                  <Btn type="button" className="btn ib next" aria-label="Next page" title="Next page" disabled={page >= total} onClick={() => turn(page + 1)}>
                    <ChevronIcon size={14} />
                  </Btn>
                </div>
              )}
              <Btn ref={closeBtn} type="button" className="btn tap ib" onClick={onClose} aria-label="Close source" title="Close (Esc)">
                <CloseIcon />
              </Btn>
            </div>
          </div>
          <div ref={body} className="svbody">
            {shown?.outdated && shown.currentVersion && (
              <p className="svold">
                This quote is from version {shown.version}. The file is now version {shown.currentVersion}, so ask again for a current answer.
              </p>
            )}
{shown && blocks.length > 0 ? (
              <Page blocks={blocks} quotes={atQuote ? shown.quotes : NO_QUOTES} active={atQuote ? quote : -1} />
            ) : (
              shown && (
                <p className="svnone" role="status">
                  {got === "failed" ? "This page couldn't be loaded." : text ? "This page has no text." : "Loading the page"}
                </p>
              )
            )}
          </div>
          {shown && (
            <div className="svfoot">
              <span className={shown.kind === "cited" && atQuote ? "svok" : undefined}>
                {shown.kind === "cited" && atQuote && <CheckIcon size={14} />}
                {shown.kind !== "cited"
                  ? "Closest passage, not an answer"
                  : !atQuote
                    ? "No quote on this page"
                    : count > 1
                      ? `Quote ${quote + 1} of ${count}, exact match`
                      : "Exact match in the file"}
              </span>
              {!atQuote ? (
                <Btn type="button" className="btn svback" onClick={() => setTurned(null)}>
                  Back to the quote
                </Btn>
              ) : (
                count > 1 && (
                  <Btn type="button" className="btn svback" onClick={() => onQuote((quote + 1) % count)}>
                    Next quote
                  </Btn>
                )
              )}
            </div>
          )}
        </div>
      </aside>
    </>
  );
  return phone && typeof document !== "undefined" ? createPortal(viewer, document.body) : viewer;
}

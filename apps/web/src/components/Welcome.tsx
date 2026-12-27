"use client";

import { Drawer, Loupe } from "@lucasmarkes/hairline/react";
import type { DocumentInfo } from "@/lib/types";
import { Btn } from "./ax";
import { FileTypeIcon } from "./icons";
import { fileKind } from "./ui";

/** Questions the two sample files answer. */
const SAMPLE_QUESTIONS = [
  { q: "What is the notice period for termination?", file: "northwind-msa.pdf" },
  { q: "Summarise the pricing table.", file: "northwind-msa.pdf" },
  { q: "What uptime is promised?", file: "northwind-msa.pdf" },
  { q: "Where should invoices be sent?", file: "vendor-onboarding-notes.txt" },
];

/** What to try first: the samples' own questions, then ones any set of files can answer. */
function startersFor(documents: DocumentInfo[]): { q: string; from: string; kind: string }[] {
  const samples = new Set(SAMPLE_QUESTIONS.map((x) => x.file));
  const own = documents.filter((d) => !samples.has(d.name));
  const every = `All ${documents.length} documents`;
  const list = own.slice(0, 2).map((d) => ({ q: `What are the key points in ${d.name}?`, from: d.name, kind: fileKind(d.name) }));
  if (own.length > 1) {
    list.push({ q: "List every date and deadline", from: every, kind: "TXT" }, { q: "How do these documents differ?", from: every, kind: "TXT" });
  }
  const known = SAMPLE_QUESTIONS.filter((x) => documents.some((d) => d.name === x.file)).map((x) => ({ q: x.q, from: x.file, kind: fileKind(x.file) }));
  return [...list, ...known].slice(0, 4);
}

export function Starters({ documents, disabled, onAsk }: { documents: DocumentInfo[]; disabled: boolean; onAsk: (q: string) => void }) {
  const list = startersFor(documents);
  if (!list.length) return null;
  return (
    <div className="qlist rise d2" role="group" aria-label="Questions your files can answer">
      {list.map((x) => (
        <Btn key={x.q} type="button" className="btn qrow" disabled={disabled} onClick={() => onAsk(x.q)}>
          <FileTypeIcon kind={x.kind} size={20} />
          <span className="qtext">
            <span>{x.q}</span>
            <span className="qfrom">{x.from}</span>
          </span>
        </Btn>
      ))}
    </div>
  );
}

/** The top of a new chat: a loupe over a page (checking the source is what Sourced does), or an empty drawer before the first file. */
export function Hello({ hasDocs, body }: { hasDocs: boolean; body: string }) {
  return (
    <div className="hello rise">
      <div className="hfig">{hasDocs ? <Loupe intensity={0.7} label="A loupe over a ruled page" /> : <Drawer intensity={0.7} label="An empty drawer" />}</div>
      <h2>{hasDocs ? "What would you like to know?" : "Ask your documents anything."}</h2>
      <p>{body}</p>
    </div>
  );
}

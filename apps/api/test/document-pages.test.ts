import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findQuotes, pieces, toBlocks } from "../../web/src/lib/pageBlocks";
import { chunkPages, joinChunks } from "../src/chunk.js";
import { extractText } from "../src/extract/index.js";
import { makeApp, signUp } from "./helpers.js";

const sample = (f: string) => readFileSync(new URL(`../../../samples/${f}`, import.meta.url));
const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);

describe("a page put back together from its chunks", () => {
  const joined = (text: string, target?: number) => joinChunks(chunkPages([{ page: 1, text }], target).map((c) => c.text));

  it("gives back prose, with overlapping lines once", () => {
    const text = Array.from({ length: 120 }, (_, i) => `Line ${i} says something ${"x".repeat(i % 60)}.`).join("\n");
    expect(joined(text)).toBe(text);
  });

  it("gives back a long table without its repeated header row", () => {
    const text = ["Inventory", "Name | Qty", ...Array.from({ length: 200 }, (_, i) => `Item ${i % 7} | ${i}`), "End of the list."].join("\n");
    expect(joined(text)).toBe(text);
    expect(joined(text, 90)).toBe(text);
  });

  it("keeps rows and lines the file itself repeats", () => {
    const text = ["A | B", ...Array.from({ length: 90 }, () => "same | same"), ...Array.from({ length: 200 }, () => "the same line again")].join("\n");
    expect(joined(text)).toBe(text);
  });

  it("gives back every page of the sample contract", async () => {
    const { pages } = await extractText("northwind-msa.pdf", sample("northwind-msa.pdf"));
    const chunks = chunkPages(pages);
    for (const p of pages) expect(joinChunks(chunks.filter((c) => c.pageStart === p.page).map((c) => c.text))).toContain(lines(p.text).join("\n"));
  });
});

describe("GET /api/documents/:id/pages/:page", () => {
  const upload = async (agent: Awaited<ReturnType<typeof signUp>>, f = "northwind-msa.pdf", dir = "") =>
    (await agent.post("/api/documents").attach("file", sample(`${dir}${f}`), f)).body.document as { id: string; pages: number };

  it("reads one page to its owner and to nobody else", async () => {
    const { app } = makeApp();
    const alice = await signUp(app, "alice@example.com");
    const bob = await signUp(app, "bob@example.com");
    const doc = await upload(alice);
    const res = await alice.get(`/api/documents/${doc.id}/pages/1`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ version: 1, page: 1, pages: doc.pages, cut: false });
    expect(res.body.text).toContain("Northwind");
    const other = await bob.get(`/api/documents/${doc.id}/pages/1`);
    expect(other.status).toBe(404);
    expect(JSON.stringify(other.body)).not.toContain("Northwind");
  });

  it("answers 404 past the last page, 400 for something that isn't a page, and 401 signed out", async () => {
    const { app } = makeApp();
    const agent = await signUp(app, "a@example.com");
    const doc = await upload(agent);
    expect((await agent.get(`/api/documents/${doc.id}/pages/${doc.pages + 1}`)).status).toBe(404);
    for (const bad of ["0", "-1", "1.5", "x"]) expect((await agent.get(`/api/documents/${doc.id}/pages/${bad}`)).status).toBe(400);
    await agent.post("/api/auth/logout");
    expect((await agent.get(`/api/documents/${doc.id}/pages/1`)).status).toBe(401);
  });

  it("reads only the current version, and nothing once the document is deleted", async () => {
    const { app } = makeApp();
    const agent = await signUp(app, "a@example.com");
    const doc = (await agent.post("/api/documents").attach("file", Buffer.from("The old fee is 111."), "fees.txt")).body.document;
    await agent.post(`/api/documents/${doc.id}/versions`).attach("file", Buffer.from("The new fee is 222."), "fees.txt");
    const { body } = await agent.get(`/api/documents/${doc.id}/pages/1`);
    expect(body).toMatchObject({ version: 2, text: "The new fee is 222." });
    await agent.delete(`/api/documents/${doc.id}`);
    expect((await agent.get(`/api/documents/${doc.id}/pages/1`)).status).toBe(404);
  });

  it("sends only the start of a very long page, cut at a line", async () => {
    const { app } = makeApp();
    const agent = await signUp(app, "a@example.com");
    const text = Array.from({ length: 3000 }, (_, i) => `Row ${i} of the long file, with some words in it.`).join("\n");
    const doc = (await agent.post("/api/documents").attach("file", Buffer.from(text), "long.txt")).body.document;
    const { body } = await agent.get(`/api/documents/${doc.id}/pages/1`);
    expect(body.cut).toBe(true);
    expect(body.text.length).toBeLessThanOrEqual(60_000);
    expect(text.startsWith(`${body.text}\n`)).toBe(true);
  });
});

describe("the page as the source panel lays it out", () => {
  const marked = (text: string, quotes: string[]) => {
    const blocks = toBlocks(text);
    const marks = findQuotes(blocks, quotes);
    return blocks.flatMap((b, i) => pieces(b).flatMap((piece, j) => marks[i][j].map((m) => piece.slice(m.from, m.to))));
  };

  it("joins a PDF's wrapped lines into paragraphs and keeps headings and tables apart", () => {
    const text = [
      "Master Services Agreement",
      "1. Term",
      "The agreement runs for twelve months from the effective date and renews",
      "automatically for further terms.",
      "Either party may terminate it.",
      "Plan | Fee",
      "Starter | INR 48,000",
    ].join("\n");
    expect(toBlocks(text, true).map((b) => b.t)).toEqual(["title", "h", "p", "p", "table"]);
  });

  it("marks a quote across a line break, with curly quotes and dashes, whatever the case", () => {
    expect(marked("The Customer’s notice period\nis sixty (60) days – in writing.", ["customer's notice period is sixty (60) days - in writing"])).toEqual([
      "Customer’s notice period\nis sixty (60) days – in writing",
    ]);
  });

  it("marks table rows, and every row a longer quote covers", () => {
    const table = "Plan | Fee | Users\nStarter | INR 48,000 | 5\nBusiness | INR 1,45,000 | 25";
    expect(marked(table, ["Business | INR 1,45,000 | 25"])).toEqual(["Business | INR 1,45,000 | 25"]);
    expect(marked(table, ["Business INR 1,45,000"])).toEqual(["Business | INR 1,45,000"]);
    expect(marked(table, ["Starter | INR 48,000 | 5\nBusiness | INR 1,45,000 | 25"])).toEqual(["Starter | INR 48,000 | 5", "Business | INR 1,45,000 | 25"]);
  });

  it("treats a quote as plain words, not a pattern, and never marks shared words twice", () => {
    expect(marked("Costs (net) are $5.00 [approx].", ["(net) are $5.00 [approx]"])).toEqual(["(net) are $5.00 [approx]"]);
    expect(marked("one two three four", ["one two three", "three four"])).toEqual(["one two three", " four"]);
  });
});

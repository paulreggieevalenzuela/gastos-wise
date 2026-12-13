"use client";

/**
 * Reads the text of a PDF statement in the browser, line by line, so the
 * file never leaves the device unparsed. Password-protected PDFs (GCash
 * emails one) need the password from that email; it's used only here to
 * open the file and is never sent anywhere.
 */

export class PdfPasswordError extends Error {
  constructor(public readonly incorrect: boolean) {
    super(incorrect ? "That password didn't open the file." : "This PDF is password-protected.");
    this.name = "PdfPasswordError";
  }
}

interface TextItem {
  str: string;
  transform: number[];
}

let loaded: Promise<typeof import("pdfjs-dist/legacy/build/pdf.mjs")> | null = null;

async function pdfjs() {
  if (!loaded) {
    loaded = (async () => {
      const lib = await import("pdfjs-dist/legacy/build/pdf.mjs");
      // Run the parser on the page itself (no separate worker file to host).
      const worker = await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
      (globalThis as unknown as { pdfjsWorker: unknown }).pdfjsWorker = worker;
      return lib;
    })();
  }
  return loaded;
}

export async function pdfToLines(data: ArrayBuffer, password?: string): Promise<string[]> {
  const lib = await pdfjs();
  let doc;
  try {
    doc = await lib.getDocument({ data: new Uint8Array(data), password, isEvalSupported: false }).promise;
  } catch (err) {
    const e = err as { name?: string; code?: number };
    if (e?.name === "PasswordException") throw new PdfPasswordError(e.code === 2);
    throw err;
  }
  const lines: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    // Group text pieces into lines by their height on the page, then left to right.
    const rows: { y: number; parts: { x: number; s: string }[] }[] = [];
    for (const item of content.items as TextItem[]) {
      if (!("str" in item) || !item.str.trim()) continue;
      const x = item.transform[4]!;
      const y = item.transform[5]!;
      let row = rows.find((r) => Math.abs(r.y - y) < 3);
      if (!row) {
        row = { y, parts: [] };
        rows.push(row);
      }
      row.parts.push({ x, s: item.str });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) lines.push(r.parts.sort((a, b) => a.x - b.x).map((p) => p.s.trim()).join(" "));
  }
  await doc.destroy();
  return lines;
}

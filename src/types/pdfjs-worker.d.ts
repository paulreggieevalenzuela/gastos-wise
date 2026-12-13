// pdf.js ships no types for its worker entry; we only hand it to pdf.js itself.
declare module "pdfjs-dist/legacy/build/pdf.worker.mjs" {
  export const WorkerMessageHandler: unknown;
}

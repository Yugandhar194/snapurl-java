const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");

test("Document Intelligence is registered in the active Next.js tool route and dashboard", () => {
  const routes = fs.readFileSync(path.join(root, "app/tools/[slug]/page.js"), "utf8");
  const home = fs.readFileSync(path.join(root, "public/legacy/index.html"), "utf8");
  const toolbox = fs.readFileSync(path.join(root, "public/legacy/toolbox-home.js"), "utf8");
  assert.match(routes, /"document-intelligence"/);
  assert.match(home, /href="\/tools\/document-intelligence"/);
  assert.match(toolbox, /SnapURL Document Intelligence/);
  assert.match(toolbox, /Document & AI Tools/);
});

test("Document Intelligence UI exposes real extraction, metadata, tables, exports and RAG workflows", () => {
  const page = fs.readFileSync(path.join(root, "public/legacy/tools/document-intelligence.html"), "utf8");
  const script = fs.readFileSync(path.join(root, "public/document-intelligence.js"), "utf8");
  for (const tab of ["Extracted Text", "Metadata", "Tables", "Markdown", "JSON", "RAG Chunks"]) {
    assert.ok(page.includes(tab), "missing tab " + tab);
  }
  assert.match(page, /type="file" multiple/);
  assert.match(script, /XMLHttpRequest/);
  assert.match(script, /xhr\.upload\.onprogress/);
  assert.match(script, /controllers/);
  assert.match(script, /\/api\/document\/extract/);
  assert.match(script, /\/api\/document\/chunk/);
  assert.match(script, /application\/x-ndjson/);
});

test("Document Intelligence worker enforces upload safety and uses document parsers and OCR", () => {
  const worker = fs.readFileSync(path.join(root, "services/document-worker/app.py"), "utf8");
  const docker = fs.readFileSync(path.join(root, "services/document-worker/Dockerfile"), "utf8");
  assert.match(worker, /MAX_BYTES/);
  assert.match(worker, /verify_archive/);
  assert.match(worker, /MAX_EXPANDED_BYTES/);
  assert.match(worker, /def auth/);
  assert.match(worker, /detect_mime/);
  assert.match(worker, /pytesseract\.image_to_string/);
  assert.match(worker, /PdfReader/);
  assert.match(worker, /WordDocument/);
  assert.match(worker, /load_workbook/);
  assert.match(worker, /Presentation/);
  assert.match(docker, /tesseract-ocr/);
  assert.match(docker, /tika-server-standard/);
});

test("Document extraction API requires a configured private worker and validates uploads", () => {
  const route = fs.readFileSync(path.join(root, "app/api/document/extract/route.js"), "utf8");
  assert.match(route, /DOCUMENT_WORKER_URL/);
  assert.match(route, /DOCUMENT_WORKER_SECRET/);
  assert.match(route, /AbortSignal\.timeout/);
  assert.match(route, /status: 503/);
  assert.match(route, /status: 429/);
  assert.match(route, /allowedExtensions/);
});

test("RAG chunking validates limits and carries PDF page references", () => {
  const route = fs.readFileSync(path.join(root, "app/api/document/chunk/route.js"), "utf8");
  assert.match(route, /fixedChunks/);
  assert.match(route, /paragraphChunks/);
  assert.match(route, /pageSegments/);
  assert.match(route, /page, author/);
  assert.match(route, /estimated_tokens/);
  assert.match(route, /Semantic chunking is not enabled/);
});

# SnapURL Document Intelligence worker

This container is the isolated document-processing service. It runs Apache Tika for broad MIME detection and fallback extraction, with specialized PDF, DOCX, XLSX, PPTX and image/OCR paths. Uploaded files are processed in memory and are not persisted by the worker.

## Run locally

```bash
docker build -t snapurl-document-worker services/document-worker
docker run --rm -p 8080:8080 -e DOCUMENT_WORKER_SECRET=replace-with-a-long-random-secret snapurl-document-worker
```

Health: `GET /health`. Extraction: authenticated multipart `POST /v1/extract` with field `file`.

## Deployment

Deploy this Dockerfile as a private container service (for example, Railway, Render or a private container platform). Configure:
- `DOCUMENT_WORKER_SECRET`: long random shared secret.
- `DOCUMENT_MAX_BYTES`: optional, default 26214400 (25 MiB).
- `TESSERACT_LANGS`: installed Tesseract language codes joined with `+`; default `eng`. Add matching `tesseract-ocr-<lang>` OS packages in the Dockerfile for other languages.
- `PORT`: supplied by the platform.

The worker must be reachable by the Next.js application over HTTPS. Restrict public access at the platform edge if possible; the shared bearer secret is required regardless.

## Processing and support boundaries

The worker accepts the explicitly listed extensions in `app.py`. Apache Tika handles broad detection and fallback parsing; PDF, DOCX, XLSX, PPTX and raster images use specialized parsers. Scanned PDFs are OCRed when no meaningful selectable text is found. OCR language coverage depends on installed Tesseract language packs. Old binary Office formats, ODT/ODS/ODP, EPUB, EML and MSG use Tika fallback and their extraction quality can vary by document.

The service enforces a 25 MiB upload limit by default, ZIP entry/expanded-size limits, filename sanitization and request authentication. It never executes uploaded content. It does not retain uploaded files. Semantic chunking is not advertised; it is available only when a future model integration is configured.

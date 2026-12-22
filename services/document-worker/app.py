import io
import json
import os
import re
import subprocess
import tempfile
import time
import uuid
import zipfile
from datetime import datetime, timezone
from pathlib import Path

import requests
import pytesseract
import pypdfium2 as pdfium
from bs4 import BeautifulSoup
from docx import Document as WordDocument
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from fastapi.responses import JSONResponse
from langdetect import detect, LangDetectException
from openpyxl import load_workbook
from PIL import Image
from pptx import Presentation
from pypdf import PdfReader

app = FastAPI(title="SnapURL Document Worker", version="1.0.0")
MAX_BYTES = int(os.getenv("DOCUMENT_MAX_BYTES", str(25 * 1024 * 1024)))
MAX_ARCHIVE_ENTRIES = 2000
MAX_EXPANDED_BYTES = 200 * 1024 * 1024
WORKER_SECRET = os.getenv("DOCUMENT_WORKER_SECRET", "")
TIKA_URL = os.getenv("TIKA_SERVER_URL", "http://127.0.0.1:9998").rstrip("/")
OCR_LANGS = os.getenv("TESSERACT_LANGS", "eng")
SUPPORTED_EXTENSIONS = {
    ".pdf", ".doc", ".docx", ".rtf", ".txt", ".odt", ".epub",
    ".xls", ".xlsx", ".csv", ".ods", ".ppt", ".pptx", ".odp",
    ".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp", ".webp", ".gif",
    ".html", ".htm", ".xml", ".json", ".yaml", ".yml", ".eml", ".msg",
}
ALLOWED_MIMES = {
    "application/pdf", "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/rtf", "text/rtf", "text/plain", "application/vnd.oasis.opendocument.text",
    "application/epub+zip", "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "text/csv",
    "application/vnd.oasis.opendocument.spreadsheet", "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.oasis.opendocument.presentation", "image/png", "image/jpeg",
    "image/tiff", "image/bmp", "image/webp", "image/gif", "text/html",
    "application/xhtml+xml", "application/xml", "text/xml", "application/json",
    "application/yaml", "text/yaml", "message/rfc822", "application/vnd.ms-outlook",
    "application/x-tika-msoffice",
}


def auth(value: str | None):
    if not WORKER_SECRET or not value or value != WORKER_SECRET:
        raise HTTPException(401, "Worker authentication failed.")


def safe_name(value: str) -> str:
    name = Path(value.replace("\\", "/")).name
    name = re.sub(r"[\x00-\x1f\x7f]", "", name).strip()
    return (name[:180] or "document")


def verify_archive(data: bytes):
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            entries = archive.infolist()
            if len(entries) > MAX_ARCHIVE_ENTRIES:
                raise HTTPException(413, "Archive contains too many entries.")
            total = sum(item.file_size for item in entries)
            if total > MAX_EXPANDED_BYTES:
                raise HTTPException(413, "Archive expands beyond the permitted size.")
            for item in entries:
                parts = Path(item.filename.replace("\\", "/")).parts
                if item.filename.startswith(("/", "\\")) or ".." in parts:
                    raise HTTPException(400, "Archive contains an unsafe path.")
                if item.compress_size and item.file_size / item.compress_size > 250:
                    raise HTTPException(413, "Archive compression ratio is too high.")
    except zipfile.BadZipFile:
        return


def verify_signature(data: bytes, extension: str, mime: str):
    signatures = {
        ".pdf": data.startswith(b"%PDF-"),
        ".png": data.startswith(b"\x89PNG\r\n\x1a\n"),
        ".jpg": data.startswith(b"\xff\xd8\xff"),
        ".jpeg": data.startswith(b"\xff\xd8\xff"),
        ".gif": data.startswith((b"GIF87a", b"GIF89a")),
        ".bmp": data.startswith(b"BM"),
        ".tif": data.startswith((b"II*\x00", b"MM\x00*")),
        ".tiff": data.startswith((b"II*\x00", b"MM\x00*")),
        ".webp": len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP",
    }
    if extension in signatures and not signatures[extension]:
        raise HTTPException(415, "The file signature does not match its extension.")
    if extension in {".doc", ".xls", ".ppt"} and not data.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
        raise HTTPException(415, "The legacy Office file signature is invalid.")
    if extension in {".docx", ".xlsx", ".pptx", ".odt", ".ods", ".odp", ".epub"}:
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as archive:
                names = set(archive.namelist())
                if extension in {".docx", ".xlsx", ".pptx"} and "[Content_Types].xml" not in names:
                    raise HTTPException(415, "The Office document package is invalid.")
                expected = {".docx": "word/document.xml", ".xlsx": "xl/workbook.xml",
                            ".pptx": "ppt/presentation.xml", ".odt": "mimetype",
                            ".ods": "mimetype", ".odp": "mimetype", ".epub": "mimetype"}
                if expected[extension] not in names:
                    raise HTTPException(415, "The document package does not match its extension.")
        except zipfile.BadZipFile:
            raise HTTPException(415, "The document archive is corrupted.")
    if extension in {".txt", ".csv", ".html", ".htm", ".xml", ".json", ".yaml", ".yml", ".rtf", ".eml"}:
        if b"\x00" in data[:65536]:
            raise HTTPException(415, "The text file contains binary data.")


def detect_mime(data: bytes, filename: str) -> str:
    response = requests.put(
        TIKA_URL + "/detect/stream",
        data=data,
        headers={"Content-Disposition": f'attachment; filename="{filename.replace(chr(34), "")}"'},
        timeout=(5, 30),
    )
    response.raise_for_status()
    return response.text.strip().split(";")[0].lower()


def tika_parse(data: bytes, filename: str):
    response = requests.put(
        TIKA_URL + "/rmeta/text",
        data=data,
        headers={
            "Accept": "application/json",
            "Content-Disposition": f'attachment; filename="{filename.replace(chr(34), "")}"',
        },
        timeout=(10, 180),
    )
    response.raise_for_status()
    result = response.json()
    if isinstance(result, list):
        return result[0] if result else {}
    return result if isinstance(result, dict) else {}


def pdf_extract(data: bytes):
    reader = PdfReader(io.BytesIO(data), strict=False)
    pages = []
    for index, page in enumerate(reader.pages):
        text = page.extract_text(extraction_mode="layout") or ""
        pages.append({"page": index + 1, "text": text.strip()})
    ocr_used = False
    document = None
    for index, page in enumerate(pages):
        if len(page["text"]) >= 25:
            continue
        if document is None:
            document = pdfium.PdfDocument(data)
        bitmap = document[index].render(scale=1.8)
        image = bitmap.to_pil()
        text = pytesseract.image_to_string(image, lang=OCR_LANGS)
        if text.strip():
            page["text"] = text.strip()
            ocr_used = True
    return pages, len(reader.pages), ocr_used


def image_extract(data: bytes):
    image = Image.open(io.BytesIO(data))
    width, height = image.size
    frames = getattr(image, "n_frames", 1)
    text = pytesseract.image_to_string(image.convert("RGB"), lang=OCR_LANGS)
    return text.strip(), {"width": width, "height": height, "frames": frames}


def docx_extract(data: bytes):
    document = WordDocument(io.BytesIO(data))
    blocks = []
    for paragraph in document.paragraphs:
        value = paragraph.text.strip()
        if value:
            blocks.append({"type": "heading" if paragraph.style and paragraph.style.name.startswith("Heading") else "paragraph",
                           "text": value, "level": int(paragraph.style.name.replace("Heading", "").strip()) if paragraph.style and paragraph.style.name.startswith("Heading") and paragraph.style.name.replace("Heading", "").strip().isdigit() else None})
    tables = []
    for table in document.tables:
        rows = [[cell.text.strip() for cell in row.cells] for row in table.rows]
        tables.append({"rows": rows})
        blocks.append({"type": "table", "rows": rows})
    return blocks, tables


def spreadsheet_extract(data: bytes, filename: str):
    workbook = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    blocks, tables = [], []
    for sheet in workbook.worksheets:
        rows = [[("" if cell is None else str(cell)) for cell in row]
                for row in sheet.iter_rows(values_only=True)]
        rows = [row for row in rows if any(value for value in row)]
        tables.append({"name": sheet.title, "rows": rows})
        blocks.append({"type": "heading", "text": sheet.title, "level": 2})
        blocks.append({"type": "table", "rows": rows})
    workbook.close()
    return blocks, tables


def presentation_extract(data: bytes):
    presentation = Presentation(io.BytesIO(data))
    blocks = []
    for index, slide in enumerate(presentation.slides, start=1):
        blocks.append({"type": "heading", "text": f"Slide {index}", "level": 2})
        for shape in slide.shapes:
            if getattr(shape, "has_text_frame", False):
                value = shape.text.strip()
                if value:
                    blocks.append({"type": "paragraph", "text": value})
            if getattr(shape, "has_table", False):
                rows = [[cell.text for cell in row.cells] for row in shape.table.rows]
                blocks.append({"type": "table", "rows": rows})
    return blocks


def blocks_to_text(blocks):
    output = []
    for block in blocks:
        if block.get("type") == "table":
            output.extend(" | ".join(row) for row in block.get("rows", []))
        elif block.get("text"):
            output.append(block["text"])
    return "\n\n".join(output).strip()


@app.get("/health")
def health():
    try:
        requests.get(TIKA_URL + "/version", timeout=3).raise_for_status()
        return {"status": "ok", "tika": "ready", "ocrLanguages": OCR_LANGS.split("+")}
    except Exception:
        raise HTTPException(503, "Apache Tika is not ready.")


@app.post("/v1/extract")
async def extract(file: UploadFile = File(...), authorization: str | None = Header(default=None)):
    auth(authorization.removeprefix("Bearer ") if authorization else None)
    started = time.monotonic()
    filename = safe_name(file.filename or "document")
    extension = Path(filename).suffix.lower()
    if extension not in SUPPORTED_EXTENSIONS:
        raise HTTPException(415, f"Unsupported extension: {extension or 'unknown'}.")
    data = await file.read(MAX_BYTES + 1)
    if not data:
        raise HTTPException(400, "The uploaded file is empty.")
    if len(data) > MAX_BYTES:
        raise HTTPException(413, f"Files must be {MAX_BYTES // (1024 * 1024)} MB or smaller.")
    if extension in {".docx", ".xlsx", ".pptx", ".odt", ".ods", ".odp", ".epub"}:
        verify_archive(data)
    try:
        mime = detect_mime(data, filename)
        if mime not in ALLOWED_MIMES and mime != "application/zip":
            raise HTTPException(415, f"Detected file type is not supported: {mime}.")
        verify_signature(data, extension, mime)
        if extension == ".pdf" and mime != "application/pdf":
            raise HTTPException(415, "The file extension and detected PDF signature do not match.")
        blocks, tables, pages, image_meta, ocr_used, method = [], [], [], None, False, "Apache Tika"
        page_count = None
        links = []
        if extension == ".pdf":
            pages, page_count, ocr_used = pdf_extract(data)
            blocks = [{"type": "page", "page": p["page"], "text": p["text"]} for p in pages]
            method = "PDFBox-compatible PDF parser" + (" + Tesseract OCR" if ocr_used else "")
        elif extension in {".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp", ".webp", ".gif"}:
            text, image_meta = image_extract(data)
            blocks = [{"type": "paragraph", "text": text}] if text else []
            ocr_used, method, page_count = True, "Tesseract OCR", None
        elif extension == ".docx":
            blocks, tables = docx_extract(data)
            page_count = None
            method = "python-docx"
        elif extension == ".xlsx":
            blocks, tables = spreadsheet_extract(data, filename)
            page_count = None
            method = "openpyxl"
        elif extension == ".pptx":
            blocks = presentation_extract(data)
            tables = [{"rows": block["rows"]} for block in blocks if block.get("type") == "table"]
            method = "python-pptx"
        else:
            metadata = tika_parse(data, filename)
            raw_text = str(metadata.get("X-TIKA:content", "") or "")
            soup = BeautifulSoup(raw_text, "html.parser")
            tables = [{"rows": [[cell.get_text(" ", strip=True) for cell in row.find_all(["th", "td"])]
                                  for row in table.find_all("tr")]}
                      for table in soup.find_all("table")]
            links = [{"text": anchor.get_text(" ", strip=True), "url": anchor.get("href")} for anchor in soup.find_all("a", href=True) if anchor.get("href", "").strip()]
            blocks = [{"type": "paragraph", "text": line.strip()}
                      for line in soup.get_text("\n").splitlines() if line.strip()]
            page_count = None
        text = "\n\n".join(p["text"] for p in pages).strip() if pages else blocks_to_text(blocks)
        metadata = tika_parse(data, filename)
        language = None
        if len(text) >= 40:
            try:
                language = detect(text[:10000])
            except LangDetectException:
                pass
        elapsed = round((time.monotonic() - started) * 1000)
        props = {
            "fileName": filename, "mimeType": mime, "extension": extension,
            "fileSize": len(data), "title": metadata.get("dc:title"),
            "author": metadata.get("meta:author") or metadata.get("dc:creator"),
            "subject": metadata.get("dc:subject"), "creator": metadata.get("xmp:CreatorTool"),
            "createdAt": metadata.get("meta:creation-date") or metadata.get("dcterms:created"),
            "modifiedAt": metadata.get("dcterms:modified") or metadata.get("meta:save-date"),
            "pageCount": page_count, "wordCount": len(re.findall(r"\b\w+\b", text)),
            "characterCount": len(text), "language": language,
            "image": image_meta, "processingDurationMs": elapsed,
            "extractionMethod": method, "ocrUsed": ocr_used,
        }
        return JSONResponse({
            "documentId": "doc_" + uuid.uuid4().hex,
            "metadata": props, "text": text, "blocks": blocks,
            "pages": pages, "tables": tables, "links": links,
            "processedAt": datetime.now(timezone.utc).isoformat(),
        }, headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"})
    except HTTPException:
        raise
    except requests.RequestException:
        raise HTTPException(503, "The document parser is unavailable.")
    except Exception as error:
        raise HTTPException(422, "This document is damaged, encrypted, or could not be parsed.") from error

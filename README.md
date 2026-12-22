<div align="center">

# ⚡ SnapURL

### Shorten Links. Share Securely. Get More Done.

A lightweight URL shortener and browser-first productivity toolkit built with **Next.js and React**. Create manageable short links, track clicks, securely share encrypted files, and work with everyday document and media utilities from one responsive workspace.

<p>
  <a href="https://snapurl-java.vercel.app/"><strong>🌐 Live Demo</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/Yugandhar194/snapurl-java"><strong>💻 Source Code</strong></a>
</p>

![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Vercel](https://img.shields.io/badge/Deployment-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)

</div>

---

## ✨ Overview

SnapURL brings together two practical capabilities:

- **URL management:** turn long URLs into short, shareable links with optional custom aliases, configurable expiry, click counts, and link controls.
- **Productivity tools:** use a collection of browser-based utilities for documents, PDFs, images, QR codes, audio, video, dates, and text comparison.

The interface is designed to be responsive and includes light and dark themes. Many file operations run directly in the browser, helping keep files on the user's device rather than uploading them to an application server.

## 🚀 Features

### 🔗 URL Shortener

- Generate short links from valid destination URLs.
- Choose an optional custom alias.
- Set an expiry period or create a link that never expires.
- Copy, open, or share generated links.
- Track redirect clicks and the latest click time.
- Disable or manage links.
- Store link data using platform-supported persistent storage.

### 🔐 Secure File Share

- Encrypt file contents in the browser using **AES-GCM**.
- Derive the encryption key from a user-provided passcode.
- Create share links with configurable expiry.
- Supports files up to **5 MB**.
- Available expiry options: 1 hour, 24 hours, and 7 days.
- The passcode is not stored with the encrypted file. Share it with the recipient through a separate channel.

> **Security note:** Share metadata such as file name, content type, encryption salt/IV, and expiry is not encrypted. If the passcode is lost, the file cannot be decrypted.

### 🧰 Browser-Based Productivity Toolkit

| Category | Tools |
|---|---|
| Images | Image Compressor, JPG ↔ PNG, Image Workspace, Image Collager, Image Host & Editor, Base64 Image Encoder / Decoder |
| Documents | Word → PDF, PDF → Word, JPG → PDF, PNG → PDF |
| PDF utilities | PDF Toolbox, PDF Scale, Excel → PDF |
| QR codes | QR Generator for URLs, contacts, maps, messages, and other supported content |
| Audio & video | Audio Trimmer & Merger, Video Trimmer |
| Productivity | Date Calculator, Age & Time Calculator, SIP Calculator, Diff Checker |

Tool availability and supported input/output formats may vary by utility. Check the individual tool page for its options and limitations.

### ✦ SnapURL Document Intelligence

- Dedicated tool: `/tools/document-intelligence`.
- Multi-file extraction for the explicitly listed document, spreadsheet, presentation, image and text formats.
- Isolated Apache Tika processing worker with specialized PDF, DOCX, XLSX, PPTX and Tesseract OCR paths.
- Extracted text, page-wise PDF content, available metadata, detected tables and links.
- Markdown, JSON and plain-text downloads.
- Fixed-size and paragraph-based RAG chunk preparation with JSON and JSONL export. Token counts are estimates; embeddings and semantic chunking are not enabled.
- Documents are processed in the worker and are not intentionally retained as a document library.

**Deployment requirement:** set `DOCUMENT_WORKER_URL` and `DOCUMENT_WORKER_SECRET` in the Next.js deployment, and deploy the container in `services/document-worker` as a private HTTPS service. Without that worker configuration, the page remains available but extraction APIs return HTTP 503 rather than showing fabricated results. See [worker deployment instructions](services/document-worker/README.md).

### 🎨 User Experience

- Responsive layout for desktop and mobile.
- Light and dark themes.
- Searchable tools directory.
- Clear validation and user feedback.
- Local-first file processing wherever supported.
- Public image hosting with share pages, ZIP batches, browser-based crop and annotation tools, owner deletion and recipient reporting.
- Base64 text encoding/decoding and image-to-Base64 conversion with preview.

## 🛠️ Technology Stack

### Frontend
- Next.js 16
- React 19
- JavaScript
- HTML5
- CSS3

### APIs & Storage
- Next.js App Router API routes
- Vercel Blob
- Netlify Blobs
- Browser Storage APIs

### Browser Capabilities & File Processing
- Web Crypto API (AES-GCM encryption)
- Web Audio API
- MediaRecorder API
- Browser file and image APIs

### Deployment
- Vercel
- Netlify

## 🏗️ Architecture & Data Handling

SnapURL uses a Next.js application with client-side interfaces and API routes for operations that require server-side persistence.

- **Short links:** stored through the configured deployment storage provider. Local development uses files under `.data/short-links/`; Netlify deployments use Netlify Blobs; Vercel deployments use a private Vercel Blob store.
- **Secure file shares:** file contents are encrypted in the browser before upload. Encrypted share blobs are stored locally during development or through the configured Netlify/Vercel Blob provider in deployment.
- **Browser tools:** conversion and media workflows run in the browser where supported. A PDF QR code requires a publicly accessible PDF URL; the app does not host a PDF merely to generate its QR code.

Storage is intentionally not silently replaced with ephemeral storage when a configured production provider is unavailable; operations that require persistence report a failure instead.

## ⚙️ Getting Started

### Prerequisites

- [Node.js 22 or newer](https://nodejs.org/)
- npm

### 1. Clone the repository

```bash
git clone https://github.com/Yugandhar194/snapurl-java.git
cd snapurl-java
```

### 2. Install dependencies

```bash
npm install
```

### 3. Start the development server

```bash
npm run dev
```

### 4. Open the application

Visit [http://localhost:3000](http://localhost:3000).

### Production build

```bash
npm run build
npm start
```
</div>

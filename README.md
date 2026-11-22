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
| Images | Image Compressor, JPG ↔ PNG, Image Workspace, Image Collager |
| Documents | Word → PDF, PDF → Word, JPG → PDF, PNG → PDF |
| PDF utilities | PDF Toolbox, PDF Scale, Excel → PDF |
| QR codes | QR Generator for URLs, contacts, maps, messages, and other supported content |
| Audio & video | Audio Trimmer & Merger, Video Trimmer |
| Productivity | Date Calculator, Age & Time Calculator, SIP Calculator, Diff Checker |

Tool availability and supported input/output formats may vary by utility. Check the individual tool page for its options and limitations.

### 🎨 User Experience

- Responsive layout for desktop and mobile.
- Light and dark themes.
- Searchable tools directory.
- Clear validation and user feedback.
- Local-first file processing wherever supported.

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

## ☁️ Deployment

### Deploy to Vercel

1. Import this repository into [Vercel](https://vercel.com/).
2. Use the default Next.js build settings.
3. Open **Storage → Create Storage → Blob** in the Vercel project.
4. Create a **Private** Blob store and connect it to the project for the required environments.
5. Redeploy the application after connecting storage.

### Deploy to Netlify

1. Import this repository into [Netlify](https://www.netlify.com/).
2. Keep the build command as `npm run build`.
3. The included `netlify.toml` configures the Node.js version and Next.js runtime plugin.
4. Deploy the site and configure the required Blob storage integration.

For local development, persistent data is written under the `.data/` directory. Do not commit private credentials or generated user data.

## 📁 Repository Structure

```text
snapurl-java/
├── app/
│   ├── api/             # API routes and storage provider integration
│   ├── tools/           # Tool-specific application routes
│   ├── layout.js        # Root layout and metadata
│   └── page.js          # Home page entry point
├── public/
│   ├── legacy/          # Static tool and home-page assets
│   ├── app.js           # Main browser-side application logic
│   ├── advanced-tools.js
│   ├── new-tools.js
│   ├── theme.css
│   └── tool-pages.js
├── next.config.mjs
├── netlify.toml
├── package.json
└── README.md
```

## 🔒 Privacy & Usage Notes

- File conversion and many media operations are performed locally in the browser.
- Secure File Share encrypts file contents before they are uploaded for storage.
- Send the file-share passcode separately from the generated link.
- A lost passcode cannot be recovered by the application.
- A PDF used as QR content must already be available at a public URL.
- SIP calculator results are estimates based on the selected assumptions and are not financial advice.
- Browser support can differ for media capture and recording features; Chromium-based browsers are recommended for the video trimming workflow.

## 🗺️ Roadmap

SnapURL is an evolving personal project. Potential areas for continued improvement include:

- Expanded automated testing and validation.
- Further accessibility and responsive UI refinements.
- Additional browser-based productivity utilities.
- More detailed project and API documentation.

## 🤝 Contributing

Suggestions, bug reports, and improvements are welcome.

1. Fork the repository.
2. Create a feature branch: `git checkout -b feature/your-feature`.
3. Commit your changes: `git commit -m "Add: your feature"`.
4. Push the branch: `git push origin feature/your-feature`.
5. Open a pull request describing the change.

For significant changes, consider opening an issue first to discuss the proposal.

## 👨‍💻 About the Developer

Hi, I'm **Yugandhar Deshmukh**, a software developer interested in building practical, user-focused web applications and learning modern software engineering practices.

My professional experience includes frontend and full-stack development, healthcare technology, REST API integration, and building responsive application interfaces. I enjoy taking ideas from concept to implementation and continuously improving my engineering skills.

### Connect

- **GitHub:** [Yugandhar194](https://github.com/Yugandhar194)
- **LinkedIn:** [Yugandhar Deshmukh](https://www.linkedin.com/in/yugandhar-deshmukh-060852252/)
- **Portfolio:** [yugandhar-deshmukh-portfolio.netlify.app](https://yugandhar-deshmukh-portfolio.netlify.app)
- **Email:** [yugsjdeshmukh194@gmail.com](mailto:yugsjdeshmukh194@gmail.com)

---

<div align="center">

**If SnapURL is useful to you, consider giving the repository a ⭐**

*Built with curiosity, practical problem-solving, and a passion for continuous learning.*

</div>

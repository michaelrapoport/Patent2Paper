![Patent2Paper banner](assets/banner.png)

# Patent2Paper

**Convert HTML and Markdown patent filings into *Nature Scientific Reports*-structured Word (`.docx`) manuscripts with editable equations.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19.2-61dafb?logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-6.2-646cff?logo=vite&logoColor=white)](https://vitejs.dev/)
[![GitHub Sponsors](https://img.shields.io/badge/Sponsor-Michael%20Rapoport-ea4aaa?logo=githubsponsors)](https://github.com/sponsors/michaelrapoport)

`Patent2Paper` (`Patent2SciRep`) parses HTML or Markdown patent documents into structured manuscript blocks, runs an iterative Gemini editorial review loop modeled on *Scientific Reports* guidelines, rasterizes inline SVGs/images at 2x resolution, and exports a clean `.docx` manuscript with native Word equations.

## What Makes It Different

- **Patent-to-SciRep Iterative AI Review Loop (`lib/aiService.ts`):** Runs up to 4 automated editorial passes with `gemini-3-flash-preview` using a strict JSON correction schema (`update` / `delete` actions) to strip legalistic claims boilerplate and reorganize sections into `abstract`, `introduction`, `results`, `discussion`, `methods`, `references`, and `legends`.
- **Native Word Equations & Temml Preview (`lib/docxGenerator.ts`, `lib/mathUtils.ts`):** Previews LaTeX formulas in-browser using `temml` and compiles `$...$` expressions into native Word `Math` / `MathRun` objects inside `ScientificReports_Submission.docx` via `docx`.
- **2x Canvas Figure Rasterization (`lib/parser.ts`):** Extracts `<svg>` and `<img>` elements from uploaded patent files, renders them onto a white-backed HTML5 `<canvas>` at 2x scale, and embeds them as PNG `ImageRun` figures in the exported `.docx`.

## Key Capabilities

- **Interactive Block Reassignment:** Manually reassign any parsed `ManuscriptBlock` across *Scientific Reports* sections or delete unwanted legal text before export.
- **HTML & Markdown Support:** Parses Markdown via `marked` and sanitizes uploaded HTML (`<script>`/`<style>` stripping) for live preview.
- **Metadata Customization:** Edit manuscript title, author names, and institutional affiliations directly in the header before generating the `.docx` package.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS Typography (CDN)
- **Document & Math Pipeline:** `docx`, `temml`, `marked`, `html-to-text`, HTML5 Canvas rasterizer
- **AI Editorial Loop:** `@google/genai` (`gemini-3-flash-preview`)

## Quick Start

```bash
git clone https://github.com/michaelrapoport/Patent2Paper.git
cd Patent2Paper
npm install
```

Create `.env.local` in the project root:

```env
GEMINI_API_KEY=your_gemini_api_key
```

Start the development server on `http://localhost:3000`:

```bash
npm run dev
```

## Support

- **GitHub Sponsors:** https://github.com/sponsors/michaelrapoport
- **Buy Me a Coffee:** https://www.buymeacoffee.com/michaelrapoport
- **Ko-fi:** https://ko-fi.com/michaelrapoport
- **Crypto:**
  - **USDT:** `TRcCpEQnsUTQWg4axgpqmEkkh99uSP8rdC`
  - **FARTCOIN:** `CEA4ngqYSPNMSK381StNp13g6bioNCHBgATJzQYZNAAa`
  - **USDC:** `CEA4ngqYSPNMSK381StNp13g6bioNCHBgATJzQYZNAAa`
  - **ETC:** `0xdfd9ACEF59E0A7ed2F9911BdEEe59301Fae5e79c`

## Author & License

- **Author:** **Michael Rapoport** — michaelrapoport@gmail.com · https://github.com/michaelrapoport
- **License:** MIT License — see [`LICENSE`](LICENSE) for details.

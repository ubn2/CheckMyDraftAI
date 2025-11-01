# CheckMyDraftAI

CheckMyDraftAI is a Chrome side panel extension that keeps student work on-device while aligning drafts with rubric criteria. It extracts rubric text from uploads, fetches the active tab’s draft, and uses local Chrome AI APIs for scoring and proofreading—helping students stay FERPA-compliant without cloud round-trips.

## Key Features
- Safe rubric ingestion from `.txt` and `.pdf` files using bundled PDF.js (ESM build) for text extraction.
- On-device model sessions via `LanguageModel` and optional `Proofreader`, with clear download/init flows.
- Actionable feedback checklist plus numeric alignment score surfaced in an accessible UI.
- Drag-and-drop rubric input, Google Docs text capture, and proofreader availability checks.
- Privacy-forward branding and lightweight SVG logo ready for packaging.

## Getting Started
1. Clone this repository locally.
2. Open `chrome://extensions`, enable **Developer mode**, and choose **Load unpacked**.
3. Select the project root. The extension should appear as **CheckMyDraftAI** with the new logo.
4. Pin the extension or click the action icon to open the side panel.

## Usage
- Click **Initialize AI Model** to download and ready the on-device AI model the first time.
- Drag a rubric file into the drop zone or paste rubric text directly.
- Press **Score My Paper** to run the alignment prompt; results show in the feedback panel and score badge.
- Use **Proofread** when the proofreader session is available for grammar-focused suggestions.

## Project Structure
- `manifest.json` – Chrome MV3 manifest configuration.
- `sidepanel.html` / `sidepanel.js` – Side panel UI and interaction logic.
- `prompts.js` – Prompt builders shared with the panel script.
- `pdfjs-loader.js` & `libs/pdfjs/` – Bundled PDF.js ESM build for parsing rubric PDFs.
- `images/checkmydraftai-logo.svg` – Brand mark displayed in the UI.
- `service-worker.js` – Minimal service worker that opens the side panel from the action button.

## Development Notes
- PDF.js ships as `.mjs` modules; `pdfjs-loader.js` exposes `pdfjsLib` globally for legacy code compatibility.
- Worker scripts resolve via `chrome.runtime.getURL`, so ensure assets remain within the unpacked directory.
- Chrome’s experimental `LanguageModel` and `Proofreader` APIs may require enabling flags and are available on supported Chrome builds only.

## License
Released under the MIT License (see `LICENSE`). The repository also bundles PDF.js under its own license in `libs/pdfjs/LICENSE`.

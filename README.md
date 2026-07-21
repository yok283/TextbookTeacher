# Textbook Teacher

> Turn one textbook photo into a grounded mini-lesson: find the exact passage, explain it aloud, prevent common mistakes, and verify understanding.

![Textbook Teacher — the textbook itself becomes the teacher](public/og.png)

Textbook Teacher is a local-first learning experience built for the **Education** track of OpenAI Build Week. A learner photographs a textbook page on a phone. On the paired computer, Hikari highlights up to three exact passages, teaches each one in clear spoken English, calls out likely assessment questions and misconceptions, and finishes with a grounded three-choice quiz.

The reliable 30-second demo uses an original English sample page about Python conditionals and works without network access or an API key. Live textbook analysis uses **GPT-5.6 Sol through Codex CLI**, authenticated with the user's ChatGPT plan rather than an OpenAI API key.

## Why it matters

Most AI study tools stop after summarizing a page. Learning also requires a learner to know:

1. **Where to look** — highlights are drawn directly over the original page.
2. **Why it matters** — the teacher explains the rule, exam angle, related knowledge, and common mistake.
3. **Whether it stuck** — every point has active recall, followed by a page-grounded quiz.

That closes the loop from “I read it” to “I can answer it myself.”

## Judge fast path

```bash
npm install
npx codex login
npm run dev
```

Open `https://localhost:5173`, accept the local development certificate warning, and choose **30秒デモ** on the landing page. The deterministic demo starts immediately and automatically reaches the quiz in about 30 seconds.

For a real textbook, choose the primary **授業開始** action. On the teaching desk, select **Upload page**, or select **Pair phone** and open its QR code on a phone connected to the same Wi-Fi before photographing the page. Phone pairing remains available inside the lesson rather than competing with the primary action on the landing page.

See [HACKATHON_SUBMISSION.md](HACKATHON_SUBMISSION.md) for the ready-to-use Devpost description, test instructions, and a time-coded English video script.

## What the product does

- Pairs a computer and phone in a six-character WebSocket room.
- Captures or uploads a textbook image and resizes it to at most 1600 px.
- Runs Codex CLI with GPT-5.6 Sol in `read-only`, `ephemeral` mode.
- Constrains output with JSON Schema, then validates it again with Zod.
- Produces an observable learning goal, success criteria, up to three grounded highlights, explanations, common-mistake feedback, active-recall prompts, and a three-choice quiz.
- Uses OpenCV opportunistically to detect printed cyan boxes and improve visual grounding.
- Shows only the active annotation, a precise crop lens, and a teacher-to-passage guide line so the selected text remains readable.
- Reads explanations aloud with the browser Speech Synthesis API, with no additional API billing.
- Falls back to a truthful recapture guide when the page, model, auth, schema, or process cannot be verified.

## Architecture

```text
Phone camera / image picker
        │
        │ HTTPS + WebSocket room
        ▼
Local Node.js server
        ├── input validation and temporary-file lifecycle
        ├── optional OpenCV color-box detection
        └── bundled Codex CLI 0.144.6
                ├── GPT-5.6 Sol
                ├── ChatGPT authentication only
                ├── read-only sandbox + ephemeral session
                └── JSON Schema constrained output
                         │
                         ▼
React teaching desk
        ├── exact page highlight and focus crop
        ├── synchronized teacher, guide line, and speech
        ├── exam / misconception / related-knowledge tabs
        └── active recall and final knowledge check
```

## Requirements and setup

- Node.js 20 or newer
- npm
- A ChatGPT account with access to Codex and GPT-5.6 for live analysis
- Python and `opencv-python` are optional; the app works without the color-box enhancement

Install and start the development experience:

```bash
npm install
npx codex login
npm run dev
```

- Computer: `https://localhost:5173`
- Phone: use the HTTPS QR code shown by the computer

Production-like local start:

```bash
npm run build
npm run start
```

- Computer HTTP: `http://localhost:8787`
- Phone camera HTTPS: `https://localhost:8788`

The repository pins a compatible Codex CLI and the server prefers that local executable. This avoids a judge's older global CLI silently breaking GPT-5.6.

## Configuration

Copy `.env.example` to `.env` and set only what you need:

| Variable | Purpose | Default |
|---|---|---|
| `PORT` | HTTP server port | `8787` |
| `SECURE_PORT` | HTTPS server port | `PORT + 1` |
| `CODEX_BIN` | Optional Codex CLI override | bundled local CLI, then `PATH` |
| `CODEX_MODEL` | Codex analysis model | `gpt-5.6-sol` |
| `PYTHON_BIN` | Optional Python executable for box detection | `python3` on macOS/Linux, `python` on Windows |

Live analysis accepts only the ChatGPT auth mode saved by `npx codex login`. The server removes `OPENAI_API_KEY` and `CODEX_API_KEY` from the analysis child process, so it cannot silently switch to API-key billing.

## Privacy, safety, and failure behavior

- Textbook images are processed by the local server and written only to random temporary files.
- Temporary image and result files are removed in a `finally` block after each run.
- Image type, decoded size, data-URL length, WebSocket payload size, and model output are validated.
- Codex runs with project rules, user config, external apps, browser control, computer control, hooks, plugins, image generation, and multi-agent features disabled for this narrow task.
- If exact highlight coordinates cannot be verified, the schema permits `null`; the UI prefers no annotation over a misleading one.
- The product is a learning aid, not an answer key. Generated explanations should be checked against the visible source page.

## How we collaborated with Codex

Codex was the primary engineering partner throughout the Build Week workflow, not only the runtime engine.

- **Product discovery:** Codex inspected the initial prototype and identified that a highlight-only demo could look like OCR. Together we chose the learning loop—find, explain, verify—as the product's core.
- **Engineering acceleration:** Codex implemented the React teaching desk, phone pairing, WebSocket recovery, local HTTPS, constrained image analysis, Zod validation, safe fallback behavior, browser speech, and the no-API-key auth guard.
- **Design iteration:** Browser-based visual QA exposed wrong route selection, oversized bounding boxes, teacher guide lines crossing the artwork, and an inaccurate crop lens. Codex traced each issue through real screenshots and refined the UI.
- **Education design:** We made the key decision to require an observable learning goal, success criteria, common misconceptions, active recall, and a final grounded quiz instead of showing generic summaries.
- **Human judgment:** The creator selected the education problem, approved the three-stage pedagogy, supplied real textbook test images, judged whether highlights and explanations were instructionally correct, and chose the privacy and subscription-only constraints.
- **GPT-5.6 contribution:** GPT-5.6 Sol now performs the live multimodal reasoning: it identifies the shortest educationally meaningful visible text, returns normalized coordinates, writes clear English explanations, and creates a source-grounded check under a strict schema.

### Build Week evidence

| Evidence | Value |
|---|---|
| Primary Codex project session | `019f78cd-ebd9-7161-bbb8-c4700dc17589` |
| Session date | July 19, 2026, during the submission period |
| Initial implementation commit | `2570135` — `Build hackathon-ready Textbook Teacher experience` |
| Commit date | July 19, 2026 |
| Repository | `https://github.com/yok283/TextbookTeacher` |

The primary session contains the majority of the core product work and the subsequent real-image, browser, pedagogy, and UX iterations. Submit that ID in the Devpost **Codex Session ID** field.

## Validation

```bash
npm run check
npm run build
npm audit
```

Runtime health:

```bash
curl http://localhost:8787/api/health
```

The health response reports the selected model, Codex executable, auth mode, and whether live analysis is ready. A deterministic demo remains available when live auth or connectivity is unavailable.

## Lesson entry and controls

- **授業開始** — the primary landing-page action; opens the teaching desk for a real textbook.
- **30秒デモ** — the secondary landing-page preview; starts the deterministic judge demo and automatically opens the final quiz.
- **Upload page** — analyzes a real page from the computer.
- **Pair phone** — available inside the teaching desk and shows a LAN-safe HTTPS QR code.
- Arrow keys — move between teaching points.
- Space — pause or resume narration.
- **Start knowledge check** — opens the final page-grounded quiz.

## 日本語

Textbook Teacherは、手元の教材をその場で英語の「個別レッスン」に変えるローカルファーストの学習体験です。スマートフォンで教科書ページを撮影すると、PC画面のHikari先生が重要箇所を元ページ上で指し示し、英語表示と英語音声で解説します。審査用デモには、自作の英語Python教材「if, elif, and else」を収録しています。

審査用の30秒デモはAPIキーもネットワークも不要です。実教材の解析では、プロジェクトに固定したCodex CLIからGPT-5.6 Solを使い、`npx codex login`で保存されたChatGPT認証だけを許可します。

起動:

```bash
npm install
npx codex login
npm run dev
```

PCで `https://localhost:5173` を開きます。審査用の短い体験はトップ画面の「30秒デモ」、実教材で始める場合はメインの「授業開始」を選んでください。授業画面では「ページを選択」、または「スマホ接続」のQRコードを使えます。

## License

Released under the [MIT License](LICENSE).

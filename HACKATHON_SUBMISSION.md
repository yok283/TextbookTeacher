# OpenAI Build Week submission kit

This file contains submission-ready copy and the remaining external actions. Replace only the clearly marked placeholders.

## Submission fields

- **Project name:** Textbook Teacher
- **Category:** Education
- **Tagline:** Turn any textbook photo into a grounded mini-lesson that points, explains, and checks understanding.
- **Repository:** https://github.com/yok283/TextbookTeacher
- **Platform:** Local web app; computer teaching desk plus optional phone camera
- **Primary Codex Session ID:** `019f78cd-ebd9-7161-bbb8-c4700dc17589`
- **Demo video:** https://youtu.be/Jh9CarUM-vI
- **Devpost submission:** https://devpost.com/software/textbook-teacher
- **Submission ID:** `1093654` (`Submitted` on 2026-07-21 18:07:23 EDT)

## Devpost description

Textbook Teacher turns a photo of an existing textbook page into a short, grounded lesson.

The learner scans a page with a phone or uploads an image. On the paired computer, Hikari identifies up to three educationally important passages and points to their exact locations on the original page. For each passage, she teaches the core idea in clear spoken English, shows how to apply it, contrasts a common misconception with the correct rule, and connects related knowledge. A 30-second active-recall prompt follows each point, and a page-grounded three-choice quiz closes the lesson.

The deterministic judge demo uses an original English programming textbook page about Python `if`, `elif`, and `else`. It demonstrates top-to-bottom condition tracing, branch order, the `else` fallback, and an application question for `temperature = 25`.

The product is designed to go beyond summarization. Its loop is: **find where to look, understand why it matters, and prove you can answer**.

Live multimodal analysis runs through Codex CLI with GPT-5.6 Sol. Output is constrained by JSON Schema and revalidated with Zod. Codex runs read-only and ephemerally; temporary textbook images are deleted after processing. Optional OpenCV grounding improves coordinates for printed colored boxes. Browser speech avoids a separate audio API.

For dependable judging, the app also includes a polished, network-independent 30-second demo. No OpenAI API key is required: live analysis accepts only ChatGPT-authenticated Codex access.

## How we used Codex and GPT-5.6

Codex helped turn the initial concept into the complete product: React UI, WebSocket room pairing, local HTTPS for phone cameras, structured multimodal analysis, validation, recovery paths, and visual QA. Real browser tests revealed route, coordinate, crop, and guide-line defects; Codex traced and corrected them against real textbook images.

We made the core product decisions together: focus on a closed learning loop rather than OCR, show exact source grounding, require observable goals and success criteria, teach common mistakes, and add active recall plus a final quiz.

GPT-5.6 Sol powers the live lesson. It analyzes the visible page under a strict schema and returns the shortest meaningful passage, normalized coordinates, explanations, likely assessment angles, related knowledge, misconceptions, recall prompts, and a grounded quiz.

Primary project session: `019f78cd-ebd9-7161-bbb8-c4700dc17589`

## Judge testing instructions

Requirements: Node.js 20+, npm, and a ChatGPT account with Codex access for live analysis.

```bash
git clone https://github.com/yok283/TextbookTeacher.git
cd TextbookTeacher
npm install
npx codex login
npm run dev
```

1. Open `https://localhost:5173` and accept the local certificate warning.
2. Choose **30秒デモ** on the landing page for the deterministic, no-network experience.
3. Use the tabs and 30-second recall card, or wait for the demo to open the quiz automatically.
4. For live analysis, choose the primary **授業開始** action. Then select **Upload page**, or select **Pair phone** inside the teaching desk and scan the QR code from a phone on the same Wi-Fi.

Production-like mode:

```bash
npm run build
npm run start
```

Then open `http://localhost:8787`.

## Video plan — 2:58 master

Record at 1080p. Use spoken English or the narration below as English subtitles. Do not add copyrighted music.

### 0:00–0:24 — Problem

**Visual:** Landing page and the three-step value pills.

**Narration:** “A textbook can contain the right explanation and still leave a learner asking: where should I look, why does this matter, and did I actually understand it?”

### 0:24–0:48 — Real product entry and upload

**Visual:** Show the current landing page with **授業開始** as the primary action and **30秒デモ** as the secondary action, then upload the original Python Decisions page in the running app.

**Narration:** “Textbook Teacher turns one page photo into a grounded mini-lesson. It finds the passage, explains it with a teacher, and checks understanding.”

### 0:48–1:54 — Pointing and teaching

**Visual:** Let two highlights advance. Show the source crop, teacher guide line, and the Important / Test / Related tabs.

**Narration:** “Hikari-sensei points to the exact source text. Each point includes a child-friendly explanation, the likely test angle, related knowledge, and a common mistake—not just a generic summary.”

### 1:54–2:07 — Generated check and feedback

**Visual:** Reveal one 30-second check, then answer the final quiz correctly.

**Narration:** “Every explanation asks the learner to recall the idea, and the lesson closes with a page-grounded three-choice check.”

### 2:07–2:21 — Human contribution boundary

**Visual:** Show the exact guide-line endpoint and source-text box over the Python page, labeled as the human-supplied visual ground truth.

**Narration:** “The one part we placed by hand was the visual ground truth: the exact positions for guide lines and boxes around source text. That gave us a standard to judge against.”

### 2:21–2:35 — Codex and GPT-5.6 build scope

**Visual:** Show the Decide → Implement → Run → See → Fix loop and the features produced through it.

**Narration:** “Everything else came through Codex and GPT-5.6 Sol: strategy, React UI, phone pairing, structured analysis, teacher animation, quiz logic, artwork, and this video pipeline.”

### 2:35–2:46 — Real-browser verification

**Visual:** Show the concrete problems found and fixed through browser screenshots: wrong route, oversized box, crossing line, and inaccurate crop.

**Narration:** “Codex did more than write code. It ran the real app, inspected browser screenshots, and fixed wrong routes, oversized boxes, crossing guide lines, and inaccurate zoom crops.”

### 2:46–2:58 — GPT-5.6 runtime, existing access, and close

**Visual:** Show the Page Image → Codex → GPT-5.6 Sol → Lesson JSON pipeline, then the final logo card.

**Narration:** “GPT-5.6 Sol turns each page into a grounded lesson. Students with ChatGPT and Codex can use their existing subscription—no separate API key or new usage bill. A teacher for every textbook.”

## Recording checklist

- [x] Use a clean browser profile with no personal tabs or notifications visible.
- [x] Record the running product and deterministic judge demo before editing.
- [x] Keep the final cut under 3:00 (2:58 master).
- [x] Include clear American-English narration with synchronized English and Japanese subtitles.
- [x] Use original/generated visual material and the original Python Decisions demo page.
- [x] Upload publicly to YouTube.
- [x] Verify the public YouTube watch URL.
- [x] Paste the URL into Devpost and at the top of this file.

## Final submission checklist

- [x] Education category selected in this kit
- [x] English project description prepared
- [x] Repository test instructions prepared
- [x] Codex collaboration documented
- [x] Primary Codex Session ID identified
- [x] GPT-5.6 Sol is the live default
- [x] Compatible Codex CLI is pinned by the repository
- [x] Deterministic no-network demo is available
- [x] License file is included
- [x] Confirm the GitHub repository is public
- [x] Commit and push the final verified working tree
- [x] Record and publish the public YouTube demo
- [x] Submit all required Devpost fields before the deadline (submission `1093654`)

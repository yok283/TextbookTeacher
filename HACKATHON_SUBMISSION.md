# OpenAI Build Week submission kit

This file contains submission-ready copy and the remaining external actions. Replace only the clearly marked placeholders.

## Submission fields

- **Project name:** Textbook Teacher
- **Category:** Education
- **Tagline:** Turn any textbook photo into a grounded mini-lesson that points, explains, and checks understanding.
- **Repository:** https://github.com/yok283/TextbookTeacher
- **Platform:** Local web app; computer teaching desk plus optional phone camera
- **Primary Codex Session ID:** `019f78cd-ebd9-7161-bbb8-c4700dc17589`
- **Demo video:** `TODO: paste the public YouTube URL`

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

## Video plan — 2:50 maximum

Record at 1080p. Use spoken English or the narration below as English subtitles. Do not add copyrighted music.

### 0:00–0:15 — Problem

**Visual:** Landing page and the three-step value pills.

**Narration:** “A textbook can contain the right explanation and still leave a learner asking: where should I look, why does this matter, and did I actually understand it?”

### 0:15–0:32 — Solution

**Visual:** Click the secondary **30秒デモ** action on the landing page.

**Narration:** “Textbook Teacher turns one page photo into a grounded mini-lesson. It finds the passage, explains it with a teacher, and checks understanding.”

### 0:32–1:12 — Pointing and teaching

**Visual:** Let two highlights advance. Show the source crop, teacher guide line, and the Important / Test / Related tabs.

**Narration:** “Hikari-sensei points to the exact source text. Each point includes a child-friendly explanation, the likely test angle, related knowledge, and a common mistake—not just a generic summary.”

### 1:12–1:32 — Active recall and final check

**Visual:** Reveal one 30-second check, then answer the final quiz correctly.

**Narration:** “Every explanation asks the learner to recall the idea, and the lesson closes with a page-grounded three-choice check.”

### 1:32–2:10 — Live textbook scan

**Visual:** Show the QR code, phone capture, processing state, and a successful real result. Record a successful take in advance.

**Narration:** “A phone and computer pair locally over a WebSocket room. The learner can photograph a real textbook page, while the teaching experience stays on the larger screen.”

### 2:10–2:38 — GPT-5.6 and Codex

**Visual:** Brief architecture graphic from the README, then the live result.

**Narration:** “GPT-5.6 Sol runs through Codex CLI with image input and a strict JSON Schema. Zod validates the result again, optional OpenCV improves visual grounding, and unverified coordinates are omitted. Codex runs read-only and ephemerally.”

### 2:38–2:50 — Codex collaboration and close

**Visual:** README collaboration section, then return to the completed lesson.

**Narration:** “Codex also built and debugged the product with us—from phone pairing to real-browser coordinate QA. Textbook Teacher helps learners move from reading a page to answering for themselves.”

## Recording checklist

- [ ] Use a clean browser profile with no personal tabs or notifications visible.
- [ ] Record a successful live-analysis take before editing.
- [ ] Keep the final cut under 3:00.
- [ ] Include clear audio and English narration or burned-in English subtitles.
- [ ] Avoid third-party music, logos, and unlicensed textbook content.
- [ ] Upload publicly to YouTube.
- [ ] Verify the YouTube URL in a logged-out/private browser window.
- [ ] Paste the URL into Devpost and at the top of this file.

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
- [ ] Confirm the GitHub repository is public, or share a private repository with the required judge accounts
- [ ] Commit and push the final verified working tree
- [ ] Record and publish the public YouTube demo
- [ ] Submit all Devpost fields before the deadline

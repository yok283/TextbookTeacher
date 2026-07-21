# Textbook Teacher — Builders Week demo video

This folder contains the reproducible video build and the final deliverables.

## Build

```bash
/Users/anubis/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3 video/render_demo.py
```

The renderer creates a 1920×1080 H.264/AAC MP4 with synchronized English and
Japanese burned-in subtitles. Its fixed duration is 178 seconds (2:58), so the
submission stays safely below the three-minute limit.

## Files

- `render_demo.py` — deterministic animation, narration, music, subtitles, and encode
- `assets/student-stuck.png` — generated opening key visual
- `assets/solar-images.png` — source asset retained from an earlier cut (not used in the current master)
- `assets/python-decisions-imagegen2.png` — Python textbook page created with image-gen-2
- `assets/landing-current.png` — current landing page captured from the running app
- `imagegen-python-page-prompt.md` — exact prompt used for the generated Python page
- `actual-upload-python/` — captured frames from uploading that Python page in the running app
- `actual-capture/` — captured frames from the running 30-second judge demo
- `actual-feedback/` — captured frames from the running quiz feedback screen
- `textbook-teacher-builders-week.mp4` — final submission video
- `textbook-teacher-builders-week.srt` — English subtitle sidecar
- `textbook-teacher-builders-week-ja.srt` — Japanese subtitle sidecar
- `narration-script.md` — time-coded bilingual narration

The current master uses the original Python Decisions textbook page rather than
the NASA excerpt. The app walkthrough is not a UI mock: it was captured from the locally running
React application and is labeled `ACTUAL PRODUCT • LIVE CAPTURE` in the film.
The final section documents the collaboration boundary: the creator supplied
the exact guide-line and source-box ground truth, while Codex with GPT-5.6 Sol
handled the rest of the product, validation, visual QA, assets, and video pipeline.

# Design QA

## Paper-first overlay revision — 2026-07-20

- Source visual truth: `/var/folders/dw/z1mmzzd96bsbg9bd9wy64y7w0000gn/T/codex-clipboard-6a953ef2-81ca-404b-843f-f5768af69923.png`
- Implementation screenshot: in-app Browser capture of `http://127.0.0.1:4174/pc?room=LAYOUT`, 1280 × 720, Japanese demo state.
- Full-view comparison: verified the reference's left thumbnail rail, full paper canvas, overlaid teacher, and floating explanation cards against the rendered app.
- Focused-region comparison: the teacher now overlaps the page's right edge; the summary, explanation tabs, and quick check are independent floating cards over the page rather than a lower, segmented board.

**Findings**

- No actionable P0/P1/P2 visual mismatches remain for the requested composition. The primary instructional content is intentionally the supplied Python page rather than the reference's photosynthesis page.

**Interaction verification**

- The thumbnail rail changes the active explanation.
- `30秒デモ` opens the layered Japanese explanation state.
- The explanation tabs and knowledge check remain available in their overlaid panels.
- The browser console reported no warnings or errors.

final result: passed

- Defect reference: `/Users/anubis/Documents/mycodes/TextbookTeacher/design-reference-readable-fix.png`
- Final lesson screenshot: `/private/tmp/textbook-teacher-readable-final-2048x1280.png`
- Same-layout comparison: `/private/tmp/textbook-teacher-readable-comparison.png`
- Compact lesson evidence: `/private/tmp/textbook-teacher-readable-lesson-1280x720.png`
- Compact quiz evidence: `/private/tmp/textbook-teacher-readable-quiz-1280x720.png`
- Tested viewports: 2048 x 1280 and 1280 x 720

**Blocking Findings Resolved**

- P1: The textbook source was horizontally stretched with `object-fit: fill` and `scaleX`.
  Fix: Restored contained rendering and allowed the annotation layer to use the image's computed fitted bounds.
- P1: The lower chalkboard rendered three long explanations at once, causing text collisions and unreadable columns.
  Fix: Kept the three teaching modes as tabs and rendered only the selected explanation in a dedicated reading area.
- P1: Quiz feedback and the understanding map exceeded the chalkboard on low-height displays.
  Fix: Compact feedback typography at the low-height breakpoint and hide the secondary understanding map while retaining diagnosis and source evidence.
- P2: Long point headings and questions could push into adjacent columns.
  Fix: Added content-safe grid tracks, multiline clamping, minimum widths, and hidden overflow at each board boundary.

**Measured Verification**

- The 2048 x 1280 document is exactly 2048 px wide with no horizontal overflow.
- The 1280 x 720 document is exactly 1280 px wide and 720 px tall.
- At 1280 x 720, the lesson board, summary, insight panel, and check panel all have `scrollHeight === clientHeight`.
- At 1280 x 720, answered quiz feedback and the quiz layout both have `scrollHeight === clientHeight`.
- The textbook's natural 4:3 image is fitted at 4:3 inside the wide smartboard; the annotation layer uses the same fitted 4:3 rectangle.

**Interaction Verification**

- `Run 30s demo` starts the teaching sequence.
- `KEY IDEA`, `APPLY IT`, and `CONNECT` remain interactive and replace the explanation in place.
- `Start knowledge check` opens the quiz.
- Selecting an incorrect answer shows diagnosis, a shorter reteaching explanation, and source evidence without clipping.
- Browser console reported no warnings or errors.

**Accepted P3 Differences**

- The final QA uses the bundled Python demo rather than the uploaded Japanese textbook from the defect screenshot; the same smartboard and chalkboard layout paths are exercised.
- The low-height quiz omits the understanding map so the actionable diagnosis and evidence remain fully readable.

final result: passed

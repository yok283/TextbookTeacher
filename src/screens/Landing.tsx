import { getRoomId } from "../lib/session";

const impactStats = [
  { value: "30s", label: "photo to mini-lesson" },
  { value: "3x", label: "explain, point, check" },
  { value: "0", label: "setup for demo mode" },
];

const lessonSignals = [
  "Grounded to the photographed page",
  "Teacher narration with visual pointing",
  "Quiz closes the learning loop",
];

export default function Landing() {
  const roomId = getRoomId();
  return (
    <main className="landing">
      <img className="landing-hero-image" src="/textbook-teacher-hero.png" alt="" aria-hidden="true" />
      <div className="landing-shade" />
      <section className="landing-copy" aria-labelledby="landing-title">
        <div className="landing-kicker">AI TUTOR FOR REAL TEXTBOOKS</div>
        <h1 id="landing-title">Textbook Teacher</h1>
        <p>Point a phone at any textbook page. The app finds what matters, explains it aloud, points to the source, and turns the moment into a quick check for mastery.</p>
        <div className="impact-row" aria-label="Product impact">
          {impactStats.map((stat) => <span key={stat.label}><b>{stat.value}</b>{stat.label}</span>)}
        </div>
        <div className="signal-list" aria-label="Experience highlights">
          {lessonSignals.map((signal) => <span key={signal}>{signal}</span>)}
        </div>
        <div className="role-cards">
          <a className="role-card role-card-pc" href={`/pc?room=${roomId}`}><span className="role-icon">01</span><strong>Launch Judge Demo</strong><small>Run the full lesson loop on desktop</small><b>Start</b></a>
          <a className="role-card role-card-mobile" href={`/mobile?room=${roomId}`}><span className="role-icon">02</span><strong>Connect Phone</strong><small>Scan a real textbook into the room</small><b>Pair</b></a>
        </div>
        <div className="landing-note"><span /> Demo mode works without an API key. Live analysis uses ChatGPT auth.</div>
      </section>
      <section className="landing-preview" aria-label="Textbook Teacher lesson preview">
        <div className="preview-top"><span><i /> LIVE LESSON</span><strong>PYTHON · CONDITIONALS</strong></div>
        <div className="preview-content">
          <div className="preview-page">
            <img src="/sample-python-textbook.svg" alt="" />
            <span className="preview-highlight preview-highlight-one" />
            <span className="preview-highlight preview-highlight-two" />
          </div>
          <div className="preview-teacher">
            <span>Start with the<br /><b>first condition!</b></span>
            <img src="/teacher/japanese-teacher.png" alt="" />
          </div>
        </div>
        <div className="preview-flow"><span className="done">Find</span><i /><span className="active">Understand</span><i /><span>Check</span></div>
      </section>
    </main>
  );
}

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
        <div className="landing-actions" aria-label="授業の開始方法">
          <a className="landing-action landing-action-primary" href={`/pc?room=${encodeURIComponent(roomId)}`}>
            <span className="landing-action-label">START LEARNING</span>
            <strong>授業開始</strong>
            <small>教科書を選んで、AI先生との授業を始める</small>
            <b>授業を始める <span aria-hidden="true">→</span></b>
          </a>
          <a className="landing-action landing-action-demo" href={`/pc?room=${encodeURIComponent(roomId)}&demo=1`}>
            <span className="landing-action-label">QUICK PREVIEW</span>
            <strong>30秒デモ</strong>
            <small>サンプル教材で体験をのぞいてみる</small>
            <b>デモを見る <span aria-hidden="true">→</span></b>
          </a>
        </div>
        <div className="landing-note"><span /> 30秒デモはセットアップなしですぐに試せます。</div>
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

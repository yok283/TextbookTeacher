import { useEffect, useRef, useState } from "react";
import type { Highlight } from "../types";

type Props = { imageUrl: string; highlights: Highlight[]; activeId?: string; onLoaded?: () => void };

export default function PageViewer({ imageUrl, highlights, activeId, onLoaded }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [natural, setNatural] = useState({ width: 4, height: 3 });
  const [stage, setStage] = useState({ width: 1, height: 1 });
  useEffect(() => {
    const element = stageRef.current;
    if (!element) return;
    const update = () => { const rect = element.getBoundingClientRect(); setStage({ width: rect.width, height: rect.height }); };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const scale = Math.min(stage.width / natural.width, stage.height / natural.height);
  const fitted = { width: natural.width * scale, height: natural.height * scale };
  const left = stage.width ? ((stage.width - fitted.width) / stage.width) * 100 : 0;
  const top = stage.height ? ((stage.height - fitted.height) / stage.height) * 100 : 0;
  const width = stage.width ? (fitted.width / stage.width) * 100 : 100;
  const height = stage.height ? (fitted.height / stage.height) * 100 : 100;
  return (
    <div className="page-stage" ref={stageRef}>
      <div className="page-grid" />
      <img className="page-image" src={imageUrl} alt="受信した教科書ページ" onLoad={(event) => { const image = event.currentTarget; setNatural({ width: image.naturalWidth || 4, height: image.naturalHeight || 3 }); onLoaded?.(); }} />
      <div className="annotation-layer" style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}>
        {highlights.map((highlight) => highlight.boundingBox ? (
          <div key={highlight.id} data-highlight-id={highlight.id} className={`highlight highlight-${highlight.type} ${activeId === highlight.id ? "highlight-active" : ""}`} style={{ left: `${highlight.boundingBox.x * 100}%`, top: `${highlight.boundingBox.y * 100}%`, width: `${highlight.boundingBox.width * 100}%`, height: `${highlight.boundingBox.height * 100}%` }}>
            {highlight.type === "callout" && <span className="callout-label">補足</span>}
          </div>
        ) : null)}
      </div>
      {highlights.length === 0 && <div className="scan-hint"><span>✦</span> 教科書を映すと、重要箇所を探します</div>}
    </div>
  );
}

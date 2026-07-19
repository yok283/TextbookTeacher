import { useEffect, useState } from "react";

type Props = { targetId?: string; active: boolean };
type Point = { x: number; y: number };

export default function GuideLine({ targetId, active }: Props) {
  const [points, setPoints] = useState<{ from: Point; to: Point } | null>(null);
  useEffect(() => {
    const update = () => {
      const workspace = document.querySelector(".workspace")?.getBoundingClientRect();
      const hand = document.querySelector("[data-teacher-hand]")?.getBoundingClientRect();
      const target = targetId ? document.querySelector(`[data-highlight-id=\"${targetId}\"]`)?.getBoundingClientRect() : null;
      if (!workspace || !hand || !target) return setPoints(null);
      setPoints({
        from: {
          x: hand.left + hand.width / 2 - workspace.left,
          y: hand.top + hand.height / 2 - workspace.top,
        },
        to: {
          x: target.right + 4 - workspace.left,
          y: target.top + target.height / 2 - workspace.top,
        },
      });
    };
    update();
    const timer = window.setInterval(update, 250);
    window.addEventListener("resize", update);
    return () => { window.clearInterval(timer); window.removeEventListener("resize", update); };
  }, [targetId, active]);
  if (!active || !points) return null;
  return <svg className="guide-line" aria-hidden="true"><defs><marker id="arrowhead" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#ff6b55" /></marker></defs><path d={`M ${points.from.x} ${points.from.y} Q ${(points.from.x + points.to.x) / 2} ${Math.min(points.from.y, points.to.y) - 22} ${points.to.x} ${points.to.y}`} fill="none" stroke="#ff6b55" strokeWidth="3" strokeDasharray="8 7" markerEnd="url(#arrowhead)" /></svg>;
}

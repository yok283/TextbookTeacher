import { useEffect, useState } from "react";

type Props = { targetId?: string; active: boolean };
type Point = { x: number; y: number };
type GuidePoints = { from: Point; controlA: Point; controlB: Point; to: Point };

export default function GuideLine({ targetId, active }: Props) {
  const [points, setPoints] = useState<GuidePoints | null>(null);
  useEffect(() => {
    const update = () => {
      const workspace = document.querySelector(".workspace")?.getBoundingClientRect();
      const hand = document.querySelector("[data-teacher-hand]")?.getBoundingClientRect();
      const targetElement = targetId
        ? [...document.querySelectorAll<HTMLElement>("[data-highlight-id]")].find((element) => element.dataset.highlightId === targetId)
        : null;
      const badge = targetElement?.querySelector<HTMLElement>(".highlight-number");
      const target = (badge ?? targetElement)?.getBoundingClientRect();
      if (!workspace || !hand || !target) return setPoints(null);

      const from = {
        x: hand.left + hand.width / 2 - workspace.left,
        y: hand.top + hand.height / 2 - workspace.top,
      };
      const to = {
        x: target.left + target.width / 2 - workspace.left,
        y: target.top + target.height / 2 - workspace.top,
      };
      const direction = to.x < from.x ? -1 : 1;
      const distance = Math.abs(to.x - from.x);
      const exitBend = Math.min(130, Math.max(44, distance * 0.22));
      const arrivalBend = Math.min(190, Math.max(64, distance * 0.3));

      setPoints({
        from,
        controlA: { x: from.x + direction * exitBend, y: from.y },
        controlB: { x: to.x - direction * arrivalBend, y: to.y },
        to,
      });
    };
    update();
    const timer = window.setInterval(update, 180);
    window.addEventListener("resize", update);
    return () => { window.clearInterval(timer); window.removeEventListener("resize", update); };
  }, [targetId, active]);
  if (!active || !points) return null;
  return (
    <svg className="guide-line" aria-hidden="true">
      <path
        className="guide-path"
        d={`M ${points.from.x} ${points.from.y} C ${points.controlA.x} ${points.controlA.y}, ${points.controlB.x} ${points.controlB.y}, ${points.to.x} ${points.to.y}`}
        fill="none"
        stroke="#ff6b55"
        strokeWidth="2.25"
        strokeDasharray="7 7"
        strokeLinecap="round"
      />
    </svg>
  );
}

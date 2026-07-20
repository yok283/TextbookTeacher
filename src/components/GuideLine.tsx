export type Point = { x: number; y: number };

type Props = {
  /** Start of the line (teacher's hand) in stage-local pixels. */
  from: Point;
  /** End of the line (edge of the active highlight) in stage-local pixels. */
  to: Point;
  /** Re-keys the draw-on animation whenever the target changes. */
  targetKey: string;
};

/**
 * Presentational pointer line inside the board stage. All coordinates arrive
 * as props measured in one shared coordinate space, so this component holds
 * no DOM queries, timers, or state.
 */
export default function GuideLine({ from, to, targetKey }: Props) {
  // A gentle sag makes the line read as a gesture instead of a laser.
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2 + Math.min(46, Math.abs(from.x - to.x) * 0.07);
  return (
    <svg className="guide-line" aria-hidden="true">
      <path
        key={targetKey}
        className="guide-path"
        d={`M ${from.x} ${from.y} Q ${midX} ${midY} ${to.x} ${to.y}`}
        pathLength={1}
        fill="none"
      />
      <circle key={`dot-${targetKey}`} className="guide-dot" cx={to.x} cy={to.y} r={4.5} />
    </svg>
  );
}

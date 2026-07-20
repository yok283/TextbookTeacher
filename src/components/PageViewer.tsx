import { useEffect, useMemo, useRef, useState } from "react";
import type { Highlight } from "../types";

export type PageGeometry = {
  /** Fitted image rectangle in pixels, relative to the page stage. */
  fittedRect: { left: number; top: number; width: number; height: number };
  /** Active highlight box in pixels, relative to the page stage (cyan-snap applied). */
  activeBox: { x: number; y: number; width: number; height: number } | null;
};

type Props = {
  imageUrl: string;
  highlights: Highlight[];
  activeId?: string;
  zoomLabel?: string;
  onLoaded?: () => void;
  onGeometry?: (geometry: PageGeometry | null) => void;
};
type DisplayBox = { x: number; y: number; width: number; height: number };
type FocusCrop = DisplayBox;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Finds small cyan rectangles already printed on a textbook page. These are
 * strong visual anchors for worked examples and are more precise than raw
 * vision-model coordinates when a short word occurs several times.
 */
function detectPrintedCyanBoxes(image: HTMLImageElement): DisplayBox[] {
  const sourceWidth = image.naturalWidth;
  const sourceHeight = image.naturalHeight;
  if (!sourceWidth || !sourceHeight) return [];

  const scale = Math.min(1, 1000 / sourceWidth);
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return [];
  context.drawImage(image, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;
  const cyan = new Uint8Array(width * height);

  for (let index = 0; index < cyan.length; index += 1) {
    const offset = index * 4;
    const red = pixels[offset];
    const green = pixels[offset + 1];
    const blue = pixels[offset + 2];
    if (blue > 135 && green > 90 && red < 145 && blue - red > 35 && green - red > 18) cyan[index] = 1;
  }

  type Segment = { y: number; left: number; right: number };
  const segments: Segment[] = [];
  for (let y = 0; y < height; y += 1) {
    let left = -1;
    for (let x = 0; x <= width; x += 1) {
      const isCyan = x < width && cyan[y * width + x] === 1;
      if (isCyan && left < 0) left = x;
      if (!isCyan && left >= 0) {
        const runWidth = x - left;
        if (runWidth >= 12 && runWidth <= width * 0.15) segments.push({ y, left, right: x - 1 });
        left = -1;
      }
    }
  }

  const verticalCoverage = (x: number, top: number, bottom: number) => {
    let covered = 0;
    for (let y = top; y <= bottom; y += 1) {
      let found = false;
      for (let delta = -2; delta <= 2; delta += 1) {
        const sampleX = x + delta;
        if (sampleX >= 0 && sampleX < width && cyan[y * width + sampleX]) { found = true; break; }
      }
      if (found) covered += 1;
    }
    return covered / Math.max(1, bottom - top + 1);
  };

  const boxes: DisplayBox[] = [];
  for (let first = 0; first < segments.length; first += 1) {
    const top = segments[first];
    for (let second = first + 1; second < segments.length; second += 1) {
      const bottom = segments[second];
      const boxHeight = bottom.y - top.y;
      if (boxHeight < 7) continue;
      if (boxHeight > Math.min(64, height * 0.085)) break;
      if (Math.abs(top.left - bottom.left) > 3 || Math.abs(top.right - bottom.right) > 3) continue;
      if (verticalCoverage(top.left, top.y, bottom.y) < 0.48 || verticalCoverage(top.right, top.y, bottom.y) < 0.48) continue;

      const candidate = {
        x: Math.max(0, top.left - 1) / width,
        y: Math.max(0, top.y - 1) / height,
        width: Math.min(width - top.left + 1, top.right - top.left + 3) / width,
        height: Math.min(height - top.y + 1, boxHeight + 3) / height,
      };
      const duplicate = boxes.some((box) =>
        Math.abs((box.x + box.width / 2) - (candidate.x + candidate.width / 2)) < 0.008
        && Math.abs((box.y + box.height / 2) - (candidate.y + candidate.height / 2)) < 0.008);
      if (!duplicate) boxes.push(candidate);
    }
  }
  return boxes;
}

function displayBoxFor(highlight: Highlight, printedBoxes: DisplayBox[]): DisplayBox | null {
  const source = highlight.boundingBox;
  if (!source) return null;

  let x = clamp(source.x, 0, 0.995);
  let y = clamp(source.y, 0, 0.995);
  let width = clamp(source.width, 0.012, 1 - x);
  let height = clamp(source.height, 0.012, 1 - y);

  if (width < 0.16 && height < 0.14) {
    const center = { x: x + width / 2, y: y + height / 2 };
    const nearest = printedBoxes
      .map((box) => {
        const deltaX = Math.abs(box.x + box.width / 2 - center.x);
        const deltaY = Math.abs(box.y + box.height / 2 - center.y);
        const distance = Math.hypot(deltaX, deltaY * 1.08);
        const sizePenalty = Math.abs(Math.log(box.width / width)) * 0.018;
        return { box, deltaX, deltaY, score: distance + sizePenalty };
      })
      .sort((a, b) => a.score - b.score)[0];
    if (nearest && nearest.deltaX < 0.045 && nearest.deltaY < 0.045 && nearest.score < 0.065) {
      ({ x, y, width, height } = nearest.box);
    }
  }

  width = clamp(width, 0.012, 1 - x);
  height = clamp(height, 0.012, 1 - y);
  return { x, y, width, height };
}

function focusCropFor(box: DisplayBox, natural: { width: number; height: number }): FocusCrop {
  const imageAspect = natural.width / Math.max(1, natural.height);
  const lensAspect = 2.34;
  let width = clamp(Math.max(0.19, box.width * 3.2), 0.19, 0.38);
  let height = width * imageAspect / lensAspect;
  if (height < box.height * 3) {
    height = box.height * 3;
    width = height * lensAspect / imageAspect;
  }
  width = clamp(width, 0.19, 0.42);
  height = clamp(height, 0.11, 0.3);
  return {
    x: clamp(box.x + box.width / 2 - width / 2, 0, 1 - width),
    y: clamp(box.y + box.height / 2 - height / 2, 0, 1 - height),
    width,
    height,
  };
}

/**
 * Hand-drawn style ink for the active highlight, rendered in the fitted
 * image's pixel space so stroke widths stay uniform. Keyed by highlight id
 * upstream so the draw-on animation restarts on every step change.
 */
function AnnotationInk({ type, box, width, height }: { type: Highlight["type"]; box: DisplayBox; width: number; height: number }) {
  const x0 = box.x * width;
  const y0 = box.y * height;
  const w = box.width * width;
  const h = box.height * height;

  if (type === "underline") {
    const yB = Math.min(height - 3, y0 + h + 2);
    const d = `M ${x0} ${yB} C ${x0 + w * 0.22} ${yB + 2.2}, ${x0 + w * 0.38} ${yB - 1.8}, ${x0 + w * 0.55} ${yB + 0.6} S ${x0 + w * 0.85} ${yB + 1.8}, ${x0 + w} ${yB - 0.8}`;
    return (
      <svg className="annotation-ink" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <path className="ink-underline" d={d} pathLength={1} fill="none" />
      </svg>
    );
  }
  if (type === "marker") {
    return (
      <svg className="annotation-ink" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <rect
          className="ink-marker"
          x={x0 - 3} y={y0 - 2} width={w + 6} height={h + 4} rx={4}
          style={{ transformOrigin: `${x0}px ${y0 + h / 2}px` }}
        />
      </svg>
    );
  }

  // A full rectangle can cross the adjacent line when vision coordinates are
  // a few pixels taller than the printed glyphs. Draw only corner brackets,
  // keeping the center of every edge clear so no annotation stroke runs
  // through neighboring text.
  const left = Math.max(2, x0 - 3);
  const top = Math.max(2, y0 - 1);
  const right = Math.min(width - 2, x0 + w + 3);
  const bottom = Math.min(height - 2, y0 + h + 1);
  const horizontalArm = Math.min(12, Math.max(6, (right - left) * 0.16));
  const verticalArm = Math.min(8, Math.max(4, (bottom - top) * 0.42));
  const radius = Math.min(5, horizontalArm * 0.45, verticalArm * 0.75);
  const d = [
    `M ${left} ${top + verticalArm} L ${left} ${top + radius} Q ${left} ${top} ${left + radius} ${top} L ${left + horizontalArm} ${top}`,
    `M ${right - horizontalArm} ${top} L ${right - radius} ${top} Q ${right} ${top} ${right} ${top + radius} L ${right} ${top + verticalArm}`,
    `M ${right} ${bottom - verticalArm} L ${right} ${bottom - radius} Q ${right} ${bottom} ${right - radius} ${bottom} L ${right - horizontalArm} ${bottom}`,
    `M ${left + horizontalArm} ${bottom} L ${left + radius} ${bottom} Q ${left} ${bottom} ${left} ${bottom - radius} L ${left} ${bottom - verticalArm}`,
  ].join(" ");
  return (
    <svg className="annotation-ink" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path className="ink-callout" d={d} pathLength={1} fill="none" />
    </svg>
  );
}

export default function PageViewer({ imageUrl, highlights, activeId, zoomLabel = "ZOOMED PASSAGE", onLoaded, onGeometry }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [natural, setNatural] = useState({ width: 4, height: 3 });
  const [stage, setStage] = useState({ width: 1, height: 1 });
  const [printedBoxes, setPrintedBoxes] = useState<DisplayBox[]>([]);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [focusImageUrl, setFocusImageUrl] = useState("");
  useEffect(() => setPrintedBoxes([]), [imageUrl]);
  useEffect(() => setZoomOpen(false), [activeId, imageUrl]);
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
  const leftPx = (stage.width - fitted.width) / 2;
  const topPx = (stage.height - fitted.height) / 2;
  const activeHighlight = highlights.find((highlight) => highlight.id === activeId);
  const activeBox = useMemo(
    () => (activeHighlight ? displayBoxFor(activeHighlight, printedBoxes) : null),
    [activeHighlight, printedBoxes],
  );

  useEffect(() => {
    if (!onGeometry) return;
    if (stage.width <= 1 || fitted.width <= 0) { onGeometry(null); return; }
    onGeometry({
      fittedRect: { left: leftPx, top: topPx, width: fitted.width, height: fitted.height },
      activeBox: activeBox
        ? {
          x: leftPx + activeBox.x * fitted.width,
          y: topPx + activeBox.y * fitted.height,
          width: activeBox.width * fitted.width,
          height: activeBox.height * fitted.height,
        }
        : null,
    });
  }, [onGeometry, stage.width, stage.height, fitted.width, fitted.height, leftPx, topPx, activeBox?.x, activeBox?.y, activeBox?.width, activeBox?.height]);

  const focusCrop = zoomOpen && activeBox ? focusCropFor(activeBox, natural) : null;
  const focusOnLeft = activeBox ? activeBox.x + activeBox.width / 2 > 0.55 : false;
  const focusOnBottom = activeBox ? activeBox.y + activeBox.height / 2 < 0.34 : false;
  useEffect(() => {
    const image = imageRef.current;
    if (!image || !image.complete || !image.naturalWidth || !focusCrop) {
      setFocusImageUrl("");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = 468;
    canvas.height = 200;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(
      image,
      focusCrop.x * image.naturalWidth,
      focusCrop.y * image.naturalHeight,
      focusCrop.width * image.naturalWidth,
      focusCrop.height * image.naturalHeight,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    setFocusImageUrl(canvas.toDataURL("image/jpeg", 0.9));
  }, [
    imageUrl,
    activeId,
    focusCrop?.x,
    focusCrop?.y,
    focusCrop?.width,
    focusCrop?.height,
    natural.width,
    natural.height,
  ]);
  useEffect(() => {
    if (!zoomOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setZoomOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomOpen]);
  return (
    <div className="page-stage" ref={stageRef}>
      <div className="page-grid" />
      <img ref={imageRef} className="page-image" src={imageUrl} alt="Textbook page received for the lesson" onLoad={(event) => {
        const image = event.currentTarget;
        setNatural({ width: image.naturalWidth || 4, height: image.naturalHeight || 3 });
        setPrintedBoxes(detectPrintedCyanBoxes(image));
        onLoaded?.();
      }} />
      <div
        className="annotation-layer"
        style={{ left: `${leftPx}px`, top: `${topPx}px`, width: `${fitted.width}px`, height: `${fitted.height}px` }}
      >
        {activeHighlight && activeBox && (
          <div key={activeHighlight.id} className="annotation-ink-wrap">
            <AnnotationInk type={activeHighlight.type} box={activeBox} width={fitted.width} height={fitted.height} />
          </div>
        )}
        {highlights.map((highlight, index) => {
          const box = displayBoxFor(highlight, printedBoxes);
          if (!box) return null;
          const isActive = activeId === highlight.id;
          return (
            <div
              key={highlight.id}
              data-highlight-id={highlight.id}
              className={`highlight highlight-${highlight.type} ${isActive ? "highlight-active" : "highlight-inactive"}`}
              style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%` }}
              onClick={isActive ? () => setZoomOpen((open) => !open) : undefined}
              role={isActive ? "button" : undefined}
              title={isActive ? zoomLabel : undefined}
            >
              {isActive && <span className="highlight-number">{index + 1}</span>}
            </div>
          );
        })}
      </div>
      {zoomOpen && activeHighlight && activeBox && focusCrop && (
        <div
          className="zoom-pop"
          style={{
            left: focusOnLeft ? "14px" : undefined,
            right: focusOnLeft ? undefined : "14px",
            top: focusOnBottom ? undefined : "14px",
            bottom: focusOnBottom ? "14px" : undefined,
          }}
        >
          <div className="zoom-pop-head">
            <span>{zoomLabel}</span>
            <button onClick={() => setZoomOpen(false)} aria-label="Close zoomed passage">×</button>
          </div>
          <div className="zoom-pop-crop">
            {focusImageUrl && <img src={focusImageUrl} alt="" aria-hidden="true" draggable={false} />}
            <i style={{
              left: `${(activeBox.x - focusCrop.x) / focusCrop.width * 100}%`,
              top: `${(activeBox.y - focusCrop.y) / focusCrop.height * 100}%`,
              width: `${activeBox.width / focusCrop.width * 100}%`,
              height: `${activeBox.height / focusCrop.height * 100}%`,
            }} />
          </div>
          <strong>{activeHighlight.text}</strong>
        </div>
      )}
      {highlights.length === 0 && <div className="scan-hint"><span>✦</span> Show a textbook page to find the key passages</div>}
    </div>
  );
}

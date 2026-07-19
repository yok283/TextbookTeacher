import { useEffect, useRef, useState } from "react";
import type { Highlight } from "../types";

type Props = { imageUrl: string; highlights: Highlight[]; activeId?: string; onLoaded?: () => void };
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

/**
 * Vision models sometimes return a whole exercise region for an underline.
 * Keep the reliable top-left anchor, but reduce oversized regions to the
 * actual first text line so the visual underline does not land in the margin.
 */
function displayBoxFor(highlight: Highlight, printedBoxes: DisplayBox[]): DisplayBox | null {
  const source = highlight.boundingBox;
  if (!source) return null;

  let x = clamp(source.x, 0, 0.995);
  let y = clamp(source.y, 0, 0.995);
  let width = clamp(source.width, 0.012, 1 - x);
  let height = clamp(source.height, 0.012, 1 - y);

  if (highlight.type === "marker" && width < 0.16 && height < 0.14) {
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
    if (nearest && nearest.deltaX < 0.07 && nearest.deltaY < 0.07 && nearest.score < 0.095) {
      ({ x, y, width, height } = nearest.box);
    }
  }

  if (highlight.type === "underline") {
    if (height > 0.055) width *= 0.82;
    height = Math.min(height, 0.034);
  } else if (highlight.type === "marker") {
    height = Math.min(height, 0.1);
  } else {
    height = Math.min(height, 0.12);
  }

  width = clamp(width, 0.012, 1 - x);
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

export default function PageViewer({ imageUrl, highlights, activeId, onLoaded }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [natural, setNatural] = useState({ width: 4, height: 3 });
  const [stage, setStage] = useState({ width: 1, height: 1 });
  const [printedBoxes, setPrintedBoxes] = useState<DisplayBox[]>([]);
  const [showFocus, setShowFocus] = useState(true);
  const [focusImageUrl, setFocusImageUrl] = useState("");
  useEffect(() => setPrintedBoxes([]), [imageUrl]);
  useEffect(() => setShowFocus(true), [activeId]);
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
  const activeHighlight = highlights.find((highlight) => highlight.id === activeId);
  const activeBox = activeHighlight ? displayBoxFor(activeHighlight, printedBoxes) : null;
  const focusCrop = activeBox ? focusCropFor(activeBox, natural) : null;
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
  return (
    <div className="page-stage" ref={stageRef}>
      <div className="page-grid" />
      <img ref={imageRef} className="page-image" src={imageUrl} alt="受信した教科書ページ" onLoad={(event) => {
        const image = event.currentTarget;
        setNatural({ width: image.naturalWidth || 4, height: image.naturalHeight || 3 });
        setPrintedBoxes(detectPrintedCyanBoxes(image));
        onLoaded?.();
      }} />
      <div className="annotation-layer" style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}>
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
            >
              {isActive && <span className="highlight-number">{index + 1}</span>}
              {highlight.type === "callout" && isActive && <span className="callout-label">重要</span>}
            </div>
          );
        })}
      </div>
      {activeHighlight && activeBox && focusCrop && (
        showFocus ? (
          <div
            className="focus-lens"
            style={{
              left: focusOnLeft ? "12px" : undefined,
              right: focusOnLeft ? undefined : "12px",
              top: focusOnBottom ? undefined : "12px",
              bottom: focusOnBottom ? "12px" : undefined,
            }}
          >
            <div className="focus-lens-head">
              <span>POINTを拡大</span>
              <button onClick={() => setShowFocus(false)} aria-label="拡大表示を閉じる">×</button>
            </div>
            <div className="focus-crop">
              {focusImageUrl && <img
                src={focusImageUrl}
                alt=""
                aria-hidden="true"
                draggable={false}
              />}
              <i style={{
                left: `${(activeBox.x - focusCrop.x) / focusCrop.width * 100}%`,
                top: `${(activeBox.y - focusCrop.y) / focusCrop.height * 100}%`,
                width: `${activeBox.width / focusCrop.width * 100}%`,
                height: `${activeBox.height / focusCrop.height * 100}%`,
              }} />
            </div>
            <strong>{activeHighlight.text}</strong>
          </div>
        ) : (
          <button
            className="focus-lens-toggle"
            onClick={() => setShowFocus(true)}
            style={{ left: focusOnLeft ? "12px" : undefined, right: focusOnLeft ? undefined : "12px" }}
          >
            ⊕ 注目箇所を拡大
          </button>
        )
      )}
      {highlights.length === 0 && <div className="scan-hint"><span>✦</span> 教科書を映すと、重要箇所を探します</div>}
    </div>
  );
}

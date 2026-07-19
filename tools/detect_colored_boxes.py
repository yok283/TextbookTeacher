"""Return normalized cyan/blue printed rectangles found in a textbook image."""

from __future__ import annotations

import json
import sys

try:
    import cv2
except ImportError:
    print("[]")
    raise SystemExit(0)


def main() -> None:
    if len(sys.argv) != 2:
        print("[]")
        return

    image = cv2.imread(sys.argv[1])
    if image is None:
        print("[]")
        return

    height, width = image.shape[:2]
    hsv = cv2.cvtColor(image, cv2.COLOR_BGR2HSV)
    mask = cv2.inRange(hsv, (78, 65, 90), (115, 255, 255))
    contours, _ = cv2.findContours(mask, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    candidates: list[dict[str, float]] = []

    for contour in contours:
        x, y, box_width, box_height = cv2.boundingRect(contour)
        normalized_width = box_width / width
        normalized_height = box_height / height
        if not (0.018 <= normalized_width <= 0.12 and 0.018 <= normalized_height <= 0.065):
            continue

        perimeter = cv2.arcLength(contour, True)
        polygon = cv2.approxPolyDP(contour, 0.035 * perimeter, True)
        if not 4 <= len(polygon) <= 7:
            continue
        if cv2.contourArea(contour) / max(1, box_width * box_height) < 0.42:
            continue

        candidate = {
            "x": round(x / width, 5),
            "y": round(y / height, 5),
            "width": round(normalized_width, 5),
            "height": round(normalized_height, 5),
        }
        center_x = candidate["x"] + candidate["width"] / 2
        center_y = candidate["y"] + candidate["height"] / 2
        if any(
            abs((box["x"] + box["width"] / 2) - center_x) < 0.006
            and abs((box["y"] + box["height"] / 2) - center_y) < 0.006
            for box in candidates
        ):
            continue
        candidates.append(candidate)

    candidates.sort(key=lambda box: (box["y"], box["x"]))
    print(json.dumps(candidates[:24], ensure_ascii=False))


if __name__ == "__main__":
    main()

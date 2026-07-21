#!/usr/bin/env python3
"""Render the 2:58 Textbook Teacher Builders Week product film."""

from __future__ import annotations

import math
import os
import subprocess
import sys
import textwrap
import wave
from functools import lru_cache
from pathlib import Path

import numpy as np

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / "assets"
AUDIO = ROOT / "audio"
FPS = 24
W, H = 1280, 720
OUT_W, OUT_H = 1920, 1080
DURATION = 178
OUT = ROOT / "textbook-teacher-builders-week.mp4"
VOICE = "Samantha"
VOICE_RATE = "190"

FONT_REG = "/System/Library/Fonts/Supplemental/Arial.ttf"
FONT_BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
FONT_ROUNDED = "/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf"
FONT_JP = "/System/Library/Fonts/Supplemental/Arial Unicode.ttf"


SEGMENTS = [
    (0, 12, "Studying alone can feel like this. The answer is somewhere on the page, but knowing where to look—and what it means—is the hard part.", "一人での勉強は、こんなふうに行き詰まることがあります。答えはページのどこかにあっても、どこを見て、どう理解すればいいかが難しい。"),
    (12, 24, "A textbook can contain everything a learner needs, and still stay silent at the exact moment they need a teacher.", "教科書に必要なことが全部書かれていても、先生が必要なその瞬間、教科書は何も語ってくれません。"),
    (24, 36, "This is the real Textbook Teacher app. Its launch screen makes the learning loop clear: find the source, understand the idea, and check mastery.", "これは実際のTextbook Teacherです。見つける、わかる、確かめる、という学習ループを起動画面から明確に示します。"),
    (36, 48, "Upload a real page from the app. Here, a Python Decisions textbook appears immediately while the teacher enters an active analysis state.", "実アプリから教材をアップロード。Python条件分岐の教材がすぐに表示され、先生が解析状態へ移ります。"),
    (48, 61, "Now watch the built-in judge demo run inside the product. The photographed page remains the center of the teaching experience.", "続いて、製品内で審査用デモを実行します。撮影したページそのものが学習体験の中心にあり続けます。"),
    (61, 75, "Instead of dropping the learner into another chat window, Textbook Teacher highlights the exact conditional and teaches directly on the source.", "別のチャット画面へ移すのではなく、条件文を正確にハイライトし、元の教材上で直接教えます。"),
    (75, 88, "The teacher points to the first if condition, then the next elif branch. A guide line keeps every explanation tied to visible evidence.", "先生が最初のif条件、次にelif分岐を指します。ガイド線によって、すべての説明を見える根拠へ結びつけます。"),
    (88, 101, "The running app advances through each teaching point automatically, while the page, highlight, teacher, and explanation stay synchronized.", "実際に動くアプリが各ポイントを自動進行し、ページ、ハイライト、先生、解説を同期させます。"),
    (101, 114, "This is the product itself in motion: no simulated chat, and no detached summary—just the learner, the page, and focused guidance.", "これは実際に動作する製品です。模擬チャットや切り離された要約ではなく、学習者とページ、的確な指導があります。"),
    (114, 127, "Then an automatically generated quiz checks understanding immediately. Choose an answer, see the evidence, and correct a misconception while it is still fresh.", "続いて自動生成クイズで、理解をすぐ確認。回答し、根拠を見て、誤解が新しいうちに修正できます。"),
    (127, 141, "The one part we placed by hand was the visual ground truth: the exact positions for guide lines and boxes around source text. That gave us a standard to judge against.", "人が手作業で担ったのは、視覚的な正解データです。ガイド線と、元テキストを囲む枠の正確な位置を決め、評価基準にしました。"),
    (141, 155, "Everything else came through Codex and GPT-5.6 Sol: strategy, React UI, phone pairing, structured analysis, teacher animation, quiz logic, artwork, and this video pipeline.", "それ以外はすべてCodexとGPT-5.6 Solで制作。製品戦略、React UI、スマホ連携、構造化解析、先生のアニメーション、クイズ、画像、動画生成まで含みます。"),
    (155, 166, "Codex did more than write code. It ran the real app, inspected browser screenshots, and fixed wrong routes, oversized boxes, crossing guide lines, and inaccurate zoom crops.", "Codexはコードを書くだけでなく、実アプリを動かして画面を検証し、誤った遷移、大きすぎる枠、交差するガイド線、不正確な拡大表示を修正しました。"),
    (166, 178, "GPT-5.6 Sol turns each page into a grounded lesson. Students with ChatGPT and Codex can use their existing subscription—no separate API key or new usage bill. A teacher for every textbook.", "GPT-5.6 Solが各ページを授業へ変換。ChatGPTとCodexを使える学生なら、今のサブスクリプションだけで開始でき、別APIキーも追加従量課金も不要です。すべての教科書に先生を。"),
]


def font(size: int, bold: bool = False, jp: bool = False, rounded: bool = False):
    path = FONT_JP if jp else FONT_ROUNDED if rounded else FONT_BOLD if bold else FONT_REG
    return ImageFont.truetype(path, size)


def clamp(v, lo=0.0, hi=1.0):
    return max(lo, min(hi, v))


def ease(v):
    v = clamp(v)
    return v * v * (3 - 2 * v)


def phase(t, start, end):
    return ease((t - start) / (end - start))


def rgba(color, alpha=255):
    return tuple(color) + (alpha,)


def rounded(draw, box, radius, fill, outline=None, width=1):
    draw.rounded_rectangle(tuple(map(int, box)), radius=radius, fill=fill, outline=outline, width=width)


def paste_cover(dst, src, box, zoom=1.0, cx=0.5, cy=0.5, alpha=255):
    x0, y0, x1, y1 = map(int, box)
    bw, bh = x1 - x0, y1 - y0
    scale = max(bw / src.width, bh / src.height) * zoom
    rw, rh = int(src.width * scale), int(src.height * scale)
    im = src.resize((rw, rh), Image.Resampling.LANCZOS)
    left = int(clamp(cx) * max(0, rw - bw))
    top = int(clamp(cy) * max(0, rh - bh))
    im = im.crop((left, top, left + bw, top + bh))
    if alpha < 255:
        im.putalpha(alpha)
    dst.alpha_composite(im, (x0, y0))


def paste_contain(dst, src, box, alpha=255):
    x0, y0, x1, y1 = map(int, box)
    scale = min((x1 - x0) / src.width, (y1 - y0) / src.height)
    im = src.resize((int(src.width * scale), int(src.height * scale)), Image.Resampling.LANCZOS)
    if alpha < 255:
        im.putalpha(alpha)
    dst.alpha_composite(im, (x0 + (x1 - x0 - im.width) // 2, y0 + (y1 - y0 - im.height) // 2))


def wrap(draw, text, fnt, max_width):
    words = text.split()
    lines, line = [], ""
    for word in words:
        test = word if not line else f"{line} {word}"
        if draw.textlength(test, font=fnt) <= max_width:
            line = test
        else:
            if line:
                lines.append(line)
            line = word
    if line:
        lines.append(line)
    return lines


def center_text(draw, text, y, fnt, fill, width=W):
    bb = draw.textbbox((0, 0), text, font=fnt)
    draw.text(((width - (bb[2] - bb[0])) / 2, y), text, font=fnt, fill=fill)


def brand_mark(draw, x, y, size):
    rounded(draw, (x, y, x + size, y + size), size * .28, (43, 109, 96, 255))
    draw.ellipse((x + size * .1, y + size * .05, x + size * .9, y + size * .85), fill=(82, 155, 139, 150))
    draw.text((x + size * .29, y + size * .18), "T", font=font(int(size * .55), bold=True), fill="white")


def chrome(draw):
    draw.text((38, 24), "TEXTBOOK TEACHER", font=font(13, bold=True), fill=(85, 91, 104))
    draw.ellipse((1074, 28, 1080, 34), fill=(255, 104, 83))
    draw.text((1090, 23), "OPENAI BUILDERS WEEK", font=font(11, bold=True), fill=(100, 105, 118))


def subtitle(frame, t):
    draw = ImageDraw.Draw(frame, "RGBA")
    seg = next((s for s in SEGMENTS if s[0] <= t < s[1]), SEGMENTS[-1])
    en, ja = seg[2], seg[3]
    rounded(draw, (55, 582, 1225, 706), 18, (5, 9, 18, 224), (255, 255, 255, 28), 1)
    ef, jf = font(24, bold=True), font(19, jp=True)
    en_lines = wrap(draw, en, ef, 1090)
    if len(en_lines) > 2:
        ef = font(21, bold=True)
        en_lines = wrap(draw, en, ef, 1090)
    en_y = 596 if len(en_lines) == 1 else 588
    for i, line in enumerate(en_lines[:2]):
        bb = draw.textbbox((0, 0), line, font=ef)
        draw.text(((W - (bb[2] - bb[0])) / 2, en_y + i * 28), line, font=ef, fill=(255, 255, 255, 255))
    ja_y = en_y + len(en_lines[:2]) * 28 + 5
    bb = draw.textbbox((0, 0), ja, font=jf)
    if bb[2] - bb[0] <= 1100:
        draw.text(((W - (bb[2] - bb[0])) / 2, ja_y), ja, font=jf, fill=(208, 218, 233, 255))
    else:
        # Japanese can be split safely at a central punctuation mark.
        cut = max(ja.rfind("。", 0, len(ja) // 2 + 8), ja.rfind("、", 0, len(ja) // 2 + 8)) + 1
        parts = [ja[:cut], ja[cut:]] if cut > 0 else [ja[:len(ja)//2], ja[len(ja)//2:]]
        for i, line in enumerate(parts):
            bb = draw.textbbox((0, 0), line, font=jf)
            draw.text(((W - (bb[2] - bb[0])) / 2, ja_y + i * 21), line, font=jf, fill=(208, 218, 233, 255))


STUDENT = Image.open(ASSETS / "student-stuck.png").convert("RGBA")
SOLAR = Image.open(ASSETS / "solar-images.png").convert("RGBA")
TEACHER = Image.open(ASSETS / "hikari-pointing.png").convert("RGBA")
THINKING = Image.open(ASSETS / "hikari-thinking.png").convert("RGBA")
PRODUCT = Image.open(ASSETS / "product-ui.png").convert("RGBA")
LANDING_CURRENT = Image.open(ASSETS / "landing-current.png").convert("RGBA")
PYTHON_PAGE = Image.open(ASSETS / "python-decisions-imagegen2.png").convert("RGBA")
ACTUAL_CAPTURE = sorted((ROOT / "actual-capture").glob("frame-*.png"))
ACTUAL_FEEDBACK = sorted((ROOT / "actual-feedback").glob("frame-*.png"))
ACTUAL_UPLOAD = sorted((ROOT / "actual-upload-python").glob("frame-*.png"))


@lru_cache(maxsize=32)
def actual_image(path_string):
    return Image.open(path_string).convert("RGBA")


def actual_pick(paths, progress):
    if not paths:
        raise RuntimeError("Actual app capture frames are missing")
    index = int(clamp(progress) * (len(paths) - 1))
    return actual_image(str(paths[index]))


def scene_actual_app(t):
    if t < 36:
        source = Image.new("RGBA", (W, H), (7, 18, 33, 255))
        paste_cover(source, LANDING_CURRENT, (0, 0, W, H), zoom=1.0 + .015 * ((t - 24) / 12), cx=.5, cy=.42)
    elif t < 48:
        source = actual_pick(ACTUAL_UPLOAD, (t - 36) / 12)
    elif t < 114:
        source = actual_pick(ACTUAL_CAPTURE[12:], (t - 48) / 66)
    else:
        source = actual_pick(ACTUAL_FEEDBACK, (t - 114) / 13)
    frame = Image.new("RGBA", (W, H), (6, 14, 27, 255))
    draw = ImageDraw.Draw(frame, "RGBA")
    rounded(draw, (52, 18, 1228, 562), 24, (16, 28, 46, 255), (255, 255, 255, 35), 2)
    paste_contain(frame, source, (70, 42, 1210, 548))
    rounded(draw, (465, 24, 815, 57), 11, (7, 18, 32, 235), (255, 255, 255, 38))
    draw.ellipse((486, 37, 494, 45), fill=(77, 213, 174))
    draw.text((508, 33), "ACTUAL PRODUCT  •  LIVE CAPTURE", font=font(11, bold=True), fill="white")
    return frame


def scene_problem(t):
    frame = Image.new("RGBA", (W, H), (4, 10, 22, 255))
    z = 1.0 + .045 * (t / 24)
    paste_cover(frame, STUDENT, (0, 0, W, 582), zoom=z, cx=.47 + .04 * t / 24, cy=.49)
    overlay = Image.new("RGBA", (W, 582), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    for x in range(W):
        a = int(10 + 140 * (x / W) ** 1.3)
        od.line((x, 0, x, 582), fill=(4, 9, 20, a))
    frame.alpha_composite(overlay, (0, 0))
    draw = ImageDraw.Draw(frame, "RGBA")
    chrome(draw)
    if t > 3:
        p = phase(t, 3, 5)
        x = int(760 + 20 * (1 - p))
        draw.text((x, 178), "The answer is", font=font(28), fill=(215, 224, 238, int(255 * p)))
        draw.text((x, 216), "on the page.", font=font(51, bold=True), fill=(255, 255, 255, int(255 * p)))
    if t > 12:
        p = phase(t, 12, 14)
        rounded(draw, (755, 304, 1172, 421), 20, (6, 12, 25, int(205 * p)), (255, 255, 255, int(35 * p)))
        draw.text((789, 326), "But a page can’t notice", font=font(22), fill=(205, 215, 230, int(255 * p)))
        draw.text((789, 360), "when you’re stuck.", font=font(35, bold=True), fill=(255, 255, 255, int(255 * p)))
    return frame


def scene_brand(t):
    local = t - 24
    frame = Image.new("RGBA", (W, H), (247, 246, 242, 255))
    draw = ImageDraw.Draw(frame, "RGBA")
    for i in range(6):
        r = 120 + i * 85 + int(12 * math.sin(local * .7 + i))
        draw.ellipse((640-r, 287-r, 640+r, 287+r), outline=(48, 116, 101, max(8, 35-i*4)), width=2)
    p = phase(local, 0, 1.5)
    brand_mark(draw, 492, 110 + int(18*(1-p)), 70)
    draw.text((580, 116 + int(18*(1-p))), "Textbook Teacher", font=font(43, bold=True), fill=(17, 29, 49, int(255*p)))
    center_text(draw, "Turn the page into a lesson.", 225, font(50, bold=True), (13, 28, 48))
    center_text(draw, "Find where to look. Understand why. Prove it stuck.", 292, font(24), (91, 99, 111))
    # Three-stage product loop
    labels = [("01", "FIND", "Grounded on the page"), ("02", "UNDERSTAND", "Teacher-led explanation"), ("03", "VERIFY", "Recall + instant feedback")]
    for i, (num, title, body) in enumerate(labels):
        x = 145 + i * 350
        rounded(draw, (x, 370, x+290, 510), 24, (255,255,255,235), (28,48,67,24), 2)
        draw.text((x+24, 393), num, font=font(15, bold=True), fill=(240, 96, 73))
        draw.text((x+24, 423), title, font=font(24, bold=True), fill=(20, 35, 58))
        draw.text((x+24, 463), body, font=font(16), fill=(95, 103, 115))
        if i < 2:
            draw.line((x+300, 440, x+337, 440), fill=(53, 121, 108), width=3)
            draw.polygon([(x+337,440),(x+328,434),(x+328,446)], fill=(53,121,108))
    chrome(draw)
    return frame


def page_card(frame, box, source=SOLAR):
    draw = ImageDraw.Draw(frame, "RGBA")
    x0,y0,x1,y1 = box
    rounded(draw, (x0+8,y0+12,x1+8,y1+12), 22, (15,23,38,35))
    rounded(draw, box, 22, (255,255,255,255), (23,35,52,35), 2)
    mask = Image.new("L", (int(x1-x0-24), int(y1-y0-24)), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0,0,mask.width,mask.height), 14, fill=255)
    temp = Image.new("RGBA", mask.size, "white")
    paste_cover(temp, source, (0,0,mask.width,mask.height), zoom=1.0, cx=.5, cy=.19)
    frame.paste(temp, (int(x0+12), int(y0+12)), mask)


def scene_upload(t):
    local=t-36
    frame=Image.new("RGBA",(W,H),(245,247,250,255)); d=ImageDraw.Draw(frame,"RGBA")
    chrome(d)
    d.text((82,93),"Upload a textbook page",font=font(42,bold=True),fill=(17,31,53))
    d.text((84,148),"One photo. A grounded lesson in seconds.",font=font(21),fill=(99,107,120))
    p=phase(local,0,2)
    page_card(frame,(115-int(45*(1-p)),205,470-int(45*(1-p)),551))
    rounded(d,(538,207,1165,551),26,(255,255,255,255),(25,46,68,28),2)
    d.text((585,251),"Solar Images",font=font(29,bold=True),fill=(18,31,51))
    d.text((585,291),"NASA eClips lesson excerpt",font=font(17),fill=(107,114,127))
    if local < 4:
        rounded(d,(585,363,1118,428),18,(30,48,78,255))
        center="Upload page"
        bb=d.textbbox((0,0),center,font=font(20,bold=True)); d.text((852-(bb[2]-bb[0])/2,384),center,font=font(20,bold=True),fill="white")
        c=phase(local,2.5,3.2); d.ellipse((850-26*c,395-26*c,850+26*c,395+26*c),outline=(255,112,83,int(220*(1-c))),width=3)
    else:
        labels=[("Reading layout",4.0,6.2),("Grounding source",6.0,8.5),("Building lesson",8.3,11.5)]
        d.text((585,343),"ANALYZING",font=font(13,bold=True),fill=(234,91,70))
        for i,(label,a,b) in enumerate(labels):
            y=382+i*48; prog=phase(local,a,b)
            d.ellipse((588,y,612,y+24),fill=(46,122,107) if prog>.95 else (227,232,239))
            if prog>.95:d.text((593,y+1),"✓",font=font(15,bold=True),fill="white")
            d.text((626,y+1),label,font=font(18,bold=True),fill=(30,43,62))
            rounded(d,(850,y+8,1108,y+15),4,(226,231,237))
            rounded(d,(850,y+8,850+258*prog,y+15),4,(238,102,78))
        scan_y=215+int((local%2)/2*320); d.line((128,scan_y,457,scan_y),fill=(75,213,190,190),width=3)
    return frame


def scene_codex(t):
    local=max(0,t-166)
    frame=Image.new("RGBA",(W,H),(8,14,27,255)); d=ImageDraw.Draw(frame,"RGBA")
    chrome(d)
    d.text((72,86),"Grounded by design.",font=font(46,bold=True),fill="white")
    d.text((74,145),"The model reasons inside a constrained learning pipeline.",font=font(21),fill=(165,181,204))
    nodes=[(90,"PAGE IMAGE","Visible source"),(390,"CODEX","Read-only • ephemeral"),(690,"GPT-5.6 SOL","Multimodal reasoning"),(990,"LESSON JSON","Schema + Zod")]
    for i,(x,title,sub) in enumerate(nodes):
        p=phase(local,i*1.05,2+i*1.05)
        y=275+int(16*(1-p))
        rounded(d,(x,y,x+220,y+132),24,(19,31,51,int(255*p)),(88,226,199,int(90*p)),2)
        d.text((x+20,y+27),title,font=font(18,bold=True),fill=(255,255,255,int(255*p)))
        d.text((x+20,y+67),sub,font=font(14),fill=(165,181,202,int(255*p)))
        if i<3:
            xp=x+228; d.line((xp,y+66,x+286,y+66),fill=(240,105,81,int(220*p)),width=3)
            d.polygon([(x+286,y+66),(x+276,y+59),(x+276,y+73)],fill=(240,105,81,int(220*p)))
    rounded(d,(250,460,1030,520),18,(56,205,174,22),(83,218,191,70))
    d.text((309,480),"EXISTING CHATGPT + CODEX ACCESS  •  NO SEPARATE API KEY",font=font(17,bold=True),fill=(191,244,232))
    return frame


def scene_human_ground_truth(t):
    local=t-127
    frame=Image.new("RGBA",(W,H),(7,15,28,255)); d=ImageDraw.Draw(frame,"RGBA")
    chrome(d)
    d.text((66,72),"A precise human boundary.",font=font(43,bold=True),fill="white")
    d.text((68,130),"We supplied the visual ground truth—not the product implementation.",font=font(20),fill=(164,181,204))
    rounded(d,(66,186,650,554),24,(245,244,239,255),(255,255,255,25),2)
    paste_contain(frame,PYTHON_PAGE,(88,205,628,535))
    p=phase(local,1,4)
    # Reference box and guide line are the intentionally human-set ground truth.
    x0,y0,x1,y1=174,316,497,359
    rounded(d,(x0,y0,x0+(x1-x0)*p,y1),8,(255,216,76,65),(244,101,77,235),3)
    d.line((x1,338,708,293),fill=(244,101,77,int(230*p)),width=3)
    d.ellipse((x1-5,333,x1+5,343),fill=(244,101,77,int(255*p)))
    rounded(d,(697,190,1195,554),24,(17,30,50,255),(88,226,199,55),2)
    d.text((733,226),"HUMAN INPUT",font=font(13,bold=True),fill=(113,224,195))
    d.text((733,263),"Reference positions only",font=font(25,bold=True),fill="white")
    rows=[("01","Guide-line endpoint"),("02","Source-text box"),("03","Instructional correctness")]
    for i,(num,label) in enumerate(rows):
        y=323+i*59
        rounded(d,(733,y,771,y+38),11,(45,119,103,255))
        d.text((743,y+10),num,font=font(11,bold=True),fill="white")
        d.text((792,y+8),label,font=font(17,bold=True),fill=(211,222,236))
    d.text((733,503),"Everything else → Codex + GPT-5.6 Sol",font=font(16,bold=True),fill=(255,126,95))
    return frame


def scene_build_story(t):
    local=t-141
    frame=Image.new("RGBA",(W,H),(247,247,243,255)); d=ImageDraw.Draw(frame,"RGBA")
    chrome(d)
    d.text((67,69),"Built end-to-end with Codex + GPT-5.6 Sol",font=font(39,bold=True),fill=(16,30,50))
    d.text((69,123),"One continuous product loop—from decisions to a verified submission.",font=font(20),fill=(91,101,115))
    steps=[("01","DECIDE"),("02","IMPLEMENT"),("03","RUN"),("04","SEE"),("05","FIX")]
    for i,(num,label) in enumerate(steps):
        x=70+i*236; p=phase(local,i*.45,1.6+i*.45)
        rounded(d,(x,190,x+196,292),20,(255,255,255,int(255*p)),(35,55,75,int(30*p)),2)
        d.text((x+18,210),num,font=font(12,bold=True),fill=(239,101,78,int(255*p)))
        d.text((x+18,245),label,font=font(17,bold=True),fill=(20,36,58,int(255*p)))
        if i<4:
            d.line((x+201,241,x+226,241),fill=(44,123,106,int(220*p)),width=3)
            d.polygon([(x+226,241),(x+218,235),(x+218,247)],fill=(44,123,106,int(220*p)))
    chips=["PRODUCT STRATEGY","REACT UI","PHONE PAIRING","WEBSOCKETS","JSON SCHEMA","ZOD VALIDATION","TEACHER MOTION","QUIZ LOGIC","IMAGE GEN","VIDEO PIPELINE"]
    for i,label in enumerate(chips):
        row=i//5; col=i%5; x=70+col*236; y=348+row*72; p=phase(local,2.2+i*.18,3.6+i*.18)
        rounded(d,(x,y,x+196,y+48),14,(18,39,61,int(255*p)))
        bb=d.textbbox((0,0),label,font=font(12,bold=True)); d.text((x+98-(bb[2]-bb[0])/2,y+17),label,font=font(12,bold=True),fill=(223,235,245,int(255*p)))
    return frame


def scene_browser_qa(t):
    local=t-155
    frame=Image.new("RGBA",(W,H),(8,16,29,255)); d=ImageDraw.Draw(frame,"RGBA")
    chrome(d)
    d.text((67,69),"Codex could see the product—not just the code.",font=font(40,bold=True),fill="white")
    d.text((69,124),"Real browser screenshots closed the loop between implementation and experience.",font=font(20),fill=(163,181,204))
    issues=[("WRONG ROUTE","Correct lesson entry"),("OVERSIZED BOX","Tight source grounding"),("CROSSING LINE","Readable teacher gesture"),("INACCURATE CROP","Verified focus lens")]
    for i,(before,after) in enumerate(issues):
        y=190+i*84; p=phase(local,i*.55,1.8+i*.55)
        rounded(d,(73,y,500,y+60),16,(42,25,33,int(245*p)),(244,104,85,int(80*p)),2)
        d.text((96,y+20),before,font=font(15,bold=True),fill=(255,158,139,int(255*p)))
        d.line((520,y+30,604,y+30),fill=(112,136,158,int(220*p)),width=3)
        d.polygon([(604,y+30),(594,y+23),(594,y+37)],fill=(112,136,158,int(220*p)))
        rounded(d,(625,y,1197,y+60),16,(21,58,52,int(245*p)),(83,218,191,int(80*p)),2)
        d.text((650,y+19),after,font=font(17,bold=True),fill=(178,242,225,int(255*p)))
        d.text((1107,y+17),"FIXED",font=font(12,bold=True),fill=(102,225,195,int(255*p)))
    rounded(d,(371,535,909,565),12,(255,255,255,18))
    d.text((432,543),"RUN  →  SCREENSHOT  →  INSPECT  →  REPAIR",font=font(13,bold=True),fill=(191,208,225))
    return frame


def draw_teaching_ui(frame,t):
    d=ImageDraw.Draw(frame,"RGBA")
    # Header
    rounded(d,(24,22,1256,74),18,(255,255,255,245),(17,36,57,18))
    brand_mark(d,42,31,34); d.text((88,34),"Textbook Teacher",font=font(20,bold=True),fill=(18,31,50))
    d.text((956,39),"LIVE LESSON",font=font(12,bold=True),fill=(47,133,113))
    rounded(d,(1070,31,1235,64),12,(20,38,66)); d.text((1101,39),"Solar Images",font=font(14,bold=True),fill="white")
    # Main source card
    rounded(d,(26,90,780,560),24,(255,255,255,255),(15,35,55,25),2)
    temp=Image.new("RGBA",(716,438),"white")
    paste_cover(temp,SOLAR,(0,0,716,438),zoom=1.22,cx=.5,cy=.24)
    frame.alpha_composite(temp,(45,106))
    # Highlight positions switch, with a draw-on animation.
    pos=[(125,224,650,278),(120,330,650,392),(120,424,650,476)]
    idx=min(2,int(max(0,t-61)//13)); p=phase((t-61)%13,1,3)
    x0,y0,x1,y1=pos[idx]
    rounded(d,(x0,y0,x0+(x1-x0)*p,y1),10,(255,220,92,82),(241,103,77,220),3)
    # Teacher and guide line
    paste_contain(frame,TEACHER,(846,82,1230,566))
    pulse=.5+.5*math.sin(t*3.3)
    d.line((982,246,(x0+x1)//2,y0+(y1-y0)//2),fill=(242,94,70,210),width=3)
    d.ellipse(((x0+x1)//2-6-pulse*3,y0+(y1-y0)//2-6-pulse*3,(x0+x1)//2+6+pulse*3,y0+(y1-y0)//2+6+pulse*3),fill=(242,94,70,130))
    # Explanation card
    rounded(d,(785,354,1039,553),22,(10,25,45,239),(255,255,255,30))
    tabs=["IMPORTANT","TEST","RELATED"]
    active=min(2,int(max(0,t-88)//4)) if t>=88 else 0
    for i,label in enumerate(tabs):
        xx=803+i*74; d.text((xx,371),label,font=font(9,bold=True),fill=(255,128,96) if i==active else (140,157,180))
    copy=[("Different wavelengths",["reveal different regions", "of the Sun at different", "temperatures."]),
          ("Likely test angle",["Match photosphere,", "chromosphere, and corona", "to their wavelengths."]),
          ("Common mistake",["Visible light does not", "show every layer with", "equal clarity."])][active]
    d.text((803,408),copy[0],font=font(17,bold=True),fill="white")
    for i,line in enumerate(copy[1]): d.text((803,440+i*26),line,font=font(15),fill=(199,212,229))


def scene_teaching(t):
    frame=Image.new("RGBA",(W,H),(239,238,233,255)); draw_teaching_ui(frame,t)
    return frame


def scene_recall(t):
    local=t-101
    frame=Image.new("RGBA",(W,H),(9,23,39,255)); d=ImageDraw.Draw(frame,"RGBA")
    chrome(d)
    d.text((74,78),"30-second recall",font=font(16,bold=True),fill=(115,218,190))
    d.text((74,116),"Can you explain it",font=font(48,bold=True),fill="white")
    d.text((74,171),"without looking back?",font=font(48,bold=True),fill="white")
    rounded(d,(735,77,1190,529),28,(248,248,245,255))
    d.text((779,117),"ACTIVE RECALL",font=font(13,bold=True),fill=(237,99,75))
    d.text((779,160),"Why do different",font=font(27,bold=True),fill=(19,34,55))
    d.text((779,196),"wavelengths reveal",font=font(27,bold=True),fill=(19,34,55))
    d.text((779,232),"different solar layers?",font=font(27,bold=True),fill=(19,34,55))
    rounded(d,(779,300,1146,379),16,(232,236,241)); d.text((803,326),"Say it in your own words…",font=font(17),fill=(96,104,118))
    p=phase(local,5,9)
    rounded(d,(779,414,1146,472),16,(39,113,98) if p>.85 else (26,43,70))
    d.text((895,431),"Reveal answer",font=font(18,bold=True),fill="white")
    # animated memory dots
    for i in range(5):
        x=167+i*88; y=390+int(20*math.sin(local*1.6+i)); a=int(80+150*phase(local,i*.7,3+i*.7))
        d.ellipse((x-19,y-19,x+19,y+19),fill=(76,199,170,a))
        if i<4:d.line((x+20,y,x+68,390+int(20*math.sin(local*1.6+i+1))),fill=(76,199,170,90),width=3)
    return frame


def scene_quiz(t):
    local=t-114
    frame=Image.new("RGBA",(W,H),(246,245,241,255)); d=ImageDraw.Draw(frame,"RGBA")
    chrome(d)
    d.text((84,88),"Knowledge check",font=font(17,bold=True),fill=(235,96,72))
    d.text((84,128),"Why can the Moon completely cover the Sun",font=font(32,bold=True),fill=(19,32,52))
    d.text((84,168),"even though the Sun is much larger?",font=font(32,bold=True),fill=(19,32,52))
    options=["The Moon produces its own shadow","They appear almost the same size from Earth","The Sun becomes smaller during an eclipse"]
    for i,opt in enumerate(options):
        y=245+i*76; selected=local>4 and i==1; correct=local>7 and i==1
        fill=(223,248,239) if correct else (236,240,245) if selected else (255,255,255)
        outline=(43,153,124,180) if correct else (31,49,70,30)
        rounded(d,(105,y,1010,y+58),17,fill,outline,2)
        d.ellipse((129,y+17,153,y+41),outline=(39,58,78),width=2)
        if selected:d.ellipse((135,y+23,147,y+35),fill=(31,78,113))
        d.text((174,y+17),opt,font=font(18,bold=selected),fill=(27,42,62))
        if correct:d.text((944,y+14),"✓",font=font(24,bold=True),fill=(36,146,117))
    if local>7:
        p=phase(local,7,8.5)
        rounded(d,(1030,244,1201,438),22,(14,37,55,int(245*p)))
        d.text((1054,269),"CORRECT",font=font(14,bold=True),fill=(91,228,191,int(255*p)))
        d.text((1054,307),"The Sun is",font=font(16),fill=(209,222,235,int(255*p)))
        d.text((1054,333),"~400× wider",font=font(18,bold=True),fill=(255,255,255,int(255*p)))
        d.text((1054,361),"and ~400×",font=font(16),fill=(209,222,235,int(255*p)))
        d.text((1054,386),"farther away.",font=font(18,bold=True),fill=(255,255,255,int(255*p)))
    return frame


def scene_montage(t):
    local=t-127
    frame=Image.new("RGBA",(W,H),(8,15,28,255)); d=ImageDraw.Draw(frame,"RGBA")
    chrome(d); center_text(d,"Any page becomes interactive.",72,font(42,bold=True),"white")
    cards=[("SCIENCE","Cell respiration","Highlight • explain",(75,196,255)),("LANGUAGE","Theme & evidence","Point • connect",(255,115,86)),("MATHEMATICS","Quadratic functions","Practice • verify",(75,205,169))]
    for i,(kind,title,body,color) in enumerate(cards):
        x=83+i*392; p=phase(local,i*.8,2.5+i*.8); y=164+int(40*(1-p))
        rounded(d,(x,y,x+330,y+320),26,(246,247,245,int(255*p)),rgba(color,int(90*p)),2)
        d.text((x+25,y+25),kind,font=font(13,bold=True),fill=rgba(color,int(255*p)))
        d.text((x+25,y+60),title,font=font(23,bold=True),fill=(18,31,50,int(255*p)))
        # abstract source lines
        for k in range(5):
            yy=y+116+k*25; length=250-(k%3)*35
            rounded(d,(x+25,yy,x+25+length,yy+10),5,(50,63,78,int((20+k*4)*p)))
        scan=(local*85+i*60)%240
        rounded(d,(x+20,y+106+scan,x+310,y+126+scan),8,rgba(color,int(70*p)))
        d.text((x+25,y+272),body,font=font(17,bold=True),fill=(64,76,92,int(255*p)))
    return frame


def scene_access(t):
    local=t-140
    frame=Image.new("RGBA",(W,H),(248,247,243,255)); d=ImageDraw.Draw(frame,"RGBA")
    chrome(d)
    d.text((76,92),"Start with what you already have.",font=font(43,bold=True),fill=(16,30,50))
    d.text((78,151),"Designed for students with ChatGPT access to Codex.",font=font(22),fill=(92,101,115))
    nodes=[(95,"ChatGPT plan","Existing access","CHAT"),(445,"Codex login","No API key","CODEX"),(795,"Textbook Teacher","Begin learning","T")]
    for i,(x,title,sub,icon) in enumerate(nodes):
        p=phase(local,i*.7,2+i*.7)
        rounded(d,(x,246,x+290,438),26,(255,255,255,int(255*p)),(22,43,65,int(30*p)),2)
        rounded(d,(x+24,271,x+82,329),18,(24,45,72,255) if i<2 else (48,122,106,255))
        d.text((x+34,288),icon,font=font(13,bold=True),fill="white")
        d.text((x+24,347),title,font=font(22,bold=True),fill=(18,32,52,int(255*p)))
        d.text((x+24,383),sub,font=font(17),fill=(99,108,121,int(255*p)))
        if i<2:
            d.line((x+302,342,x+335,342),fill=(238,101,77,int(220*p)),width=3)
            d.polygon([(x+335,342),(x+325,335),(x+325,349)],fill=(238,101,77,int(220*p)))
    if local>12:
        p=phase(local,12,14)
        rounded(d,(329,474,951,535),18,(24,48,72,int(255*p)))
        d.text((397,493),"NO SEPARATE API KEY  •  NO NEW USAGE BILL",font=font(18,bold=True),fill=(255,255,255,int(255*p)))
    return frame


def scene_end(t):
    local=t-173
    frame=Image.new("RGBA",(W,H),(5,12,24,255)); d=ImageDraw.Draw(frame,"RGBA")
    # warm orbit glow
    glow=Image.new("RGBA",(W,H),(0,0,0,0)); gd=ImageDraw.Draw(glow,"RGBA")
    for i in range(12,0,-1):
        gd.ellipse((640-i*45,260-i*28,640+i*45,260+i*28),fill=(55,173,145,max(1,3*i)))
    glow=glow.filter(ImageFilter.GaussianBlur(35)); frame.alpha_composite(glow)
    p=phase(local,0,.9); brand_mark(d,568,91,68)
    d.text((652,106),"Textbook Teacher",font=font(31,bold=True),fill=(255,255,255,int(255*p)))
    center_text(d,"A teacher for every textbook.",236,font(49,bold=True),(255,255,255))
    center_text(d,"すべての教科書に先生を。",309,font(30,jp=True),(185,207,221))
    rounded(d,(447,390,833,450),18,(49,128,109,255))
    center_text(d,"FIND  •  UNDERSTAND  •  VERIFY",408,font(17,bold=True),"white")
    center_text(d,"Use your existing ChatGPT + Codex access.",492,font(17,bold=True),(179,199,214))
    center_text(d,"Built for OpenAI Builders Week",526,font(14),(125,145,166))
    return frame


def render_frame(t):
    if t < 24: frame=scene_problem(t)
    elif t < 127: frame=scene_actual_app(t)
    elif t < 141: frame=scene_human_ground_truth(t)
    elif t < 155: frame=scene_build_story(t)
    elif t < 166: frame=scene_browser_qa(t)
    elif t < 173: frame=scene_codex(t)
    else: frame=scene_end(t)
    subtitle(frame,t)
    return frame.convert("RGB")


def ts(sec):
    ms=int(round((sec-int(sec))*1000)); total=int(sec); return f"{total//3600:02}:{(total%3600)//60:02}:{total%60:02},{ms:03}"


def write_srt():
    for lang, idx, name in [("en",2,"textbook-teacher-builders-week.srt"),("ja",3,"textbook-teacher-builders-week-ja.srt")]:
        lines=[]
        for n,s in enumerate(SEGMENTS,1):
            lines += [str(n),f"{ts(s[0])} --> {ts(s[1])}",s[idx],""]
        (ROOT/name).write_text("\n".join(lines),encoding="utf-8")


def build_audio():
    AUDIO.mkdir(exist_ok=True)
    clips=[]
    for i,seg in enumerate(SEGMENTS):
        clip=AUDIO/f"voice-v5-{i:02}.aiff"; clips.append(clip)
        if not clip.exists() or clip.stat().st_size <= 4096:
            subprocess.run(["say","-v",VOICE,"-r",VOICE_RATE,"-o",str(clip),seg[2]],check=True)
    # A restrained, original ambient pad gives the launch film continuity.
    pad=AUDIO/"background.wav"
    if not pad.exists():
        rate=48000; x=np.arange(DURATION*rate,dtype=np.float64)/rate
        envelope=np.minimum(1,x/4)*np.minimum(1,(DURATION-x)/6)
        shimmer=.72+.28*np.sin(2*np.pi*.035*x)
        samples=(.25*np.sin(2*np.pi*110*x)+.15*np.sin(2*np.pi*164.81*x)+.10*np.sin(2*np.pi*220*x))*envelope*shimmer
        pcm=np.int16(np.clip(samples,-1,1)*32767)
        with wave.open(str(pad),"wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(pcm.tobytes())
    return clips,pad


def build_video(clips,pad):
    encoder=ROOT/"encode_bgra"
    muxer=ROOT/"mux_audio"
    swift_env=dict(os.environ)
    swift_env["CLANG_MODULE_CACHE_PATH"]="/tmp/textbook-teacher-clang-cache"
    swift_env["SWIFT_MODULECACHE_PATH"]="/tmp/textbook-teacher-swift-cache"
    subprocess.run(["swiftc","-O",str(ROOT/"encode_bgra.swift"),"-o",str(encoder)],check=True,env=swift_env)
    subprocess.run(["swiftc","-O",str(ROOT/"mux_audio.swift"),"-o",str(muxer)],check=True,env=swift_env)
    silent=ROOT/"silent-1080p-v5.mp4"
    cmd=[str(encoder),str(silent),str(OUT_W),str(OUT_H),str(FPS)]
    if not silent.exists() or silent.stat().st_size < 1_000_000:
        proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
        assert proc.stdin is not None
        try:
            for n in range(DURATION*FPS):
                final_frame=render_frame(n/FPS).resize((OUT_W,OUT_H),Image.Resampling.LANCZOS).convert("RGBA")
                proc.stdin.write(final_frame.tobytes("raw","BGRA"))
                if n%(FPS*10)==0:
                    print(f"render {n/FPS:5.0f}s / {DURATION}s",flush=True)
        except BrokenPipeError:
            pass
        finally:
            proc.stdin.close()
        code=proc.wait()
        if code: raise SystemExit(code)
    else:
        print(f"reusing {silent}",flush=True)
    subprocess.run([str(muxer),str(silent),str(pad),str(OUT),*[str(c) for c in clips]],check=True)


if __name__ == "__main__":
    write_srt()
    clips,pad=build_audio()
    build_video(clips,pad)
    print(f"wrote {OUT}")

# ใส่เสียงพากย์ลงคลิปทั้งตอน → EP{n}_voiced.mp4 (วิดีโอไม่ถูกเข้ารหัสใหม่ คุณภาพเท่าเดิม)
# รันด้วย Python ของ ComfyUI:
#   C:\AI\ComfyUI_windows_portable\python_embeded\python.exe scripts\series-mix.py series\fridge-ghost\series.json 1
# วางเสียงที่ต้นช็อต ถ้าประโยคก่อนหน้ายังพูดไม่จบ จะเลื่อนต่อท้ายให้ (ไม่พูดทับกัน)
import glob
import json
import os
import sys
import wave

import av
import numpy as np

series_path, ep = sys.argv[1], int(sys.argv[2])
series = json.load(open(series_path, encoding="utf8"))
slug = os.path.basename(os.path.dirname(os.path.abspath(series_path)))
voice_dir = os.path.join(os.path.dirname(os.path.abspath(series_path)), "out", "voice")
clip_dir = rf"C:\AI\ComfyUI_windows_portable\ComfyUI\output\series\{slug}"
src = os.path.join(clip_dir, f"EP{ep}_full.mp4")
dst = os.path.join(clip_dir, f"EP{ep}_voiced.mp4")

RATE = 24000
SHOT = series["format"]["shotSeconds"]
LEAD, GAP = 0.15, 0.12  # เว้นต้นช็อต / เว้นระหว่างประโยค (วินาที)

inp = av.open(src)
vin = inp.streams.video[0]
duration = float(vin.frames / vin.average_rate) if vin.frames else float(inp.duration / 1e6)
track = np.zeros(int((duration + 3) * RATE), dtype=np.float32)

cursor = 0.0
placed = []
for f in sorted(glob.glob(os.path.join(voice_dir, f"ep{ep}_s*_*.wav"))):
    parts = os.path.basename(f)[:-4].split("_")  # ep1_s07_1
    shot, line_no = int(parts[1][1:]), int(parts[2])
    with wave.open(f) as w:
        pcm = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
        assert w.getframerate() == RATE, f"{f}: sample rate {w.getframerate()}"
    start = max((shot - 1) * SHOT + LEAD, cursor + GAP)
    i = int(start * RATE)
    track[i : i + len(pcm)] += pcm[: len(track) - i]
    cursor = start + len(pcm) / RATE
    placed.append((shot, line_no, start, cursor))
track = np.clip(track[: int(max(duration, cursor) * RATE)], -1, 1)

out = av.open(dst, "w")
vout = out.add_stream_from_template(vin)
aout = out.add_stream("aac", rate=RATE, layout="mono")
for pkt in inp.demux(vin):
    if pkt.dts is None:
        continue
    pkt.stream = vout
    out.mux(pkt)
for k in range(0, len(track), 1024):
    fr = av.AudioFrame.from_ndarray(track[None, k : k + 1024], format="fltp", layout="mono")
    fr.sample_rate, fr.pts = RATE, k
    for p in aout.encode(fr):
        out.mux(p)
for p in aout.encode():
    out.mux(p)
out.close()

# ประโยคที่ 2 ในช็อตเดียวกันเริ่มกลางช็อตเป็นปกติ — เตือนเฉพาะประโยคแรกที่ถูกดันเลื่อน
late = [f"ช็อต {s} เริ่ม {a:.1f}s" for s, n, a, _ in placed if n == 1 and a > (s - 1) * SHOT + 1.5]
print(f"{len(placed)} ประโยค → {dst}")
if late:
    print("⚠ เลื่อนจากต้นช็อตเกิน 1.5 วิ (บทยาวไป ลองตัดคำ):", ", ".join(late))

# ต่อช็อตทั้งตอนเป็นคลิปเดียว (ยังไม่มีเสียง/ซับ — เอาไปใส่ใน CapCut ต่อ)
# รันด้วย Python ของ ComfyUI (มี PyAV ในตัว):
#   C:\AI\ComfyUI_windows_portable\python_embeded\python.exe scripts\series-stitch.py fridge-ghost 1
# ใช้เทคล่าสุดของแต่ละช็อต (ไฟล์เลขมากสุด) — ถ้ารันช็อตไหนใหม่ ตัวใหม่จะถูกใช้แทนอัตโนมัติ
import glob
import os
import sys

import av

slug, ep = sys.argv[1], int(sys.argv[2])
src = rf"C:\AI\ComfyUI_windows_portable\ComfyUI\output\series\{slug}"
out = os.path.join(src, f"EP{ep}_full.mp4")

shots = {}
for f in sorted(glob.glob(os.path.join(src, f"ep{ep}_s*_*.mp4"))):
    shots[os.path.basename(f)[: len(f"ep{ep}_s00")]] = f  # sorted → เทคหลังทับเทคก่อน
files = [shots[k] for k in sorted(shots)]
if not files:
    sys.exit(f"ไม่เจอช็อตของ EP{ep} ใน {src}")

first = av.open(files[0]).streams.video[0]
fps = int(round(first.average_rate or 24))
w, h = first.codec_context.width, first.codec_context.height

dst = av.open(out, "w")
st = dst.add_stream("h264", rate=fps)
st.width, st.height, st.pix_fmt = w, h, "yuv420p"
for f in files:
    for frame in av.open(f).decode(video=0):
        img = frame.to_ndarray(format="rgb24")
        for pkt in st.encode(av.VideoFrame.from_ndarray(img, format="rgb24")):
            dst.mux(pkt)
for pkt in st.encode():
    dst.mux(pkt)
dst.close()
print(f"{len(files)} ช็อต → {out}")

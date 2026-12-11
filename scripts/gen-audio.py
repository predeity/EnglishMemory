"""50개 문단의 문장별 음성(mp3)을 Kokoro TTS로 만든다.

준비: pip install kokoro-onnx soundfile, ffmpeg 설치,
      kokoro-v1.0.onnx / voices-v1.0.bin 을 github.com/thewh1teagle/kokoro-onnx 릴리스에서 받기
실행: python scripts/gen-audio.py <모델 폴더> [문단 id ...]
출력: public/audio/<f|m>/<문단 id>-<문장 번호(0부터)>.mp3  (이미 있으면 건너뜀)
"""
import json, os, subprocess, sys, tempfile
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VOICES = {"f": "af_heart", "m": "am_michael"}

model_dir = sys.argv[1]
only = {int(x) for x in sys.argv[2:]}
k = Kokoro(os.path.join(model_dir, "kokoro-v1.0.onnx"), os.path.join(model_dir, "voices-v1.0.bin"))

passages = []
for s in range(1, 6):
    with open(os.path.join(ROOT, "content", f"stage-{s}.json"), encoding="utf-8") as f:
        passages += json.load(f)

for p in sorted(passages, key=lambda p: p["id"]):
    if only and p["id"] not in only:
        continue
    for key, voice in VOICES.items():
        out_dir = os.path.join(ROOT, "public", "audio", key)
        os.makedirs(out_dir, exist_ok=True)
        for i, text in enumerate(p["sentences"]):
            out = os.path.join(out_dir, f"{p['id']}-{i}.mp3")
            if os.path.exists(out):
                continue
            samples, sr = k.create(text, voice=voice, speed=1.0, lang="en-us")
            with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
                sf.write(tmp.name, samples, sr)
                subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", tmp.name, "-ac", "1", "-b:a", "48k", out], check=True)
    print("done", p["id"], flush=True)

# -*- coding: utf-8 -*-
"""逐条回读校验 TTS 成品：_build/tts_mp3/<id>.mp3 → 本地 SenseVoice ASR → 与 tts_phrases.json 原文比对。

用法：D:\\ai-tools\\edge-tts-venv\\Scripts\\python.exe _build\\verify_tts.py
需本机已装 ffmpeg 与 sherpa-onnx（路径见下）。任何一条不一致都会列出来并以非零码退出。
"""
import json, os, re, subprocess, sys, tempfile, wave, contextlib

DIR = os.path.dirname(os.path.abspath(__file__))
MP3_DIR = os.path.join(DIR, "tts_mp3")
SHERPA = r"D:\OpenClaw\state\tools\sherpa-onnx-tts\runtime\bin\sherpa-onnx-offline.exe"
ASR_DIR = r"D:\ai-tools\asr-tts-models\sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17"
TMP = tempfile.mkdtemp(prefix="yw_tts_asr_")


def norm(s):
    return re.sub(r"[^\u4e00-\u9fffA-Za-z0-9]", "", s or "")


def asr(wav):
    r = subprocess.run([SHERPA, "--sense-voice-model=" + os.path.join(ASR_DIR, "model.int8.onnx"),
                        "--tokens=" + os.path.join(ASR_DIR, "tokens.txt"), "--num-threads=2", "--sense-voice-use-itn=0", wav],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    for line in reversed(r.stdout.splitlines()):
        line = line.strip()
        if line.startswith("{"):
            try:
                return json.loads(line).get("text", "")
            except Exception:
                pass
    return ""


def main():
    items = json.load(open(os.path.join(DIR, "tts_phrases.json"), encoding="utf-8"))
    bad = []
    for i, it in enumerate(items):
        mp3 = os.path.join(MP3_DIR, it["id"] + ".mp3")
        wav = os.path.join(TMP, it["id"] + ".wav")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", mp3, "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", wav], check=True)
        with contextlib.closing(wave.open(wav, "rb")) as w:
            dur = w.getnframes() / float(w.getframerate())
        got = asr(wav)
        exp = norm(it["text"])
        g = norm(got)
        ok = (g == exp)
        if not ok:
            bad.append((it["id"], it["kind"], it["text"], got, dur))
            print("MISMATCH", it["id"], it["kind"], "exp=" + it["text"], "got=" + got, "dur=%.2fs" % dur, flush=True)
        elif dur < 0.35:
            print("SHORT", it["id"], it["kind"], it["text"], "dur=%.2fs" % dur, flush=True)
    print("checked=%d ok=%d mismatch=%d" % (len(items), len(items) - len(bad), len(bad)), flush=True)
    sys.exit(1 if bad else 0)


main()

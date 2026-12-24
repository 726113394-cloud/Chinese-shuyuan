# -*- coding: utf-8 -*-
"""用 edge-tts 神经音色（晓晓）预生成站台全部朗读音频，并生成内嵌用的 audio_tts.js。

用法（必须用装有 edge_tts 的虚拟环境）：
    D:\\ai-tools\\edge-tts-venv\\Scripts\\python.exe _build\\gen_tts.py [--force] [--voice zh-CN-XiaoxiaoNeural]

产物：
    _build/tts_mp3/<id>.mp3      每条朗读一个文件（可重复生成，已存在的跳过）
    _build/audio_tts.js          const TTS_BANK = { "文本": "base64(mp3)", ... }
"""
import asyncio, base64, json, os, sys, time
import edge_tts

DIR = os.path.dirname(os.path.abspath(__file__))
MP3_DIR = os.path.join(DIR, "tts_mp3")
PHRASES = os.path.join(DIR, "tts_phrases.json")
OUT_JS = os.path.join(DIR, "audio_tts.js")
VOICE = "zh-CN-XiaoxiaoNeural"
FORCE = "--force" in sys.argv
for i, a in enumerate(sys.argv):
    if a == "--voice" and i + 1 < len(sys.argv):
        VOICE = sys.argv[i + 1]


async def synth(item, sem):
    path = os.path.join(MP3_DIR, item["id"] + ".mp3")
    if (not FORCE) and os.path.exists(path) and os.path.getsize(path) > 1000:
        return True
    async with sem:
        for attempt in range(6):
            try:
                tmp = path + ".tmp"
                await edge_tts.Communicate(item["text"], VOICE, rate=item["rate"]).save(tmp)
                if os.path.getsize(tmp) > 1000:
                    os.replace(tmp, path)
                    return True
            except Exception as e:
                print("retry", item["id"], attempt, repr(e)[:110], flush=True)
                await asyncio.sleep(1.2 * (attempt + 1))
        print("FAIL", item["id"], item["text"], flush=True)
        return False


async def main():
    os.makedirs(MP3_DIR, exist_ok=True)
    items = json.load(open(PHRASES, encoding="utf-8"))
    sem = asyncio.Semaphore(6)
    t0 = time.time()
    results = await asyncio.gather(*[synth(it, sem) for it in items])
    ok = sum(1 for r in results if r)
    print("synth %d/%d in %.1fs" % (ok, len(items), time.time() - t0), flush=True)
    if ok != len(items):
        sys.exit(1)

    lines = ["/* 预生成朗读音频库（离线内嵌）：key = 朗读文本，value = base64 编码的 mp3。",
             "   音色 " + VOICE + "；由 _build/gen_tts.py 生成，勿手改。 */",
             "const TTS_BANK = {"]
    for it in items:
        b64 = base64.b64encode(open(os.path.join(MP3_DIR, it["id"] + ".mp3"), "rb").read()).decode("ascii")
        lines.append("  " + json.dumps(it["text"], ensure_ascii=False) + ": " + json.dumps(b64) + ",")
    lines.append("};")
    open(OUT_JS, "w", encoding="utf-8", newline="\n").write("\n".join(lines) + "\n")
    total = os.path.getsize(OUT_JS)
    mp3_total = sum(os.path.getsize(os.path.join(MP3_DIR, it["id"] + ".mp3")) for it in items)
    print("audio_tts.js %.2f MB (mp3 %.2f MB)" % (total / 1048576, mp3_total / 1048576), flush=True)


asyncio.run(main())

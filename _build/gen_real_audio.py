# -*- coding: utf-8 -*-
"""把老师下载的古诗文原文朗读录音（古文岛）转码并内嵌进站台。
用法（需要 ffmpeg / ffprobe 在 PATH 中）：
    python _build/gen_real_audio.py [--src D:\\Downloads]

输入：<src>/<篇名>_古文岛/*.mp3   （12 段：四上 10 首古诗 + 2 篇文言文）
输出：_build/tts_real/<id>.mp3    64kbps / 24kHz 单声道（去掉元数据）
      _build/tts_real/manifest.json
      _build/audio_real.js        Object.assign(TTS_BANK, {...})，覆盖对应文本的晓晓 TTS
其余 400 条朗读仍来自 audio_tts.js，不受影响。
"""
import base64, json, os, subprocess, sys, glob

DIR = os.path.dirname(os.path.abspath(__file__))
SRC = r"D:\Downloads"
for i, a in enumerate(sys.argv):
    if a == "--src" and i + 1 < len(sys.argv):
        SRC = sys.argv[i + 1]
OUT_DIR = os.path.join(DIR, "tts_real")
OUT_JS = os.path.join(DIR, "audio_real.js")

# 录音文件夹名（古文岛） → TB4A 诗词标题
ITEMS = [
    ("mujiangyin", "暮江吟"),
    ("tixilinbi", "题西林壁"),
    ("xuemei", "雪梅"),
    ("liangzhouci", "凉州词"),
    ("chusai", "出塞"),
    ("xiarijueju", "夏日绝句"),
    ("zengliujingwen", "赠刘景文"),
    ("change", "嫦娥"),
    ("huanghelou", "黄鹤楼送孟浩然之广陵"),
    ("biedongda", "别董大"),
    ("jingwei", "精卫填海"),
    ("wangrong", "王戎不取道旁李"),
]


def read(f):
    return open(os.path.join(DIR, f), encoding="utf-8").read().replace("\ufeff", "")


def load_tb4a():
    t = read("data_tb4a.js")
    a = t.index("const TB4A = ") + len("const TB4A = ")
    b = t.rindex(";")
    return json.loads(t[a:b])


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration,size,bit_rate:stream=codec_name,sample_rate,channels",
                          "-of", "json", path], capture_output=True, text=True, encoding="utf-8")
    d = json.loads(out.stdout)
    st = d["streams"][0]
    return {"dur": round(float(d["format"]["duration"]), 2), "bit_rate": int(d["format"].get("bit_rate", 0)),
            "codec": st.get("codec_name"), "sr": int(st.get("sample_rate", 0)), "ch": int(st.get("channels", 0))}


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    D = load_tb4a()
    by_title = {p["title"]: p for p in D["poems"]}
    manifest = []
    lines = ["/* 古诗文原文朗读录音（老师提供，古文岛下载，真人慢速朗读版）：覆盖对应文本的内置朗读。",
             "   源文件 _build/tts_real/<id>.mp3（64kbps / 24kHz 单声道），由 _build/gen_real_audio.py 生成；",
             "   其余朗读仍来自 audio_tts.js（晓晓）。 */",
             "Object.assign(TTS_BANK, {"]
    total = 0
    for rid, title in ITEMS:
        p = by_title.get(title)
        if not p:
            raise SystemExit("TB4A 里找不到：" + title)
        text = "".join(p["lines"])
        folder = os.path.join(SRC, title + "_古文岛")
        srcs = glob.glob(os.path.join(folder, "*.mp3"))
        if not srcs:
            raise SystemExit("找不到录音：" + folder)
        src = srcs[0]
        dst = os.path.join(OUT_DIR, rid + ".mp3")
        subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", src,
                        "-map_metadata", "-1", "-ac", "1", "-ar", "24000", "-codec:a", "libmp3lame", "-b:a", "64k", dst], check=True)
        info = probe(dst)
        if info["codec"] != "mp3" or info["dur"] < 20:
            raise SystemExit("转码结果异常：" + dst + " " + json.dumps(info))
        raw = open(dst, "rb").read()
        total += len(raw)
        b64 = base64.b64encode(raw).decode("ascii")
        lines.append("  " + json.dumps(text, ensure_ascii=False) + ": " + json.dumps(b64) + ",")
        manifest.append({"id": rid, "tb4aId": p["id"], "title": title, "text": text,
                         "file": "tts_real/" + rid + ".mp3", "source": title + "_古文岛/" + os.path.basename(src),
                         "bytes": len(raw), "duration": info["dur"], "sr": info["sr"], "ch": info["ch"], "bit_rate": info["bit_rate"]})
        print("OK %-14s %-12s %5.2fs %6d bytes (from %s)" % (rid, title, info["dur"], len(raw), os.path.basename(src)))
    lines.append("});")
    open(OUT_JS, "w", encoding="utf-8", newline="\n").write("\n".join(lines) + "\n")
    json.dump({"note": "古诗文原文朗读录音（古文岛）；由 _build/gen_real_audio.py 生成", "items": manifest},
              open(os.path.join(OUT_DIR, "manifest.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print("entries %d, mp3 %.2f MB, audio_real.js %.2f MB" % (len(manifest), total / 1048576, os.path.getsize(OUT_JS) / 1048576))


if __name__ == "__main__":
    main()

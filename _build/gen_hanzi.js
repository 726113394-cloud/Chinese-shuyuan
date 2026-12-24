/* 生成 hanzi_data.js：从 hanzi-writer-data（Make Me a Hanzi / Arphic PL 楷体字形）抽取本项目用到的 98 个通用字 */
const fs = require('fs'), path = require('path');
const SRC = path.join(process.env.TEMP, 'yw_hanzi', 'node_modules', 'hanzi-writer-data');
const chars = '一 二 三 十 木 禾 上 下 土 人 大 天 火 水 山 石 田 日 月 口 目 耳 手 足 心 中 小 鸟 云 雨 风 花 草 树 叶 果 春 夏 秋 冬 白 红 绿 黄 飞 鱼 河 江 海 星 光 明 早 晚 爸 妈 我 你 他 们 学 校 书 写 字 读 说 听 青 清 晴 睛 请 情 精 蜻 蜓 荷 柳 燕 舞 暖 霜 疑 举 低 思 故 乡 望 落 流 银 剪 窗 含 岭 泊 己 已 巳 它 以 在 再 做 坐 座 作 的 地 得 底 园 圆 原 元 林 森 本 明 朋 乌 马 岛 东 终 咚'.split(' ');
const out = {};
for (const c of chars) {
  const j = JSON.parse(fs.readFileSync(path.join(SRC, c + '.json'), 'utf8'));
  out[c] = { s: j.strokes, m: j.medians };
}
const js = '/* 楷书字形与笔顺中线：数据来自 Make Me a Hanzi / hanzi-writer-data（Arphic Public License，文鼎 PL 楷体） */\nconst HANZI = ' + JSON.stringify(out) + ';\n';
fs.writeFileSync(path.join(__dirname, 'hanzi_data.js'), js, 'utf8');
console.log('chars', chars.length, 'bytes', js.length);
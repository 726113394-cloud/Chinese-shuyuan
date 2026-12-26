/* ============================================================
   书写题提示（给 PK 个人题卡、教材同步「写字」「拼写」共用）
   - 只给意思、用法或留空的词语/句子线索，绝不显示要写的字词本身
   - 对外 window.YwHints：forWord(词语) / forChar(汉字) → { kind, label, text }
   ============================================================ */
'use strict';
(function () {
  function has(obj, k) { return obj && Object.prototype.hasOwnProperty.call(obj, k); }
  function maskAll(text, ch) { return String(text || '').split(ch).join('（　）'); }

  function forWord(word) {
    var t = has(WORD_HINTS, word) ? WORD_HINTS[word] : '';
    if (!t) t = '读准拼音，想想课文里哪个词语的意思和它相符，再按笔顺写出来。';
    return { kind: 'meaning', label: '意思提示', text: t };
  }

  function forChar(ch) {
    var D = (typeof TB4A !== 'undefined') ? TB4A : {};
    var i, j, k;
    var words = D.words || [];
    for (i = 0; i < words.length; i++) {
      if (words[i].w.indexOf(ch) >= 0) {
        return { kind: 'word', label: '词语提示', text: maskAll(words[i].w, ch) + '　读作 ' + words[i].p };
      }
    }
    var riji = D.riji || [];
    for (i = 0; i < riji.length; i++) {
      var items = riji[i].items || [];
      for (j = 0; j < items.length; j++) {
        if (items[j].t.indexOf(ch) >= 0) {
          return { kind: 'sentence', label: '句子提示', text: '「' + maskAll(items[j].t, ch) + '」' };
        }
      }
    }
    var poems = D.poems || [];
    for (i = 0; i < poems.length; i++) {
      var lines = poems[i].lines || [];
      for (j = 0; j < lines.length; j++) {
        if (lines[j].indexOf(ch) >= 0) {
          var from = poems[i].title.indexOf(ch) >= 0 ? '' : '《' + poems[i].title + '》里';
          return { kind: 'poem', label: '诗句提示', text: from + '「' + maskAll(lines[j], ch) + '」' };
        }
      }
    }
    if (typeof CHAR_HINTS !== 'undefined' && has(CHAR_HINTS, ch)) {
      return { kind: 'clue', label: '提示', text: CHAR_HINTS[ch] };
    }
    return { kind: 'generic', label: '提示', text: '读准拼音，想想课文里哪个词用到它，再按笔顺写出来。' };
  }

  window.YwHints = { forWord: forWord, forChar: forChar };
})();

/* ============================================================
   拼音认读馆 · 题库
   卡片：声母 23 / 韵母 24 / 整体认读 16 / 常用带调音节
   例词用于范读（预生成的普通话示范音读例词，不直接用英文腔读字母）
   ============================================================ */
const PY_GROUPS = [
  { key: 'shengmu', name: '声母', tip: '声母 23 个，读得轻又短', items: [
    { p: 'b', ex: '爸爸', py: 'bà ba' }, { p: 'p', ex: '皮球', py: 'pí qiú' }, { p: 'm', ex: '妈妈', py: 'mā ma' },
    { p: 'f', ex: '风筝', py: 'fēng zheng' }, { p: 'd', ex: '弟弟', py: 'dì di' }, { p: 't', ex: '兔子', py: 'tù zi' },
    { p: 'n', ex: '牛奶', py: 'niú nǎi' }, { p: 'l', ex: '梨子', py: 'lí zi' }, { p: 'g', ex: '哥哥', py: 'gē ge' },
    { p: 'k', ex: '蝌蚪', py: 'kē dǒu' }, { p: 'h', ex: '花朵', py: 'huā duǒ' }, { p: 'j', ex: '小鸡', py: 'xiǎo jī' },
    { p: 'q', ex: '气球', py: 'qì qiú' }, { p: 'x', ex: '西瓜', py: 'xī guā' }, { p: 'zh', ex: '蜘蛛', py: 'zhī zhū' },
    { p: 'ch', ex: '尺子', py: 'chǐ zi' }, { p: 'sh', ex: '狮子', py: 'shī zi' }, { p: 'r', ex: '日出', py: 'rì chū' },
    { p: 'z', ex: '字典', py: 'zì diǎn' }, { p: 'c', ex: '刺猬', py: 'cì wei' }, { p: 's', ex: '丝瓜', py: 'sī guā' },
    { p: 'y', ex: '鸭子', py: 'yā zi' }, { p: 'w', ex: '乌鸦', py: 'wū yā' }
  ]},
  { key: 'yunmu', name: '韵母', tip: '韵母 24 个，读得响亮', items: [
    { p: 'a', ex: '妈妈', py: 'mā ma' }, { p: 'o', ex: '婆婆', py: 'pó po' }, { p: 'e', ex: '白鹅', py: 'bái é' },
    { p: 'i', ex: '衣服', py: 'yī fu' }, { p: 'u', ex: '乌鸦', py: 'wū yā' }, { p: 'ü', ex: '小鱼', py: 'xiǎo yú' },
    { p: 'ai', ex: '白菜', py: 'bái cài' }, { p: 'ei', ex: '妹妹', py: 'mèi mei' }, { p: 'ui', ex: '水杯', py: 'shuǐ bēi' },
    { p: 'ao', ex: '小猫', py: 'xiǎo māo' }, { p: 'ou', ex: '海鸥', py: 'hǎi ōu' }, { p: 'iu', ex: '皮球', py: 'pí qiú' },
    { p: 'ie', ex: '树叶', py: 'shù yè' }, { p: 'üe', ex: '月亮', py: 'yuè liang' }, { p: 'er', ex: '耳朵', py: 'ěr duo' },
    { p: 'an', ex: '蓝天', py: 'lán tiān' }, { p: 'en', ex: '大门', py: 'dà mén' }, { p: 'in', ex: '音乐', py: 'yīn yuè' },
    { p: 'un', ex: '春天', py: 'chūn tiān' }, { p: 'ün', ex: '白云', py: 'bái yún' }, { p: 'ang', ex: '山羊', py: 'shān yáng' },
    { p: 'eng', ex: '台灯', py: 'tái dēng' }, { p: 'ing', ex: '星星', py: 'xīng xing' }, { p: 'ong', ex: '彩虹', py: 'cǎi hóng' }
  ]},
  { key: 'zhengti', name: '整体认读', tip: '整体认读音节 16 个，一口读出来，不用拼', items: [
    { p: 'zhi', ex: '蜘蛛', py: 'zhī zhū' }, { p: 'chi', ex: '吃饭', py: 'chī fàn' }, { p: 'shi', ex: '狮子', py: 'shī zi' },
    { p: 'ri', ex: '日出', py: 'rì chū' }, { p: 'zi', ex: '字典', py: 'zì diǎn' }, { p: 'ci', ex: '刺猬', py: 'cì wei' },
    { p: 'si', ex: '丝瓜', py: 'sī guā' }, { p: 'yi', ex: '衣服', py: 'yī fu' }, { p: 'wu', ex: '乌鸦', py: 'wū yā' },
    { p: 'yu', ex: '小鱼', py: 'xiǎo yú' }, { p: 'ye', ex: '树叶', py: 'shù yè' }, { p: 'yue', ex: '月亮', py: 'yuè liang' },
    { p: 'yuan', ex: '花园', py: 'huā yuán' }, { p: 'yin', ex: '音乐', py: 'yīn yuè' }, { p: 'yun', ex: '白云', py: 'bái yún' },
    { p: 'ying', ex: '老鹰', py: 'lǎo yīng' }
  ]},
  { key: 'yinji', name: '带调音节', tip: '声调不同，意思可能就不一样，读准四声哦', items: [
    { p: 'bā', ex: '八', py: 'bā' }, { p: 'mā', ex: '妈妈', py: 'mā ma' }, { p: 'huā', ex: '花', py: 'huā' },
    { p: 'shuǐ', ex: '水', py: 'shuǐ' }, { p: 'yuè', ex: '月', py: 'yuè' }, { p: 'xīng', ex: '星', py: 'xīng' },
    { p: 'yún', ex: '云', py: 'yún' }, { p: 'chūn', ex: '春', py: 'chūn' }, { p: 'niǎo', ex: '鸟', py: 'niǎo' },
    { p: 'hé', ex: '河', py: 'hé' }, { p: 'shān', ex: '山', py: 'shān' }, { p: 'tiān', ex: '天', py: 'tiān' }
  ]}
];

/* 拼读小火车：声母 + 韵母 → 音节；opts 四个都是合法音节，干扰项只换声母或声调 */
const PY_TRAIN = [
  { s: 'b', y: 'ā', r: 'bā', word: '八', emoji: '8️⃣', opts: ['bā', 'pā', 'bá', 'bà'], tip: '声母 b，韵母 ā，拼成 bā，第一声。' },
  { s: 'p', y: 'éng', r: 'péng', word: '朋友', emoji: '👫', opts: ['péng', 'féng', 'pén', 'pēng'], tip: 'p 和 éng 拼成 péng，后鼻音 eng，第二声。' },
  { s: 'm', y: 'ā', r: 'mā', word: '妈妈', emoji: '👩', opts: ['mā', 'má', 'mǎ', 'mà'], tip: '声母 m，韵母 ā，拼成 mā，第一声。' },
  { s: 'f', y: 'ēng', r: 'fēng', word: '风筝', emoji: '🪁', opts: ['fēng', 'hēng', 'fēn', 'fèng'], tip: 'f 和 ēng 拼成 fēng，后鼻音 eng。' },
  { s: 'd', y: 'à', r: 'dà', word: '大人', emoji: '🧑', opts: ['dà', 'tà', 'dá', 'dǎ'], tip: 'd 和 à 拼成 dà，第四声。' },
  { s: 't', y: 'ù', r: 'tù', word: '兔子', emoji: '🐰', opts: ['tù', 'dù', 'tú', 'tǔ'], tip: 't 和 ù 拼成 tù，第四声。' },
  { s: 'n', y: 'iú', r: 'niú', word: '牛奶', emoji: '🥛', opts: ['niú', 'liú', 'niǔ', 'liù'], tip: 'n 和 iú 拼成 niú，第二声。' },
  { s: 'l', y: 'í', r: 'lí', word: '梨子', emoji: '🍐', opts: ['lí', 'ní', 'lǐ', 'lì'], tip: 'l 和 í 拼成 lí，第二声。' },
  { s: 'g', y: 'ē', r: 'gē', word: '哥哥', emoji: '👦', opts: ['gē', 'kē', 'gé', 'gè'], tip: 'g 和 ē 拼成 gē，第一声。' },
  { s: 'k', y: 'ē', r: 'kē', word: '蝌蚪', emoji: '🐸', opts: ['kē', 'hē', 'gē', 'kě'], tip: 'k 和 ē 拼成 kē，第一声。' },
  { s: 'h', y: 'uā', r: 'huā', word: '花朵', emoji: '🌸', opts: ['huā', 'guā', 'huá', 'huà'], tip: 'h 和 uā 拼成 huā，第一声。' },
  { s: 'j', y: 'iā', r: 'jiā', word: '家', emoji: '🏠', opts: ['jiā', 'qiā', 'jiá', 'jià'], tip: 'j 和 iā 拼成 jiā，第一声。' },
  { s: 'q', y: 'ì', r: 'qì', word: '气球', emoji: '🎈', opts: ['qì', 'jì', 'qí', 'qǐ'], tip: 'q 和 ì 拼成 qì，第四声。' },
  { s: 'x', y: 'iā', r: 'xiā', word: '小虾', emoji: '🦐', opts: ['xiā', 'jiā', 'xiá', 'xià'], tip: 'x 和 iā 拼成 xiā，第一声。' },
  { s: 'zh', y: 'ū', r: 'zhū', word: '蜘蛛', emoji: '🕷️', opts: ['zhū', 'zū', 'zhǔ', 'zhù'], tip: 'zh 是翘舌音，和 ū 拼成 zhū。' },
  { s: 'ch', y: 'ǐ', r: 'chǐ', word: '尺子', emoji: '📏', opts: ['chǐ', 'cǐ', 'chī', 'chì'], tip: 'ch 是翘舌音，和 ǐ 拼成 chǐ。' },
  { s: 'sh', y: 'ī', r: 'shī', word: '狮子', emoji: '🦁', opts: ['shī', 'sī', 'shí', 'shǐ'], tip: 'sh 是翘舌音，和 ī 拼成 shī。' },
  { s: 'z', y: 'ì', r: 'zì', word: '字典', emoji: '📕', opts: ['zì', 'zhì', 'zǐ', 'zī'], tip: 'z 是平舌音，和 ì 拼成 zì。' },
  { s: 'c', y: 'ì', r: 'cì', word: '刺猬', emoji: '🦔', opts: ['cì', 'chì', 'cǐ', 'cī'], tip: 'c 是平舌音，和 ì 拼成 cì。' },
  { s: 's', y: 'ī', r: 'sī', word: '丝瓜', emoji: '🥒', opts: ['sī', 'shī', 'sǐ', 'sì'], tip: 's 是平舌音，和 ī 拼成 sī。' },
  { s: 'm', y: 'āo', r: 'māo', word: '小猫', emoji: '🐱', opts: ['māo', 'náo', 'máo', 'mào'], tip: 'm 和 āo 拼成 māo，第一声。' },
  { s: 'h', y: 'ǎo', r: 'hǎo', word: '好', emoji: '👍', opts: ['hǎo', 'gǎo', 'hào', 'hāo'], tip: 'h 和 ǎo 拼成 hǎo，第三声。' },
  { s: 'b', y: 'ái', r: 'bái', word: '白菜', emoji: '🥬', opts: ['bái', 'pái', 'bǎi', 'bài'], tip: 'b 和 ái 拼成 bái，第二声。' },
  { s: 'sh', y: 'uǐ', r: 'shuǐ', word: '水', emoji: '💧', opts: ['shuǐ', 'shuì', 'shuí', 'suǐ'], tip: 'sh 和 uǐ 拼成 shuǐ；ui 并列，声调标在后面的 i 上。' },
  { s: 'x', y: 'ué', r: 'xué', word: '学习', emoji: '📖', opts: ['xué', 'qué', 'xuě', 'xuè'], tip: 'x 和 üé 拼成 xué，ü 遇上 j q x 去掉两点。' },
  { s: 'l', y: 'iǔ', r: 'liǔ', word: '柳树', emoji: '🌿', opts: ['liǔ', 'niǔ', 'liú', 'liù'], tip: 'l 和 iǔ 拼成 liǔ，第三声。' }
];

/* 听音辨音：语音读「词」，学生选目标字的读音；含低年级易混音和中高年级多音字 */
const PY_LISTEN = [
  { say: '苹果', target: 'píng', opts: ['píng', 'pín', 'pīng', 'qíng'], tip: '苹果的“苹”读 píng，是后鼻音 ing。' },
  { say: '月亮', target: 'yuè', opts: ['yuè', 'lè', 'yuē', 'yù'], tip: '“月”读 yuè，是整体认读音节，第四声。' },
  { say: '小猫', target: 'māo', opts: ['māo', 'máo', 'mǎo', 'mào'], tip: '“猫”读 māo，第一声。' },
  { say: '花朵', target: 'huā', opts: ['huā', 'guā', 'huá', 'huà'], tip: '“花”读 huā，声母 h，韵母 uā。' },
  { say: '春晓', target: 'chūn', opts: ['chūn', 'cūn', 'chōng', 'cún'], tip: '“春”读 chūn，翘舌音 ch，前鼻音 un。' },
  { say: '安静', target: 'jìng', opts: ['jìng', 'jìn', 'qìng', 'jīng'], tip: '“静”读 jìng，后鼻音 ing。' },
  { say: '大风', target: 'fēng', opts: ['fēng', 'fēn', 'hēng', 'féng'], tip: '“风”读 fēng，后鼻音 eng。' },
  { say: '四个', target: 'sì', opts: ['sì', 'shì', 'sǐ', 'shí'], tip: '“四”读 sì，平舌音 s。' },
  { say: '早上', target: 'zǎo', opts: ['zǎo', 'zhǎo', 'cǎo', 'chǎo'], tip: '“早”读 zǎo，平舌音 z。' },
  { say: '手心', target: 'shǒu', opts: ['shǒu', 'sǒu', 'chǒu', 'shōu'], tip: '“手”读 shǒu，翘舌音 sh。' },
  { say: '牛奶', target: 'niú', opts: ['niú', 'liú', 'niǔ', 'liù'], tip: '“牛”读 niú，声母 n，第二声。' },
  { say: '蓝天', target: 'lán', opts: ['lán', 'nán', 'lǎn', 'làn'], tip: '“蓝”读 lán，声母 l，前鼻音 an。' },
  { say: '长大', target: 'zhǎng', opts: ['zhǎng', 'cháng', 'zhàng', 'chǎng'], tip: '多音字：“长大”读 zhǎng dà；“长短”读 cháng。' },
  { say: '音乐', target: 'yuè', opts: ['yuè', 'lè', 'yuē', 'yè'], tip: '多音字：“音乐”读 yīn yuè；“快乐”读 kuài lè。' },
  { say: '行走', target: 'xíng', opts: ['xíng', 'háng', 'xìng', 'héng'], tip: '多音字：“行走”读 xíng；“银行”读 háng。' },
  { say: '好奇', target: 'hào', opts: ['hào', 'hǎo', 'hè', 'háo'], tip: '多音字：“好奇”读 hào；“好人”读 hǎo。' },
  { say: '首都', target: 'dū', opts: ['dū', 'dōu', 'dú', 'dǔ'], tip: '多音字：“首都”读 dū；“都是”读 dōu。' },
  { say: '重复', target: 'chóng', opts: ['chóng', 'zhòng', 'chōng', 'zhǒng'], tip: '多音字：“重复”读 chóng；“重量”读 zhòng。' },
  { say: '理发', target: 'fà', opts: ['fà', 'fā', 'fǎ', 'fá'], tip: '多音字：“理发”读 fà；“发现”读 fā。' },
  { say: '种子', target: 'zhǒng', opts: ['zhǒng', 'zhòng', 'zhōng', 'chóng'], tip: '多音字：“种子”读 zhǒng；“种树”读 zhòng。' },
  { say: '睡觉', target: 'jiào', opts: ['jiào', 'jué', 'jiāo', 'jiǎo'], tip: '多音字：“睡觉”读 jiào；“觉得”读 jué。' },
  { say: '只有', target: 'zhǐ', opts: ['zhǐ', 'zhī', 'zhì', 'zǐ'], tip: '多音字：“只有”读 zhǐ；“一只”读 zhī。' }
];

/* 标调小屋：选出标调正确的音节 */
const PY_TONE = [
  { word: '柳树', opts: ['liǔ', 'lǐu', 'liù', 'liū'], a: 'liǔ', tip: 'iu 并列，声调标在后面的 u 上：liǔ。' },
  { word: '河水', opts: ['shuǐ', 'shǔi', 'shuì', 'shūi'], a: 'shuǐ', tip: 'ui 并列，声调标在后面的 i 上：shuǐ。' },
  { word: '九个', opts: ['jiǔ', 'jǐu', 'jiù', 'jiū'], a: 'jiǔ', tip: 'iu 并列标在后：jiǔ。' },
  { word: '小猫', opts: ['māo', 'maō', 'mǎo', 'mào'], a: 'māo', tip: '有 a 找 a，声调标在 a 上：māo。' },
  { word: '花朵', opts: ['huā', 'hūa', 'huá', 'huà'], a: 'huā', tip: '有 a 找 a，声调标在 a 上：huā。' },
  { word: '雪花', opts: ['xuě', 'xǔe', 'xué', 'xuè'], a: 'xuě', tip: 'üe 的声调标在 e 上，ü 遇 j q x 去两点：xuě。' },
  { word: '小桥', opts: ['qiáo', 'qíao', 'qiǎo', 'qiào'], a: 'qiáo', tip: '有 a 找 a，声调标在 a 上：qiáo。' },
  { word: '小鸟', opts: ['niǎo', 'nǐao', 'niāo', 'niào'], a: 'niǎo', tip: '有 a 找 a，声调标在 a 上：niǎo。' },
  { word: '白云', opts: ['yún', 'yǘn', 'yūn', 'yùn'], a: 'yún', tip: 'yun 是整体认读音节，ü 去两点，声调标在 u 上：yún。' },
  { word: '左手', opts: ['zuǒ', 'zǔo', 'zuō', 'zuò'], a: 'zuǒ', tip: '没有 a，找 o e，声调标在 o 上：zuǒ。' }
];

/* 拼音部分常考易错点提示，用于卡片小贴士 */
const PY_TIPS = {
  shengmu: '小提醒：声母读得轻又短，别拖长音。',
  yunmu: '小提醒：单韵母口形要到位，复韵母从前往后滑。',
  zhengti: '小提醒：整体认读音节要一口读出来，不用拼。',
  yinji: '小提醒：一声平、二声扬、三声拐弯、四声降。'
};

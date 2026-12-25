/* ============================================================
   积累与运用专项 · 四年级上册（人教版 2024 新编版）
   1) JY_WORKBOOK：语文《积累与运用专项》第 79—82 页原题 37 道
   2) jyBuildAuto()：按课文自动补齐「古诗接句」「日积月累」填空，方便老师按课文选题
   每道题都带 cat（题型）与 lessons（课文/板块 id），供筛选和组卷。
   ============================================================ */
'use strict';

const JY_CATS = [
  { id: 'poem', name: '古诗默写', icon: '📜' },
  { id: 'wenyan', name: '文言文默写', icon: '📖' },
  { id: 'riji', name: '日积月累', icon: '🗂️' },
  { id: 'understand', name: '理解性默写', icon: '💡' },
  { id: 'note', name: '字词释义', icon: '🔤' },
  { id: 'author', name: '文学常识', icon: '🖋️' },
  { id: 'text', name: '课文内容', icon: '📚' },
  { id: 'vocab', name: '看拼音写词语', icon: '✍️' },
  { id: 'sentence', name: '句子练习', icon: '✏️' },
  { id: 'reading', name: '阅读理解', icon: '📖' },
  { id: 'writing', name: '习作', icon: '📝' },
  { id: 'choice', name: '选择题', icon: '🔘' },
  { id: 'judge', name: '判断题', icon: '✅' }
];

const JY_GROUPS = [
  { id: 'poem', name: '古诗', icon: '📜' },
  { id: 'wenyan', name: '文言文', icon: '📖' },
  { id: 'riji', name: '日积月累', icon: '🗂️' },
  { id: 'text', name: '课文内容', icon: '📚' },
  { id: 'skill', name: '语文园地 · 方法', icon: '🧭' },
  { id: 'paper', name: '期末真题卷', icon: '📄' },
  { id: 'wordround', name: '期末字词三轮默写', icon: '🔤' }
];

const JY_LESSONS = [
  { id: 'tb4_mujiangyin', name: '暮江吟', group: 'poem' },
  { id: 'tb4_tixilinbi', name: '题西林壁', group: 'poem' },
  { id: 'tb4_xuemei', name: '雪梅', group: 'poem' },
  { id: 'tb4_liangzhouci', name: '凉州词', group: 'poem' },
  { id: 'tb4_chusai', name: '出塞', group: 'poem' },
  { id: 'tb4_xiarijueju', name: '夏日绝句', group: 'poem' },
  { id: 'tb4_zengliujingwen', name: '赠刘景文', group: 'poem' },
  { id: 'tb4_change', name: '嫦娥', group: 'poem' },
  { id: 'tb4_huangghelou', name: '黄鹤楼送孟浩然之广陵', group: 'poem' },
  { id: 'tb4_biedongda', name: '别董大', group: 'poem' },

  { id: 'tb4_jingwei', name: '精卫填海', group: 'wenyan' },
  { id: 'tb4_wangrong', name: '王戎不取道旁李', group: 'wenyan' },

  { id: 'tb4_rj_study', name: '语文园地一·日积月累', group: 'riji' },
  { id: 'tb4_rj_weather', name: '语文园地二·日积月累（气象谚语）', group: 'riji' },
  { id: 'tb4_rj_life', name: '语文园地七·日积月累', group: 'riji' },

  { id: 't_guanchao', name: '观潮', group: 'text' },
  { id: 't_zhouenlai', name: '为中华之崛起而读书', group: 'text' },
  { id: 't_bianfu', name: '夜间飞行的秘密', group: 'text' },
  { id: 't_maque', name: '麻雀', group: 'text' },
  { id: 't_tuoluo', name: '陀螺', group: 'text' },
  { id: 't_fanxing', name: '繁星', group: 'text' },
  { id: 't_pangu', name: '盘古开天地', group: 'text' },
  { id: 't_nvwa', name: '女娲补天', group: 'text' },
  { id: 't_puluo', name: '普罗米修斯', group: 'text' },
  { id: 't_qiuwan', name: '秋晚的江上', group: 'text' },
  { id: 't_doujia', name: '一个豆荚里的五粒豆', group: 'text' },
  { id: 't_fangmaozi', name: '方帽子店', group: 'text' },
  { id: 't_yanan', name: '延安，我把你追寻', group: 'text' },
  { id: 't_ximai', name: '蟋蟀的住宅', group: 'text' },
  { id: 't_tianji', name: '田忌赛马', group: 'text' },
  { id: 't_niuhe', name: '牛和鹅', group: 'text' },
  { id: 't_laohu', name: '一只窝囊的大老虎', group: 'text' },
  { id: 't_patiandu', name: '爬天都峰', group: 'text' },
  { id: 't_yiheyuan', name: '颐和园', group: 'text' },

  { id: 's_shuxie', name: '书写提示·字距', group: 'skill' },
  { id: 's_wenti', name: '阅读策略·提问', group: 'skill' },
  { id: 's_xieshi', name: '习作·写一件事', group: 'skill' },
  { id: 's_guancha', name: '习作·观察日记', group: 'skill' },
  { id: 's_pizhu', name: '阅读方法·作批注', group: 'skill' },

  { id: 'paper_2026_final', name: '2026四上期末综合情境卷', group: 'paper' },

  { id: 'wd3_u1', name: '第三轮·第一单元', group: 'wordround' },
  { id: 'wd3_u2', name: '第三轮·第二单元', group: 'wordround' },
  { id: 'wd3_u3', name: '第三轮·第三单元', group: 'wordround' },
  { id: 'wd3_u4', name: '第三轮·第四单元', group: 'wordround' },
  { id: 'wd3_u5', name: '第三轮·第五单元', group: 'wordround' },
  { id: 'wd3_u6', name: '第三轮·第六单元', group: 'wordround' },
  { id: 'wd3_u7', name: '第三轮·第七单元', group: 'wordround' },
  { id: 'wd3_u8', name: '第三轮·第八单元', group: 'wordround' }
];

/* ---------- 照片原题（《积累与运用专项》第 79—82 页） ---------- */
const JY_WORKBOOK = [
  /* ===== 一、根据所学内容填空（1—16） ===== */
  {
    id: 'wb-1-1', type: 'fill', cat: 'poem', lessons: ['tb4_zengliujingwen'], src: '一、1',
    stem: '{0}，最是橙黄橘绿时。', answers: [['一年好景君须记']],
    explain: '出自苏轼《赠刘景文》。全诗：荷尽已无擎雨盖，菊残犹有傲霜枝。一年好景君须记，最是橙黄橘绿时。',
    sigs: ['tb4_zengliujingwen#2#prev']
  },
  {
    id: 'wb-1-2', type: 'fill', cat: 'poem', lessons: ['tb4_mujiangyin'], src: '一、2',
    stem: '一道残阳铺水中，{0}。', answers: [['半江瑟瑟半江红']],
    explain: '出自白居易《暮江吟》。“瑟瑟”指江水未被夕阳照到的部分呈现碧绿色。',
    sigs: ['tb4_mujiangyin#0#next']
  },
  {
    id: 'wb-1-3', type: 'fill', cat: 'poem', lessons: ['tb4_tixilinbi'], src: '一、3',
    stem: '{0}，只缘身在此山中。', answers: [['不识庐山真面目']],
    explain: '出自苏轼《题西林壁》。“缘”是因为。这两句告诉我们：看事物要跳出局部、全面观察。',
    sigs: ['tb4_tixilinbi#2#prev']
  },
  {
    id: 'wb-1-4', type: 'fill', cat: 'poem', lessons: ['tb4_xuemei'], src: '一、4',
    stem: '梅雪争春未肯降，{0}。', answers: [['骚人阁笔费评章']],
    explain: '出自卢钺《雪梅》。“降”读 xiáng，服输；“骚人”指诗人；“阁笔”即放下笔（“阁”同“搁”）。',
    sigs: ['tb4_xuemei#0#next']
  },
  {
    id: 'wb-1-5', type: 'fill', cat: 'poem', lessons: ['tb4_change'], src: '一、5',
    stem: '{0}，碧海青天夜夜心。', answers: [['嫦娥应悔偷灵药']],
    explain: '出自李商隐《嫦娥》。“碧海青天夜夜心”写出嫦娥在月宫中的孤单寂寞。',
    sigs: ['tb4_change#2#prev']
  },
  {
    id: 'wb-1-6', type: 'fill', cat: 'poem', lessons: ['tb4_huangghelou'], src: '一、6',
    stem: '故人西辞黄鹤楼，{0}。', answers: [['烟花三月下扬州']],
    explain: '出自李白《黄鹤楼送孟浩然之广陵》。“烟花”指柳如烟、花似锦的暮春景色。',
    sigs: ['tb4_huangghelou#0#next']
  },
  {
    id: 'wb-1-7', type: 'fill', cat: 'poem', lessons: ['tb4_liangzhouci'], src: '一、7',
    stem: '葡萄美酒夜光杯，{0}。', answers: [['欲饮琵琶马上催']],
    explain: '出自王翰《凉州词》。“夜光杯”指精致的酒杯；“催”在这里指琵琶声催促出征。',
    sigs: ['tb4_liangzhouci#0#next']
  },
  {
    id: 'wb-1-8', type: 'fill', cat: 'poem', lessons: ['tb4_chusai'], src: '一、8',
    stem: '{0}，万里长征人未还。', answers: [['秦时明月汉时关']],
    explain: '出自王昌龄《出塞》。注意“秦时明月汉时关”运用了互文的修辞手法。',
    sigs: ['tb4_chusai#0#prev']
  },
  {
    id: 'wb-1-9', type: 'fill', cat: 'poem', lessons: ['tb4_xiarijueju'], src: '一、9',
    stem: '至今思项羽，{0}。', answers: [['不肯过江东']],
    explain: '出自李清照《夏日绝句》。诗人借项羽宁死不屈的气概，讽刺南宋统治者苟且偷生。',
    sigs: ['tb4_xiarijueju#2#next']
  },
  {
    id: 'wb-1-10', type: 'fill', cat: 'poem', lessons: ['tb4_biedongda'], src: '一、10',
    stem: '{0}，北风吹雁雪纷纷。', answers: [['千里黄云白日曛']],
    explain: '出自高适《别董大》。“曛”指昏暗。注意“曛”是日字旁。',
    sigs: ['tb4_biedongda#0#prev']
  },
  {
    id: 'wb-1-11', type: 'fill', cat: 'riji', lessons: ['tb4_rj_study'], src: '一、11',
    stem: '博学之，{0}，慎思之，{1}，笃行之。', answers: [['审问之'], ['明辨之']],
    explain: '出自《礼记·中庸》，意思是要广泛学习、详细询问、慎重思考、清楚辨别、切实实行。“笃”是切实、专心的意思。'
  },
  {
    id: 'wb-1-12', type: 'fill', cat: 'riji', lessons: ['tb4_rj_life'], src: '一、12',
    stem: '差之毫厘，{0}。', answers: [['谬以千里']],
    explain: '“差之毫厘，谬以千里”意思是最初相差一点点，结果会造成很大的错误。注意“谬”的写法。',
    sigs: ['tb4_rj_life#差之毫厘，谬以千里。#next']
  },
  {
    id: 'wb-1-13', type: 'fill', cat: 'riji', lessons: ['tb4_rj_weather'], src: '一、13',
    stem: '{0}，十场秋雨要穿棉。', answers: [['一场秋雨一场寒']],
    explain: '气象谚语：一场秋雨一场寒，十场秋雨要穿棉。意思是每下一场秋雨，天气就更凉一些。',
    sigs: ['tb4_rj_weather#一场秋雨一场寒，十场秋雨要穿棉。#prev']
  },
  {
    id: 'wb-1-14', type: 'fill', cat: 'wenyan', lessons: ['tb4_jingwei'], src: '一、14',
    stem: '炎帝之少女，{0}。女娃游于东海，{1}，故为精卫，{2}，以堙于东海。',
    answers: [['名曰女娃'], ['溺而不返'], ['常衔西山之木石']],
    explain: '出自《山海经·北山经》精卫填海。“少女”指小女儿；“溺”是溺水；“堙”是填塞。'
  },
  {
    id: 'wb-1-15', type: 'fill', cat: 'wenyan', lessons: ['tb4_wangrong'], src: '一、15',
    stem: '王戎七岁，{0}。{1}，诸儿竞走取之，{2}。人问之，答曰：“{3}，此必苦李。”取之，{4}。',
    answers: [['尝与诸小儿游'], ['看道边李树多子折枝'], ['唯戎不动'], ['树在道边而多子'], ['信然']],
    explain: '出自《世说新语·雅量》王戎不取道旁李。“尝”是曾经；“竞走”是争着跑过去；“唯”是只有；“信然”是的确如此。'
  },
  {
    id: 'wb-1-16', type: 'fill', cat: 'text', lessons: ['t_guanchao'], src: '一、16',
    stem: '那条白线很快地向我们移来，{0}，变粗，{1}。再近些，只见白浪翻滚，{2}。浪潮越来越近，{3}，浩浩荡荡地飞奔而来；{4}，好像大地都被震得颤动起来。',
    answers: [['逐渐拉长'], ['横贯江面'], ['形成一道两丈多高的水墙'], ['犹如千万匹白色战马齐头并进'], ['那声音如同山崩地裂']],
    explain: '出自赵宗成、朱明元《观潮》。按“潮来前—潮来时—潮去后”的顺序，这一段写潮来时由远及近的壮观景象：白线→水墙→白色战马，声音如山崩地裂。'
  },

  /* ===== 二、按要求填空（1—5） ===== */
  {
    id: 'wb-2-1', type: 'fill', cat: 'understand', lessons: ['tb4_mujiangyin', 'tb4_biedongda', 'tb4_xuemei', 'tb4_rj_life'], src: '二、1',
    stem: '诗中有美景，“可怜九月初三夜，{0}”是月下秋夜之美；诗中溢真情，“{1}，天下谁人不识君？”写不尽高适对友人的劝慰；诗中蕴哲理，“{2}，雪却输梅一段香”与本学期积累的八字成语“{3}，{4}”折射出相同的做人道理。',
    answers: [['露似真珠月似弓'], ['莫愁前路无知己'], ['梅须逊雪三分白'], ['尺有所短'], ['寸有所长']],
    explain: '《暮江吟》中“露似真珠月似弓”用两个比喻写出月下秋夜之美（诗中用“真珠”，不是“珍珠”）；《别董大》中“莫愁前路无知己，天下谁人不识君”是对友人的劝慰；《雪梅》中“梅须逊雪三分白，雪却输梅一段香”说明各有长短；“尺有所短，寸有所长”也是说各有长处和不足。',
    sigs: ['tb4_mujiangyin#2#next', 'tb4_biedongda#2#prev', 'tb4_xuemei#2#prev']
  },
  {
    id: 'wb-2-2', type: 'fill', cat: 'understand', lessons: ['tb4_chusai', 'tb4_liangzhouci', 'tb4_xiarijueju'], src: '二、2',
    stem: '爱国是一个永恒的主题。爱国之心是王昌龄“但使龙城飞将在，{0}”的美好期望；是王翰“{1}，古来征战几人回？”的悲壮豪迈；是李清照“生当作人杰，{2}”的凛然风骨。',
    answers: [['不教胡马度阴山'], ['醉卧沙场君莫笑'], ['死亦为鬼雄']],
    explain: '《出塞》中“不教胡马度阴山”表达保家卫国的愿望；“教”读 jiào，不让。《凉州词》中“醉卧沙场君莫笑，古来征战几人回”写出将士的豪迈与悲壮。《夏日绝句》中“生当作人杰，死亦为鬼雄”写出凛然风骨。',
    sigs: ['tb4_chusai#2#next', 'tb4_liangzhouci#2#prev', 'tb4_xiarijueju#0#next']
  },
  {
    id: 'wb-2-3', type: 'fill', cat: 'riji', lessons: ['tb4_rj_weather'], src: '二、3',
    stem: '立秋后天气转凉，奶奶收起蒲扇说：“‘{0}，把扇丢’，不过‘{1}，{2}，十月还有小阳春’，倒也不急着把厚棉被拿出来。”',
    answers: [['立了秋'], ['八月暖'], ['九月温']],
    explain: '气象谚语：“立了秋，把扇丢。”“八月暖，九月温，十月还有小阳春。”',
    sigs: ['tb4_rj_weather#立了秋，把扇丢。#prev', 'tb4_rj_weather#八月暖，九月温，十月还有小阳春。#cov']
  },
  {
    id: 'wb-2-4', type: 'fill', cat: 'riji', lessons: ['tb4_rj_life', 'tb4_rj_study', 'tb4_rj_weather'], src: '二、4',
    stem: '父母常常教育我们要做到“一言既出，{0}”，做个诚实守信的人。老师教导我们不要怕出错和提问，因为“人非生而知之者，{1}？”农民伯伯在长期的劳动中，总结出了“八月里来雁门开，{2}”的谚语。',
    answers: [['驷马难追'], ['孰能无惑'], ['雁儿脚上带霜来']],
    explain: '“一言既出，驷马难追”出自第七单元日积月累；“人非生而知之者，孰能无惑？”是韩愈的名言（第一单元日积月累）；“八月里来雁门开，雁儿脚上带霜来”是气象谚语（第二单元日积月累）。“孰”是谁的意思。',
    sigs: ['tb4_rj_study#人非生而知之者，孰能无惑？#next', 'tb4_rj_life#一言既出，驷马难追。#next', 'tb4_rj_weather#八月里来雁门开，雁儿脚上带霜来。#next']
  },
  {
    id: 'wb-2-5', type: 'fill', cat: 'understand', lessons: ['tb4_tixilinbi', 'tb4_change'], src: '二、5',
    stem: '诗句中隐藏着“美”。诗句“{0}，远近高低各不同”展示了哲理美，“云母屏风烛影深，{1}”体现了想象美。',
    answers: [['横看成岭侧成峰'], ['长河渐落晓星沉']],
    explain: '《题西林壁》中“横看成岭侧成峰，远近高低各不同”蕴含哲理：从不同角度观察事物，看到的样子也不同。《嫦娥》中“云母屏风烛影深，长河渐落晓星沉”营造出幽静、神秘的想象空间。',
    sigs: ['tb4_tixilinbi#0#prev', 'tb4_change#0#next']
  },

  /* ===== 三、根据所学内容完成练习（1—5） ===== */
  {
    id: 'wb-3-1', type: 'fill', cat: 'text', lessons: ['t_pangu', 'tb4_jingwei', 't_nvwa', 't_puluo'], src: '三、1',
    stem: '{0}开辟了天地；{1}化作精卫，把树枝和石子投入东海；{2}炼石补天，无私奉献。为了造福人类，{3}“盗”取火种，甘愿受尽苦难。',
    answers: [['盘古'], ['女娃', '炎帝之少女', '炎帝的小女儿'], ['女娲'], ['普罗米修斯']],
    explain: '《盘古开天地》中盘古开辟天地；《精卫填海》中炎帝的小女儿女娃溺水后化作精卫；《女娲补天》中女娲炼五色石补天；《普罗米修斯》中普罗米修斯为人类“盗”取火种。'
  },
  {
    id: 'wb-3-2', type: 'fill', cat: 'text', lessons: ['t_ximai'], src: '三、2',
    stem: '《蟋蟀的住宅》的作者怀着对蟋蟀的喜爱之情，真实生动地介绍了蟋蟀{0}和{1}。',
    answers: [['住宅的特点', '住宅特点', '蟋蟀住宅的特点'], ['住宅的建造过程', '怎样建造住宅', '如何建造住宅', '建造住宅的过程', '住宅是怎样建造的', '怎样挖掘住宅', '如何挖掘住宅', '住宅的挖掘过程', '建造的过程', '建造过程']],
    explain: '法国法布尔的《蟋蟀的住宅》主要写了蟋蟀住宅的特点（选址、外部、内部）和蟋蟀是怎样建造住宅的。'
  },
  {
    id: 'wb-3-3a', type: 'fill', cat: 'text', lessons: ['t_tianji'], src: '三、3',
    stem: '《田忌赛马》中马的出场方式是：{0}对齐威王的上等马，{1}对齐威王的中等马，{2}对齐威王的下等马。',
    answers: [['下等马'], ['上等马'], ['中等马']],
    explain: '孙膑先观察发现大家的马脚力相差不多，都能分成上、中、下三等，于是建议田忌用下等马对上等马、上等马对中等马、中等马对下等马，三局两胜。'
  },
  {
    id: 'wb-3-3b', type: 'short', cat: 'text', lessons: ['t_tianji'], src: '三、3',
    stem: '《田忌赛马》中，田忌听取孙膑的建议后取得了胜利。通过这个故事，我们明白了一个道理：',
    ref: '遇到问题要善于观察、善于听取别人的意见，合理安排，扬长避短，才能取得胜利。',
    explain: '参考答案不唯一，意思对即可。关键词：善于听取意见、合理安排、扬长避短。'
  },
  {
    id: 'wb-3-4', type: 'short', cat: 'text', lessons: ['t_niuhe'], src: '三、4',
    stem: '《牛和鹅》一文借助金奎叔的话告诉我们一个道理：',
    ref: '从不同的角度看待周围的事物，会得到不同的结果。不要因为对方看起来强大就害怕，要相信自己，勇敢面对。',
    explain: '参考答案不唯一，意思对即可。关键词：换角度看待事物、不害怕、勇敢面对。'
  },
  {
    id: 'wb-3-5', type: 'fill', cat: 'text', lessons: ['t_laohu'], src: '三、5',
    stem: '《一只窝囊的大老虎》讲述了作者童年时在班级演出中扮演老虎的故事，按照写作顺序，文章内容可分为四部分：期待参加文艺表演、{0}、{1}、演出后寻找失败的原因及内心有困惑。',
    answers: [['排练节目', '排练', '参加排练', '排练时', '排练的过程', '认真排练'], ['上台演出', '上台表演', '正式演出', '演出时', '上台演出时', '上台']],
    explain: '课文按照“期待参加文艺表演—排练节目—上台演出—演出后寻找失败的原因及内心有困惑”的顺序来写。'
  },

  /* ===== 三、选择题（6—11） ===== */
  {
    id: 'wb-3-6', type: 'choice', cat: 'choice', lessons: ['t_guanchao', 't_zhouenlai', 't_bianfu', 't_maque'], src: '三、6',
    stem: '下列说法正确的一项是（　　）',
    options: [
      '《观潮》一文按照潮来时、潮来前、潮去后的顺序，描写了钱塘江大潮的雄伟景象。',
      '周恩来目睹了国人在巡警局前受辱后，立下了“为中华之崛起而读书”的志向。',
      '蝙蝠夜里能安全飞行，是因为它的眼睛能在黑暗中看清障碍物。',
      '《麻雀》一文中写老麻雀“浑身发抖，发出嘶哑的声音”，老麻雀“浑身发抖”是天气寒冷导致的。'
    ],
    answer: 1,
    explain: 'A 错：《观潮》是按“潮来前—潮来时—潮去后”的顺序写的。C 错：蝙蝠夜里飞行靠的是嘴和耳朵配合探路，不是眼睛。D 错：老麻雀浑身发抖是因为面对猎狗时紧张、害怕，更是伟大的母爱让它奋不顾身。B 正确。'
  },
  {
    id: 'wb-3-7', type: 'choice', cat: 'choice', lessons: ['t_tuoluo', 't_fanxing', 'tb4_jingwei', 't_pangu', 't_nvwa', 't_puluo'], src: '三、7',
    stem: '下列说法有误的一项是（　　）',
    options: [
      '《陀螺》一文告诉我们“人不可貌相，海水不可斗量”的道理。',
      '《繁星》的作者是巴金，文章描写了作者在不同地方看繁星的感受，表达了对繁星的喜爱和眷恋。',
      '“炎帝之少女”中，“炎帝”是传说中上古时期的部落首领，“少女”的意思是年轻的女孩。',
      '神话充满了神奇的想象，而且故事中的人物个性鲜明。'
    ],
    answer: 2,
    explain: 'C 错：“炎帝之少女”中的“少女”指小女儿，不是“年轻的女孩”。A、B、D 的说法都正确。'
  },
  {
    id: 'wb-3-8', type: 'choice', cat: 'choice', lessons: ['t_qiuwan', 't_doujia', 't_fangmaozi', 't_yanan'], src: '三、8',
    stem: '下列说法有误的一项是（　　）',
    options: [
      '《秋晚的江上》一诗主要描绘了归鸟、斜阳、芦苇这几种景物，构成了一幅瑰丽的秋江晚景图。',
      '在《一个豆荚里的五粒豆》中，那粒钻进窗子下面“长满了青苔的裂缝里”的豌豆，之所以能带给生病的小女孩生机和活力，主要是因为它实现了自己“要飞到广阔的世界里去”的梦想。',
      '《方帽子店》告诉我们不能因循守旧，要敢于创新，勇于接受新事物。',
      '《延安，我把你追寻》以“追寻”为线索，追忆、歌颂并呼唤延安精神。'
    ],
    answer: 1,
    explain: 'B 错：那粒豌豆落在窗下长满青苔的裂缝里，生根、发芽、开花，让生病的小女孩看到了生命的力量和希望，才带给她生机和活力；并不是因为它实现了“飞到广阔的世界里去”的梦想。A、C、D 正确。'
  },
  {
    id: 'wb-3-9', type: 'choice', cat: 'choice', lessons: ['tb4_mujiangyin', 'tb4_tixilinbi', 'tb4_xuemei'], src: '三、9',
    stem: '下列说法有误的一项是（　　）',
    options: [
      '《暮江吟》中“露似真珠”“月似弓”两处比喻的使用，生动地描绘出了景色的美妙。',
      '《题西林壁》是苏轼写在庐山西林寺墙壁上的一首七言绝句，是他遍游庐山后的题咏。',
      '“横看成岭侧成峰，远近高低各不同”告诉我们，从不同的角度观察事物，得到的结果也会不同。',
      '《雪梅》中，诗人难以评议雪、梅的高下，是因为它们都认为自己占尽春色，谁也不肯服输，诗人怕评议不好得罪它们。'
    ],
    answer: 3,
    explain: 'D 错：诗人难以评议雪和梅的高下，是因为它们各有所长——梅不如雪白，雪不如梅香；“怕评议不好得罪它们”理解错误。A、B、C 正确。'
  },
  {
    id: 'wb-3-10', type: 'choice', cat: 'choice', lessons: ['s_shuxie', 's_wenti', 's_xieshi', 's_guancha'], src: '三、10',
    stem: '下列说法不正确的一项是（　　）',
    options: [
      '书写时，字和字之间的距离要差不多，而字和标点符号之间不需要保持一定的距离。',
      '阅读时，我们不仅要试着从不同角度提出问题，还要筛选出最值得思考的问题，以加深对文章的理解。',
      '写一件事时，要把事情的起因、经过、结果写清楚。',
      '观察日记主要记录观察对象的变化，还可写观察的过程，以及观察者当时的想法和心情，最好能附上图画或照片。'
    ],
    answer: 0,
    explain: 'A 错：书写时字距要均匀，字和标点符号之间也要保持合适的距离，不能挤在一起。B、C、D 的说法都正确。'
  },
  {
    id: 'wb-3-11', type: 'choice', cat: 'choice', lessons: ['s_pizhu'], src: '三、11',
    stem: '下列关于作批注的说法不正确的一项是（　　）',
    options: [
      '读文章时，遇到写得好的地方、有疑问的地方、有启发的地方等，随时都可以作批注。',
      '同一篇文章的同一个地方，如果两名同学的批注不一样，一定有一名同学的批注是错误的。',
      '作批注的方法多种多样。可以标画出相应的词句，也可以在旁边的空白处简单写写自己的批语。',
      '读完文章，作完批注，再重新读一下文章和批注，可以加深对文章的理解。'
    ],
    answer: 1,
    explain: 'B 错：每个人阅读的感受和角度不同，批注也会不一样，不一定有对错，这种说法太绝对。A、C、D 都正确。'
  },

  /* ===== 三、判断题（12） ===== */
  {
    id: 'wb-3-12-1', type: 'judge', cat: 'judge', lessons: ['t_ximai'], src: '三、12（1）',
    stem: '《蟋蟀的住宅》一文中，作者把蟋蟀比作人，把蟋蟀的巢穴比作人的住宅，这样写增强了故事性，削弱了文章的科学性。',
    answer: false,
    explain: '×。这样写运用了拟人的手法，把蟋蟀当作人来写，让文章生动形象、富有情趣，并没有削弱科学性；作者对蟋蟀住宅的观察和描写仍然十分准确、细致。'
  },
  {
    id: 'wb-3-12-2', type: 'judge', cat: 'judge', lessons: ['tb4_xiarijueju'], src: '三、12（2）',
    stem: '《夏日绝句》这首诗赞美了项羽宁死不屈的气概。',
    answer: true,
    explain: '√。李清照借“至今思项羽，不肯过江东”赞美项羽宁死不屈的气概，也讽刺了南宋统治者苟且偷生。'
  },
  {
    id: 'wb-3-12-3', type: 'judge', cat: 'judge', lessons: ['t_patiandu'], src: '三、12（3）',
    stem: '要按照一定的顺序写事情，如《爬天都峰》一文是按照爬山前、爬山中、爬上峰顶后的顺序来写的。',
    answer: true,
    explain: '√。《爬天都峰》按照爬山前、爬山中、爬上峰顶后的顺序，把事情的起因、经过、结果写清楚了。'
  },
  {
    id: 'wb-3-12-4', type: 'judge', cat: 'judge', lessons: ['t_yiheyuan'], src: '三、12（4）',
    stem: '《颐和园》一文中，作者按照游览顺序，先后描写了在长廊、万寿山脚下、万寿山上、昆明湖看到的景色。',
    answer: true,
    explain: '√。《颐和园》按游览顺序写：长廊→万寿山脚下→登上万寿山→昆明湖，条理清楚。'
  }
];

/* ---------- 权威拓展：依据 2024 人教版四上课本古诗原文、注释、译文与日积月累编写 ---------- */
const JY_EXTRA = [
  {
    id: 'ex-u-01', type: 'fill', cat: 'understand', lessons: ['tb4_mujiangyin'], src: '理解性默写·暮江吟', auto: true,
    stem: '《暮江吟》中描写夕阳斜照江面，江水一半碧绿、一半火红的诗句是：“一道残阳铺水中，{0}。”',
    answers: [['半江瑟瑟半江红']],
    explain: '白居易《暮江吟》：一道残阳铺水中，半江瑟瑟半江红。可怜九月初三夜，露似真珠月似弓。“瑟瑟”在这里指江水呈现碧绿色。'
  },
  {
    id: 'ex-u-02', type: 'fill', cat: 'understand', lessons: ['tb4_tixilinbi'], src: '理解性默写·题西林壁', auto: true,
    stem: '《题西林壁》中写出“看不清庐山的真正面目，是因为自己身处山中”的诗句是：“不识庐山真面目，{0}。”',
    answers: [['只缘身在此山中']],
    explain: '苏轼《题西林壁》：横看成岭侧成峰，远近高低各不同。不识庐山真面目，只缘身在此山中。“缘”是因为。'
  },
  {
    id: 'ex-u-03', type: 'fill', cat: 'understand', lessons: ['tb4_xuemei'], src: '理解性默写·雪梅', auto: true,
    stem: '《雪梅》中说明梅花和雪花各有长处的诗句是：“梅须逊雪三分白，{0}。”',
    answers: [['雪却输梅一段香']],
    explain: '卢钺《雪梅》：梅雪争春未肯降，骚人阁笔费评章。梅须逊雪三分白，雪却输梅一段香。“逊”是不及、比不上。'
  },
  {
    id: 'ex-u-04', type: 'fill', cat: 'understand', lessons: ['tb4_liangzhouci'], src: '理解性默写·凉州词', auto: true,
    stem: '《凉州词》中描写将士出征前畅饮美酒、琵琶声催促出征的诗句是：“葡萄美酒夜光杯，{0}。”',
    answers: [['欲饮琵琶马上催']],
    explain: '王翰《凉州词》：葡萄美酒夜光杯，欲饮琵琶马上催。醉卧沙场君莫笑，古来征战几人回？“催”在这里指琵琶声催促出征。'
  },
  {
    id: 'ex-u-05', type: 'fill', cat: 'understand', lessons: ['tb4_chusai'], src: '理解性默写·出塞', auto: true,
    stem: '《出塞》中写出边关历史悠久、远征将士至今未归的诗句是：“秦时明月汉时关，{0}。”',
    answers: [['万里长征人未还']],
    explain: '王昌龄《出塞》：秦时明月汉时关，万里长征人未还。但使龙城飞将在，不教胡马度阴山。'
  },
  {
    id: 'ex-u-06', type: 'fill', cat: 'understand', lessons: ['tb4_xiarijueju'], src: '理解性默写·夏日绝句', auto: true,
    stem: '《夏日绝句》中借项羽宁死不逃回江东的史实，讽刺统治者苟且偷生的诗句是：“至今思项羽，{0}。”',
    answers: [['不肯过江东']],
    explain: '李清照《夏日绝句》：生当作人杰，死亦为鬼雄。至今思项羽，不肯过江东。'
  },
  {
    id: 'ex-u-07', type: 'fill', cat: 'understand', lessons: ['tb4_zengliujingwen'], src: '理解性默写·赠刘景文', auto: true,
    stem: '《赠刘景文》中诗人勉励朋友珍惜大好时光的诗句是：“一年好景君须记，{0}。”',
    answers: [['最是橙黄橘绿时']],
    explain: '苏轼《赠刘景文》：荷尽已无擎雨盖，菊残犹有傲霜枝。一年好景君须记，最是橙黄橘绿时。“橙黄橘绿时”指秋末冬初。'
  },
  {
    id: 'ex-u-08', type: 'fill', cat: 'understand', lessons: ['tb4_change'], src: '理解性默写·嫦娥', auto: true,
    stem: '《嫦娥》中描写嫦娥在月宫中夜夜孤单的诗句是：“嫦娥应悔偷灵药，{0}。”',
    answers: [['碧海青天夜夜心']],
    explain: '李商隐《嫦娥》：云母屏风烛影深，长河渐落晓星沉。嫦娥应悔偷灵药，碧海青天夜夜心。'
  },
  {
    id: 'ex-u-09', type: 'fill', cat: 'understand', lessons: ['tb4_huangghelou'], src: '理解性默写·黄鹤楼送孟浩然之广陵', auto: true,
    stem: '《黄鹤楼送孟浩然之广陵》中写友人乘坐的船渐渐消失，只见长江向天边奔流的诗句是：“孤帆远影碧空尽，{0}。”',
    answers: [['唯见长江天际流']],
    explain: '李白《黄鹤楼送孟浩然之广陵》：故人西辞黄鹤楼，烟花三月下扬州。孤帆远影碧空尽，唯见长江天际流。'
  },
  {
    id: 'ex-u-10', type: 'fill', cat: 'understand', lessons: ['tb4_biedongda'], src: '理解性默写·别董大', auto: true,
    stem: '《别董大》中描写送别时黄云蔽天、北风呼啸、大雪纷飞的诗句是：“千里黄云白日曛，{0}。”',
    answers: [['北风吹雁雪纷纷']],
    explain: '高适《别董大》：千里黄云白日曛，北风吹雁雪纷纷。莫愁前路无知己，天下谁人不识君？“曛”指昏暗。'
  },
  {
    id: 'ex-r-01', type: 'fill', cat: 'riji', lessons: ['tb4_rj_life'], src: '情境运用·日积月累', auto: true,
    stem: '机会一旦错过就很难再来，正如古人所说：“机不可失，{0}。”',
    answers: [['时不再来']],
    explain: '第七单元日积月累：“机不可失，时不再来。”意思是好的时机不可放过，错失的机会不会再来。'
  },
  {
    id: 'ex-r-02', type: 'fill', cat: 'riji', lessons: ['tb4_rj_life'], src: '情境运用·日积月累', auto: true,
    stem: '“仁者见仁，{0}。”面对同一件事，不同的人往往有不同的看法。',
    answers: [['智者见智']],
    explain: '第七单元日积月累：“仁者见仁，智者见智。”指对同一个问题，各人从不同角度有不同的见解。'
  },
  {
    id: 'ex-r-03', type: 'fill', cat: 'riji', lessons: ['tb4_rj_life'], src: '情境运用·日积月累', auto: true,
    stem: '“知无不言，{0}。”这句话的意思是：知道的就毫无保留地说出来，要说就把它说完。',
    answers: [['言无不尽']],
    explain: '第七单元日积月累：“知无不言，言无不尽。”意思是知道的无不说出来，要说就都说尽。'
  },
  {
    id: 'ex-r-04', type: 'fill', cat: 'riji', lessons: ['tb4_rj_study'], src: '情境运用·日积月累', auto: true,
    stem: '“智能之士，{0}，不问不知。”这句话告诉我们：即使聪明的人，也要学习、提问才能有所成就。',
    answers: [['不学不成']],
    explain: '第一单元日积月累（王充）：“智能之士，不学不成，不问不知。”意思是再聪明的人，不学习也不会有成就，不提问就不会知道。'
  }
];

/* ---------- 自动生成：按课文补齐古诗接句、日积月累填空 ---------- */
function jyBuildAuto() {
  var out = [];
  if (typeof TB4A === 'undefined') return out;

  /* 1) 古诗接句：四句诗三组上下句，每组“给上句填下句”“给下句填上句”各一题；
        已经被照片原题覆盖的用 sigs 跳过，避免重复。 */
  var covered = {};
  JY_WORKBOOK.forEach(function (q) { (q.sigs || []).forEach(function (s) { covered[s] = 1; }); });
  (TB4A.poems || []).forEach(function (p) {
    if (!p || p.type === '文言文' || !p.lines || p.lines.length < 2) return;
    var lines = p.lines, full = lines.join('');
    for (var i = 0; i < lines.length - 1; i++) {
      var a = lines[i], b = lines[i + 1];
      var aEnd = (a.match(/[，。！？；、]+$/) || ['，'])[0];
      var aText = a.slice(0, a.length - aEnd.length);
      var bEnd = (b.match(/[，。！？；、]+$/) || ['。'])[0];
      var bText = b.slice(0, b.length - bEnd.length);
      // 出句若是句中逗号，单独成题时省掉末尾逗号，避免“____，”悬空
      var tail = /[。！？；]/.test(bEnd) ? bEnd : '';
      var bGiven = /[，、]$/.test(b) ? b.slice(0, -1) : b;
      var dirs = [
        { dir: 'next', stem: a + '{0}' + tail, ans: bText },
        { dir: 'prev', stem: '{0}' + aEnd + bGiven, ans: aText }
      ];
      dirs.forEach(function (d) {
        var sig = p.id + '#' + i + '#' + d.dir;
        if (covered[sig]) return;
        out.push({
          id: 'auto-' + p.id + '-' + i + '-' + d.dir,
          type: 'fill', cat: 'poem', lessons: [p.id], src: '古诗接句·' + p.title, auto: true,
          stem: d.stem, answers: [[d.ans]],
          explain: '《' + p.title + '》[' + p.dynasty + ']' + p.author + '：' + full
        });
      });
    }
  });

  /* 2) 日积月累：两分句的上下句互填；三分句的挖其中一个分句；原题已全覆盖的跳过。 */
  var rjCovered = {};
  JY_WORKBOOK.forEach(function (q) { (q.sigs || []).forEach(function (s) { rjCovered[s] = 1; }); });
  (TB4A.riji || []).forEach(function (g) {
    (g.items || []).forEach(function (it, idx) {
      var raw = it.t || '';
      var clean = raw.replace(/[。！？]+$/, '');
      var parts = clean.split(/[，；]/);
      if (parts.length < 2) return;
      var endPunct = (raw.match(/[。！？]+$/) || ['。'])[0];
      function skip(k) { return rjCovered[g.id + '#' + raw + '#' + k]; }
      var exp = '日积月累' + (it.src ? '（' + it.src + '）' : '') + '：' + raw;
      if (parts.length === 2) {
        var a = parts[0], b = parts[1];
        var cands = [
          { key: 'next', stem: a + '，{0}' + endPunct, ans: b },
          { key: 'prev', stem: '{0}，' + b + endPunct, ans: a }
        ];
        cands.forEach(function (c) {
          if (skip(c.key)) return;
          out.push({
            id: 'auto-' + g.id + '-' + idx + '-' + c.key,
            type: 'fill', cat: 'riji', lessons: [g.id], src: '日积月累·' + g.kind, auto: true,
            stem: c.stem, answers: [[c.ans]], explain: exp
          });
        });
      } else if (parts.length === 3) {
        if (skip('cov')) return;
        // 挖去其中 1 个分句，其余给出
        for (var k = 1; k <= 2; k++) {
          if (skip('blank' + k)) continue;
          var stemParts = parts.map(function (x, j) { return j === k ? '{0}' : x; });
          out.push({
            id: 'auto-' + g.id + '-' + idx + '-b' + k,
            type: 'fill', cat: 'riji', lessons: [g.id], src: '日积月累·' + g.kind, auto: true,
            stem: stemParts.join('，') + endPunct, answers: [[parts[k]]], explain: exp
          });
        }
      }
    });
  });

  /* 3) 文言文逐句填空：按课本原文逐句挖空（精卫填海 7 句、王戎不取道旁李 9 句） */
  var WENYAN_CLAUSES = {
    tb4_jingwei: ['炎帝之少女', '名曰女娃', '女娃游于东海', '溺而不返', '故为精卫', '常衔西山之木石', '以堙于东海'],
    tb4_wangrong: ['王戎七岁', '尝与诸小儿游', '看道边李树多子折枝', '诸儿竞走取之', '唯戎不动', '人问之', '树在道边而多子', '此必苦李', '信然']
  };
  (TB4A.poems || []).forEach(function (p) {
    if (p.type !== '文言文') return;
    var clauses = WENYAN_CLAUSES[p.id]; if (!clauses) return;
    var full = (p.lines || []).join('');
    clauses.forEach(function (clause, ci) {
      var at = full.indexOf(clause);
      if (at < 0) return;
      out.push({
        id: 'auto-' + p.id + '-c' + ci,
        type: 'fill', cat: 'wenyan', lessons: [p.id], src: '文言文逐句·' + p.title, auto: true,
        stem: full.slice(0, at) + '{0}' + full.slice(at + clause.length),
        answers: [[clause]],
        explain: '《' + p.title + '》（' + p.author + '）：' + full
      });
    });
  });

  /* 4) 字词释义选择题：全部来自课本古诗文注释（TB4A.poems[].notes） */
  var notePool = [], noteIdx = 0;
  (TB4A.poems || []).forEach(function (p) {
    (p.notes || []).forEach(function (n) {
      notePool.push({ id: 'auto-note-' + p.id + '-' + (noteIdx++), w: n.w, m: n.m, title: p.title, pid: p.id });
    });
  });
  notePool.forEach(function (n) {
    var wrong = [], used = {};
    used[n.m] = 1;
    var cands = notePool.slice();
    for (var i = cands.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = cands[i]; cands[i] = cands[j]; cands[j] = t; }
    for (var c = 0; c < cands.length && wrong.length < 3; c++) {
      var x = cands[c];
      if (used[x.m]) continue;
      used[x.m] = 1; wrong.push(x.m);
    }
    if (wrong.length < 3) return;
    var opts = [n.m].concat(wrong);
    for (var s = opts.length - 1; s > 0; s--) { var r = Math.floor(Math.random() * (s + 1)), tmp = opts[s]; opts[s] = opts[r]; opts[r] = tmp; }
    out.push({
      id: n.id, type: 'choice', cat: 'note', lessons: [n.pid],
      src: '字词释义·' + n.title, auto: true,
      stem: '《' + n.title + '》中“' + n.w + '”是什么意思？',
      options: opts, answer: opts.indexOf(n.m),
      explain: '《' + n.title + '》中“' + n.w + '”的意思是：' + n.m + '。'
    });
  });

  /* 5) 文学常识选择题：课本 10 首古诗的作者 */
  var poemOnly = (TB4A.poems || []).filter(function (p) { return p.type && p.type.indexOf('诗') >= 0; });
  var authors = [];
  poemOnly.forEach(function (p) { if (authors.indexOf(p.author) < 0) authors.push(p.author); });
  poemOnly.forEach(function (p) {
    var wrong = [], used = {}; used[p.author] = 1;
    var cands = authors.slice();
    for (var i = cands.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = cands[i]; cands[i] = cands[j]; cands[j] = t; }
    for (var c = 0; c < cands.length && wrong.length < 3; c++) {
      if (used[cands[c]]) continue;
      used[cands[c]] = 1; wrong.push(cands[c]);
    }
    if (wrong.length < 3) return;
    var opts = [p.author].concat(wrong);
    for (var s = opts.length - 1; s > 0; s--) { var r = Math.floor(Math.random() * (s + 1)), tmp = opts[s]; opts[s] = opts[r]; opts[r] = tmp; }
    out.push({
      id: 'auto-author-' + p.id, type: 'choice', cat: 'author', lessons: [p.id],
      src: '文学常识·' + p.title, auto: true,
      stem: '《' + p.title + '》的作者是（　　）',
      options: opts, answer: opts.indexOf(p.author),
      explain: '《' + p.title + '》是[' + p.dynasty + ']' + p.author + '的作品。'
    });
  });

  return out;
}

/* 老师提供的 2026 期末综合情境卷（data_final2026.js）与期末字词三轮默写（data_words3.js）追加在最后，前 189 题顺序保持不变以兼容旧作业码 */
const JY_BANK = JY_WORKBOOK.concat(JY_EXTRA, jyBuildAuto(), (typeof JY_FINAL !== 'undefined' ? JY_FINAL : []), (typeof JY_WORDS3 !== 'undefined' ? JY_WORDS3 : []));

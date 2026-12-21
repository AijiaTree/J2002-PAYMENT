/* ===== 可修改的选项清单 =====
   区域来自《ROAD NAME WITH PART》分区图；工作类别为初稿，可增删。
   每项都有中文 zh 和英文 en。改完保存、推送到 GitHub 即生效。 */
window.LISTS = {
  /* 区域分组 */
  areaGroups: [
    { id: 'road', zh: '道路', en: 'Roads',
      items: [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,28,29,30,31,32,33,34,35].map(n => 'ROAD ' + n) },
    { id: 'ra', zh: '环岛', en: 'Roundabouts', items: Array.from({length: 12}, (_, i) => 'RA ' + (i + 1)) },
    { id: 'ta', zh: 'TA', en: 'TA', items: ['TA 01', 'TA 02'] },
    { id: 'site', zh: '场区设施', en: 'Site facilities',
      items: ['Site Office', 'Office Road', 'Store Area', 'Rest Area', 'Military Area'] }
  ],
  /* 有分段（PART）的道路 */
  parts: {
    'ROAD 1': ['PART-01', 'PART-02', 'PART-03', 'PART-04'],
    'ROAD 2': ['PART-01', 'PART-02'],
    'ROAD 3': ['PART-01', 'PART-02'],
    'ROAD 4': ['PART-01', 'PART-02', 'PART-03', 'PART-04', 'PART-05', 'PART-06'],
    'ROAD 21': ['21-A', '21-B']
  },
  /* 工作类别（不对应成本代码，只描述在干什么） */
  cats: [
    { id: 'sew_pipe',  zh: '污水管道',       en: 'Sewer pipeline' },
    { id: 'sew_mh',    zh: '污水检查井',     en: 'Sewer manhole' },
    { id: 'swd_pipe',  zh: '雨水管道',       en: 'Storm water pipeline' },
    { id: 'swd_mh',    zh: '雨水检查井',     en: 'Storm water manhole' },
    { id: 'excav',     zh: '土方开挖',       en: 'Excavation' },
    { id: 'backfill',  zh: '回填压实',       en: 'Backfill & compaction' },
    { id: 'grading',   zh: '场地平整',       en: 'Site levelling / grading' },
    { id: 'road_base', zh: '道路基层',       en: 'Road sub-base / base' },
    { id: 'temp_road', zh: '临时道路',       en: 'Temporary road' },
    { id: 'water',     zh: '洒水降尘',       en: 'Water spraying / dust control' },
    { id: 'handling',  zh: '材料倒运装卸',   en: 'Material handling / loading' },
    { id: 'lifting',   zh: '吊装',           en: 'Lifting' },
    { id: 'dewater',   zh: '降水排水',       en: 'Dewatering' },
    { id: 'power',     zh: '临时供电',       en: 'Temporary power' },
    { id: 'rebar',     zh: '钢筋加工',       en: 'Rebar fabrication' },
    { id: 'concrete',  zh: '混凝土施工',     en: 'Concrete works' },
    { id: 'temp_fac',  zh: '临时设施',       en: 'Temporary facilities' },
    { id: 'fuel',      zh: '加油供油',       en: 'Fuel supply' },
    { id: 'cleaning',  zh: '场地清理',       en: 'Site cleaning' },
    { id: 'other',     zh: '其他',           en: 'Other' }
  ],
  /* 故障部位 */
  bdParts: [
    { id: 'engine',   zh: '发动机',     en: 'Engine' },
    { id: 'hydraulic',zh: '液压',       en: 'Hydraulic' },
    { id: 'tyre',     zh: '轮胎/履带',  en: 'Tyre / track' },
    { id: 'electric', zh: '电气',       en: 'Electrical' },
    { id: 'other',    zh: '其他',       en: 'Other' }
  ],
  /* 默认上班时间 */
  defaultBlocks: { am: ['06:30', '11:30'], pm: ['13:00', '18:00'], nt: ['', ''] },
  /* 结算：每天 10 小时，每周 60 小时，每月 260 小时 */
  hoursPer: { Daily: 10, Weekly: 60, Monthly: 260 },
  project: 'J2002 Jumeirah'
};

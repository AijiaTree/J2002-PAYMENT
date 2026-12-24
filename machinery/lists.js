/* ===== 可修改的选项清单 =====
   位置来自 ZONE 图纸和 ROAD NAME WITH PART 分区图；工作类别为初稿，可增删。
   每项都有中文 zh 和英文 en。改完保存、推送到 GitHub 即生效。 */
window.LISTS = {
  /* 操作手点选的位置：Zone / Phase / 场区（来自 ZONE 图纸）。
     roads = 这一块包含的道路（来自 ROAD NAME WITH PART，目测对照的初稿，可改），工长补细位置时优先显示。 */
  zones: [
    { id: 'Z01', name: 'Zone 01', sub: 'Phase 2A / 2B',
      roads: ['ROAD 4', 'ROAD 5', 'ROAD 6', 'ROAD 7', 'ROAD 8', 'ROAD 9', 'RA 1', 'RA 2', 'RA 3', 'RA 4'] },
    { id: 'Z02', name: 'Zone 02', sub: 'Phase 1A / 1B / 1C',
      roads: ['ROAD 1', 'ROAD 19', 'ROAD 20', 'ROAD 21', 'ROAD 22', 'ROAD 23', 'ROAD 25', 'RA 9', 'RA 11', 'RA 12'] },
    { id: 'P3B', name: 'Phase 3B', sub: '3B / 3B-A-1', roads: 'GREEN' },
    { id: 'P4A', name: 'Phase 4A', sub: '4A-1 / 4A-2', roads: 'GREEN' },
    { id: 'P4B', name: 'Phase 4B', sub: '', roads: 'GREEN' },
    { id: 'STORE', name: 'Store', sub: '', roads: [] },
    { id: 'PRECAST', name: 'Precast', sub: '', roads: [] }
  ],
  /* 绿色区域（Priority 3）的道路，3B/4A/4B 共用 */
  greenRoads: ['ROAD 2', 'ROAD 3', 'ROAD 10', 'ROAD 11', 'ROAD 12', 'ROAD 13', 'ROAD 14', 'ROAD 15', 'ROAD 16', 'ROAD 17', 'ROAD 18', 'ROAD 24',
    'ROAD 28', 'ROAD 29', 'ROAD 30', 'ROAD 31', 'ROAD 32', 'ROAD 33', 'ROAD 34', 'ROAD 35', 'RA 5', 'RA 6', 'RA 7', 'RA 8', 'RA 10', 'TA 01', 'TA 02'],
  /* 全部道路（工长选“其他道路”时用） */
  allRoads: [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,28,29,30,31,32,33,34,35].map(n => 'ROAD ' + n)
    .concat(Array.from({length: 12}, (_, i) => 'RA ' + (i + 1)), ['TA 01', 'TA 02']),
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
  project: 'J2002 Jumeirah',
  /* 每周休息日（0 = 周日）和公共假期：休息日没填不算缺报，月度表标灰；如果开工，照常按小时单价计费 */
  restDays: [0],
  holidays: ['2026-12-02', '2026-12-03'],
  /* 已锁定的月份（导出打印后锁定，改动要管理员解锁） */
  locked: [],
  /* 看板“机型”筛选：按机械名称自动归类 */
  mgroups: [
    { id: 'earth', zh: '土方机械', en: 'Earthmoving', re: /excavator|loader|grader|roller|back ?hoe|dozer|bobcat|compactor/i },
    { id: 'lift',  zh: '起重设备', en: 'Lifting',     re: /crane|hiab|telehandler|forklift|manlift|boom/i },
    { id: 'veh',   zh: '车辆',     en: 'Vehicles',    re: /tanker|truck|tipper|trailer|bus|pick ?up/i },
    { id: 'pump',  zh: '泵 / 发电机', en: 'Pumps & generators', re: /pump|generator|compressor|light tower/i },
    { id: 'small', zh: '小型设备', en: 'Small plant', re: /./ }
  ]
};
/* 管理员在“设置”页改过的内容会存进数据库，打开网站时覆盖上面的默认值 */
window.SETTING_KEYS = ['zones', 'cats', 'bdParts', 'defaultBlocks', 'hoursPer', 'restDays', 'holidays', 'locked'];

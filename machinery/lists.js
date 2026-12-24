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
  /* 工作类别（两步点选）：第一步 = 给什么干的，第二步 = 干的什么活。
     每个第二步对应一个成本三级代码 code（工长看不到，导出分析数据时带出）。来源：机械工作类别话术与成本代码对照表。 */
  work: [{"id": "SWD", "zh": "雨水管", "en": "Storm water", "group": "pipe", "items": [{"id": "1016-SWD-02", "code": "1016-SWD-02", "zh": "埋管子", "en": "Lay pipe"}, {"id": "1016-SWD-04", "code": "1016-SWD-04", "zh": "做人孔 / 装阀门", "en": "Manhole / valve"}, {"id": "1016-SWD-05", "code": "1016-SWD-05", "zh": "垫沙 / 包封", "en": "Bedding & surround"}]}, {"id": "SEW", "zh": "污水管", "en": "Sewer", "group": "pipe", "items": [{"id": "1016-SEW-01", "code": "1016-SEW-01", "zh": "拆旧管", "en": "Remove old pipe"}, {"id": "1016-SEW-02", "code": "1016-SEW-02", "zh": "埋管子", "en": "Lay pipe"}, {"id": "1016-SEW-04", "code": "1016-SEW-04", "zh": "做人孔 / 装阀门", "en": "Manhole / valve"}, {"id": "1016-SEW-05", "code": "1016-SEW-05", "zh": "垫沙 / 包封", "en": "Bedding & surround"}]}, {"id": "PW", "zh": "饮用水管", "en": "Potable water", "group": "pipe", "items": [{"id": "1016-PW-02", "code": "1016-PW-02", "zh": "埋管子", "en": "Lay pipe"}, {"id": "1016-PW-04", "code": "1016-PW-04", "zh": "做人孔 / 装阀门", "en": "Manhole / valve"}, {"id": "1016-PW-05", "code": "1016-PW-05", "zh": "垫沙 / 包封", "en": "Bedding & surround"}]}, {"id": "IRR", "zh": "灌溉管", "en": "Irrigation", "group": "pipe", "items": [{"id": "1016-IRR-01", "code": "1016-IRR-01", "zh": "拆旧管", "en": "Remove old pipe"}, {"id": "1016-IRR-02", "code": "1016-IRR-02", "zh": "埋管子", "en": "Lay pipe"}, {"id": "1016-IRR-04", "code": "1016-IRR-04", "zh": "做人孔 / 装阀门", "en": "Manhole / valve"}, {"id": "1016-IRR-05", "code": "1016-IRR-05", "zh": "包混凝土", "en": "Concrete surround"}]}, {"id": "FF", "zh": "消防管", "en": "Fire fighting", "group": "pipe", "items": [{"id": "1016-FF-02", "code": "1016-FF-02", "zh": "埋管子", "en": "Lay pipe"}, {"id": "1016-FF-04", "code": "1016-FF-04", "zh": "做人孔 / 装阀门", "en": "Manhole / valve"}, {"id": "1016-FF-05", "code": "1016-FF-05", "zh": "垫沙 / 包封", "en": "Bedding & surround"}]}, {"id": "ELE", "zh": "电力电缆", "en": "Electrical", "group": "pipe", "items": [{"id": "1016-ELE-01", "code": "1016-ELE-01", "zh": "拆旧电缆", "en": "Remove old cable"}, {"id": "1016-ELE-06", "code": "1016-ELE-06", "zh": "挖电缆沟 / 回填", "en": "Cable trench"}, {"id": "1016-ELE-02", "code": "1016-ELE-02", "zh": "铺电缆管 / 变电站 / 接地", "en": "Ducts / substation / earthing"}, {"id": "1016-ELE-05", "code": "1016-ELE-05", "zh": "垫沙 / 包封", "en": "Bedding & surround"}]}, {"id": "RL", "zh": "路灯", "en": "Road lighting", "group": "pipe", "items": [{"id": "1016-RL-01", "code": "1016-RL-01", "zh": "拆旧灯杆", "en": "Remove old column"}, {"id": "1016-RL-06", "code": "1016-RL-06", "zh": "挖电缆沟", "en": "Cable trench"}, {"id": "1016-RL-02", "code": "1016-RL-02", "zh": "立灯杆", "en": "Install column"}, {"id": "1016-RL-04", "code": "1016-RL-04", "zh": "装配电箱", "en": "Feeder pillar"}, {"id": "1016-RL-05", "code": "1016-RL-05", "zh": "做基础 / 垫沙包封", "en": "Foundation / bedding"}]}, {"id": "TS", "zh": "交通信号灯", "en": "Traffic signal", "group": "pipe", "items": [{"id": "1016-TS-02", "code": "1016-TS-02", "zh": "做基础 / 安装", "en": "Foundation & install"}, {"id": "1016-TS-04", "code": "1016-TS-04", "zh": "做人孔", "en": "Manhole"}, {"id": "1016-TS-05", "code": "1016-TS-05", "zh": "垫沙 / 包封", "en": "Bedding & surround"}]}, {"id": "ICT", "zh": "通信", "en": "Telecom", "group": "pipe", "items": [{"id": "1016-ICT-01", "code": "1016-ICT-01", "zh": "铺管子", "en": "Lay duct"}, {"id": "1016-ICT-02", "code": "1016-ICT-02", "zh": "铺管线 / 报批", "en": "Ducts & cables"}, {"id": "1016-ICT-04", "code": "1016-ICT-04", "zh": "做通信井", "en": "Telecom manhole"}, {"id": "1016-ICT-05", "code": "1016-ICT-05", "zh": "垫沙 / 包封", "en": "Bedding & surround"}]}, {"id": "SD", "zh": "备用空管", "en": "Spare duct", "group": "pipe", "items": [{"id": "1016-SD-02", "code": "1016-SD-02", "zh": "埋管子", "en": "Lay duct"}, {"id": "1016-SD-04", "code": "1016-SD-04", "zh": "垫沙 / 包封", "en": "Bedding & surround"}]}, {"id": "DU", "zh": "DUSUP管", "en": "DUSUP pipe", "group": "pipe", "items": [{"id": "1016-DU-05", "code": "1016-DU-05", "zh": "盖保护板", "en": "Protection slab"}]}, {"id": "RP", "zh": "永久道路", "en": "Permanent road", "group": "road", "items": [{"id": "1016-RP-02", "code": "1016-RP-02", "zh": "铺基层（碎石）", "en": "Sub-base / road base"}, {"id": "1016-RP-04", "code": "1016-RP-04", "zh": "铺沥青底层", "en": "Asphalt base course"}, {"id": "1016-RP-06", "code": "1016-RP-06", "zh": "铺沥青面层", "en": "Asphalt wearing course"}, {"id": "1016-RP-07", "code": "1016-RP-07", "zh": "新旧路接缝", "en": "Joint to existing road"}, {"id": "1016-RP-08", "code": "1016-RP-08", "zh": "装路缘石", "en": "Kerbs"}, {"id": "1016-RP-09", "code": "1016-RP-09", "zh": "铺地砖", "en": "Paving blocks"}, {"id": "1016-RP-10", "code": "1016-RP-10", "zh": "画线 / 小路牌", "en": "Marking / small signs"}, {"id": "1016-RP-11", "code": "1016-RP-11", "zh": "装护栏 / 隔离墩", "en": "Guardrail / barrier"}, {"id": "1016-RP-12", "code": "1016-RP-12", "zh": "减速带等零星", "en": "Speed bumps & misc."}]}, {"id": "MW", "zh": "交通路牌", "en": "Traffic sign", "group": "road", "items": [{"id": "1016-MW-01", "code": "1016-MW-01", "zh": "立路牌杆", "en": "Sign post"}, {"id": "1016-MW-02", "code": "1016-MW-02", "zh": "做基础", "en": "Foundation"}, {"id": "1016-MW-03", "code": "1016-MW-03", "zh": "打桩", "en": "Piling"}]}, {"id": "EW", "zh": "大面积土方", "en": "Earthworks", "group": "other", "items": [{"id": "1016-EW-01", "code": "1016-EW-01", "zh": "挖土 / 修整", "en": "Excavation / trimming"}, {"id": "1016-EW-02", "code": "1016-EW-02", "zh": "运走废土", "en": "Dispose surplus soil"}, {"id": "1016-EW-03", "code": "1016-EW-03", "zh": "填土压实", "en": "Backfill & compaction"}, {"id": "1016-DS-01", "code": "1016-DS-01", "zh": "清场 / 拆旧路缘石", "en": "Site clearance / old kerbs"}, {"id": "1016-GR-01", "code": "1016-GR-01", "zh": "挖试坑（勘察）", "en": "Trial trench"}, {"id": "1016-GR-02", "code": "1016-GR-02", "zh": "钻孔取样", "en": "Bore hole & sampling"}]}, {"id": "TMP", "zh": "临时工程", "en": "Temporary works", "group": "other", "items": [{"id": "3014-6-P", "code": "3014-6-P", "zh": "仓库 / 堆场装卸", "en": "Store / yard loading"}, {"id": "3014-6-Pb", "code": "3014-6-P", "zh": "临建 / 集装箱", "en": "Temp offices / containers"}, {"id": "3014-7-P", "code": "3014-7-P", "zh": "洒水降尘", "en": "Water spraying"}, {"id": "3014-7-Pb", "code": "3014-7-P", "zh": "铺临时路", "en": "Temporary road"}, {"id": "3014-2-P", "code": "3014-2-P", "zh": "送水 / 临时水电 / 发电机", "en": "Water delivery / temp power"}, {"id": "3014-9-P", "code": "3014-9-P", "zh": "现场排水", "en": "Dewatering"}, {"id": "3014-11-P", "code": "3014-11-P", "zh": "沟槽支护", "en": "Trench shoring"}, {"id": "3014-16-P", "code": "3014-16-P", "zh": "围挡 / 路锥 / 安全 / 清洁", "en": "Hoarding / cones / tidying"}, {"id": "3014-5-P", "code": "3014-5-P", "zh": "拆业主旧临建", "en": "Remove employer's temp office"}]}, {"id": "DPS", "zh": "泵站", "en": "Pump station", "group": "other", "items": [{"id": "1016-DPS-01", "code": "1016-DPS-01", "zh": "土建", "en": "Civil"}, {"id": "1016-DPS-02", "code": "1016-DPS-02", "zh": "配电控制室", "en": "MCC / MDB / IT rooms"}, {"id": "1016-DPS-03", "code": "1016-DPS-03", "zh": "机电", "en": "MEP"}, {"id": "1016-DPS-04", "code": "1016-DPS-04", "zh": "储罐 / 调蓄池", "en": "Tanks / ponds"}]}, {"id": "OTHER", "zh": "其他", "en": "Other", "group": "other", "items": [{"id": "OTHER", "code": "", "zh": "工长自己填写（手动输入）", "en": "Type it in"}]}],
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
window.SETTING_KEYS = ['zones', 'work', 'bdParts', 'defaultBlocks', 'hoursPer', 'restDays', 'holidays', 'locked'];

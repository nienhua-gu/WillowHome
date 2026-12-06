import type { Hotspot } from './types';

// Viewer languages. The URL decides (/en/, /zh-TW/); a bare / picks the visitor's saved choice,
// else the browser language. The editor (/edit) is English only.
export type Lang = 'en' | 'zh-TW';
export const LANGS: Lang[] = ['en', 'zh-TW'];
const STORAGE_KEY = 'viewer-lang';

export function langFromPath(path: string): Lang | null {
  const seg = path.split('/')[1] ?? '';
  return LANGS.find(l => l.toLowerCase() === seg.toLowerCase()) ?? null;
}

function browserLang(): Lang {
  for (const l of navigator.languages ?? [navigator.language]) {
    if (l.toLowerCase().startsWith('zh')) return 'zh-TW';
    if (l.toLowerCase().startsWith('en')) return 'en';
  }
  return 'en';
}

function savedLang(): Lang | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return LANGS.includes(v as Lang) ? (v as Lang) : null;
  } catch { return null; }
}

// Language for the current URL; rewrites the address to /<lang>/ when it has none.
export function resolveLang(): Lang {
  const fromPath = langFromPath(location.pathname);
  if (fromPath) return fromPath;
  const lang = savedLang() ?? browserLang();
  history.replaceState(null, '', `/${lang}/${location.search}${location.hash}`);
  return lang;
}

// The visitor chose a language: remember it and move the address to it.
export function chooseLang(lang: Lang) {
  try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* private mode: URL still carries it */ }
  history.replaceState(null, '', `/${lang}/${location.search}${location.hash}`);
  document.documentElement.lang = lang;
}

const en = {
  location: 'Location',
  diemenSub: 'Southeast of Amsterdam',
  project: 'Building / Project',
  willowSub: 'Green Gallery',
  guzhaiSub: 'Huis van Gu',
  skip: 'Skip',
  floorPlan: 'Floor plan',
  close: 'Close',
  switchToDay: 'Switch to day',
  switchToNight: 'Switch to night',
  summerDay: 'Summer · 4pm',
  summerNight: 'Summer · 11pm',
  walkHint: 'WASD / arrows to walk · drag to look · click a door to open/close · Shift to run',
  indoorArea: 'Indoor area',
  balcony: 'Balcony',
  bedrooms: 'Bedrooms',
  ceilingHeight: 'Ceiling height',
  floor: 'Floor',
  floorN: (n: number) => `${n}th floor`,
  outletSingle: 'Socket',
  outletDouble: 'Double socket',
  outletData: 'Network outlet',
  outletHeight: (mm: number) => `${mm / 10} cm high`,
  rooms: {
    sk1: 'Bedroom 1', sk2: 'Bedroom 2', sk3: 'Bedroom 3', bad: 'Bathroom', gang: 'Hallway', toilet: 'Toilet',
    mk: 'Meter cupboard', ik: 'Utility cupboard', kast: 'Cupboard', schacht: 'Shaft', berging: 'Storage',
    woon: 'Living / kitchen', buiten: 'Balcony',
  } as Record<string, string>,
  langSwitch: '中文',
};
export type Strings = typeof en;

const zh: Strings = {
  location: '位置',
  diemenSub: '阿姆斯特丹東南方',
  project: '建案',
  willowSub: 'Green Gallery',
  guzhaiSub: 'Huis van Gu',
  skip: '略過',
  floorPlan: '平面圖',
  close: '關閉',
  switchToDay: '切換到白天',
  switchToNight: '切換到夜晚',
  summerDay: '夏天 · 下午 4 點',
  summerNight: '夏天 · 晚上 11 點',
  walkHint: 'WASD / 方向鍵走動 · 拖曳轉頭 · 點門開關 · Shift 跑步',
  indoorArea: '室內面積',
  balcony: '陽台',
  bedrooms: '臥室',
  ceilingHeight: '天花板高度',
  floor: '樓層',
  floorN: (n: number) => `${n + 1} 樓`, // Taiwan counts the ground floor as 1 樓
  outletSingle: '插座',
  outletDouble: '雙孔插座',
  outletData: '網路孔',
  outletHeight: (mm: number) => `離地 ${mm / 10} cm`,
  rooms: {
    sk1: '臥室 1', sk2: '臥室 2', sk3: '臥室 3', bad: '浴室', gang: '走廊', toilet: '廁所',
    mk: '電力櫃', ik: '管線櫃', kast: '儲物櫃', schacht: '管道間', berging: '儲藏室',
    woon: '客廳 / 廚房', buiten: '陽台',
  },
  langSwitch: 'EN',
};

export const STRINGS: Record<Lang, Strings> = { en, 'zh-TW': zh };

// Chinese hotspot text by id; product names (label) stay as they are.
const HOTSPOTS_ZH: Record<string, { type: string; description: string; link?: string }> = {
  sideboard: { type: '邊櫃', description: '北歐風邊櫃，192 × 43 × 86 cm。白色烤漆櫃身，實心橡木檯面，斜腳。' },
  'tv-stand': { type: '電視櫃', description: 'Tylko Tone，240 × 35 × 46 cm。霧面米色，三片按壓式掀門。', link: '在 Tylko 查看' },
  tv: { type: '電視', description: 'Philips 75PQS8611/12 Ambilight QLED 4K，75 吋。含腳座高 95.4 cm，厚 5.6 cm。', link: '在 MediaMarkt 查看' },
  'pendant-serpentine': { type: '吊燈', description: 'Serpentine 8 吊燈，白色。46 × 60 × 46 cm，掛在餐桌上方 70 cm。', link: '在 AndLight 查看' },
  'kitchen-fridge': { type: '冰箱', description: 'iQ100 嵌入式冰箱：上方 183 L 冷藏，下方 84 L lowFrost 冷凍（3 個抽屜）。滑軌式門鉸鍊，能源標示 E。藏在與櫥櫃同色的落地門板後。', link: '在 Bemmelen & Kroon 查看' },
  'kitchen-oven': { type: '烤箱與微波爐', description: 'iQ700 微波烤箱，黑色，60 × 45 cm，45 L。Home Connect、緩開緩關門、4D 熱風、ecoClean。3.6 kW，需要獨立迴路。搭配黑色 HZ66X650 飾條。', link: '在 Siemens 查看' },
  'kitchen-dishwasher': { type: '洗碗機', description: 'iQ300 全嵌式 60 cm 洗碗機：13 人份，40 dB，aquaStop 防漏，能源標示 C。藏在櫥櫃門板後；Home Connect「隨選靜音」。', link: '在 Siemens 查看' },
  'kitchen-sink': { type: '水槽', description: 'Fragranite 花崗岩水槽，Coffee 色，槽體 520 × 400 × 200 mm，與檯面齊平安裝。耐熱、好清潔，含銀離子抗菌除臭。', link: '在 Franke 查看（圖為 Polar White）' },
  'kitchen-tap': { type: '沸水龍頭', description: '不鏽鋼龍頭，提供冷水、熱水與 100 °C 沸水，兒童安全按鈕。水槽櫃內的 COMBI+ 水箱提供 7 L 沸水與不限量熱水；2.2 kW，獨立迴路。', link: '在 Coolblue 查看' },
  'island-hob': { type: '電磁爐', description: '中央內建下吸式排油煙的電磁爐：4 個爐區，霧面玻璃陶瓷（Pure Rough），中島上方不需要抽油煙機。排氣經 PlasmaMade 濾網過濾後回到室內。下方是 100 cm、兩抽屜的櫥櫃。', link: '在 BORA 查看' },
  bed: { type: '床', description: '180 × 200 cm 實心橡木床架，附軟包床頭板。床面高 40 cm，床頭板高 93 cm。' },
  'bathroom-wc': { type: '馬桶', description: '壁掛馬桶組合，白色亮面，370 × 540 × 400 mm。無邊緣（rimless）深沖式，Durafix 隱藏式固定；座蓋可拆、緩降。馬桶上緣約離地 43 cm。牆內水箱：Ideal Standard ProSys 150M（R027967），含隔熱組，藏在假牆內。' },
  'bathroom-flush': { type: '沖水面板', description: '兩段式沖水面板，白色亮面，234 × 154 × 8.5 mm，裝在假牆正面。' },
  'bathroom-basin': { type: '洗手台', description: '840 × 460 × 155 mm，白色亮面陶瓷，薄邊，中央單孔，含溢水孔。鍍鉻按壓式落水頭（Hansgrohe 50100000）。' },
  'bathroom-tap': { type: '面盆龍頭', description: '71103000，鍍鉻，SoftCube 造型，無提拉桿。高 163 mm，出水口高 93 mm，出水距離 108 mm。' },
  'bathroom-vanity': { type: '浴櫃', description: '壁掛式，白色亮面，800 × 440 × 550 mm，兩個抽屜。' },
  'bathroom-mirror': { type: '鏡櫃', description: '80 cm 寬 LED 鏡櫃，另行購買。這裡以 800 mm 的佔位模型表示。' },
  'bathroom-showerpipe': { type: '淋浴柱', description: '鍍鉻立管，Ø240 mm 頂噴花灑，橫式恆溫器（中心離地 1200 mm），附滑桿手持花灑。' },
  'bathroom-drain': { type: '淋浴排水溝', description: '700 × 98 mm 線性排水溝，髮絲紋不鏽鋼孔蓋與地面齊平。開放式淋浴區地面朝它洩水。' },
  'bathroom-screen': { type: '淋浴拉門', description: '固定式無框清玻璃，寬 900 mm（假設高 2000 mm），Royal-clear 防水垢鍍膜。兩個鍍鉻壁夾與一支鍍鉻穩定桿。' },
  'bathroom-radiator': { type: '毛巾架暖氣', description: '白色亮面（RAL 9016），600 × 1600 mm（含接頭 1674 mm）。扁平橫管分組，留有掛毛巾的間隙。頂部約離地 2000 mm。' },
  'toilet-wc': { type: '免治馬桶', description: '壁掛式免治馬桶，白色亮面陶瓷，378 × 575 × 405 mm，含座墊與蓋。座面離地 430 mm；水箱藏在 1200 mm 高的假牆內。' },
  'toilet-flush': { type: '沖水面板', description: '兩段式沖水面板，白色亮面，234 × 154 × 8.5 mm，裝在假牆正面。' },
  'toilet-handbasin': { type: '洗手盆', description: '小型壁掛洗手盆，白色亮面陶瓷，龍頭孔在右。頂面離地 900 mm。下方為鍍鉻瓶型存水彎（Solar 207115）附牆面飾蓋，以及 Schell Comfort 角閥。' },
  'matin-lamp': { type: '桌燈', description: 'Inga Sempé 設計：百褶棉布燈罩，黃銅色彎折鋼線燈架。38 × 38 × 52 cm。' },
  'sk2-shelf': { type: '壁掛書架', description: '三組 80 × 40 cm 白色金屬層板掛在牆面立柱上：寬 242 cm、高 100.5 cm。掛得較高（離地 1.0 至 2.0 m），下方可以放櫃子。', link: '在 IKEA 查看層板' },
  'sk2-cabinets': { type: '矮櫃', description: '四個 60 × 40 × 64 cm 白色門板櫃並排落地：240 × 41.4 × 64 cm。' },
  'sk2-desk': { type: '升降桌', description: '180 × 90 cm 白色桌面，白色 T 型桌腳，電動馬達與桌面前緣下方的控制面板。圖中為坐姿高度 74 cm。' },
  'sk2-chair': { type: '辦公椅', description: '米色皮革旋轉椅，附扶手與滑輪。扶手外寬 63 cm，座高 45–56 cm，椅背高 81–96 cm。' },
  'sk3-bed': { type: '床', description: '80 × 180 cm 單人床，實心橡木床架，軟包床頭板靠走廊側牆。床面高 40 cm，床頭板高 93 cm。' },
  'sk3-lamp': { type: '落地燈', description: '米紙燈籠，黑色鋼架與弧形頂板，40 × 40 × 70 cm。靈感來自日本石燈籠，光線柔和散射。', link: '在 kimu 查看' },
  'sk3-desk': { type: '升降桌', description: '100 × 60 cm 白色桌面，白色 T 型桌腳，電動馬達與桌面前緣下方的控制面板。圖中為坐姿高度 74 cm。' },
  'toilet-tap': { type: '面盆龍頭', description: '單冷立式龍頭，鍍鉻。高 126 mm，出水距離 115 mm，出水口高於面盆 85 mm。' },
};

export function localizeHotspot(h: Hotspot, lang: Lang): Hotspot {
  const zh = lang === 'zh-TW' ? HOTSPOTS_ZH[h.id] : undefined;
  if (!zh) return h;
  return { ...h, type: zh.type, description: zh.description, link: h.link && zh.link ? { ...h.link, text: zh.link } : h.link };
}


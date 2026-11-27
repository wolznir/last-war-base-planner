/**
 * Last War: Survival Game — 建筑与装饰高质量矢量贴图引擎
 * 为每种建筑/装饰生成 2.5D 军事战术风格 SVG Data URI，
 * 100% 离线可用，支持任意缩放与高清 PNG 导出。
 */

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function adjustHex(hex, amount) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + amount));
  const b = Math.min(255, Math.max(0, (num & 255) + amount));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

// 各类专属建筑核心矢量图案 (viewBox 0 0 120 120)
const ICON_PATHS = {
  hq: `
    <polygon points="60,18 98,38 98,84 60,104 22,84 22,38" fill="#1e293b" stroke="#fbbf24" stroke-width="3.5"/>
    <polygon points="60,26 88,41 88,76 60,91 32,76 32,41" fill="#334155"/>
    <rect x="47" y="42" width="26" height="34" rx="4" fill="#f59e0b"/>
    <polygon points="60,30 67,44 53,44" fill="#fef08a"/>
    <circle cx="60" cy="59" r="7" fill="#1e293b"/>
    <path d="M60 54 L62 58 L66 58 L63 61 L64 65 L60 62 L56 65 L57 61 L54 58 L58 58 Z" fill="#fef08a"/>
  `,
  wall: `
    <rect x="14" y="34" width="92" height="52" rx="4" fill="#64748b" stroke="#cbd5e1" stroke-width="3"/>
    <rect x="14" y="24" width="20" height="16" fill="#94a3b8" stroke="#cbd5e1" stroke-width="2"/>
    <rect x="50" y="24" width="20" height="16" fill="#94a3b8" stroke="#cbd5e1" stroke-width="2"/>
    <rect x="86" y="24" width="20" height="16" fill="#94a3b8" stroke="#cbd5e1" stroke-width="2"/>
    <line x1="16" y1="56" x2="104" y2="56" stroke="#334155" stroke-width="3"/>
    <line x1="45" y1="36" x2="45" y2="56" stroke="#334155" stroke-width="2.5"/>
    <line x1="75" y1="56" x2="75" y2="84" stroke="#334155" stroke-width="2.5"/>
  `,
  radar: `
    <circle cx="60" cy="60" r="34" fill="#0f172a" stroke="#38bdf8" stroke-width="3"/>
    <circle cx="60" cy="60" r="22" fill="none" stroke="#0284c7" stroke-width="2" stroke-dasharray="4 3"/>
    <circle cx="60" cy="60" r="10" fill="none" stroke="#38bdf8" stroke-width="2"/>
    <path d="M60 60 L84 36 A34 34 0 0 1 94 60 Z" fill="rgba(56,189,248,0.38)"/>
    <line x1="60" y1="60" x2="84" y2="36" stroke="#7dd3fc" stroke-width="3"/>
    <circle cx="72" cy="48" r="3.5" fill="#4ade80"/>
  `,
  alert: `
    <polygon points="60,20 82,92 38,92" fill="#475569" stroke="#f87171" stroke-width="3"/>
    <circle cx="60" cy="36" r="11" fill="#ef4444"/>
    <circle cx="60" cy="36" r="5" fill="#fef08a"/>
    <path d="M36 30 Q26 36 36 42 M84 30 Q94 36 84 42" fill="none" stroke="#fca5a5" stroke-width="3" stroke-linecap="round"/>
  `,
  builder: `
    <path d="M26 56 L60 28 L94 56 L94 92 L26 92 Z" fill="#92400e" stroke="#fbbf24" stroke-width="3"/>
    <path d="M20 58 L60 24 L100 58" fill="none" stroke="#f59e0b" stroke-width="6" stroke-linecap="round"/>
    <rect x="49" y="64" width="22" height="28" rx="2" fill="#451a03"/>
    <path d="M44 46 L76 46 M60 36 L60 56" stroke="#fde68a" stroke-width="4" stroke-linecap="round"/>
  `,
  alliance: `
    <path d="M60 20 L92 34 L86 72 L60 98 L34 72 L28 34 Z" fill="#1d4ed8" stroke="#93c5fd" stroke-width="3.5"/>
    <circle cx="48" cy="52" r="8" fill="#fde047"/>
    <circle cx="72" cy="52" r="8" fill="#fde047"/>
    <path d="M38 72 C42 62 54 62 60 68 C66 62 78 62 82 72" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
  `,
  recon: `
    <ellipse cx="60" cy="60" rx="34" ry="34" fill="#1e293b" stroke="#60a5fa" stroke-width="2.5" stroke-dasharray="6 4"/>
    <path d="M60 26 L68 52 L92 60 L68 66 L64 88 L60 82 L56 88 L52 66 L28 60 L52 52 Z" fill="#e2e8f0" stroke="#38bdf8" stroke-width="2"/>
  `,
  arena: `
    <ellipse cx="60" cy="62" rx="38" ry="26" fill="#7f1d1d" stroke="#fca5a5" stroke-width="3"/>
    <ellipse cx="60" cy="62" rx="24" ry="15" fill="#450a0a" stroke="#f87171" stroke-width="2"/>
    <path d="M44 46 L76 78 M76 46 L44 78" stroke="#fde047" stroke-width="5" stroke-linecap="round"/>
  `,
  barracks: `
    <rect x="24" y="42" width="72" height="48" rx="6" fill="#365314" stroke="#a3e635" stroke-width="3"/>
    <path d="M22 44 L60 24 L98 44" fill="#4d7c0f" stroke="#bef264" stroke-width="3"/>
    <polygon points="60,48 64,58 75,58 66,64 69,75 60,68 51,75 54,64 45,58 56,58" fill="#fde047"/>
  `,
  tank: `
    <rect x="24" y="54" width="72" height="28" rx="10" fill="#166534" stroke="#86efac" stroke-width="3"/>
    <rect x="38" y="38" width="38" height="20" rx="6" fill="#22c55e" stroke="#dcfce7" stroke-width="2.5"/>
    <rect x="74" y="44" width="26" height="7" rx="3" fill="#bbf7d0"/>
    <circle cx="38" cy="70" r="6" fill="#0f172a"/><circle cx="60" cy="70" r="6" fill="#0f172a"/><circle cx="82" cy="70" r="6" fill="#0f172a"/>
  `,
  aircraft: `
    <path d="M60 20 L70 46 L98 62 L98 70 L70 62 L66 86 L78 94 L78 98 L60 92 L42 98 L42 94 L54 86 L50 62 L22 70 L22 62 L50 46 Z" fill="#38bdf8" stroke="#e0f2fe" stroke-width="2.5"/>
  `,
  missile: `
    <path d="M60 18 C72 32 74 52 74 74 L46 74 C46 52 48 32 60 18 Z" fill="#ef4444" stroke="#fecaca" stroke-width="2.5"/>
    <polygon points="46,64 30,84 46,80" fill="#f97316"/>
    <polygon points="74,64 90,84 74,80" fill="#f97316"/>
    <circle cx="60" cy="48" r="7" fill="#fef08a"/>
    <path d="M52 78 L60 98 L68 78 Z" fill="#fbbf24"/>
  `,
  drill: `
    <rect x="20" y="28" width="80" height="64" rx="6" fill="#3f3f46" stroke="#a1a1aa" stroke-width="3"/>
    <line x1="20" y1="60" x2="100" y2="60" stroke="#fde047" stroke-width="2" stroke-dasharray="6 4"/>
    <circle cx="42" cy="44" r="5" fill="#60a5fa"/><circle cx="60" cy="44" r="5" fill="#60a5fa"/><circle cx="78" cy="44" r="5" fill="#60a5fa"/>
    <circle cx="42" cy="76" r="5" fill="#4ade80"/><circle cx="60" cy="76" r="5" fill="#4ade80"/><circle cx="78" cy="76" r="5" fill="#4ade80"/>
  `,
  hospital: `
    <rect x="24" y="26" width="72" height="68" rx="10" fill="#f8fafc" stroke="#ef4444" stroke-width="3.5"/>
    <rect x="52" y="38" width="16" height="44" rx="3" fill="#ef4444"/>
    <rect x="38" y="52" width="44" height="16" rx="3" fill="#ef4444"/>
  `,
  drone: `
    <circle cx="34" cy="36" r="12" fill="none" stroke="#38bdf8" stroke-width="3"/>
    <circle cx="86" cy="36" r="12" fill="none" stroke="#38bdf8" stroke-width="3"/>
    <circle cx="34" cy="84" r="12" fill="none" stroke="#38bdf8" stroke-width="3"/>
    <circle cx="86" cy="84" r="12" fill="none" stroke="#38bdf8" stroke-width="3"/>
    <line x1="34" y1="36" x2="86" y2="84" stroke="#94a3b8" stroke-width="5"/>
    <line x1="86" y1="36" x2="34" y2="84" stroke="#94a3b8" stroke-width="5"/>
    <rect x="46" y="46" width="28" height="28" rx="6" fill="#0284c7" stroke="#e0f2fe" stroke-width="2.5"/>
    <circle cx="60" cy="60" r="6" fill="#fef08a"/>
  `,
  gear: `
    <circle cx="60" cy="60" r="26" fill="#475569" stroke="#f59e0b" stroke-width="8" stroke-dasharray="10 6"/>
    <circle cx="60" cy="60" r="12" fill="#0f172a" stroke="#fbbf24" stroke-width="3"/>
  `,
  tavern: `
    <rect x="34" y="36" width="42" height="54" rx="6" fill="#d97706" stroke="#fef3c7" stroke-width="3"/>
    <path d="M76 46 L88 46 C94 46 94 74 88 74 L76 74" fill="none" stroke="#fef3c7" stroke-width="5"/>
    <path d="M32 38 C32 24 46 22 52 28 C58 20 74 22 78 38 Z" fill="#fffbeb"/>
  `,
  training: `
    <circle cx="60" cy="60" r="32" fill="#1e3a8a" stroke="#60a5fa" stroke-width="3"/>
    <circle cx="60" cy="60" r="20" fill="#1d4ed8" stroke="#93c5fd" stroke-width="2.5"/>
    <circle cx="60" cy="60" r="9" fill="#ef4444"/>
    <text x="60" y="96" text-anchor="middle" fill="#fde047" font-size="16" font-weight="900">EXP</text>
  `,
  tech: `
    <ellipse cx="60" cy="60" rx="34" ry="14" fill="none" stroke="#38bdf8" stroke-width="3" transform="rotate(30 60 60)"/>
    <ellipse cx="60" cy="60" rx="34" ry="14" fill="none" stroke="#818cf8" stroke-width="3" transform="rotate(-30 60 60)"/>
    <ellipse cx="60" cy="60" rx="34" ry="14" fill="none" stroke="#22d3ee" stroke-width="3" transform="rotate(90 60 60)"/>
    <circle cx="60" cy="60" r="10" fill="#e0f2fe"/>
  `,
  farm: `
    <rect x="22" y="54" width="76" height="36" rx="6" fill="#65a30d" stroke="#bef264" stroke-width="2.5"/>
    <path d="M40 76 L40 34 M60 76 L60 28 M80 76 L80 34" stroke="#fde047" stroke-width="5" stroke-linecap="round"/>
    <circle cx="40" cy="34" r="6" fill="#facc15"/><circle cx="60" cy="28" r="7" fill="#facc15"/><circle cx="80" cy="34" r="6" fill="#facc15"/>
  `,
  iron: `
    <polygon points="30,84 44,40 72,34 92,62 82,88" fill="#64748b" stroke="#cbd5e1" stroke-width="3"/>
    <polygon points="44,40 72,34 62,62 38,58" fill="#94a3b8"/>
    <path d="M32 32 L54 54 M44 26 L26 44" stroke="#e2e8f0" stroke-width="4" stroke-linecap="round"/>
  `,
  gold: `
    <polygon points="24,84 36,54 84,54 96,84" fill="#d97706" stroke="#fde047" stroke-width="3"/>
    <polygon points="36,56 46,32 74,32 84,56" fill="#f59e0b" stroke="#fef08a" stroke-width="3"/>
    <circle cx="60" cy="68" r="10" fill="#fef08a"/>
    <text x="60" y="73" text-anchor="middle" fill="#92400e" font-size="14" font-weight="900">$</text>
  `,
  oil: `
    <path d="M60 22 C78 48 84 62 84 72 C84 86 73 96 60 96 C47 96 36 86 36 72 C36 62 42 48 60 22 Z" fill="#1e293b" stroke="#94a3b8" stroke-width="3.5"/>
    <path d="M50 68 C50 76 54 82 60 84" fill="none" stroke="#38bdf8" stroke-width="4" stroke-linecap="round"/>
  `,
  warehouse: `
    <rect x="24" y="42" width="72" height="48" rx="4" fill="#334155" stroke="#94a3b8" stroke-width="3"/>
    <path d="M20 44 L60 24 L100 44 Z" fill="#475569" stroke="#cbd5e1" stroke-width="2.5"/>
    <rect x="38" y="56" width="44" height="34" fill="#1e293b"/>
    <line x1="38" y1="67" x2="82" y2="67" stroke="#64748b" stroke-width="2.5"/>
    <line x1="38" y1="78" x2="82" y2="78" stroke="#64748b" stroke-width="2.5"/>
  `,
  smelter: `
    <rect x="26" y="48" width="68" height="44" rx="5" fill="#451a03" stroke="#fb923c" stroke-width="3"/>
    <rect x="36" y="24" width="16" height="26" fill="#78350f" stroke="#fdba74" stroke-width="2"/>
    <rect x="68" y="28" width="16" height="22" fill="#78350f" stroke="#fdba74" stroke-width="2"/>
    <path d="M48 88 C48 68 60 60 60 54 C60 62 72 68 72 88 Z" fill="#f97316"/>
    <path d="M54 88 C54 76 60 72 60 68 C60 72 66 76 66 88 Z" fill="#fef08a"/>
  `,
  chip: `
    <rect x="34" y="34" width="52" height="52" rx="6" fill="#0f172a" stroke="#22d3ee" stroke-width="3"/>
    <rect x="46" y="46" width="28" height="28" rx="3" fill="#06b6d4"/>
    <path d="M46 22 V34 M60 22 V34 M74 22 V34 M46 86 V98 M60 86 V98 M74 86 V98 M22 46 H34 M22 60 H34 M22 74 H34 M86 46 H98 M86 60 H98 M86 74 H98" stroke="#67e8f9" stroke-width="3" stroke-linecap="round"/>
  `,
  virus: `
    <circle cx="60" cy="60" r="22" fill="#15803d" stroke="#4ade80" stroke-width="3"/>
    <path d="M60 22 V38 M60 82 V98 M22 60 H38 M82 60 H98 M33 33 L44 44 M76 76 L87 87 M87 33 L76 44 M44 76 L33 87" stroke="#86efac" stroke-width="4" stroke-linecap="round"/>
    <circle cx="53" cy="55" r="4" fill="#bbf7d0"/><circle cx="68" cy="64" r="5" fill="#bbf7d0"/>
  `,
  furnace: `
    <path d="M30 92 L38 36 L82 36 L90 92 Z" fill="#7c2d12" stroke="#fdba74" stroke-width="3"/>
    <circle cx="60" cy="64" r="18" fill="#ea580c" stroke="#fef08a" stroke-width="3"/>
    <path d="M60 46 C66 56 70 62 60 78 C50 62 54 56 60 46 Z" fill="#fef08a"/>
    <rect x="44" y="20" width="32" height="16" rx="3" fill="#9a3412" stroke="#fb923c" stroke-width="2"/>
  `,
  pyramid: `
    <polygon points="60,20 98,90 22,90" fill="#d97706" stroke="#fde047" stroke-width="3"/>
    <polygon points="60,20 98,90 60,90" fill="#b45309"/>
    <line x1="42" y1="54" x2="78" y2="54" stroke="#fef08a" stroke-width="2" opacity="0.7"/>
    <line x1="32" y1="72" x2="88" y2="72" stroke="#fef08a" stroke-width="2" opacity="0.7"/>
  `,
  decor_ur: `
    <polygon points="60,16 72,44 102,48 80,68 86,98 60,84 34,98 40,68 18,48 48,44" fill="#f59e0b" stroke="#fef08a" stroke-width="3.5"/>
    <circle cx="60" cy="58" r="14" fill="#fffbeb"/>
  `,
  decor_ssr: `
    <polygon points="60,20 92,60 60,100 28,60" fill="#9333ea" stroke="#e9d5ff" stroke-width="3.5"/>
    <polygon points="60,34 78,60 60,86 42,60" fill="#c084fc"/>
  `,
  decor_sr: `
    <rect x="28" y="28" width="64" height="64" rx="14" fill="#2563eb" stroke="#bfdbfe" stroke-width="3"/>
    <circle cx="60" cy="60" r="16" fill="#93c5fd"/>
  `,
  road: `
    <rect x="0" y="0" width="120" height="120" fill="#374151"/>
    <rect x="0" y="0" width="120" height="8" fill="#6b7280"/>
    <rect x="0" y="112" width="120" height="8" fill="#6b7280"/>
    <line x1="12" y1="60" x2="46" y2="60" stroke="#fbbf24" stroke-width="6" stroke-linecap="round"/>
    <line x1="74" y1="60" x2="108" y2="60" stroke="#fbbf24" stroke-width="6" stroke-linecap="round"/>
  `,
  crossroad: `
    <rect x="0" y="0" width="120" height="120" fill="#374151"/>
    <rect x="44" y="44" width="32" height="32" rx="4" fill="#4b5563" stroke="#fbbf24" stroke-width="3" stroke-dasharray="6 4"/>
    <line x1="60" y1="8" x2="60" y2="34" stroke="#e5e7eb" stroke-width="5"/>
    <line x1="60" y1="86" x2="60" y2="112" stroke="#e5e7eb" stroke-width="5"/>
    <line x1="8" y1="60" x2="34" y2="60" stroke="#e5e7eb" stroke-width="5"/>
    <line x1="86" y1="60" x2="112" y2="60" stroke="#e5e7eb" stroke-width="5"/>
  `,
  tree: `
    <rect x="52" y="72" width="16" height="28" rx="3" fill="#78350f"/>
    <circle cx="60" cy="48" r="28" fill="#15803d" stroke="#86efac" stroke-width="2.5"/>
    <circle cx="46" cy="56" r="18" fill="#16a34a"/>
    <circle cx="74" cy="56" r="18" fill="#16a34a"/>
    <circle cx="60" cy="38" r="16" fill="#22c55e"/>
  `,
  blocked: `
    <rect x="6" y="6" width="108" height="108" rx="8" fill="#1f2937" stroke="#ef4444" stroke-width="4"/>
    <line x1="20" y1="20" x2="100" y2="100" stroke="#ef4444" stroke-width="8" stroke-linecap="round"/>
    <line x1="100" y1="20" x2="20" y2="100" stroke="#ef4444" stroke-width="8" stroke-linecap="round"/>
  `,
};

/**
 * 为建筑定义对象生成精美 SVG Data URI 贴图
 */
export function generateBuildingSprite(def) {
  if (def.customImage) return def.customImage;

  const isRoad = def.spriteType === 'road' || def.spriteType === 'crossroad';
  if (isRoad) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${ICON_PATHS[def.spriteType]}</svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  const baseColor = def.color || '#3b82f6';
  const darkColor = adjustHex(baseColor, -42);
  const lightColor = adjustHex(baseColor, 34);
  const iconSvg = ICON_PATHS[def.spriteType] || ICON_PATHS.decor_sr;

  const isUR = def.rarity === 'UR';
  const isSSR = def.rarity === 'SSR';
  const ringColor = isUR ? '#fbbf24' : isSSR ? '#c084fc' : lightColor;
  const emojiBadge = def.emoji
    ? `<text x="60" y="72" text-anchor="middle" font-size="44" filter="url(#shadow)">${escapeXml(def.emoji)}</text>`
    : iconSvg;

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${lightColor}" stop-opacity="0.92"/>
      <stop offset="55%" stop-color="${baseColor}" stop-opacity="0.96"/>
      <stop offset="100%" stop-color="${darkColor}" stop-opacity="1"/>
    </linearGradient>
    <filter id="shadow" x="-15%" y="-15%" width="130%" height="130%">
      <feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000" flood-opacity="0.45"/>
    </filter>
  </defs>
  <!-- 2.5D Base Platform -->
  <rect x="8" y="14" width="104" height="100" rx="18" fill="#090d12" opacity="0.45"/>
  <rect x="6" y="6" width="108" height="104" rx="18" fill="url(#bg)" stroke="${ringColor}" stroke-width="${isUR ? 4.5 : 3}"/>
  <!-- Top Highlight -->
  <rect x="12" y="11" width="96" height="44" rx="13" fill="#ffffff" opacity="0.12"/>
  <!-- Corner Bolts -->
  <circle cx="17" cy="17" r="2.2" fill="#ffffff" opacity="0.45"/>
  <circle cx="103" cy="17" r="2.2" fill="#ffffff" opacity="0.45"/>
  <circle cx="17" cy="99" r="2.2" fill="#ffffff" opacity="0.45"/>
  <circle cx="103" cy="99" r="2.2" fill="#ffffff" opacity="0.45"/>
  <!-- Main Artwork -->
  <g filter="url(#shadow)">
    ${emojiBadge}
  </g>
</svg>`.trim();

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

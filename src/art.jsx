import { memo } from 'react';
import { byId, ingredients } from './engine/catalog.js';

/** Drawings made from the records themselves: each bowl and dish is filled with its real ingredients. */
const LOOK = {
  onion: ['ring', '#c2608f', '#f3dbe6'], garlic: ['round', '#f3ead9', '#fffaf0'], ginger: ['chunk', '#c99a55', '#e2bf85'], chilli: ['long', '#3f8f2f', '#5fae48'], coriander: ['leaf', '#3b8a3a', '#5dac52'], curryleaf: ['leaf', '#2f6b35', '#4b8a4a'], lemon: ['ring', '#f0c419', '#fbe88a'],
  tomato: ['ring', '#d63a22', '#f27a55'], potato: ['chunk', '#d9ad5b', '#eccb86'], spinach: ['leaf', '#2f7a34', '#4f9a48'], methi: ['leaf', '#4d8a3a', '#79ab58'], carrot: ['ring', '#ee7d1f', '#f9a95b'], peas: ['round', '#5aa733', '#86c85c'], beans: ['long', '#4b9a3a', '#74b75c'],
  capsicum: ['ring', '#2f8f3e', '#dff0d2'], cucumber: ['ring', '#5c9c4a', '#dcefc8'], lauki: ['chunk', '#a9c97c', '#d7e7b8'], brinjal: ['chunk', '#5b2a63', '#8b5792'], drumstick: ['long', '#6d8f45', '#8fac64'], mushroom: ['round', '#d8c4ab', '#f1e6d8'], sprouts: ['round', '#a3b95a', '#e4e6c0'],
  moongdal: ['grain', '#efc132', '#f8dc74'], moong: ['grain', '#6f8b36', '#95ac58'], toor: ['grain', '#e4a52c', '#f2c564'], chanadal: ['grain', '#dc9c26', '#efbf59'], rajma: ['grain', '#7f2a20', '#a5483a', 1.7], chole: ['round', '#dcb878', '#efd7a8'], kalachana: ['grain', '#5a3a26', '#7d573c', 1.6], lobia: ['grain', '#e4d3b0', '#5a4632', 1.5], urad: ['grain', '#ece5d2', '#fffaf0'], masoor: ['grain', '#e8743b', '#f49b6b'],
  besan: ['powder', '#eec24e', '#f8dc8a'], atta: ['powder', '#d8b98a', '#ead4b0'], rice: ['grain', '#e9e6dc', '#ffffff', 1.2], poha: ['grain', '#ece4cf', '#fffdf4', 1.6], rava: ['powder', '#eadfb9', '#f8f1d8'], dalia: ['grain', '#c99c5c', '#e0bc85'], oats: ['grain', '#dcc59b', '#f0e0c0', 1.5], ragi: ['powder', '#7d4a3a', '#a2705d'], maida: ['powder', '#eeebe2', '#ffffff'], bajra: ['powder', '#a39c84', '#c2bca6'], jowar: ['powder', '#dcd2b8', '#f0e9d6'], makkiatta: ['powder', '#f0bf3a', '#f9dc82'], millet: ['grain', '#e3cc7c', '#f3e5ad'], quinoa: ['grain', '#dcc9a2', '#f2e6cb'], kuttu: ['powder', '#94806c', '#b7a591'],
  paneer: ['chunk', '#f1e8d0', '#fffdf5'], curd: ['liquid', '#f3f1ea', '#ffffff'], soya: ['chunk', '#b98a55', '#d3aa79'], tofu: ['chunk', '#ece2c8', '#fbf6e6'], milk: ['liquid', '#eef0f2', '#ffffff'], cream: ['liquid', '#f5eed9', '#fffbee'], butter: ['chunk', '#f5d65a', '#fbe993'], ghee: ['liquid', '#eab52f', '#f7d877'], cheese: ['chunk', '#f3b62d', '#fad377'],
  peanut: ['round', '#b8743e', '#d79a66'], coconut: ['chunk', '#eef0ea', '#ffffff'], tamarind: ['chunk', '#5a3320', '#7d4e36'], oil: ['liquid', '#e8b62e', '#f7da74'], sugar: ['powder', '#eceff1', '#ffffff'], jaggery: ['chunk', '#a5632a', '#c78748'], dates: ['long', '#6b3a22', '#8d5838'], cashew: ['long', '#e9d3a8', '#f8ebcf'], almond: ['grain', '#a9693a', '#c98d5e', 2], makhana: ['round', '#efe8d8', '#fffdf6'], seeds: ['grain', '#8a7a5a', '#b9a981'],
  bread: ['chunk', '#d29a55', '#f3dfba'], pasta: ['long', '#ecc566', '#f7de9b'], noodles: ['strand', '#e8c269', '#f6e0a4'], vermicelli: ['strand', '#dba85a', '#efcb8d'], sabudana: ['round', '#e9ecee', '#ffffff'], cabbage: ['leaf', '#a8cb7d', '#d5e8b9'], cauliflower: ['round', '#e9e1c6', '#fdf9ea'], broccoli: ['round', '#3c8442', '#62a45f'], bhindi: ['long', '#4d8f35', '#79b159'], beetroot: ['chunk', '#8e1f4b', '#b84a75'], radish: ['ring', '#e4e6e2', '#ffffff'], corn: ['round', '#f2be27', '#fadd77'], sweetpotato: ['chunk', '#c8603a', '#ea9358'], rawbanana: ['ring', '#8bab4c', '#f0ebc8'], pumpkin: ['chunk', '#ec8f25', '#f8b45c'], springonion: ['long', '#5fa544', '#dcebcf'], banana: ['ring', '#f0cd45', '#fbf0c2'],
  karela: ['ring', '#5e9a3a', '#c9dda6'], turai: ['ring', '#6fa04a', '#dcebc4'], parwal: ['long', '#6f9c43', '#a5c77d'], tindora: ['long', '#5b9445', '#92bd76'], gawar: ['long', '#5c9147', '#83b069'], arbi: ['chunk', '#cbb394', '#e8dac6'], suran: ['chunk', '#d9a58d', '#eec9b6'], rawpapaya: ['chunk', '#bcd48d', '#e2eec6'], rawmango: ['chunk', '#9dbb47', '#d9e29a'], chaulai: ['leaf', '#7c3a4c', '#5b9145'], sarson: ['leaf', '#44803a', '#6da254'],
};
const look = (id) => LOOK[id] ?? ['chunk', '#b9a77d', '#d8cba9'];
const random = (text) => { let h = 7; for (const c of text) h = (h * 33 + c.charCodeAt(0)) >>> 0; return () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; }; };

/** Scatters `n` pieces of one ingredient inside a circle of radius R. */
function pieces(form, a, b, n, R, rnd, size = 1, key = '') {
  return Array.from({ length: n }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / n) * R; const t = i * 2.4 + rnd() * 0.7; const x = 32 + Math.cos(t) * r; const y = 32 + Math.sin(t) * r; const turn = Math.round(rnd() * 180); const k = `${key}${i}`; const c = rnd() > 0.5 ? a : b;
    const at = `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn}) scale(${size})`;
    if (form === 'grain') return <ellipse key={k} transform={at} rx="2.6" ry="1.6" fill={c} />;
    if (form === 'round') return <g key={k} transform={at}><circle r="4.3" fill={a} /><circle cx="-1.2" cy="-1.2" r="2.2" fill={b} /></g>;
    if (form === 'ring') return <g key={k} transform={at}><circle r="6" fill={a} /><circle r="4.2" fill={b} /><path d="M0-3.4V3.4M-3 1.7 3-1.7M-3-1.7 3 1.7" stroke={a} strokeWidth=".7" /></g>;
    if (form === 'leaf') return <g key={k} transform={at}><path d="M0-8C6-4 5 4 0 8-5 4-6-4 0-8Z" fill={c} /><path d="M0-6V7" stroke="#fff" strokeOpacity=".35" strokeWidth=".7" /></g>;
    if (form === 'long') return <g key={k} transform={at}><rect x="-8" y="-2" width="16" height="4" rx="2" fill={a} /><rect x="-6" y="-1.3" width="10" height="1.3" rx=".6" fill={b} /></g>;
    if (form === 'strand') return <path key={k} transform={at} d="M-11 0C-6-7 6 7 11 0" fill="none" stroke={c} strokeWidth="2.2" strokeLinecap="round" />;
    return <g key={k} transform={at}><rect x="-4.6" y="-4.6" width="9.2" height="9.2" rx="1.8" fill={a} /><rect x="-4.6" y="-4.6" width="9.2" height="6.4" rx="1.8" fill={b} /></g>;
  });
}
const COUNT = { grain: 70, round: 19, ring: 9, leaf: 13, long: 13, strand: 13, chunk: 14 };

/** One ingredient in a steel katori. */
export const Bowl = memo(function Bowl({ id, size = 56 }) {
  const [form, a, b, big = 1] = look(id); const rnd = random(id);
  return (
    <svg className="art" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      <circle cx="32" cy="32" r="31" fill="#b9c3c9" /><circle cx="32" cy="31.2" r="29.6" fill="#eef2f4" /><circle cx="32" cy="32" r="26" fill={a} />
      {form === 'powder' ? <><circle cx="30" cy="29" r="19" fill={b} opacity=".7" /><circle cx="27" cy="26" r="9" fill="#fff" opacity=".35" /></>
        : form === 'liquid' ? <><circle cx="32" cy="32" r="23" fill={b} /><path d="M16 34c4-14 24-18 31-5M23 40c5 5 14 4 18-2" fill="none" stroke={a} strokeWidth="2.4" strokeLinecap="round" /></>
          : <><circle cx="32" cy="32" r="26" fill="#000" opacity=".14" />{pieces(form, a, b, Math.round(COUNT[form] / (big > 1 ? big * 1.2 : 1)), form === 'grain' ? 23 : 18.5, rnd, form === 'grain' ? big : 1.05)}</>}
    </svg>
  );
});

const FLAT = ['roti', 'paratha', 'chilla', 'dosa']; const HEAP = ['rice', 'pulao', 'khichdi', 'poha', 'upma', 'porridge', 'fasting']; const DRY = ['sabzi', 'salad']; const STRANDS = ['noodles', 'pasta'];
const SAUCE = [['spinach', '#4d7c34'], ['methi', '#7f8a3c'], ['sarson', '#4a7332'], ['curd', '#efd48c'], ['tomato', '#c7502a'], ['coconut', '#ecd7a2'], ['cream', '#e2a064'], ['milk', '#f0dfba'], ['toor', '#e2a42b'], ['moongdal', '#ebbb3c'], ['masoor', '#dd7a35'], ['chanadal', '#dda32e'], ['urad', '#cdb68a'], ['besan', '#e7bb48']];
const FLOUR = ['ragi', 'bajra', 'jowar', 'makkiatta', 'kuttu', 'besan', 'moongdal', 'moong', 'masoor', 'rava', 'oats', 'millet', 'atta', 'maida', 'rice'];
const HIDDEN = new Set(['oil', 'ghee', 'sugar', 'lemon', 'tamarind', 'jaggery', 'garlic', 'ginger', 'milk', 'cream', 'butter', 'curd']);

/** A dish, drawn by its type and its biggest ingredients. Not a photo, and never presented as one. */
export const DishArt = memo(function DishArt({ id, size = 64 }) {
  const r = byId.get(id); if (!r) return null;
  const rnd = random(id); const big = [...r.items].filter((i) => ingredients[i.id] && !HIDDEN.has(i.id)).sort((a, b) => b.g - a.g).map((i) => i.id); const has = (x) => r.items.some((i) => i.id === x);
  const kind = r.kind ?? 'sabzi'; const plate = <><circle cx="32" cy="32" r="31" fill="#c3ccd1" /><circle cx="32" cy="31.3" r="29.8" fill="#eef2f4" /><circle cx="32" cy="32" r="25.5" fill="#dfe5e8" /></>;
  const green = pieces('leaf', '#3f8f3d', '#66b058', 4, 12, rnd, 0.42, 'g');
  const mix = (list, n, R, s) => list.slice(0, 3).flatMap((x, k) => { const [f, a, b] = look(x); const form = f === 'powder' || f === 'liquid' ? 'grain' : f; return pieces(form, a, b, Math.max(3, Math.round((form === 'grain' ? 16 : n) / (k + 1))), R, rnd, s, `${k}-`); });
  let body;
  if (FLAT.includes(kind)) {
    const flour = FLOUR.find(has) ?? 'atta'; const [, a, b] = look(flour); const rest = big.filter((x) => !FLOUR.includes(x));
    body = <>{plate}<circle cx="32" cy="33" r="23" fill="#000" opacity=".12" /><circle cx="32" cy="31.5" r="23" fill={a} /><circle cx="31" cy="30" r="19" fill={b} opacity=".55" />{pieces('round', '#8c5423', '#a56a32', 9, 18, rnd, 0.5, 's')}{mix(rest, 5, 16, 0.42)}</>;
  } else if (HEAP.includes(kind)) {
    const grain = ['rice', 'poha', 'rava', 'dalia', 'oats', 'millet', 'quinoa', 'vermicelli', 'sabudana', 'ragi', 'bread', 'atta'].find(has); const [, a, b] = look(grain ?? 'rice'); const warm = ['khichdi', 'pulao', 'poha', 'upma'].includes(kind);
    body = <>{plate}<circle cx="32" cy="32" r="22" fill={warm ? '#e3b444' : a} />{pieces(grain === 'vermicelli' ? 'strand' : 'grain', warm ? '#eec75f' : a, warm ? '#fae3a0' : b, grain === 'vermicelli' ? 14 : 60, 20, rnd, 1.05)}{mix(big.filter((x) => x !== grain), 6, 16, 0.62)}{green}</>;
  } else if (STRANDS.includes(kind)) {
    body = <>{plate}<circle cx="32" cy="32" r="22" fill="#d9a647" />{pieces(kind === 'noodles' ? 'strand' : 'long', '#ecc566', '#f7de9b', 18, 17, rnd, 0.95)}{mix(big.filter((x) => !['noodles', 'pasta'].includes(x)), 5, 15, 0.55)}{green}</>;
  } else if (DRY.includes(kind)) {
    body = <><circle cx="32" cy="32" r="31" fill={kind === 'salad' ? '#c3ccd1' : '#3d4144'} /><circle cx="32" cy="31.4" r="28.6" fill={kind === 'salad' ? '#eef2f4' : '#595f63'} /><circle cx="32" cy="32" r="25.5" fill={kind === 'salad' ? '#d5e6bd' : '#b0752c'} />{mix(big, 12, 18.5, 0.95)}{green}</>;
  } else if (['idli', 'dhokla', 'sandwich', 'wrap', 'tikki', 'pakora', 'bites', 'muthia', 'kofta'].includes(kind) && kind !== 'kofta') {
    const main = kind === 'idli' ? ['#f3f0e4', '#ffffff'] : kind === 'dhokla' ? ['#ecc040', '#f8df82'] : ['sandwich', 'wrap'].includes(kind) ? ['#cf9850', '#f1d9ac'] : kind === 'bites' && big[0] ? look(big[0]).slice(1, 3) : ['#a8672c', '#d1924a'];
    const square = ['dhokla', 'sandwich', 'wrap'].includes(kind); const small = kind === 'bites' && ['round', 'grain', 'long'].includes(look(big[0])[0]);
    body = <>{plate}{small ? mix(big.slice(0, 1), 24, 17, 1) : [[22, 24], [42, 25], [24, 42], [43, 43]].map(([x, y], i) => (square ? <g key={i} transform={`translate(${x} ${y}) rotate(${Math.round(rnd() * 24 - 12)})`}><rect x="-9" y="-8" width="18" height="17" rx="3" fill={main[0]} /><rect x="-9" y="-9" width="18" height="14" rx="3" fill={main[1]} /></g> : <g key={i}><circle cx={x} cy={y + 1} r="9.4" fill={main[0]} /><circle cx={x - 0.6} cy={y - 0.8} r="7.8" fill={main[1]} /></g>))}{!small && mix(big.filter((x) => look(x)[0] !== 'powder' && look(x)[0] !== 'grain').slice(0, 2), 4, 14, 0.36)}{green}</>;
  } else {
    const sauce = (kind === 'soup' && look(big[0] ?? 'tomato')[1]) || (kind === 'raita' || kind === 'kadhi' ? (kind === 'raita' ? '#f3f0e6' : '#ecc75a') : SAUCE.find(([x]) => has(x))?.[1]) || '#b8662c';
    body = <><circle cx="32" cy="32" r="31" fill="#b9c3c9" /><circle cx="32" cy="31.2" r="29.6" fill="#eef2f4" /><circle cx="32" cy="32" r="25.5" fill={sauce} /><path d="M13 30c3-11 14-17 25-15" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="2.4" strokeLinecap="round" />{kind !== 'soup' && mix(big.filter((x) => !['tomato', 'onion', 'spinach', 'cashew'].includes(x)), 7, 14, 0.72)}{green}</>;
  }
  return <svg className="art" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">{body}</svg>;
});

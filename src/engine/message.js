import { byId, ingredients, spices } from './catalog.js';
import { neverUse } from './rules.js';
import { mealCheck } from './planner.js';

export function amount(id, g, lang = 'en') {
  const hi = lang === 'hi';
  const { unit, pieceGrams: p } = ingredients[id];
  if (p && p <= 5) return `${Math.max(1, Math.round(g / p))} ${hi ? 'नग' : 'pcs'}`;
  if (g < 5) return hi ? 'थोड़ा सा' : 'a little';
  const [small, big] = unit === 'ml' ? (hi ? ['मिली', 'लीटर'] : ['ml', 'L']) : hi ? ['ग्राम', 'किलो'] : ['g', 'kg'];
  const n = g < 1000 ? Math.round(g / 5) * 5 : g;
  return n >= 1000 ? `${Math.round(n / 50) / 20} ${big}` : `${n} ${small}`;
}

export function spoons(tsp, lang = 'en') {
  const q = Math.round(tsp * 4);
  if (q < 1) return lang === 'hi' ? 'चुटकी भर' : 'a pinch';
  return `${Math.floor(q / 4) || ''}${['', '¼', '½', '¾'][q % 4]} ${lang === 'hi' ? 'छोटा चम्मच' : 'tsp'}`;
}

export function sideText(side, people, lang, jainSalad) {
  const hi = lang === 'hi';
  switch (side.id) {
    case 'roti': return hi ? `${side.qty * people} रोटी` : `${side.qty * people} roti`;
    case 'rice': return hi ? `चावल ${60 * side.qty * people} ग्राम (कच्चा)` : `rice ${60 * side.qty * people} g (raw)`;
    case 'curd': return hi ? `दही ${side.qty * people} ग्राम` : `curd ${side.qty * people} g`;
    default: return hi ? (jainSalad ? 'खीरा-टमाटर सलाद' : 'खीरा-गाजर सलाद') : `cucumber and ${jainSalad ? 'tomato' : 'carrot'} salad`;
  }
}

const SLOT = { breakfast: ['Breakfast', 'नाश्ता'], lunch: ['Lunch', 'दोपहर का खाना'], dinner: ['Dinner', 'रात का खाना'] };

/** The message to the cook. Built from records only. No model writes any part of it. */
export function cookMessage(home, day, date, lang = 'en') {
  const hi = lang === 'hi';
  const name = (id) => ingredients[id][lang];
  const out = [hi ? `*HustleBite: कल का मेन्यू* (${home.people} लोग)` : `*HustleBite menu* (${home.people} ${home.people === 1 ? 'person' : 'people'})`,
    date.toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long' })];
  if (hi) out[0] = `*HustleBite मेन्यू* (${home.people} लोगों के लिए)`;
  const never = neverUse(home.profile);
  const rules = never.length ? [hi ? `⚠️ *बिल्कुल न डालें:* ${never.map(name).join(', ')}।` : `⚠️ *NEVER USE:* ${never.map(name).join(', ')}.`] : [];
  if (home.profile.jain) rules.push(hi ? 'दही को दाल, बेसन या सोया के साथ न मिलाएं।' : 'Do not mix curd with dal, besan or soya.');
  if (rules.length) out.push('', ...rules);
  const labels = new Set(); let missing = 0;
  for (const m of day) {
    const r = m.dish && byId.get(m.dish);
    const s = r && mealCheck(m, home);
    if (!s?.ok) { missing++; out.push('', hi ? `${SLOT[m.slot][1]}: तय नहीं है` : `${SLOT[m.slot][0]}: not decided yet`); continue; }
    s.labelCheck.forEach((id) => labels.add(id));
    out.push('', `${SLOT[m.slot][+hi]}: *${hi ? r.hi : r.en}* (${r.minutes} ${hi ? 'मिनट' : 'min'})`);
    if (m.skip) { // asked for this meal only, so it is written next to this meal
      const ids = neverUse(m.skip).filter((id) => !never.includes(id));
      if (ids.length) out.push(hi ? `⚠️ *इसमें बिल्कुल न डालें:* ${ids.map(name).join(', ')}।` : `⚠️ *NEVER USE in this dish:* ${ids.map(name).join(', ')}.`);
      if (m.skip.jain && !home.profile.jain) out.push(hi ? 'दही को दाल, बेसन या सोया के साथ न मिलाएं।' : 'Do not mix curd with dal, besan or soya.');
    }
    if (r.ahead) out.push(`${hi ? 'पहले से' : 'Before'}: ${r.ahead[lang]}`);
    out.push(s.items.map((i) => `• ${name(i.id)}: ${amount(i.id, i.g * home.people, lang)}`).join('\n'));
    out.push(`${hi ? 'मसाले' : 'Spices'}: ${r.spices.map((x) => `${spices[x.id][lang]} ${spoons(x.tsp * home.people, lang)}`).join(', ')}`);
    if (s.sides.length) out.push(`${hi ? 'साथ में' : 'With'}: ${s.sides.map((x) => sideText(x, home.people, lang, s.saladJain)).join(', ')}`);
    if (s.leftOut.length) out.push(`${hi ? 'न डालें' : 'Leave out'}: ${s.leftOut.map(name).join(', ')}`);
    if (r.videos[0]) out.push(`${hi ? 'वीडियो' : 'Video'}: https://youtu.be/${r.videos[0].id}`);
  }
  out.push('');
  if (labels.size) out.push(hi ? `पैकेट देखें: ${[...labels].map((id) => spices[id].hi).join(', ')} में प्याज़ या लहसुन पाउडर न हो।` : `Check the packet: no onion or garlic powder in ${[...labels].map((id) => spices[id].en).join(', ')}.`);
  out.push(hi ? 'वीडियो में सामग्री अलग हो सकती है। ऊपर लिखी मात्रा और नियम ही मानें।' : 'The video may use other ingredients. Follow the amounts and rules written here.');
  return { text: out.join('\n'), missing };
}

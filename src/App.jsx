import { useEffect, useMemo, useState } from 'react';
import { byId, ingredients, spices, setOwnRecipes } from './engine/catalog.js';
import { check, nutrition, DEFAULT_PROFILE } from './engine/rules.js';
import { makePlan, swap, shopping, coverage, dailyCalories, options, GOALS } from './engine/planner.js';
import { cookMessage, amount, spoons, sideText } from './engine/message.js';
import Discover from './Discover.jsx';

const KEY = 'hustlebite-v1';
const today = () => { const d = new Date(); if (d.getHours() >= 12) d.setDate(d.getDate() + 1); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const FRESH = { home: { people: 4, days: 7, goal: 'balanced', profile: DEFAULT_PROFILE }, plan: null, start: null, ticked: [], lang: 'en', favourites: [], own: [], videos: [] };
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.home?.profile) { setOwnRecipes(s.own ?? []); return { ...FRESH, ...s, home: { ...FRESH.home, ...s.home, profile: { ...DEFAULT_PROFILE, ...s.home.profile } } }; } } catch { /* start fresh */ }
  return FRESH;
}
const dayName = (start, i, opts = { weekday: 'long', day: 'numeric', month: 'short' }) => { const d = new Date(start); d.setDate(d.getDate() + i); return d.toLocaleDateString('en-IN', opts); };
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export default function App() {
  const [state, setState] = useState(load);
  const [tab, setTab] = useState(state.plan ? 'week' : 'home');
  const [dish, setDish] = useState(null);
  const [note, setNote] = useState('');
  const [view, setView] = useState('ask');
  const [query, setQuery] = useState('');
  const { plan, favourites, own, videos } = state;
  const home = useMemo(() => ({ ...state.home, favourites }), [state.home, favourites]);
  const update = (patch) => setState((s) => ({ ...s, ...patch }));
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: the plan lasts until the tab closes */ } }, [state]);
  useEffect(() => { window.scrollTo(0, 0); }, [tab]);

  const build = () => {
    const { days, dropped } = makePlan(home, plan);
    update({ plan: days, start: today(), ticked: [] });
    setNote(dropped.map((d) => `${byId.get(d.dish).en} was unlocked and replaced: ${d.reason}.`).join(' '));
    setTab('week');
  };
  const doSwap = (d, slot, wanted) => {
    const out = swap(home, plan, d, slot, wanted);
    if (out.ok) update({ plan: out.days, ticked: [] });
    setNote(out.ok ? '' : `Not added: ${out.reason}.`);
    return out;
  };
  const setHome = (patch) => { // a rule change re-checks the saved plan straight away
    const next = { ...home, ...patch, profile: { ...home.profile, ...patch.profile } };
    next.profile.lighter = next.goal === 'weightLoss'; // smaller roti and rice portions
    update({ home: next, ...(plan && { plan: plan.map((day) => day.map((m) => (m.dish && !check(byId.get(m.dish), next.profile).ok ? { ...m, dish: null, locked: false } : m))) }) });
  };
  const clear = () => { try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } setOwnRecipes([]); setState(FRESH); setTab('home'); setNote('Your plan, food rules and favourites were cleared from this browser.'); };

  const toggleDish = (id) => update({ favourites: favourites.includes(id) ? favourites.filter((x) => x !== id) : [id, ...favourites] });
  const toggleVideo = (v) => update({ videos: videos.some((x) => x.id === v.id) ? videos.filter((x) => x.id !== v.id) : [{ ...v, at: Date.now() }, ...videos].slice(0, 100) });
  const saveOwn = (recipe) => { if (!check(recipe, home.profile, { ignoreTime: true }).ok) return false; const next = [recipe, ...own.filter((r) => r.id !== recipe.id)]; setOwnRecipes(next); update({ own: next }); return true; };
  const removeOwn = (id) => { const next = own.filter((r) => r.id !== id); setOwnRecipes(next); update({ own: next, favourites: favourites.filter((x) => x !== id), ...(plan && { plan: plan.map((day) => day.map((m) => (m.dish === id ? { ...m, dish: null, locked: false } : m))) }) }); };
  const searchVideos = (q) => { setQuery(q); setView('videos'); };

  const tabs = [['home', 'Home'], ['week', 'My week'], ['send', 'Send'], ['shop', 'Shopping'], ['find', 'Discover']];
  return (
    <>
      <header><img src="/favicon.svg" alt="" width="30" height="30" /><strong>HustleBite</strong><span>Fuel your hustle</span></header>
      <main>
        {note && <p className="note" role="status">{note} <button className="link" onClick={() => setNote('')}>Close</button></p>}
        {tab === 'home' && <Home home={home} setHome={setHome} build={build} clear={clear} />}
        {tab === 'week' && (plan ? <Week {...{ home, plan, start: state.start, doSwap, update, setDish, setTab, build }} /> : <Empty go={() => setTab('home')} />)}
        {tab === 'send' && (plan ? <Send {...{ home, plan, start: state.start, lang: state.lang, update }} /> : <Empty go={() => setTab('home')} />)}
        {tab === 'shop' && (plan ? <Shop {...{ home, plan, ticked: state.ticked, update }} /> : <Empty go={() => setTab('home')} />)}
        {tab === 'find' && <Discover {...{ view, setView, query, setQuery, searchVideos, home, plan, doSwap, setDish, favourites, toggleDish, own, saveOwn, removeOwn, videos, toggleVideo }} dayName={(d, o) => dayName(state.start, d, o)} />}
      </main>
      <nav aria-label="Main">{tabs.map(([id, label]) => <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>{label}</button>)}</nav>
      {dish && <Dish {...dish} home={home} saved={favourites.includes(dish.id)} toggle={() => toggleDish(dish.id)} close={() => setDish(null)} />}
    </>
  );
}

const Empty = ({ go }) => <section><h1>No plan yet</h1><p>Set up your home once, and your week appears here.</p><button className="main" onClick={go}>Set up my home</button></section>;
const Pills = ({ label, value, options: list, set }) => (
  <fieldset><legend>{label}</legend><div className="pills">{list.map(([v, text]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => set(v)}>{text}</button>)}</div></fieldset>
);
const Toggle = ({ on, set, title, children }) => <label className="toggle"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} /><span><b>{title}</b>{children}</span></label>;

function Home({ home, setHome, build, clear }) {
  const p = home.profile;
  const [pick, setPick] = useState('');
  return (
    <section>
      <h1>Aaj khane mein kya banayein?</h1>
      <p className="lead">Plan a week of veg meals, then send your cook the exact quantities on WhatsApp. No sign-up.</p>
      <h2>Food rules at home</h2>
      <Toggle on={p.noOnionGarlic} set={(v) => setHome({ profile: { noOnionGarlic: v } })} title="No onion, no garlic">Also skips spring onion</Toggle>
      <Toggle on={p.jain} set={(v) => setHome({ profile: { jain: v } })} title="Jain">No roots, onion or garlic, and no curd with dal or besan</Toggle>
      {p.jain && <Toggle on={p.noGreens} set={(v) => setHome({ profile: { noGreens: v } })} title="No leafy greens for now">For Paryushan or Chaturmas</Toggle>}
      <label className="field">Never use this ingredient
        <select value={pick} onChange={(e) => { if (e.target.value) setHome({ profile: { avoid: [...p.avoid, e.target.value] } }); setPick(''); }}>
          <option value="">Choose one…</option>
          {Object.entries(ingredients).filter(([id]) => !p.avoid.includes(id)).sort((a, b) => a[1].en.localeCompare(b[1].en)).map(([id, i]) => <option key={id} value={id}>{i.en}</option>)}
        </select></label>
      {p.avoid.length > 0 && <div className="pills">{p.avoid.map((id) => <button key={id} aria-label={`Allow ${ingredients[id].en} again`} onClick={() => setHome({ profile: { avoid: p.avoid.filter((x) => x !== id) } })}>{ingredients[id].en} ✕</button>)}</div>}
      <h2>This week</h2>
      <Pills label="Food goal" value={home.goal} set={(goal) => setHome({ goal })} options={Object.entries(GOALS).map(([k, g]) => [k, g.name])} />
      <p className="hint">{GOALS[home.goal].rule}. Estimated per person, not medical advice.</p>
      <Pills label="People" value={home.people} set={(people) => setHome({ people })} options={[1, 2, 3, 4, 5, 6].map((n) => [n, n])} />
      <Pills label="Days" value={home.days} set={(days) => setHome({ days })} options={[1, 3, 5, 7].map((n) => [n, n])} />
      <Pills label="Cooking time" value={p.maxMinutes} set={(m) => setHome({ profile: { maxMinutes: m, allowSoaking: m > 30 } })} options={[[20, '20 min'], [30, '30 min'], [60, 'Up to 60']]} />
      <p className="hint">{p.maxMinutes > 30 ? 'Includes dishes that need soaking.' : 'No soaking, nothing longer than this.'}</p>
      <button className="main" onClick={build}>Plan my week</button>
      <p className="hint">Your rules, plan and list stay in this browser. Nutrition is an estimate. For an allergy, check every ingredient and packet yourself. <button className="link" onClick={clear}>Clear my data</button></p>
    </section>
  );
}

function Week({ home, plan, start, doSwap, update, setDish, setTab, build }) {
  const c = coverage(home, plan);
  const kcal = home.goal === 'weightLoss' ? dailyCalories(home, plan) : 0;
  const lock = (d, slot) => update({ plan: plan.map((day, i) => (i === d ? day.map((m) => (m.slot === slot ? { ...m, locked: !m.locked } : m)) : day)) });
  return (
    <section>
      <h1>My week</h1>
      <p className="lead">{c.onGoal} of {c.total} meals meet “{GOALS[home.goal].name}”.{c.onGoal < c.total && ' The rest follow your food rules but miss the goal, and are marked.'}</p>
      {kcal > 0 && <p className="note">These meals come to about {kcal} kcal a day for each person. Most adults need more than that, even to lose weight slowly, so add fruit, milk, curd or a handful of nuts. Not for children or during pregnancy. If you have a health condition, ask a doctor or dietitian first.</p>}
      {plan.map((day, d) => (
        <div className="day" key={d}><h2>{dayName(start, d)}</h2>
          {day.map((m) => {
            const r = m.dish && byId.get(m.dish); const s = r && check(r, home.profile);
            if (!s?.ok) return <div className="meal" key={m.slot}><div><small>{cap(m.slot)}</small><b>Nothing fits your rules and time</b></div><button onClick={() => doSwap(d, m.slot)}>Find one</button></div>;
            const n = nutrition(s); const ok = GOALS[home.goal].test(n, m.slot === 'breakfast');
            return <div className="meal" key={m.slot}>
              <button className="open" onClick={() => setDish({ id: m.dish })}><small>{cap(m.slot)}</small><b>{r.en}</b><span>{r.minutes} min · about {Math.round(n.kcal)} kcal · {Math.round(n.protein)} g protein{!ok && <em> · misses goal</em>}</span></button>
              <button onClick={() => doSwap(d, m.slot)} disabled={options(home, m.slot).length < 2}>Swap</button>
              <button aria-pressed={!!m.locked} onClick={() => lock(d, m.slot)}>{m.locked ? 'Locked' : 'Lock'}</button></div>;
          })}</div>))}
      <button className="main" onClick={() => setTab('send')}>Send to cook</button>
      <button className="second" onClick={build}>Change the unlocked meals</button>
    </section>
  );
}

function Dish({ id, limits, people, home, saved, toggle, close }) {
  const r = byId.get(id); const profile = limits ? { ...limits, lighter: home.profile.lighter } : home.profile; const n = people ?? home.people;
  const s = check(r, profile, { ignoreTime: true });
  useEffect(() => { const k = (e) => e.key === 'Escape' && close(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [close]);
  if (!r || !s.ok) return null;
  const n1 = nutrition(s);
  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label={r.en} onClick={(e) => e.target === e.currentTarget && close()}><div>
      <button className="close" onClick={close} autoFocus>Close</button>
      <h1>{r.en}</h1>{!r.mine && <button className="heart" aria-pressed={saved} onClick={toggle}>{saved ? '♥ Saved' : '♡ Save'}</button>}<p className="hi" lang="hi">{r.hi}</p>
      <p>{r.minutes} minutes · for {n} · about {Math.round(n1.kcal)} kcal and {Math.round(n1.protein)} g protein a person{r.ahead && <> · <b>{r.ahead.en}</b></>}</p>
      {s.leftOut.length > 0 && <p className="note">Skip {s.leftOut.map((i) => ingredients[i].en.toLowerCase()).join(' and ')} wherever a step mentions it. The dish works without it.</p>}
      {s.labelCheck.length > 0 && <p className="note">Check the packet of {s.labelCheck.map((i) => spices[i].en.toLowerCase()).join(', ')} for onion or garlic powder.</p>}
      <h2>Ingredients</h2><ul>{s.items.map((i) => <li key={i.id}><span>{ingredients[i.id].en}</span><b>{amount(i.id, i.g * n)}</b></li>)}{r.spices.map((x) => <li key={x.id}><span>{spices[x.id].en}</span><b>{spoons(x.tsp * n)}</b></li>)}</ul>
      {s.sides.length > 0 && <p>With {s.sides.map((x) => sideText(x, n, 'en', s.saladJain)).join(', ')}</p>}
      <h2>Steps</h2><ol>{r.steps.map((t) => <li key={t}>{t}</li>)}</ol>
      <h2>Video</h2><p>{r.videos.map((v) => <a key={v.id} href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer">{v.channel}</a>)}{!r.videos.length && <a href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`veg ${r.en} recipe`)}`} target="_blank" rel="noreferrer">Search YouTube for {r.en.toLowerCase()}</a>}</p>
      <p className="hint">{r.mine ? 'You made this one from fixed cooking rules. It hasn’t been kitchen-tested.' : `The chef may use ingredients your home avoids. Follow the list above. Record ${r.id}, links checked 23 Dec 2026.`}</p>
    </div></div>
  );
}

function Send({ home, plan, start, lang, update }) {
  const [day, setDay] = useState(0); const [done, setDone] = useState('');
  const d = Math.min(day, plan.length - 1);
  const { text, missing } = useMemo(() => { const when = new Date(start); when.setDate(when.getDate() + d); return cookMessage(home, plan[d], when, lang); }, [home, plan, start, d, lang]);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setDone('Copied. Paste it into your cook’s chat.'); } catch { setDone('Copying is blocked here. Select the message and copy it.'); } };
  return (
    <section><h1>Send to your cook</h1>
      <Pills label="Day" value={d} set={setDay} options={plan.map((_, i) => [i, dayName(start, i, { weekday: 'short', day: 'numeric' })])} />
      <Pills label="Language" value={lang} set={(l) => update({ lang: l })} options={[['en', 'English'], ['hi', 'हिन्दी']]} />
      {missing > 0 && <p className="note">{missing} {missing === 1 ? 'meal is' : 'meals are'} not decided. The message says so.</p>}
      <pre lang={lang}>{text}</pre>
      <a className="main" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">Open in WhatsApp</a>
      <button className="second" onClick={copy}>Copy message</button>
      <p className="hint" role="status">{done || 'You choose the chat and press send. HustleBite can’t see whether your cook read it.'}</p>
    </section>
  );
}

function Shop({ home, plan, ticked, update }) {
  const list = shopping(home, plan);
  const spice = [...new Set(plan.flat().flatMap((m) => (m.dish ? byId.get(m.dish).spices.map((s) => s.id) : [])))];
  const Row = ({ id, children }) => <li><label><input type="checkbox" checked={ticked.includes(id)} onChange={() => update({ ticked: ticked.includes(id) ? ticked.filter((x) => x !== id) : [...ticked, id] })} />{children}</label></li>;
  return (
    <section><h1>Shopping</h1><p className="lead">Everything for {plan.length} {plan.length === 1 ? 'day' : 'days'} and {home.people} {home.people === 1 ? 'person' : 'people'}, added up once.</p>
      {list.map(([aisle, items]) => <div key={aisle}><h2>{aisle}</h2><ul className="shop">{items.map(({ id, g }) => <Row key={id} id={id}><span>{ingredients[id].en}</span><b>{amount(id, g)}</b></Row>)}</ul></div>)}
      <h2>Spices to have at home</h2><ul className="shop">{spice.map((id) => <Row key={id} id={`s-${id}`}><span>{spices[id].en}</span></Row>)}</ul>
    </section>
  );
}


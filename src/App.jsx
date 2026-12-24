import { useEffect, useMemo, useState } from 'react';
import { byId, ingredients, spices } from './engine/catalog.js';
import { check, nutrition, DEFAULT_PROFILE } from './engine/rules.js';
import { makePlan, swap, shopping, coverage, options, GOALS } from './engine/planner.js';
import { cookMessage, amount, spoons, sideText } from './engine/message.js';
import { answer } from './engine/ask.js';

const KEY = 'hustlebite-v1';
const today = () => { const d = new Date(); if (d.getHours() >= 12) d.setDate(d.getDate() + 1); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const FRESH = { home: { people: 4, days: 7, goal: 'balanced', profile: DEFAULT_PROFILE }, plan: null, start: null, ticked: [], lang: 'en' };
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.home?.profile) return { ...FRESH, ...s, home: { ...FRESH.home, ...s.home, profile: { ...DEFAULT_PROFILE, ...s.home.profile } } }; } catch { /* start fresh */ }
  return FRESH;
}
const dayName = (start, i, opts = { weekday: 'long', day: 'numeric', month: 'short' }) => { const d = new Date(start); d.setDate(d.getDate() + i); return d.toLocaleDateString('en-IN', opts); };
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export default function App() {
  const [state, setState] = useState(load);
  const [tab, setTab] = useState(state.plan ? 'week' : 'home');
  const [dish, setDish] = useState(null);
  const [note, setNote] = useState('');
  const { home, plan } = state;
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
    update({ home: next, ...(plan && { plan: plan.map((day) => day.map((m) => (m.dish && !check(byId.get(m.dish), next.profile).ok ? { ...m, dish: null, locked: false } : m))) }) });
  };
  const clear = () => { try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } setState(FRESH); setTab('home'); setNote('Your plan and food rules were cleared from this browser.'); };

  const tabs = [['home', 'Home'], ['week', 'My week'], ['send', 'Send'], ['shop', 'Shopping'], ['ask', 'Ask']];
  return (
    <>
      <header><img src="/favicon.svg" alt="" width="30" height="30" /><strong>HustleBite</strong><span>Fuel your hustle</span></header>
      <main>
        {note && <p className="note" role="status">{note} <button className="link" onClick={() => setNote('')}>Close</button></p>}
        {tab === 'home' && <Home home={home} setHome={setHome} build={build} clear={clear} />}
        {tab === 'week' && (plan ? <Week {...{ home, plan, start: state.start, doSwap, update, setDish, setTab, build }} /> : <Empty go={() => setTab('home')} />)}
        {tab === 'send' && (plan ? <Send {...{ home, plan, start: state.start, lang: state.lang, update }} /> : <Empty go={() => setTab('home')} />)}
        {tab === 'shop' && (plan ? <Shop {...{ home, plan, ticked: state.ticked, update }} /> : <Empty go={() => setTab('home')} />)}
        {tab === 'ask' && <Ask {...{ home, plan, start: state.start, doSwap, setDish }} />}
      </main>
      <nav aria-label="Main">{tabs.map(([id, label]) => <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>{label}</button>)}</nav>
      {dish && <Dish {...dish} home={home} close={() => setDish(null)} />}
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
  const lock = (d, slot) => update({ plan: plan.map((day, i) => (i === d ? day.map((m) => (m.slot === slot ? { ...m, locked: !m.locked } : m)) : day)) });
  return (
    <section>
      <h1>My week</h1>
      <p className="lead">{c.onGoal} of {c.total} meals meet “{GOALS[home.goal].name}”.{c.onGoal < c.total && ' The rest follow your food rules but miss the goal, and are marked.'}</p>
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

function Dish({ id, limits, people, home, close }) {
  const r = byId.get(id); const profile = limits ?? home.profile; const n = people ?? home.people;
  const s = check(r, profile, { ignoreTime: true });
  useEffect(() => { const k = (e) => e.key === 'Escape' && close(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [close]);
  if (!s.ok) return null;
  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label={r.en} onClick={(e) => e.target === e.currentTarget && close()}><div>
      <button className="close" onClick={close} autoFocus>Close</button>
      <h1>{r.en}</h1><p className="hi" lang="hi">{r.hi}</p>
      <p>{r.minutes} minutes · for {n}{r.ahead && <> · <b>{r.ahead.en}</b></>}</p>
      {s.leftOut.length > 0 && <p className="note">Skip {s.leftOut.map((i) => ingredients[i].en.toLowerCase()).join(' and ')} wherever a step mentions it. The dish works without it.</p>}
      {s.labelCheck.length > 0 && <p className="note">Check the packet of {s.labelCheck.map((i) => spices[i].en.toLowerCase()).join(', ')} for onion or garlic powder.</p>}
      <h2>Ingredients</h2><ul>{s.items.map((i) => <li key={i.id}><span>{ingredients[i.id].en}</span><b>{amount(i.id, i.g * n)}</b></li>)}{r.spices.map((x) => <li key={x.id}><span>{spices[x.id].en}</span><b>{spoons(x.tsp * n)}</b></li>)}</ul>
      {s.sides.length > 0 && <p>With {s.sides.map((x) => sideText(x, n, 'en', s.saladJain)).join(', ')}</p>}
      <h2>Steps</h2><ol>{r.steps.map((t) => <li key={t}>{t}</li>)}</ol>
      <h2>Video</h2><p>{r.videos.map((v) => <a key={v.id} href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer">{v.channel}</a>)}</p>
      <p className="hint">The chef may use ingredients your home avoids. Follow the list above. Record {r.id}, links checked 23 Dec 2026.</p>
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

function Ask({ home, plan, start, doSwap, setDish }) {
  const [q, setQ] = useState(''); const [log, setLog] = useState([]); const [busy, setBusy] = useState(false); const [added, setAdded] = useState('');
  const send = async (question) => {
    if (!question.trim() || busy) return;
    setBusy(true); setQ(''); setAdded('');
    let a;
    try {
      const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question, home: { people: home.people, profile: home.profile } }), signal: AbortSignal.timeout(25000) });
      if (!r.ok) throw new Error(); a = await r.json(); if (!a.cards) throw new Error();
    } catch { a = answer(question, home); }
    // The browser checks every card again, so a wrong server answer still cannot reach the plan.
    a.cards = a.cards.filter((c) => byId.has(c.id) && check(byId.get(c.id), home.profile, { ignoreTime: true }).ok);
    setLog((l) => [{ question, ...a, id: Date.now() }, ...l]); setBusy(false);
  };
  const vote = (id, v) => setLog((l) => l.map((x) => (x.id === id ? { ...x, vote: v } : x)));
  const report = (x) => `HustleBite report\nQuestion: ${x.question}\nAnswer type: ${x.type} (${x.route ?? 'refused'})\nRecords: ${x.cards.map((c) => c.id).join(', ') || 'none'}\nProblem: ${x.vote}`;
  return (
    <section><h1>Ask HustleBite</h1><p className="lead">Finds dishes in our 63 recipes. It never changes your food rules.</p>
      <form onSubmit={(e) => { e.preventDefault(); send(q); }}><input aria-label="Your question" value={q} maxLength={200} onChange={(e) => setQ(e.target.value)} placeholder="Paneer in 20 minutes, no onion" /><button className="main" disabled={busy}>{busy ? 'Looking…' : 'Ask'}</button></form>
      {!log.length && <div className="pills">{['Quick paneer dinner without garlic for five', 'dhal with spinach', 'Can I use tofu instead of paneer?'].map((x) => <button key={x} onClick={() => send(x)}>{x}</button>)}</div>}
      <p className="hint" role="status">{added}</p>
      {log.map((x) => <article key={x.id}><p className="q">{x.question}</p><p>{x.text}</p>
        {x.cards.map((c) => { const r = byId.get(c.id); const fits = check(r, home.profile);
          return <div className="card" key={c.id}><b>{r.en}</b><span>{r.minutes} min · for {c.people}{r.ahead && ` · ${r.ahead.en.toLowerCase()}`}</span>
            <span>{c.items.filter((i) => i.g / c.people >= 25).slice(0, 4).map((i) => `${ingredients[i.id].en} ${amount(i.id, i.g)}`).join(', ')}</span>
            {c.leftOut.length > 0 && <span>Skips {c.leftOut.map((i) => ingredients[i].en.toLowerCase()).join(', ')}</span>}
            <small>Source: <a href={`https://www.youtube.com/watch?v=${r.videos[0].id}`} target="_blank" rel="noreferrer">{r.videos[0].channel}</a> · record {c.id} · link checked 23 Dec 2026</small>
            <div><button onClick={() => setDish({ id: c.id, limits: x.limits, people: c.people })}>See recipe</button>
              {plan && fits.ok && <select aria-label={`Add ${r.en} to a day`} value="" onChange={(e) => { const [d, slot] = e.target.value.split('|'); if (doSwap(+d, slot, c.id).ok) setAdded(`${r.en} added to ${dayName(start, +d, { weekday: 'long' })} ${slot}.`); }}>
                <option value="">Add to plan…</option>{plan.flatMap((_, d) => r.slots.map((slot) => <option key={`${d}${slot}`} value={`${d}|${slot}`}>{dayName(start, d, { weekday: 'short' })} {slot}</option>))}</select>}</div></div>; })}
        {x.vote ? (x.vote === 'helpful' ? <p className="hint">Noted on this screen only. Thanks.</p> : <p className="hint">Nothing is sent by itself. <a href={`https://wa.me/?text=${encodeURIComponent(report(x))}`} target="_blank" rel="noreferrer">Share a report</a> with whoever gave you this link.</p>)
          : <div className="votes">Did this help? <button onClick={() => vote(x.id, 'helpful')}>Yes</button>{['Wrong ingredient', 'Wrong amount', 'Not what I asked'].map((v) => <button key={v} onClick={() => vote(x.id, v)}>{v}</button>)}</div>}
      </article>)}
    </section>
  );
}

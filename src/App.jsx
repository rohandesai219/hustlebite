import { useEffect, useMemo, useState } from 'react';
import { byId, ingredients, spices, setOwnRecipes } from './engine/catalog.js';
import { check, nutrition, blockReason, hasRules, DEFAULT_PROFILE } from './engine/rules.js';
import { makePlan, emptyPlan, swap, mealCheck, homeFor, skipOf, SLOTS, coverage, dailyCalories, options, swapChoices, kitchenMatch, GOALS } from './engine/planner.js';
import { cookMessage, amount, spoons, sideText } from './engine/message.js';
import { makeOptions, suggestions, alsoHave, readKitchen, GROUPS } from './engine/suggest.js';
import { NONVEG } from './engine/ask.js';
import { iso, addDays, syncLists, splitItems } from './engine/lists.js';
import Discover from './Discover.jsx';
import Shopping from './Shopping.jsx';

const KEY = 'hustlebite-v1';
const today = () => { const d = new Date(); if (d.getHours() >= 12) d.setDate(d.getDate() + 1); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const FRESH = { home: { people: 4, days: 7, goal: 'balanced', have: [], other: [], make: [], profile: DEFAULT_PROFILE }, plan: null, start: null, lists: [], listId: null, lang: 'en', favourites: [], own: [], videos: [] };
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.home?.profile) { setOwnRecipes(s.own ?? []); return { ...FRESH, ...s, home: { ...FRESH.home, ...s.home, profile: { ...DEFAULT_PROFILE, ...s.home.profile } } }; } } catch { /* start fresh */ }
  return FRESH;
}
const dayName = (start, i, opts = { weekday: 'long', day: 'numeric', month: 'short' }) => { const d = new Date(start); d.setDate(d.getDate() + i); return d.toLocaleDateString('en-IN', opts); };
const outside = (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
const plain = (id) => ingredients[id].en.replace(/\s*\(.*\)/, '');
const words = (ids) => { const w = ids.map((id) => plain(id).toLowerCase()); return w.length < 2 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w.at(-1)}`; };
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export default function App() {
  const [state, setState] = useState(load);
  const [tab, setTab] = useState(state.plan ? 'week' : 'home');
  const [dish, setDish] = useState(null);
  const [note, setNote] = useState('');
  const [adding, setAdding] = useState(null);
  const [swapping, setSwapping] = useState(null);
  const [view, setView] = useState('ask');
  const [query, setQuery] = useState('');
  const { plan, favourites, own, videos } = state;
  const home = useMemo(() => ({ ...state.home, favourites }), [state.home, favourites]);
  const update = (patch) => setState((s) => ({ ...s, ...patch }));
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: the plan lasts until the tab closes */ } }, [state]);
  useEffect(() => { window.scrollTo(0, 0); }, [tab]);

  // Shopping lists follow the plan while their dates overlap, and keep their last copy after that.
  useEffect(() => { const next = syncLists(state.lists, home, plan, state.start); if (next !== state.lists) update({ lists: next }); }, [state.lists, home, plan, state.start]);

  const midnight = new Date().setHours(0, 0, 0, 0);
  const over = !!plan && addDays(iso(state.start), plan.length) <= iso(midnight);
  /** From Home, a week that has already begun is replaced. From My week, its dates stay as they are. */
  const build = (keepDates) => {
    const keep = plan && (keepDates || state.start >= midnight);
    const { days, dropped } = makePlan(keepDates ? { ...home, days: plan.length } : home, keep ? plan : null);
    update({ plan: days, start: keep ? state.start : today() });
    setNote(dropped.map((d) => `${byId.get(d.dish).en} was unlocked and replaced: ${d.reason}.`).join(' '));
    setTab('week');
  };
  /** Fills only the gaps: everything already chosen stays, with its lock as it was. */
  const fillGaps = () => {
    const { days } = makePlan({ ...home, days: plan.length }, plan.map((day) => day.map((m) => ({ ...m, locked: !!m.dish }))));
    update({ plan: days.map((day, d) => day.map((m, i) => ({ ...m, locked: plan[d][i].dish ? plan[d][i].locked : false }))) });
  };
  const doSwap = (d, slot, wanted, opts) => {
    const out = swap(home, plan, d, slot, wanted, opts);
    if (out.ok) update({ plan: out.days });
    return out;
  };
  /** Puts a chosen dish on a chosen day, starting or lengthening the plan if needed. */
  const addDish = (id, length, d, slot, skip) => {
    const base = plan && !over ? [...plan, ...emptyPlan(Math.max(0, length - plan.length))] : emptyPlan(length);
    const out = swap(home, base, d, slot, id, { anyTime: true, skip });
    if (out.ok) setState((s) => ({ ...s, plan: out.days, start: plan && !over ? s.start : today(), home: { ...s.home, days: Math.max(length, base.length) } }));
    return out;
  };
  const setHome = (patch) => { // a new time limit re-checks the saved plan straight away
    const next = { ...home, ...patch, profile: { ...home.profile, ...patch.profile } };
    next.profile.lighter = next.goal === 'weightLoss'; // smaller roti and rice portions
    update({ home: next, ...(plan && { plan: plan.map((day) => day.map((m) => (m.dish && !mealCheck(m, next).ok ? { ...m, dish: null, locked: false } : m))) }) });
  };
  const clear = () => { try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } setOwnRecipes([]); setState(FRESH); setTab('home'); setNote('Your plan, kitchen list, shopping lists and favourites were cleared from this browser.'); };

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
        {tab === 'home' && <Home {...{ home, setHome, clear, setDish, favourites, toggleDish }} build={() => build(false)} add={(id) => setAdding({ id, skip: null })} />}
        {tab === 'week' && (plan ? <Week {...{ home, plan, start: state.start, doSwap, setSwapping, update, setDish, setTab, fillGaps }} build={() => build(true)} /> : <Empty go={() => setTab('home')} />)}
        {tab === 'send' && (plan ? <Send {...{ home, plan, start: state.start, lang: state.lang, update }} /> : <Empty go={() => setTab('home')} />)}
        {tab === 'shop' && <Shopping {...{ lists: state.lists, listId: state.listId, plan, start: state.start, update }} />}
        {tab === 'find' && <Discover {...{ view, setView, query, setQuery, searchVideos, home, setDish, add: (id, limits) => setAdding({ id, skip: skipOf(limits) }), favourites, toggleDish, own, saveOwn, removeOwn, videos, toggleVideo }} />}
      </main>
      <nav aria-label="Main">{tabs.map(([id, label]) => <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>{label}</button>)}</nav>
      {swapping && plan && <SwapSheet {...swapping} home={home} plan={plan} start={state.start} doSwap={doSwap} close={() => setSwapping(null)} goHome={() => { setSwapping(null); setTab('home'); }} />}
      {adding && <AddSheet {...adding} plan={over ? null : plan} start={plan && !over ? state.start : today()} home={home} addDish={addDish} close={() => setAdding(null)} goWeek={() => { setAdding(null); setTab('week'); }} />}
      {dish && <Dish {...dish} home={home} saved={favourites.includes(dish.id)} toggle={() => toggleDish(dish.id)} add={() => { setAdding({ id: dish.id, skip: skipOf(dish.limits) }); setDish(null); }} close={() => setDish(null)} />}
    </>
  );
}

const Empty = ({ go }) => <section><h1>No plan yet</h1><p>Pick what’s in your kitchen, then plan your week or add dishes one by one.</p><button className="main" onClick={go}>Start on Home</button></section>;
const Pills = ({ label, value, options: list, set }) => (
  <fieldset><legend>{label}</legend><div className="pills">{list.map(([v, text]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => set(v)}>{text}</button>)}</div></fieldset>
);

function Home({ home, setHome, build, clear, setDish, favourites, toggleDish, add }) {
  const p = home.profile; const have = home.have.filter((id) => !blockReason(id, p));
  const [extra, setExtra] = useState(0); // 0: only dishes made from what was ticked
  const other = home.other; const choices = useMemo(() => makeOptions(home, extra), [home, extra]);
  const chosen = home.make.filter((id) => choices.some((c) => c.id === id));
  const [n, setN] = useState(4);
  const groups = useMemo(() => suggestions(home, chosen, n, extra), [home, chosen.join(), n, extra]);
  const ask = useMemo(() => alsoHave(home, chosen).filter((x) => !blockReason(x.id, p)), [home, chosen.join()]);
  const kitchen = (x) => { setN(4); setExtra(0); setHome(x); };
  const pick = (id) => { setN(4); setHome({ make: chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id] }); };
  return (
    <section>
      <h1>Aaj khane mein kya banayein?</h1>
      <p className="lead">Tell us what’s at home, pick dishes you like, and send your cook the exact quantities on WhatsApp. No sign-up.</p>
      {hasRules(p) && <OldRules p={p} setHome={setHome} />}
      <h2>What’s in your kitchen?</h2>
      <p className="hint">Choose as many as you like.</p>
      <Kitchen have={home.have} other={other} profile={p} set={kitchen} />
      {other.length > 0 && <div className="note"><p>We don’t have recipes with {other.join(', ')} yet, so {other.length > 1 ? 'they don’t' : 'it doesn’t'} change the dishes below. Look on YouTube instead:</p><p>{other.map((t) => <a key={t} className="out" href={outside(`veg ${t} ${chosen.length === 1 ? GROUPS.find((g) => g.id === chosen[0]).name : ''} recipe`)} target="_blank" rel="noreferrer">{t} recipes</a>)}</p></div>}
      {have.length > 0 && (choices.length ? <fieldset className="followup"><legend>What would you like to make with {have.length > 3 ? 'these' : words(have)}?</legend><div className="pills">
        {choices.map((c) => <button type="button" key={c.id} aria-pressed={chosen.includes(c.id)} onClick={() => pick(c.id)}>{c.name} <small>{c.count}</small></button>)}</div>
        {!chosen.length && <p className="hint">Pick one or more to see dishes.</p>}</fieldset> : <p className="note">No dish can be made with only {words(have)}.</p>)}
      {ask.length > 0 && <div className="also"><p>Do you also have any of these?</p><div className="pills small">{ask.map((x) => <button type="button" key={x.id} onClick={() => kitchen({ have: [...home.have, x.id] })}>+ {plain(x.id)}</button>)}</div>
        <label className="check"><input type="checkbox" checked={extra === 1} onChange={(e) => { setN(4); setExtra(e.target.checked ? 1 : 0); }} />Also show dishes that need 1 more item</label></div>}
      {have.length > 0 && <p className="hint">We assume you have spices, oil, ghee, sugar, ginger, garlic, chilli, coriander, curry leaves and lemon.</p>}
      {groups.map((g) => <div key={g.id} className="group"><h2>{g.name}</h2><p className="hint">{g.total > g.dishes.length ? `${g.dishes.length} of ${g.total} dishes` : g.total === 1 ? '1 dish' : `${g.total} dishes`} {extra ? 'you can make with at most 1 more item' : 'you can make with what you ticked'}</p>
        {g.dishes.map((x) => { const r = byId.get(x.id); const k = nutrition(check(r, p, { ignoreTime: true })); const on = favourites.includes(x.id);
          return <div className="card" key={x.id}><b>{r.en}</b><span>{r.minutes} min · about {Math.round(k.kcal)} kcal · {Math.round(k.protein)} g protein{r.ahead && ` · ${r.ahead.en.toLowerCase()}`}</span>
            <span className="have">Uses your {words(x.uses)}</span><span>{x.needs.length ? `You’d need to buy ${words(x.needs)}` : 'You have all the main ingredients'}{x.optional.length > 0 && `. Optional: ${words(x.optional)}`}</span>
            {r.library && <small>Not kitchen-tested yet</small>}
            <div><button className="go" onClick={() => add(x.id)}>Add to plan</button><button onClick={() => setDish({ id: x.id })}>See recipe</button><button className="heart" aria-pressed={on} aria-label={`${on ? 'Remove' : 'Save'} ${r.en}`} onClick={() => toggleDish(x.id)}>{on ? '♥' : '♡'}</button></div></div>; })}</div>)}
      {groups.some((g) => g.total > g.dishes.length) && <button className="second" onClick={() => setN(n + 6)}>Show more dishes</button>}
      <h2>Or let us plan it</h2>
      <p className="hint">Fills every meal, using your ingredients first. Dishes you added stay where you put them.</p>
      <Pills label="Food goal" value={home.goal} set={(goal) => setHome({ goal })} options={Object.entries(GOALS).map(([k, g]) => [k, g.name])} />
      <p className="hint">{GOALS[home.goal].rule}. Estimated per person, not medical advice.</p>
      <Pills label="People" value={home.people} set={(people) => setHome({ people })} options={[1, 2, 3, 4, 5, 6].map((n) => [n, n])} />
      <Pills label="Days" value={home.days} set={(days) => setHome({ days })} options={[1, 3, 5, 7].map((n) => [n, n])} />
      <Pills label="Cooking time" value={p.maxMinutes} set={(m) => setHome({ profile: { maxMinutes: m, allowSoaking: m > 30 } })} options={[[20, '20 min'], [30, '30 min'], [60, 'Up to 60']]} />
      <p className="hint">{p.maxMinutes > 30 ? 'Includes dishes that need soaking.' : 'No soaking, nothing longer than this.'}</p>
      <button className="main" onClick={build}>Plan my week</button>
      <p className="hint">Your kitchen, plan and lists stay in this browser. Nutrition is an estimate. For an allergy, check every ingredient and packet yourself. <button className="link" onClick={clear}>Clear my data</button></p>
    </section>
  );
}

/** Shown only to homes that saved food rules before they left this screen, so none apply unseen. */
function OldRules({ p, setHome }) {
  const on = [['jain', 'Jain'], ['noOnionGarlic', 'No onion, no garlic'], ['noGreens', 'No leafy greens']].filter(([k]) => p[k]);
  return <div className="note"><p>Food rules you saved earlier are still on. Tap one to turn it off.</p><div className="pills small">
    {on.map(([k, t]) => <button key={k} aria-label={`Turn off ${t}`} onClick={() => setHome({ profile: { [k]: false } })}>{t} ✕</button>)}
    {p.avoid.map((id) => <button key={id} aria-label={`Allow ${plain(id)} again`} onClick={() => setHome({ profile: { avoid: p.avoid.filter((x) => x !== id) } })}>No {plain(id).toLowerCase()} ✕</button>)}</div></div>;
}

/** "Add to plan" for any dish: how long the plan is, which day and which meal. */
/** "without onion and garlic", "as Jain" */
const skipText = (k) => (k.jain ? 'as Jain' : '') + (k.noOnionGarlic || k.avoid.length ? `${k.jain ? ', ' : ''}without ${[...(k.noOnionGarlic ? ['onion', 'garlic'] : []), ...k.avoid.map((i) => ingredients[i].en.toLowerCase())].filter((x, i, a) => a.indexOf(x) === i).join(', ')}` : '');

function AddSheet({ id, skip, plan, start, home, addDish, close, goWeek }) {
  const r = byId.get(id); const [length, setLength] = useState(plan?.length ?? home.days);
  const [d, setD] = useState(0); const [slot, setSlot] = useState(r.slots.includes('dinner') ? 'dinner' : r.slots[0]); const [done, setDone] = useState(''); const [why, setWhy] = useState('');
  useEffect(() => { const k = (e) => e.key === 'Escape' && close(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [close]);
  const there = plan?.[d]?.find((m) => m.slot === slot)?.dish; const lengths = [[1, '1 day'], [3, '3 days'], [5, '5 days'], [7, 'Weekly']].filter(([n]) => n >= (plan?.length ?? 1));
  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label={`Add ${r.en} to your plan`} onClick={(e) => e.target === e.currentTarget && close()}><div>
      <button className="close" onClick={close} autoFocus>Close</button>
      <h1>Add to your plan</h1><p className="lead">{r.en}, {r.minutes} minutes{r.ahead && `. ${r.ahead.en}`}</p>
      {done ? <><p className="note" role="status">{done}</p><button className="main" onClick={goWeek}>See my plan</button><button className="second" onClick={close}>Keep looking</button></>
        : <><Pills label="Plan" value={length} set={(n) => { setLength(n); if (d >= n) setD(0); }} options={lengths} />
          <Pills label="Day" value={d} set={setD} options={Array.from({ length }, (_, i) => [i, dayName(start, i, { weekday: 'short', day: 'numeric', month: 'short' })])} />
          <Pills label="Meal" value={slot} set={setSlot} options={SLOTS.map((x) => [x, cap(x)])} />
          {there && there !== id && <p className="note">This replaces {byId.get(there)?.en}.</p>}{why && <p className="note" role="alert">{why}</p>}
          <button className="main" onClick={() => { const out = addDish(id, length, d, slot, skip); if (out.ok) setDone(`Added to ${dayName(start, d, { weekday: 'long', day: 'numeric', month: 'short' })}, ${slot}.`); else setWhy(`Not added: ${out.reason}.`); }}>Add to plan</button></>}
    </div></div>
  );
}

/** Searchable multi-select. Ingredients the home doesn't eat are never offered. */
function Kitchen({ have, other, profile, set: save }) {
  const [typed, setTyped] = useState(''); const [said, setSaid] = useState('');
  const set = (x) => { setSaid(''); save({ have: x }); };
  const [open, setOpen] = useState(false); const [find, setFind] = useState('');
  const allowed = Object.keys(ingredients).filter((id) => id !== 'oil' && !blockReason(id, profile));
  const q = find.trim().toLowerCase();
  const hit = (id) => !q || [ingredients[id].en, ingredients[id].hi, ingredients[id].gu, ...ingredients[id].aliases].some((t) => t?.toLowerCase().includes(q));
  const shown = allowed.filter(hit); const chosen = have.filter((id) => allowed.includes(id));
  const toggle = (id) => set(have.includes(id) ? have.filter((x) => x !== id) : [...have, id]);
  const add = (e) => {
    e.preventDefault(); const all = splitItems(typed); if (!all.length) return; const items = all.filter((t) => !NONVEG.test(t));
    const got = readKitchen(items); const off = got.known.filter((id) => blockReason(id, profile)); const ok = got.known.filter((id) => id !== 'oil' && !off.includes(id));
    const seen = new Set(other.map((t) => t.toLowerCase())); const fresh = got.other.filter((t) => !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
    save({ have: [...new Set([...have, ...ok])], other: [...other, ...fresh].slice(-20) }); setTyped('');
    setSaid([got.known.length - off.length > 0 && `Added ${words(got.known.filter((id) => !off.includes(id)))}.`, off.length > 0 && `${cap(words(off))} is off in your saved food rules.`, items.length < all.length && 'HustleBite only has vegetarian dishes without egg.'].filter(Boolean).join(' '));
  };
  return (
    <div className="kitchen">
      <button type="button" className="picker" aria-expanded={open} onClick={() => setOpen(!open)}>{chosen.length + other.length ? `${chosen.length + other.length} selected` : 'Select ingredients'}<span aria-hidden="true">{open ? '▴' : '▾'}</span></button>
      {open && <div className="panel"><input type="search" aria-label="Find an ingredient" placeholder="Type paneer, aloo, पालक…" value={find} onChange={(e) => setFind(e.target.value)} />
        <div className="scroll">{[...new Set(shown.map((id) => ingredients[id].aisle))].map((a) => <fieldset key={a}><legend>{a}</legend>{shown.filter((id) => ingredients[id].aisle === a).map((id) => <label key={id}><input type="checkbox" checked={have.includes(id)} onChange={() => toggle(id)} />{plain(id)}</label>)}</fieldset>)}
          {!shown.length && <p className="hint">Not in the list. Type it in the box below instead.</p>}</div>
        <div className="row"><button type="button" onClick={() => setOpen(false)}>Done</button>{chosen.length > 0 && <button type="button" className="link" onClick={() => save({ have: [], other: [] })}>Clear all</button>}</div></div>}
      <form className="typein" onSubmit={add}><label htmlFor="own-items">Not in the list? Type it here</label><div className="line"><input id="own-items" value={typed} maxLength={200} onChange={(e) => setTyped(e.target.value)} placeholder="kathal, aloo, corn flour" /><button className="main">Add</button></div></form>
      <p className="hint" role="status">{said}</p>
      {chosen.length + other.length > 0 && <div className="pills small">{chosen.map((id) => <button type="button" key={id} aria-label={`Remove ${plain(id)}`} onClick={() => toggle(id)}>{plain(id)} ✕</button>)}{other.map((t) => <button type="button" key={t} className="typed" aria-label={`Remove ${t}`} onClick={() => save({ other: other.filter((x) => x !== t) })}>{t} ✕</button>)}</div>}
    </div>
  );
}

function SwapSheet({ d, slot, home, plan, start, doSwap, close, goHome }) {
  const [more, setMore] = useState(false);
  useEffect(() => { const k = (e) => e.key === 'Escape' && close(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [close]);
  const { dish: now, skip: asked } = plan[d].find((m) => m.slot === slot); const { matches, others } = swapChoices(home, plan, d, slot);
  const have = home.have.length > 0; const first = have ? matches : others.slice(0, 8); const rest = have ? others : others.slice(8);
  const Row = ({ x }) => { const r = byId.get(x.id); const n = nutrition(check(r, homeFor({ skip: asked }, home).profile));
    return <li><button className="choice" onClick={() => { doSwap(d, slot, x.id); close(); }}><b>{r.en}</b><span>{r.minutes} min · about {Math.round(n.kcal)} kcal · {Math.round(n.protein)} g protein</span>
      {x.uses.length > 0 && <span className="have">Uses your {words(x.uses)}</span>}{have && x.needs.length > 0 && <span>Also needs {words(x.needs)}</span>}
      {x.plannedDay !== null && <span>Already planned for {dayName(start, x.plannedDay, { weekday: 'long' })}</span>}{!x.onGoal && <em>Misses your {GOALS[home.goal].name.toLowerCase()} goal</em>}</button></li>; };
  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label={`Swap ${slot}`} onClick={(e) => e.target === e.currentTarget && close()}><div>
      <button className="close" onClick={close} autoFocus>Close</button>
      <h1>{now ? 'Swap' : 'Choose'} {dayName(start, d, { weekday: 'long' })} {slot}</h1>{now && <p className="lead">Instead of {byId.get(now).en}</p>}
      {asked && <p className="note">You asked for this meal {skipText(asked)}, so every option here is too.</p>}
      {have ? <p>{matches.length ? `${matches.length} ${matches.length === 1 ? 'dish uses' : 'dishes use'} what’s in your kitchen.` : 'No other dish for this meal uses what’s in your kitchen.'}</p>
        : <p className="note">Tell us what’s in your kitchen to see matching dishes first. <button className="link" onClick={goHome}>Add ingredients</button></p>}
      <ul className="choices">{first.map((x) => <Row key={x.id} x={x} />)}</ul>
      {rest.length > 0 && (more || (have && !matches.length) ? <><h2>{have ? 'Other dishes' : 'More dishes'}</h2><ul className="choices">{rest.map((x) => <Row key={x.id} x={x} />)}</ul></> : <button className="second" onClick={() => setMore(true)}>Show {rest.length} other dishes</button>)}
      <p className="hint">Every option fits your cooking time. The dish you choose is locked, so it stays when you change the rest.</p>
    </div></div>
  );
}

function Week({ home, plan, start, doSwap, setSwapping, update, setDish, setTab, fillGaps, build }) {
  const c = coverage(home, plan);
  const kcal = home.goal === 'weightLoss' ? dailyCalories(home, plan) : 0;
  const lock = (d, slot) => update({ plan: plan.map((day, i) => (i === d ? day.map((m) => (m.slot === slot ? { ...m, locked: !m.locked } : m)) : day)) });
  return (
    <section>
      <h1>My week</h1>
      <p className="lead">{c.filled < c.total ? `${c.filled} of ${c.total} meals planned. ` : ''}{c.filled > 0 && `${c.onGoal} of ${c.filled} meet “${GOALS[home.goal].name}”.`}{c.onGoal < c.filled && ` The rest are marked${home.have.length ? ', mostly to use what’s in your kitchen' : ''}.`}</p>
      {c.filled < c.total && <button className="main" onClick={fillGaps}>Fill the empty meals for me</button>}
      {kcal > 0 && <p className="note">These meals come to about {kcal} kcal a day for each person. Most adults need more than that, even to lose weight slowly, so add fruit, milk, curd or a handful of nuts. Not for children or during pregnancy. If you have a health condition, ask a doctor or dietitian first.</p>}
      {plan.map((day, d) => (
        <div className="day" key={d}><h2>{dayName(start, d)}</h2>
          {day.map((m) => {
            const r = m.dish && byId.get(m.dish); const s = r && mealCheck(m, home);
            if (!s?.ok) return <div className="meal" key={m.slot}><div><small>{cap(m.slot)}</small><b>Not planned yet</b></div><button onClick={() => setSwapping({ d, slot: m.slot })}>Choose</button></div>;
            const uses = kitchenMatch(r, home).uses;
            const n = nutrition(s); const ok = GOALS[home.goal].test(n, m.slot === 'breakfast');
            return <div className="meal" key={m.slot}>
              <button className="open" onClick={() => setDish({ id: m.dish, limits: m.skip ? homeFor(m, home).profile : undefined })}><small>{cap(m.slot)}</small><b>{r.en}</b><span>{r.minutes} min · about {Math.round(n.kcal)} kcal · {Math.round(n.protein)} g protein{m.anyTime && r.ahead ? ` · ${r.ahead.en.toLowerCase()}` : ''}{!ok && <em> · misses goal</em>}</span>{uses.length > 0 && <span className="have">Uses your {words(uses)}</span>}{m.skip && <span>Made {skipText(m.skip)}</span>}</button>
              <button aria-label={`Swap ${r.en}`} onClick={() => setSwapping({ d, slot: m.slot })} disabled={options(home, m.slot).length < 2}>Swap</button>
              <button aria-pressed={!!m.locked} onClick={() => lock(d, m.slot)}>{m.locked ? 'Locked' : 'Lock'}</button></div>;
          })}</div>))}
      <button className="main" onClick={() => setTab('send')}>Send to cook</button>
      <button className="second" onClick={build}>Change the unlocked meals</button>
    </section>
  );
}

function Dish({ id, limits, people, home, saved, toggle, add, close }) {
  const r = byId.get(id); const profile = limits ? { ...limits, lighter: home.profile.lighter } : home.profile; const n = people ?? home.people;
  const s = check(r, profile, { ignoreTime: true });
  useEffect(() => { const k = (e) => e.key === 'Escape' && close(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [close]);
  if (!r || !s.ok) return null;
  const n1 = nutrition(s);
  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label={r.en} onClick={(e) => e.target === e.currentTarget && close()}><div>
      <button className="close" onClick={close} autoFocus>Close</button>
      <h1>{r.en}</h1>{!r.mine && <button className="heart" aria-pressed={saved} onClick={toggle}>{saved ? '♥ Saved' : '♡ Save'}</button>} <button className="go" onClick={add}>Add to plan</button><p className="hi" lang="hi">{r.hi}</p>
      <p>{r.minutes} minutes · for {n} · about {Math.round(n1.kcal)} kcal and {Math.round(n1.protein)} g protein a person{r.ahead && <> · <b>{r.ahead.en}</b></>}</p>
      {s.leftOut.length > 0 && <p className="note">Skip {s.leftOut.map((i) => ingredients[i].en.toLowerCase()).join(' and ')} wherever a step mentions it. The dish works without it.</p>}
      {s.labelCheck.length > 0 && <p className="note">Check the packet of {s.labelCheck.map((i) => spices[i].en.toLowerCase()).join(', ')} for onion or garlic powder.</p>}
      <h2>Ingredients</h2><ul>{s.items.map((i) => <li key={i.id}><span>{ingredients[i.id].en}</span><b>{amount(i.id, i.g * n)}</b></li>)}{r.spices.map((x) => <li key={x.id}><span>{spices[x.id].en}</span><b>{spoons(x.tsp * n)}</b></li>)}</ul>
      {s.sides.length > 0 && <p>With {s.sides.map((x) => sideText(x, n, 'en', s.saladJain)).join(', ')}</p>}
      <h2>Steps</h2><ol>{r.steps.map((t) => <li key={t}>{t}</li>)}</ol>
      <h2>Video</h2><p>{r.videos.map((v) => <a key={v.id} href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer">{v.channel}</a>)}{!r.videos.length && <a href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`veg ${r.en} recipe`)}`} target="_blank" rel="noreferrer">Search YouTube for {r.en.toLowerCase()}</a>}</p>
      <p className="hint">{r.library ? `From the HustleBite library, written in our own words. It hasn’t been kitchen-tested yet, so taste and adjust. Record ${r.id}.` : r.mine ? 'You made this one from fixed cooking rules. It hasn’t been kitchen-tested.' : `The chef may use other ingredients. Follow the list above. Record ${r.id}, links checked 23 Dec 2026.`}</p>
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

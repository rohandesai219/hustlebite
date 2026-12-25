import { useEffect, useMemo, useState } from 'react';
import { byId, setOwnRecipes } from './engine/catalog.js';
import { check, DEFAULT_PROFILE } from './engine/rules.js';
import { makePlan, emptyPlan, swap, mealCheck, skipOf } from './engine/planner.js';
import { iso, addDays, syncLists } from './engine/lists.js';
import { Icon, Sheet, dayName } from './ui.jsx';
import Home from './Home.jsx';
import { AddSheet, PlanSheet, Recipe, SendSheet, SwapSheet, Week } from './Plan.jsx';
import Discover from './Discover.jsx';
import Shopping from './Shopping.jsx';
import Goal, { readBody } from './Goal.jsx';
import { bodyPlan } from './engine/body.js';

const KEY = 'hustlebite-v1';
const today = () => { const d = new Date(); if (d.getHours() >= 12) d.setDate(d.getDate() + 1); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const FRESH = { home: { people: 4, days: 7, goal: 'balanced', have: [], other: [], make: [], profile: DEFAULT_PROFILE }, plan: null, start: null, lists: [], listId: null, lang: 'en', favourites: [], own: [], videos: [], body: null, began: null, runs: [] };
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.home?.profile) { setOwnRecipes(s.own ?? []); return { ...FRESH, ...s, home: { ...FRESH.home, ...s.home, profile: { ...DEFAULT_PROFILE, ...s.home.profile } } }; } } catch { /* start fresh */ }
  return FRESH;
}

export default function App() {
  const [state, setState] = useState(load);
  const [tab, setTab] = useState('home');
  const [sheet, setSheet] = useState(null); // one panel at a time: { type, ...what it shows }
  const [toast, setToast] = useState(null);
  const [view, setView] = useState('ask');
  const [query, setQuery] = useState('');
  const { plan, favourites, own, videos } = state;
  const planned = useMemo(() => (plan ?? []).flat().map((m) => m.dish).filter(Boolean), [plan]);
  const home = useMemo(() => ({ ...state.home, favourites, planned }), [state.home, favourites, planned]);
  const update = (patch) => setState((s) => ({ ...s, ...patch }));
  const close = () => setSheet(null);
  /** The clock for one plan: from the first tap on food to the message being opened. Kept on this phone only. */
  const begin = () => setState((s) => (s.began && Date.now() - s.began < 36e5 ? s : { ...s, began: Date.now() }));
  const finish = () => setState((s) => (s.began ? { ...s, began: null, runs: [...s.runs, { sec: Math.round((Date.now() - s.began) / 1000), at: Date.now() }].slice(-30) } : s));
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: the plan lasts until the tab closes */ } }, [state]);
  useEffect(() => { window.scrollTo(0, 0); }, [tab, view]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 8000); return () => clearTimeout(t); }, [toast]);

  // Shopping lists follow the plan while their dates overlap, and keep their last copy after that.
  useEffect(() => { const next = syncLists(state.lists, home, plan, state.start); if (next !== state.lists) update({ lists: next }); }, [state.lists, home, plan, state.start]);

  const midnight = new Date().setHours(0, 0, 0, 0);
  const over = !!plan && addDays(iso(state.start), plan.length) <= iso(midnight);
  /** From Home, a week that has already begun is replaced. From My week, its dates stay as they are. */
  const build = (keepDates) => {
    begin();
    const keep = plan && (keepDates || state.start >= midnight); const before = { plan, start: state.start, lists: state.lists };
    const { days, dropped } = makePlan(keepDates ? { ...home, days: plan.length } : home, keep ? plan : null);
    update({ plan: days, start: keep ? state.start : today() });
    setToast({ text: dropped.length ? dropped.map((d) => `${byId.get(d.dish).en} was unlocked and replaced: ${d.reason}.`).join(' ') : 'Your week is ready.', ...(plan && { undo: before }) });
    close(); setTab('week');
  };
  /** Fills only the gaps: everything already chosen stays, with its lock as it was. */
  const fillGaps = () => {
    const { days } = makePlan({ ...home, days: plan.length }, plan.map((day) => day.map((m) => ({ ...m, locked: !!m.dish }))));
    setToast({ text: 'Empty meals filled.', undo: { plan, lists: state.lists } });
    update({ plan: days.map((day, d) => day.map((m, i) => ({ ...m, locked: plan[d][i].dish ? plan[d][i].locked : false }))) });
  };
  const doSwap = (d, slot, wanted, opts) => { const out = swap(home, plan, d, slot, wanted, opts); if (out.ok) update({ plan: out.days }); return out; };
  /** Puts a chosen dish on a chosen day, starting or lengthening the plan if needed. */
  const addDish = (id, length, d, slot, skip) => {
    const base = plan && !over ? [...plan, ...emptyPlan(Math.max(0, length - plan.length))] : emptyPlan(length); const start = plan && !over ? state.start : today();
    const out = swap(home, base, d, slot, id, { anyTime: true, skip });
    if (out.ok) {
      begin();
      setToast({ text: `${byId.get(id).en} added to ${dayName(start, d, { weekday: 'long' })} ${slot}.`, undo: { plan, start: state.start, lists: state.lists }, go: tab !== 'week' });
      setState((s) => ({ ...s, plan: out.days, start, home: { ...s.home, days: Math.max(length, base.length) } }));
    }
    return out;
  };
  const setHome = (patch) => { if (patch.have) begin(); // a new time limit re-checks the saved plan straight away
    const next = { ...state.home, ...patch, profile: { ...home.profile, ...patch.profile } };
    next.profile.lighter = next.goal === 'weightLoss'; // smaller roti and rice portions
    update({ home: next, ...(plan && { plan: plan.map((day) => day.map((m) => (m.dish && !mealCheck(m, next).ok ? { ...m, dish: null, locked: false } : m))) }) });
  };
  const clear = () => { try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } setOwnRecipes([]); setState(FRESH); close(); setTab('home'); setToast({ text: 'Your plan, kitchen, shopping lists and favourites were cleared from this browser.' }); };

  const toggleDish = (id) => update({ favourites: favourites.includes(id) ? favourites.filter((x) => x !== id) : [id, ...favourites] });
  const toggleVideo = (v) => update({ videos: videos.some((x) => x.id === v.id) ? videos.filter((x) => x.id !== v.id) : [{ ...v, at: Date.now() }, ...videos].slice(0, 100) });
  const saveOwn = (recipe) => { if (!check(recipe, home.profile, { ignoreTime: true }).ok) return false; const next = [recipe, ...own.filter((r) => r.id !== recipe.id)]; setOwnRecipes(next); update({ own: next }); return true; };
  const removeOwn = (id) => { const next = own.filter((r) => r.id !== id); setOwnRecipes(next); update({ own: next, favourites: favourites.filter((x) => x !== id), ...(plan && { plan: plan.map((day) => day.map((m) => (m.dish === id ? { ...m, dish: null, locked: false } : m))) }) }); };
  const searchVideos = (q) => { setQuery(q); setView('videos'); setTab('find'); };

  /** Carries the goal over to the week planner. A higher calorie target needs fuller meals than the weight loss week gives. */
  const planWeek = (r) => { setHome({ goal: r.p.goal === 'gain' ? 'proteinCarbs' : r.p.goal === 'lose' ? (r.eat <= 1600 ? 'weightLoss' : 'protein') : 'balanced' }); setSheet({ type: 'plan' }); };
  const target = useMemo(() => (state.body ? bodyPlan(readBody(state.body)).eat ?? null : null), [state.body]);

  const setDish = (x) => setSheet({ type: 'dish', ...x }); const add = (id, limits) => setSheet({ type: 'add', id, skip: skipOf(limits) });
  const go = (id) => { setToast(null); if (id === 'find') setView('ask'); setTab(id); window.scrollTo(0, 0); };
  const tabs = [['home', 'Cook', 'cook'], ['week', 'My week', 'week'], ['shop', 'Shopping', 'shop']]; const is = (t) => sheet?.type === t;
  return (
    <>
      <header><button type="button" className="brand" onClick={() => go('home')}><img src="/favicon.svg" alt="" width="30" height="30" />HustleBite</button>
        <button type="button" className="for" aria-label={`Your home: ${home.people} people. Change`} onClick={() => setSheet({ type: 'home' })}><Icon name="people" />{home.people}</button>
        <button type="button" className="link more-link" onClick={() => setSheet({ type: 'more' })}><b>More</b></button></header>
      <nav aria-label="Main">{tabs.map(([id, label, icon]) => <button type="button" key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}><Icon name={icon} />{label}</button>)}</nav>
      <main>
        {tab === 'home' && <Home {...{ home, setHome, setDish }} add={(id) => add(id, null)} openPlan={() => setSheet({ type: 'plan' })} />}
        {tab === 'week' && (plan ? <Week key={state.start} {...{ home, plan, start: state.start, update, setDish, fillGaps, target }} setSwapping={(x) => setSheet({ type: 'swap', ...x })} build={() => build(true)} send={(d) => setSheet({ type: 'send', first: d })} openPlan={() => setSheet({ type: 'home' })} />
          : <section className="page blank"><h1>Nothing planned yet</h1><p>Add dishes one by one from Cook, or let the app choose every meal for you.</p><button type="button" className="main" onClick={() => setSheet({ type: 'plan' })}>Plan my whole week</button><button type="button" className="second" onClick={() => go('home')}>Choose dishes myself</button></section>)}
        {tab === 'shop' && <Shopping {...{ lists: state.lists, listId: state.listId, plan, start: state.start, update }} />}
        {tab === 'goal' && <Goal saved={state.body} save={(body) => update({ body })} {...{ home, setDish, planWeek }} add={(id) => add(id, null)} />}
        {tab === 'find' && <Discover {...{ view, setView, query, setQuery, searchVideos, home, setDish, add, favourites, toggleDish, own, saveOwn, removeOwn, videos, toggleVideo }} />}
      </main>
      {toast && <div className="toast" role="status"><span>{toast.text}</span>{toast.go && <button type="button" onClick={() => { setToast(null); go('week'); }}>See my week</button>}{toast.undo && <button type="button" onClick={() => { update(toast.undo); setToast(null); }}>Undo</button>}</div>}
      {(is('home') || is('plan')) && <PlanSheet {...{ home, setHome, clear, close }} planning={is('plan')} build={() => build(false)} />}
      {is('swap') && plan && <SwapSheet d={sheet.d} slot={sheet.slot} {...{ home, plan, start: state.start, doSwap, close }} goHome={() => { close(); setTab('home'); }} />}
      {is('add') && <AddSheet id={sheet.id} skip={sheet.skip} plan={over ? null : plan} start={plan && !over ? state.start : today()} {...{ home, addDish, close }} />}
      {is('send') && plan && <SendSheet first={sheet.first} lang={state.lang} {...{ home, plan, start: state.start, update, close, finish }} run={state.began ? null : state.runs.at(-1)} />}
      {is('more') && <Sheet title="More" close={close}><ul className="ways">{[['find', 'ask', 'find', 'Search all recipes', 'By dish, ingredient or craving'], ['find', 'saved', 'heart', 'Saved', 'Your dishes, recipes and videos'], ['find', 'make', 'pot', 'Make my own recipe', 'Pick ingredients and a cooking method'], ['goal', 'ask', 'goal', 'My goal', 'Daily calories for a weight goal']].map(([t, v, icon, name, what]) => <li key={name}><button type="button" onClick={() => { close(); setToast(null); setView(v); setTab(t); }}><Icon name={icon} size={26} /><span><b>{name}</b><span>{what}</span></span><Icon name="next" /></button></li>)}</ul>
        <p className="hint">Meals, amounts, shopping lists and the cook’s message come from our own recipes and plain arithmetic, not AI.</p></Sheet>}
      {is('dish') && <Recipe key={sheet.id} id={sheet.id} limits={sheet.limits} people={sheet.people} home={home} saved={favourites.includes(sheet.id)} toggle={() => toggleDish(sheet.id)} add={() => add(sheet.id, sheet.limits)} open={setDish} close={close} />}
    </>
  );
}

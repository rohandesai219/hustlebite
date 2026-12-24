import { useMemo, useState } from 'react';
import { byId, ingredients, recipes, library } from './engine/catalog.js';
import { check, blockReason } from './engine/rules.js';
import { amount } from './engine/message.js';
import { answer, NONVEG } from './engine/ask.js';
import { makeRecipe, METHODS, CHOICES } from './engine/make.js';

const watch = (id) => `https://www.youtube.com/watch?v=${id}`;
const outside = (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
const Heart = ({ on, toggle, name }) => <button className="heart" aria-pressed={on} aria-label={`${on ? 'Remove' : 'Save'} ${name} ${on ? 'from' : 'to'} favourites`} onClick={toggle}>{on ? '♥ Saved' : '♡ Save'}</button>;

/** "Add to plan" for any dish. The rule check decides, not this menu. */
function AddTo({ id, ctx, say }) {
  const r = byId.get(id); const [ask, setAsk] = useState(null);
  if (!ctx.plan) return null;
  const put = (d, slot, opts) => {
    const out = ctx.doSwap(d, slot, id, opts); setAsk(!out.ok && out.timeOnly ? { d, slot, reason: out.reason } : null);
    say(out.ok ? `${r.en} added to ${ctx.dayName(d, { weekday: 'long' })} ${slot}.` : out.timeOnly ? '' : `Not added: ${out.reason}.`);
  };
  if (ask) return <span className="over" role="alert">It {ask.reason}, which is outside your cooking time. <button onClick={() => put(ask.d, ask.slot, { anyTime: true })}>Add anyway</button><button onClick={() => setAsk(null)}>Cancel</button></span>;
  return <select aria-label={`Add ${r.en} to a day`} value="" onChange={(e) => { const [d, slot] = e.target.value.split('|'); put(+d, slot); }}>
    <option value="">Add to plan…</option>{ctx.plan.flatMap((_, d) => r.slots.map((slot) => <option key={`${d}${slot}`} value={`${d}|${slot}`}>{ctx.dayName(d, { weekday: 'short' })} {slot}</option>))}</select>;
}

export default function Discover(ctx) {
  const { view, setView } = ctx;
  const views = [['ask', 'Ask'], ['make', 'Make my own'], ['videos', 'YouTube'], ['saved', 'Favourites']];
  return <section><div className="pills tabs" role="group" aria-label="Discover">{views.map(([v, t]) => <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{t}</button>)}</div>
    {view === 'ask' && <Ask ctx={ctx} />}{view === 'make' && <Make ctx={ctx} />}{view === 'videos' && <Videos ctx={ctx} />}{view === 'saved' && <Saved ctx={ctx} />}</section>;
}

const NARROW = [['under 20 minutes', /minute|quick/i], ['without onion or garlic', /onion|garlic|jain/i], ['high protein', /protein/i], ['for breakfast', /breakfast|lunch|dinner/i]];
function Ask({ ctx }) {
  const { home, setDish, favourites, toggleDish } = ctx;
  const [q, setQ] = useState(''); const [log, setLog] = useState([]); const [busy, setBusy] = useState(false); const [status, say] = useState('');
  const starters = useMemo(() => {
    const mine = home.have.filter((id) => !blockReason(id, home.profile)).map((id) => ingredients[id].en.replace(/\s*\(.*\)/, '').toLowerCase());
    const jain = home.profile.jain ? 'Jain ' : '';
    return { kitchen: mine.length > 0, list: [...(mine.length > 1 ? [`${mine[0]} and ${mine[1]}`] : []), ...mine.slice(0, 3).map((m, i) => `${m} ${['for dinner', 'in 20 minutes', 'for breakfast'][i]}`), `${jain}South Indian breakfast`, `${jain}Gujarati dinner`, 'One pot comfort food', 'High protein dinner', 'Tiffin for school kids', 'Soup for a rainy day'].slice(0, 7) };
  }, [home]);
  const send = async (question) => {
    if (!question.trim() || busy) return;
    setBusy(true); setQ(''); say('');
    let a;
    try {
      const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question, home: { people: home.people, profile: home.profile, have: home.have } }), signal: AbortSignal.timeout(25000) });
      if (!r.ok) throw new Error(); a = await r.json(); if (!a.cards) throw new Error();
    } catch { a = answer(question, home); }
    // The browser checks every card again, so a wrong server answer still cannot reach the plan.
    a.cards = a.cards.filter((c) => byId.has(c.id) && check(byId.get(c.id), home.profile, { ignoreTime: true }).ok);
    setLog((l) => [{ question, ...a, id: Date.now() }, ...l]); setBusy(false);
  };
  const vote = (id, v) => setLog((l) => l.map((x) => (x.id === id ? { ...x, vote: v } : x)));
  const report = (x) => `HustleBite report\nQuestion: ${x.question}\nAnswer type: ${x.type} (${x.route ?? 'no search'})\nRecords: ${x.cards.map((c) => c.id).join(', ') || 'none'}\nProblem: ${x.vote}`;
  return (
    <><h1>Ask HustleBite</h1><p className="lead">Search {(Math.floor((recipes.filter((r) => !r.mine).length + library.length) / 100) * 100).toLocaleString('en-IN')}+ veg recipes by dish, ingredient, region or craving. It never changes your food rules.</p>
      <form onSubmit={(e) => { e.preventDefault(); send(q); }}><input aria-label="Your question" value={q} maxLength={200} onChange={(e) => setQ(e.target.value)} placeholder="Paneer in 20 minutes, no onion" /><button className="main" disabled={busy}>{busy ? 'Looking…' : 'Ask'}</button></form>
      {!log.length && <><p className="hint">{starters.kitchen ? 'Ideas from your kitchen and home rules' : 'Try one of these'}</p><div className="pills">{starters.list.map((x) => <button key={x} onClick={() => send(x)}>{x}</button>)}</div></>}
      <p className="hint" role="status">{status}</p>
      {log.map((x) => <article key={x.id}><p className="q">{x.question}</p><p>{x.text}</p>
        {x.cards.map((c) => { const r = byId.get(c.id);
          return <div className="card" key={c.id}><b>{r.en}</b><span>{r.minutes} min · for {c.people}{r.ahead && ` · ${r.ahead.en.toLowerCase()}`}</span>
            <span>{c.items.filter((i) => i.g / c.people >= 25).slice(0, 4).map((i) => `${ingredients[i.id].en} ${amount(i.id, i.g)}`).join(', ')}</span>
            {c.leftOut.length > 0 && <span>Skips {c.leftOut.map((i) => ingredients[i].en.toLowerCase()).join(', ')}</span>}
            {r.library ? <small>{r.cuisine === 'Everyday' ? '' : `${r.cuisine} · `}HustleBite library, not kitchen-tested yet · record {c.id}
              {' · '}<a href={outside(`${r.en} recipe`)} target="_blank" rel="noreferrer">find a video</a></small> : <small>Source: <a href={watch(r.videos[0].id)} target="_blank" rel="noreferrer">{r.videos[0].channel}</a> · record {c.id} · link checked 23 Dec 2026</small>}
            <div><button onClick={() => setDish({ id: c.id, limits: x.limits, people: c.people })}>See recipe</button><AddTo id={c.id} ctx={ctx} say={say} /><Heart on={favourites.includes(c.id)} toggle={() => toggleDish(c.id)} name={r.en} /></div></div>; })}
        {x.type === 'match' && <div className="refine"><span className="hint">Narrow it down</span><div className="pills small">{NARROW.filter(([, had]) => !had.test(x.question)).map(([t]) => t).map((t) => <button key={t} disabled={busy} onClick={() => send(`${x.question} ${t}`)}>{t}</button>)}</div></div>}
        {x.type === 'none' && <p><a href={outside(`veg ${x.question} recipe`)} target="_blank" rel="noreferrer">Search YouTube for “{x.question}”</a></p>}
        {x.vote ? (x.vote === 'helpful' ? <p className="hint">Noted on this screen only. Thanks.</p> : <p className="hint">Nothing is sent by itself. <a href={`https://wa.me/?text=${encodeURIComponent(report(x))}`} target="_blank" rel="noreferrer">Share a report</a> with whoever gave you this link.</p>)
          : <div className="votes">Did this help? <button onClick={() => vote(x.id, 'helpful')}>Yes</button>{['Wrong ingredient', 'Wrong amount', 'Not what I asked'].map((v) => <button key={v} onClick={() => vote(x.id, v)}>{v}</button>)}</div>}
      </article>)}</>
  );
}

function Make({ ctx }) {
  const { home, setDish, own, saveOwn, setView, searchVideos } = ctx;
  const [picks, setPicks] = useState([]); const [method, setMethod] = useState('stir'); const [out, setOut] = useState(null); const [status, say] = useState('');
  const change = (fn) => { fn(); setOut(null); say(''); };
  const saved = out?.recipe && own.some((r) => r.id === out.recipe.id);
  const names = (ids) => ids.map((i) => ingredients[i].en.toLowerCase()).join(', ');
  const chosen = picks.filter((id) => !blockReason(id, home.profile));
  return (
    <><h1>Make my own</h1><p className="lead">Pick what’s in your kitchen and how to cook it. You get a recipe built from fixed cooking rules, not AI.</p>
      {CHOICES.map(([group, ids]) => { const ok = ids.filter((id) => !blockReason(id, home.profile)); return ok.length > 0 && <fieldset key={group}><legend>{group}</legend><div className="pills small">{ok.map((id) => <button key={id} aria-pressed={picks.includes(id)} onClick={() => change(() => setPicks(picks.includes(id) ? picks.filter((x) => x !== id) : [...picks, id]))}>{ingredients[id].en.replace(/\s*\(.*\)/, '')}</button>)}</div></fieldset>; })}
      <fieldset><legend>How to cook it</legend><div className="pills small">{Object.entries(METHODS).map(([k, m]) => <button key={k} aria-pressed={method === k} onClick={() => change(() => setMethod(k))}>{m.name}</button>)}</div><p className="hint">{METHODS[method].note}.</p></fieldset>
      <button className="main" disabled={!chosen.length} onClick={() => { setOut(makeRecipe(chosen, method, home.profile)); say(''); }}>Make my recipe</button>
      {out?.error && <p className="note" role="status">{out.error}</p>}
      {out?.recipe && <div className="card" role="status"><b>{out.recipe.en}</b><span lang="hi">{out.recipe.hi}</span><span>{out.recipe.minutes} min{out.recipe.ahead && ` · ${out.recipe.ahead.en.toLowerCase()}`}</span>
        {out.leftOut.length > 0 && <span>Left out, as it doesn’t suit this: {names(out.leftOut)}</span>}{out.addedByUs.length > 0 && <span>Added to hold it together: {names(out.addedByUs)}</span>}
        {out.airFryerSaves > 40 && <span>An air fryer would save about {out.airFryerSaves} kcal a person.</span>}
        <ol>{out.recipe.steps.map((s) => <li key={s}>{s}</li>)}</ol>
        <div>{saved ? <><button onClick={() => setDish({ id: out.recipe.id })}>See amounts</button><AddTo id={out.recipe.id} ctx={ctx} say={say} /><button onClick={() => setView('saved')}>My recipes</button></> : <button onClick={() => { const r = saveOwn(out.recipe); say(r ? 'Saved to My recipes. You can add it to your plan now.' : 'This breaks a food rule, so it wasn’t saved.'); }}>Save recipe</button>}<button onClick={() => searchVideos(out.search)}>Find videos</button></div>
        <small>Not kitchen-tested. Taste and adjust, and check that everything is cooked through.</small></div>}
      <p className="hint" role="status">{status}</p></>
  );
}

const REASONS = { nokey: 'Video search inside HustleBite isn’t switched on yet.', quota: 'Today’s video searches are used up.', slow: 'That’s a lot of searches. Wait a minute.', youtube: 'YouTube didn’t answer.' };
function Videos({ ctx }) {
  const { home, videos, toggleVideo, query, setQuery } = ctx;
  const [items, setItems] = useState(null); const [lang, setLang] = useState(''); const [why, setWhy] = useState(''); const [busy, setBusy] = useState(false); const [asked, setAsked] = useState('');
  const [link, setLink] = useState(''); const [msg, setMsg] = useState('');
  const full = `${home.profile.jain && !/jain|जैन|જૈન/i.test(query) ? 'jain ' : ''}${query.trim()}`;
  const search = async () => {
    if (!query.trim() || busy) return;
    setBusy(true); setItems(null); setWhy(''); setAsked(full);
    try {
      const r = await fetch(`/api/youtube?${new URLSearchParams({ q: full, ...(lang && { lang }) })}`);
      const b = r.headers.get('content-type')?.includes('json') ? await r.json() : { error: 'nokey' };
      if (r.ok && b.items) setItems(b.items); else setWhy(REASONS[b.error] ?? REASONS.youtube);
    } catch { setWhy(REASONS.youtube); }
    setBusy(false);
  };
  const paste = (e) => {
    e.preventDefault();
    const id = link.match(/(?:youtu\.be\/|[?&]v=|shorts\/|embed\/)([\w-]{11})(?![\w-])/)?.[1];
    if (!id) return setMsg('That doesn’t look like a YouTube video link.');
    if (!videos.some((v) => v.id === id)) toggleVideo({ id, title: 'Video you added', channel: 'YouTube' });
    setLink(''); setMsg('Saved to Favourites.');
  };
  const strict = home.profile.jain || home.profile.noOnionGarlic || home.profile.avoid.length > 0;
  return (
    <><h1>Search YouTube</h1><p className="lead">Any chef, any channel. Save the ones you like.</p>
      <form onSubmit={(e) => { e.preventDefault(); search(); }}><input type="search" aria-label="Search recipe videos" value={query} maxLength={90} onChange={(e) => setQuery(e.target.value)} placeholder="Undhiyu, air fryer paneer…" /><button className="main" disabled={busy}>{busy ? 'Looking…' : 'Search'}</button></form>
      <div className="pills small" role="group" aria-label="Video language">{[['', 'Any language'], ['en', 'English'], ['hi', 'हिन्दी'], ['gu', 'ગુજરાતી']].map(([v, t]) => <button key={t} aria-pressed={lang === v} onClick={() => setLang(v)}>{t}</button>)}</div>
      {strict && <p className="note">These videos aren’t checked against your food rules. A chef may use onion, garlic or anything else.</p>}
      <div role="status">{why && <p>{why} <a href={outside(`veg ${asked} recipe`)} target="_blank" rel="noreferrer">Search “{asked}” on YouTube</a>, then paste a link below to save it.</p>}{items?.length === 0 && <p>No videos found. Try fewer words.</p>}</div>
      {items?.map((v) => <Video key={v.id} v={v} on={videos.some((x) => x.id === v.id)} toggle={() => toggleVideo(v)} />)}
      <form onSubmit={paste}><input aria-label="YouTube link" value={link} onChange={(e) => setLink(e.target.value)} placeholder="Or paste a YouTube link" /><button>Save</button></form><p className="hint" role="status">{msg}</p>
      <p className="hint">Results come from YouTube API Services. By searching you agree to the <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">YouTube Terms of Service</a>; see the <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Google Privacy Policy</a>.</p></>
  );
}
const Video = ({ v, on, toggle }) => <div className="card video"><a href={watch(v.id)} target="_blank" rel="noreferrer"><img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" width="120" height="68" loading="lazy" /><span><b>{v.title}</b><small>{v.channel} on YouTube</small></span></a>{NONVEG.test(v.title) && <em>May not be vegetarian</em>}<div><Heart on={on} toggle={toggle} name={v.title} /></div></div>;

function Saved({ ctx }) {
  const { home, favourites, toggleDish, own, removeOwn, videos, toggleVideo, setDish } = ctx;
  const [status, say] = useState('');
  const Row = ({ id, children }) => { const r = byId.get(id); if (!r) return null; const s = check(r, home.profile, { ignoreTime: true });
    return <div className="card"><b>{r.en}</b><span>{r.minutes} min{r.ahead && ` · ${r.ahead.en.toLowerCase()}`}</span>{!s.ok && <em>Not allowed by your food rules now ({s.reason})</em>}<div>{s.ok && <><button onClick={() => setDish({ id })}>See recipe</button><AddTo id={id} ctx={ctx} say={say} /></>}{children}</div></div>; };
  const dishes = favourites.filter((id) => !own.some((r) => r.id === id));
  return (
    <><h1>Favourites</h1><p className="lead">Your plan picks favourite dishes more often. Everything here stays in this browser.</p><p className="hint" role="status">{status}</p>
      <h2>Dishes</h2>{dishes.length ? dishes.map((id) => <Row key={id} id={id}><Heart on toggle={() => toggleDish(id)} name={byId.get(id)?.en} /></Row>) : <p className="hint">Open any dish and tap Save.</p>}
      <h2>My recipes</h2>{own.length ? own.map((r) => <Row key={r.id} id={r.id}><button onClick={() => removeOwn(r.id)}>Delete</button></Row>) : <p className="hint">Recipes from Make my own appear here.</p>}
      <h2>Videos</h2>{videos.length ? videos.map((v) => <Video key={v.id} v={Date.now() - v.at > 30 * 864e5 ? { id: v.id, title: 'Saved video', channel: 'Open it' } : v} on toggle={() => toggleVideo(v)} />) : <p className="hint">Save a video from YouTube search.</p>}</>
  );
}

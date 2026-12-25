import { useMemo, useState } from 'react';
import { byId, ingredients, recipes, library } from './engine/catalog.js';
import { check, blockReason } from './engine/rules.js';
import { amount } from './engine/message.js';
import { answer, NONVEG } from './engine/ask.js';
import { makeRecipe, METHODS, CHOICES } from './engine/make.js';
import { Bowl, DishArt } from './art.jsx';
import { DishRow, Heart, Icon, outside, plain, words } from './ui.jsx';

const watch = (id) => `https://www.youtube.com/watch?v=${id}`;
const Back = ({ setView }) => <button type="button" className="back" onClick={() => setView('ask')}><Icon name="back" size={18} />Search</button>;

export default function Discover(ctx) {
  const { view } = ctx;
  return <section className="page find">{view !== 'ask' && <Back setView={ctx.setView} />}
    {view === 'ask' && <Ask ctx={ctx} />}{view === 'make' && <Make ctx={ctx} />}{view === 'videos' && <Videos ctx={ctx} />}{view === 'saved' && <Saved ctx={ctx} />}</section>;
}

/** Shown before the first search. Each picture is a dish the search really returns. */
const BROWSE = [['Quick dinner in 20 minutes', 'airfryer-tikka'], ['South Indian breakfast', 'lib-idli-rava-carrot'], ['Gujarati dinner', 'lib-gujarati-potato'], ['High protein dinner', 'rajma'], ['One pot comfort food', 'lib-khichdi-rice-moongdal-palak'], ['Soup for a rainy day', 'lib-soup-tomato'], ['Tiffin for school kids', 'lib-paratha-potato'], ['Jain dinner', 'j-palak-paneer']];
const NARROW = [['under 20 minutes', /minute|quick/i], ['without onion or garlic', /onion|garlic|jain/i], ['high protein', /protein/i], ['for breakfast', /breakfast|lunch|dinner/i]];
function Ask({ ctx }) {
  const { home, setDish, add, setView } = ctx;
  const [q, setQ] = useState(''); const [log, setLog] = useState([]); const [busy, setBusy] = useState(false);
  const mine = useMemo(() => home.have.filter((id) => !blockReason(id, home.profile)).slice(0, 3).map((id, i) => `${plain(id).toLowerCase()} ${['for dinner', 'in 20 minutes', 'for breakfast'][i]}`), [home.have, home.profile]);
  const send = async (question) => {
    if (!question.trim() || busy) return;
    setBusy(true); setQ('');
    // Word search over our own recipes answers first, on the phone. The server, and its AI, is asked only when no word was recognised.
    let a = answer(question, home);
    if (a.type === 'none' && a.route === 'none') try {
      const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question, home: { people: home.people, profile: home.profile, have: home.have } }), signal: AbortSignal.timeout(25000) });
      if (!r.ok) throw new Error(); const b = await r.json(); if (b.cards) a = b;
    } catch { /* offline or no server: the first answer stands */ }
    // The browser checks every card again, so a wrong server answer still cannot reach the plan.
    a.cards = a.cards.filter((c) => byId.has(c.id) && check(byId.get(c.id), home.profile, { ignoreTime: true }).ok);
    setLog((l) => [{ question, ...a, id: Date.now() }, ...l]); setBusy(false); window.scrollTo(0, 0);
  };
  const vote = (id, v) => setLog((l) => l.map((x) => (x.id === id ? { ...x, vote: v } : x)));
  const report = (x) => `HustleBite report\nQuestion: ${x.question}\nAnswer type: ${x.type} (${x.route ?? 'no search'})\nRecords: ${x.cards.map((c) => c.id).join(', ') || 'none'}\nProblem: ${x.vote}`;
  const count = (Math.floor((recipes.filter((r) => !r.mine).length + library.length) / 50) * 50).toLocaleString('en-IN');
  return (
    <><h1>Search {count}+ veg recipes</h1>
      <form className="search" onSubmit={(e) => { e.preventDefault(); send(q); }}><Icon name="find" /><input aria-label="Your question" value={q} maxLength={200} onChange={(e) => setQ(e.target.value)} placeholder="Paneer in 20 minutes, no onion" enterKeyHint="search" /><button className="main" disabled={busy}>{busy ? 'Looking…' : 'Ask'}</button></form>
      <p className="hint">Ask by dish, ingredient, region or craving. Say “without garlic” or “Jain” to leave things out.</p>
      {log.map((x) => <article key={x.id}><h2>{x.question}</h2><p>{x.text}</p>
        {x.cards.length > 0 && <ul className="dishes">{x.cards.map((c) => { const r = byId.get(c.id);
          return <DishRow key={c.id} id={c.id} home={home} limits={x.limits} people={c.people} open={setDish} add={() => add(c.id, x.limits)}>
            <span className="meta">For {c.people}: {c.items.filter((i) => i.g / c.people >= 25).slice(0, 3).map((i) => `${plain(i.id).toLowerCase()} ${amount(i.id, i.g)}`).join(', ')}</span>
            {c.leftOut.length > 0 && <span className="have">Skips {words(c.leftOut)}</span>}
            <span className="source">{r.library ? `Our library, not kitchen-tested. Record ${c.id}` : `Source: ${r.videos[0].channel}. Record ${c.id}`}</span></DishRow>; })}</ul>}
        {x.type === 'match' && <div className="refine"><p className="hint">Narrow it down</p><div className="pills">{NARROW.filter(([, had]) => !had.test(x.question)).map(([t]) => <button type="button" key={t} disabled={busy} onClick={() => send(`${x.question} ${t}`)}>{t}</button>)}</div></div>}
        {x.type === 'none' && <p><a href={outside(`veg ${x.question} recipe`)} target="_blank" rel="noreferrer">Search YouTube for “{x.question}”</a></p>}
        {x.vote ? (x.vote === 'helpful' ? <p className="hint">Noted on this screen only. Thanks.</p> : <p className="hint">Nothing is sent by itself. <a href={`https://wa.me/?text=${encodeURIComponent(report(x))}`} target="_blank" rel="noreferrer">Share a report</a> with whoever gave you this link.</p>)
          : <details><summary>Did this help?</summary><div className="pills"><button type="button" onClick={() => vote(x.id, 'helpful')}>Yes</button>{['Wrong ingredient', 'Wrong amount', 'Not what I asked'].map((v) => <button type="button" key={v} onClick={() => vote(x.id, v)}>{v}</button>)}</div></details>}
      </article>)}
      {!log.length && <>{mine.length > 0 && <><h2>From your kitchen</h2><div className="pills">{mine.map((x) => <button type="button" key={x} onClick={() => send(x)}>{x}</button>)}</div></>}
        <h2>Popular searches</h2><div className="browse">{BROWSE.map(([t, id]) => <button type="button" key={t} disabled={busy} onClick={() => send(t)}><DishArt id={id} size={52} />{t}</button>)}</div></>}
      <h2>More ways to cook</h2>
      <ul className="ways">{[['make', 'pot', 'Make my own recipe', 'Pick ingredients and a cooking method'], ['videos', 'play', 'Search YouTube', 'Any chef, any channel'], ['saved', 'heart', 'Saved', 'Your dishes, recipes and videos']].map(([v, icon, t, d]) => <li key={v}><button type="button" onClick={() => setView(v)}><Icon name={icon} size={26} /><span><b>{t}</b><span>{d}</span></span><Icon name="next" /></button></li>)}</ul></>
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
      {CHOICES.map(([group, ids]) => { const ok = ids.filter((id) => !blockReason(id, home.profile)); return ok.length > 0 && <fieldset key={group}><legend>{group}</legend><div className="pills">{ok.map((id) => <button key={id} aria-pressed={picks.includes(id)} onClick={() => change(() => setPicks(picks.includes(id) ? picks.filter((x) => x !== id) : [...picks, id]))}><Bowl id={id} size={26} />{plain(id)}</button>)}</div></fieldset>; })}
      <fieldset><legend>How to cook it</legend><div className="pills">{Object.entries(METHODS).map(([k, m]) => <button key={k} aria-pressed={method === k} onClick={() => change(() => setMethod(k))}>{m.name}</button>)}</div><p className="hint">{METHODS[method].note}.</p></fieldset>
      <button className="main" disabled={!chosen.length} onClick={() => { setOut(makeRecipe(chosen, method, home.profile)); say(''); }}>Make my recipe</button>
      {out?.error && <p className="note" role="status">{out.error}</p>}
      {out?.recipe && <div className="card" role="status"><b>{out.recipe.en}</b><span lang="hi">{out.recipe.hi}</span><span>{out.recipe.minutes} min{out.recipe.ahead && ` · ${out.recipe.ahead.en.toLowerCase()}`}</span>
        {out.leftOut.length > 0 && <span>Left out, as it doesn’t suit this: {names(out.leftOut)}</span>}{out.addedByUs.length > 0 && <span>Added to hold it together: {names(out.addedByUs)}</span>}
        {out.airFryerSaves > 40 && <span>An air fryer would save about {out.airFryerSaves} kcal a person.</span>}
        <ol>{out.recipe.steps.map((s) => <li key={s}>{s}</li>)}</ol>
        <div>{saved ? <><button onClick={() => setDish({ id: out.recipe.id })}>See amounts</button><button type="button" className="go" onClick={() => ctx.add(out.recipe.id, null)}>Add to plan</button><button onClick={() => setView('saved')}>My recipes</button></> : <button onClick={() => { const r = saveOwn(out.recipe); say(r ? 'Saved to My recipes. You can add it to your plan now.' : 'This uses something you chose to leave out, so it wasn’t saved.'); }}>Save recipe</button>}<button onClick={() => searchVideos(out.search)}>Find videos</button></div>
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
    setLink(''); setMsg('Saved.');
  };
  const strict = home.profile.jain || home.profile.noOnionGarlic || home.profile.avoid.length > 0;
  return (
    <><h1>Search YouTube</h1><p className="lead">Any chef, any channel. Save the ones you like.</p>
      <form onSubmit={(e) => { e.preventDefault(); search(); }}><input type="search" aria-label="Search recipe videos" value={query} maxLength={90} onChange={(e) => setQuery(e.target.value)} placeholder="Undhiyu, air fryer paneer…" /><button className="main" disabled={busy}>{busy ? 'Looking…' : 'Search'}</button></form>
      <div className="pills" role="group" aria-label="Video language">{[['', 'Any language'], ['en', 'English'], ['hi', 'हिन्दी'], ['gu', 'ગુજરાતી']].map(([v, t]) => <button key={t} aria-pressed={lang === v} onClick={() => setLang(v)}>{t}</button>)}</div>
      {strict && <p className="note">These videos aren’t checked against the food rules you saved. A chef may use onion, garlic or anything else.</p>}
      <div role="status">{why && <p>{why} <a href={outside(`veg ${asked} recipe`)} target="_blank" rel="noreferrer">Search “{asked}” on YouTube</a>, then paste a link below to save it.</p>}{items?.length === 0 && <p>No videos found. Try fewer words.</p>}</div>
      {items?.map((v) => <Video key={v.id} v={v} on={videos.some((x) => x.id === v.id)} toggle={() => toggleVideo(v)} />)}
      <form onSubmit={paste}><input aria-label="YouTube link" value={link} onChange={(e) => setLink(e.target.value)} placeholder="Or paste a YouTube link" /><button>Save</button></form><p className="hint" role="status">{msg}</p>
      <p className="hint">Results come from YouTube API Services. By searching you agree to the <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">YouTube Terms of Service</a>; see the <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Google Privacy Policy</a>.</p></>
  );
}
const Video = ({ v, on, toggle }) => <div className="card video"><a href={watch(v.id)} target="_blank" rel="noreferrer"><img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" width="120" height="68" loading="lazy" /><span><b>{v.title}</b><small>{v.channel} on YouTube</small></span></a>{NONVEG.test(v.title) && <em>May not be vegetarian</em>}<div><Heart on={on} toggle={toggle} name={v.title} /></div></div>;

function Saved({ ctx }) {
  const { home, favourites, own, removeOwn, videos, toggleVideo, setDish } = ctx;
  const Row = ({ id, children }) => { const r = byId.get(id); if (!r) return null; const s = check(r, home.profile, { ignoreTime: true });
    return <DishRow id={id} home={home} open={s.ok ? setDish : () => {}} add={s.ok ? () => ctx.add(id, null) : null}>{!s.ok && <span className="buy">Left out by the food rules you saved ({s.reason})</span>}{children}</DishRow>; };
  const dishes = favourites.filter((id) => !own.some((r) => r.id === id));
  return (
    <><h1>Saved</h1><p className="lead">Your plan picks favourite dishes more often. Everything here stays in this browser.</p>
      <h2>Dishes</h2>{dishes.length ? <ul className="dishes">{dishes.map((id) => <Row key={id} id={id} />)}</ul> : <p className="hint">Open any dish and tap the heart.</p>}
      <h2>My recipes</h2>{own.length ? <ul className="dishes">{own.map((r) => <Row key={r.id} id={r.id} />)}</ul> : <p className="hint">Recipes from Make my own appear here.</p>}{own.length > 0 && <details><summary>Delete a recipe</summary><div className="pills">{own.map((r) => <button type="button" key={r.id} onClick={() => removeOwn(r.id)}>Delete {r.en.toLowerCase()}</button>)}</div></details>}
      <h2>Videos</h2>{videos.length ? videos.map((v) => <Video key={v.id} v={Date.now() - v.at > 30 * 864e5 ? { id: v.id, title: 'Saved video', channel: 'Open it' } : v} on toggle={() => toggleVideo(v)} />) : <p className="hint">Save a video from YouTube search.</p>}</>
  );
}

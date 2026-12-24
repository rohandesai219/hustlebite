import { useEffect, useMemo, useRef, useState } from 'react';
import { everyDish, ingredients } from './engine/catalog.js';
import { blockReason, hasRules } from './engine/rules.js';
import { BASICS } from './engine/planner.js';
import { NONVEG } from './engine/ask.js';
import { splitItems } from './engine/lists.js';
import { makeOptions, suggestions, best, alsoHave, ideas, mealNow, readKitchen, GROUPS } from './engine/suggest.js';
import { Bowl } from './art.jsx';
import { DishRow, Icon, Pills, cap, outside, plain, words } from './ui.jsx';

const COMMON = ['onion', 'tomato', 'potato', 'paneer', 'spinach', 'peas', 'cauliflower', 'capsicum', 'curd', 'besan', 'rice', 'moongdal'];
const SHELVES = [['common', 'Common'], ['Vegetables & herbs', 'Vegetables'], ['Dals & beans', 'Dals and beans'], ['Grains & flours', 'Grains and flours'], ['Dairy & tofu', 'Dairy and tofu'], ['Oils, nuts & other', 'Nuts and more']];
/** Most cooked-with first, so the useful ones are on the first row. */
const USED = (() => { const n = {}; for (const r of everyDish()) for (const i of r.items) n[i.id] = (n[i.id] ?? 0) + 1; return n; })();
const MEALS = [[null, 'Any meal'], ['breakfast', 'Breakfast'], ['main', 'Lunch or dinner']];

export default function Home({ home, setHome, setDish, add, openPlan }) {
  const p = home.profile; const have = home.have.filter((id) => !blockReason(id, p)); const other = home.other;
  const [meal, setMeal] = useState(null); const [slot, setSlot] = useState(() => mealNow(new Date().getHours()));
  const [extra, setExtra] = useState(0); // 0: only dishes made from what was ticked
  const [n, setN] = useState(8); const reset = () => setN(8);
  const results = useRef(null); const [seen, setSeen] = useState(true);
  const kitchen = (x) => { reset(); setExtra(0); setHome(x); };
  const toggle = (id) => kitchen({ have: home.have.includes(id) ? home.have.filter((x) => x !== id) : [...home.have, id] });

  const key = [home, extra, meal]; const choices = useMemo(() => makeOptions(home, extra, meal), key);
  const chosen = home.make.filter((id) => choices.some((c) => c.id === id));
  const all = useMemo(() => best(home, n, extra, meal), [...key, n]);
  const groups = useMemo(() => suggestions(home, chosen, Math.max(4, Math.round(n / Math.max(1, chosen.length))), extra, meal), [...key, chosen.join(), n]);
  const ask = useMemo(() => alsoHave(home, chosen, 4, meal).filter((x) => !blockReason(x.id, p)), [...key, chosen.join()]);
  const fresh = useMemo(() => ideas(home, slot, Math.floor((Date.now() + 198e5) / 864e5)), [home, slot]);
  const total = chosen.length ? groups.reduce((s, g) => s + g.total, 0) : all.total; const shown = chosen.length ? groups.reduce((s, g) => s + g.dishes.length, 0) : all.dishes.length;
  const pick = (id) => { reset(); setHome({ make: chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id] }); };

  // "See 12 dishes" shows until the results are on screen.
  useEffect(() => { const o = new IntersectionObserver(([e]) => setSeen(e.isIntersecting || e.boundingClientRect.top < 0), { rootMargin: '0px 0px -160px 0px' }); if (results.current) o.observe(results.current); return () => o.disconnect(); }, [have.length > 0]);
  const Row = (x) => <DishRow key={x.id} id={x.id} home={home} open={setDish} add={() => add(x.id)}>
    <span className="have">Uses your {words(x.uses)}</span>{x.needs.length > 0 && <span className="buy">You’d need to buy {words(x.needs)}</span>}{x.optional.length > 0 && <span className="meta">Optional: {words(x.optional)}</span>}</DishRow>;

  return (
    <div className="home">
      <section className="kitchen" aria-label="Your kitchen">
        <Kitchen {...{ have, other, p, kitchen, toggle }} home={home} />
        <button type="button" className="auto" onClick={openPlan}><Icon name="week" size={26} /><span><b>Plan my whole week for me</b><span>Every meal chosen in one tap, using your ingredients first</span></span><Icon name="next" /></button>
      </section>

      <section className="results" ref={results} aria-label="Dishes">
        {hasRules(p) && <OldRules p={p} setHome={setHome} />}
        {other.length > 0 && <div className="note"><p>No recipes with {other.join(', ')} yet, so {other.length > 1 ? 'they don’t' : 'it doesn’t'} change the dishes here.</p>{other.map((t) => <a key={t} href={outside(`veg ${t} recipe`)} target="_blank" rel="noreferrer">Find {t} on YouTube</a>)}</div>}
        {have.length === 0 ? <>
          <h2>Ideas for {slot}</h2>
          <Pills label="Meal" hide joined value={slot} set={setSlot} options={['breakfast', 'lunch', 'dinner'].map((x) => [x, cap(x)])} />
          <ul className="dishes">{fresh.map((id) => <DishRow key={id} id={id} home={home} open={setDish} add={() => add(id)} />)}</ul>
          <p className="hint">New ideas every day. Tick what’s in your kitchen to see only dishes you can make.</p>
        </> : <>
          <div className="followup"><h2>What would you like to make?</h2>
            <Pills label="Meal" hide joined value={meal} set={(m) => { reset(); setMeal(m); }} options={MEALS} />
            {choices.length > 0 && <div className="pills types" role="group" aria-label="Type of dish"><button type="button" aria-pressed={!chosen.length} onClick={() => { reset(); setHome({ make: [] }); }}>Anything <small>{all.total}</small></button>
              {choices.map((c) => <button type="button" key={c.id} aria-pressed={chosen.includes(c.id)} onClick={() => pick(c.id)}>{c.name} <small>{c.count}</small></button>)}</div>}</div>
          <p className="count" role="status">{total ? `${total} ${total === 1 ? 'dish' : 'dishes'} ${extra ? 'with at most 1 more item to buy' : 'you can make right now'}` : `Nothing${meal ? ` for ${meal === 'main' ? 'lunch or dinner' : meal}` : ''} can be made with only ${words(have)}.`}</p>
          {chosen.length ? groups.map((g) => <div key={g.id} className="group"><h3>{g.name}</h3><ul className="dishes">{g.dishes.map(Row)}</ul></div>) : <ul className="dishes">{all.dishes.map(Row)}</ul>}
          {total > shown && <button type="button" className="second" onClick={() => setN(n + 10)}>Show more dishes</button>}
          {ask.length > 0 && <div className="also"><h3>Do you also have any of these?</h3><div className="unlock">{ask.map((x) => <button type="button" key={x.id} onClick={() => toggle(x.id)}><Bowl id={x.id} size={44} /><span><b>{plain(x.id)}</b><span>{x.dishes} more {x.dishes === 1 ? 'dish' : 'dishes'}</span></span></button>)}</div>
            <label className="check"><input type="checkbox" checked={extra === 1} onChange={(e) => { reset(); setExtra(e.target.checked ? 1 : 0); }} />Also show dishes that need 1 more item</label></div>}
          <p className="hint">We assume you have spices, oil, ghee, sugar, ginger, garlic, chilli, coriander, curry leaves and lemon. Dishes without a Video tag haven’t been kitchen-tested yet.</p>
        </>}
      </section>
      {have.length > 0 && !seen && <button type="button" className="jump" onClick={() => results.current.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>{total ? `See ${total} ${total === 1 ? 'dish' : 'dishes'}` : 'See what else you need'}</button>}
    </div>
  );
}

function Kitchen({ have, other, p, kitchen, toggle, home }) {
  const [q, setQ] = useState(''); const [shelf, setShelf] = useState('common'); const [every, setEvery] = useState(false); const [said, setSaid] = useState(''); const box = useRef(null);
  const allowed = useMemo(() => Object.keys(ingredients).filter((id) => !blockReason(id, p)).sort((a, b) => (USED[b] ?? 0) - (USED[a] ?? 0)), [p]);
  const part = q.split(/[,\n]/).at(-1).trim().toLowerCase();
  const hits = part ? allowed.filter((id) => id !== 'oil' && [ingredients[id].en, ingredients[id].hi, ingredients[id].gu, ...ingredients[id].aliases].some((t) => t?.toLowerCase().includes(part))) : null;
  const list = hits ?? (shelf === 'common' ? COMMON.filter((id) => allowed.includes(id)) : allowed.filter((id) => ingredients[id].aisle === shelf && !BASICS.includes(id)));
  const cut = !hits && !every && list.length > 12 ? list.slice(0, 12) : list.slice(0, hits ? 12 : 99);
  const submit = (e) => {
    e.preventDefault(); const typed = splitItems(q); if (!typed.length) return; const items = typed.filter((t) => !NONVEG.test(t));
    const got = readKitchen(items); const off = got.known.filter((id) => blockReason(id, p)); const ok = got.known.filter((id) => id !== 'oil' && !off.includes(id));
    const known = new Set(other.map((t) => t.toLowerCase())); const more = got.other.filter((t) => !known.has(t.toLowerCase()) && known.add(t.toLowerCase()));
    kitchen({ have: [...new Set([...home.have, ...ok])], other: [...other, ...more].slice(-20) }); setQ('');
    setSaid([ok.length > 0 && `Added ${words(ok)}.`, more.length > 0 && `Added ${more.join(', ')}.`, off.length > 0 && `${cap(words(off))} is off in your saved food rules.`, items.length < typed.length && 'HustleBite only has vegetarian dishes without egg.'].filter(Boolean).join(' '));
  };
  const tap = (id) => { toggle(id); setSaid(''); if (hits) { setQ(''); box.current?.focus(); } };
  return (
    <>
      <div className="hero"><h1>Aaj khane mein kya banayein?</h1><p>Tap what’s in your kitchen. We’ll show what you can make.</p>
        <form className="search" onSubmit={submit}><Icon name="find" /><input ref={box} aria-label="Type an ingredient" value={q} maxLength={200} onChange={(e) => { setQ(e.target.value); setSaid(''); }} placeholder="Type any ingredient" autoComplete="off" enterKeyHint="done" />{q.trim() && <button className="main">Add</button>}</form>
        <p className="said" role="status">{said}</p>
        {have.length + other.length > 0 && <div className="mine"><div className="pills">{have.map((id) => <button type="button" key={id} aria-label={`Remove ${plain(id)}`} onClick={() => toggle(id)}>{plain(id)} <Icon name="close" size={14} /></button>)}{other.map((t) => <button type="button" key={t} aria-label={`Remove ${t}`} onClick={() => kitchen({ other: other.filter((x) => x !== t) })}>{t} <Icon name="close" size={14} /></button>)}
          <button type="button" className="link" onClick={() => kitchen({ have: [], other: [] })}>Clear all</button></div></div>}
      </div>
      {!hits && <div className="shelves" role="group" aria-label="Shelf">{SHELVES.map(([id, t]) => <button type="button" key={id} aria-pressed={shelf === id} onClick={() => { setShelf(id); setEvery(false); }}>{t}</button>)}</div>}
      <div className="dabba">{cut.map((id) => <button type="button" key={id} aria-pressed={have.includes(id)} onClick={() => tap(id)}><span className="bowl"><Bowl id={id} />{have.includes(id) && <span className="tick"><Icon name="check" size={16} /></span>}</span>{plain(id)}</button>)}</div>
      {hits && !hits.length && <p className="note">“{part}” isn’t in our list. Press Add to keep it in your kitchen anyway.</p>}
      {!hits && cut.length < list.length && <button type="button" className="second" onClick={() => setEvery(true)}>Show all {list.length}</button>}
    </>
  );
}

/** Shown only to homes that saved food rules before they left this screen, so none apply unseen. */
function OldRules({ p, setHome }) {
  const on = [['jain', 'Jain'], ['noOnionGarlic', 'No onion, no garlic'], ['noGreens', 'No leafy greens']].filter(([k]) => p[k]);
  return <div className="note"><p>Food rules you saved earlier are still on. Tap one to turn it off.</p><div className="pills">
    {on.map(([k, t]) => <button type="button" key={k} aria-label={`Turn off ${t}`} onClick={() => setHome({ profile: { [k]: false } })}>{t} <Icon name="close" size={14} /></button>)}
    {p.avoid.map((id) => <button type="button" key={id} aria-label={`Allow ${plain(id)} again`} onClick={() => setHome({ profile: { avoid: p.avoid.filter((x) => x !== id) } })}>No {plain(id).toLowerCase()} <Icon name="close" size={14} /></button>)}</div></div>;
}

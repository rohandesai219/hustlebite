import { useEffect, useRef, useState } from 'react';
import { ingredients, spices } from './engine/catalog.js';
import { amount } from './engine/message.js';
import { Bowl } from './art.jsx';
import { iso, addDays, rangeLabel, dateProblem, splitItems } from './engine/lists.js';

/** Shopping lists, one per date range, kept in this browser. */
export default function Shopping({ lists, listId, plan, start, update }) {
  const list = lists.find((l) => l.id === listId) ?? null;
  const [form, setForm] = useState(lists.length && list ? null : 'new');
  const [confirm, setConfirm] = useState(false);
  useEffect(() => setConfirm(false), [listId]);
  const change = (patch) => update({ lists: lists.map((l) => (l.id === list.id ? { ...l, ...patch } : l)) });
  const open = (id) => { update({ listId: id }); setForm(null); };

  const today = iso(Date.now()); const last = [...lists].sort((a, b) => (a.to < b.to ? 1 : -1))[0];
  const planFrom = plan && start ? iso(start) : null;
  // First list: the plan's own dates. After that: the week following the latest list.
  const suggest = form === 'edit' && list ? [list.from, list.to] : last ? [addDays(last.to, 1), addDays(last.to, 7)] : planFrom ? [planFrom, addDays(planFrom, plan.length - 1)] : [today, addDays(today, 6)];
  const save = (from, to) => {
    if (form === 'edit') { change({ from, to }); setForm(null); return; }
    const twin = lists.find((l) => l.from === from && l.to === to);
    if (twin) return open(twin.id);
    const id = Date.now(); update({ lists: [...lists, { id, from, to, plan: null, own: [], ticked: [] }], listId: id }); setForm(null);
  };

  return (
    <section className="page shop"><h1>Shopping</h1>
      {lists.length > 0 && <fieldset><legend>Your lists</legend><div className="pills">
        {[...lists].sort((a, b) => (a.from < b.from ? -1 : 1)).map((l) => <button key={l.id} aria-pressed={!form && l.id === list?.id} onClick={() => open(l.id)}>{rangeLabel(l.from, l.to)}</button>)}
        <button aria-pressed={form === 'new'} onClick={() => setForm('new')}>+ New list</button></div></fieldset>}
      {form && <Dates key={form} first={suggest} editing={form === 'edit'} save={save} cancel={list ? () => setForm(null) : null} />}
      {!form && list && <List key={list.id} list={list} change={change} edit={() => setForm('edit')} />}
      {!form && list && (confirm ? <p className="note" role="alert">Delete the list for {rangeLabel(list.from, list.to)}? This can’t be undone. <button onClick={() => { const rest = lists.filter((l) => l.id !== list.id); update({ lists: rest, listId: rest.at(-1)?.id ?? null }); if (!rest.length) setForm('new'); }}>Delete</button> <button onClick={() => setConfirm(false)}>Keep</button></p>
        : <button className="link" onClick={() => setConfirm(true)}>Delete this list</button>)}
    </section>
  );
}

function Dates({ first, editing, save, cancel }) {
  const [from, setFrom] = useState(first[0]); const [to, setTo] = useState(first[1]); const [why, setWhy] = useState(null);
  return (
    <form className="dates" noValidate onSubmit={(e) => { e.preventDefault(); const p = dateProblem(from, to); setWhy(p); if (!p) save(from, to); }}>
      <h2>{editing ? 'Change the dates' : 'Which dates are you shopping for?'}</h2>
      <div className="row"><label className="field">From<input type="date" value={from} onChange={(e) => { setFrom(e.target.value); if (e.target.value > to) setTo(addDays(e.target.value, 6)); }} /></label>
        <label className="field">To<input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label></div>
      {why && <p className="note" role="alert">{why}</p>}
      <button className="main">{editing ? 'Save dates' : 'Create list'}</button>
      {!editing && <p className="hint">Groceries for any planned meals in these dates are added for you.</p>}
      {cancel && <button type="button" className="second" onClick={cancel}>Cancel</button>}
    </form>
  );
}

function List({ list, change, edit }) {
  const [text, setText] = useState(''); const box = useRef(null);
  const items = list.plan?.items ?? []; const have = list.plan?.have ?? []; const toBuy = items.filter((x) => !have.includes(x.id)); const atHome = items.filter((x) => have.includes(x.id));
  const tick = (id) => change({ ticked: list.ticked.includes(id) ? list.ticked.filter((x) => x !== id) : [...list.ticked, id] });
  const add = (e) => { e.preventDefault(); const now = Date.now(); const more = splitItems(text).map((t, i) => ({ id: `${now}-${i}`, text: t, done: false })); if (more.length) change({ own: [...list.own, ...more] }); setText(''); box.current?.focus(); };
  const own = (id, patch) => change({ own: patch ? list.own.map((x) => (x.id === id ? { ...x, ...patch } : x)) : list.own.filter((x) => x.id !== id) });
  const Row = ({ id, name, right }) => <li><label><input type="checkbox" checked={list.ticked.includes(id)} onChange={() => tick(id)} />{!id.startsWith('s-') && <Bowl id={id} size={32} />}<span>{name}</span>{right && <b>{right}</b>}</label></li>;
  const total = toBuy.length + list.own.length; const done = toBuy.filter((x) => list.ticked.includes(x.id)).length + list.own.filter((x) => x.done).length;
  const left = [...toBuy.filter((x) => !list.ticked.includes(x.id)).map((x) => `• ${ingredients[x.id].en}: ${amount(x.id, x.g)}`), ...list.own.filter((x) => !x.done).map((x) => `• ${x.text}`)];
  const share = `*Shopping, ${rangeLabel(list.from, list.to)}*\n${left.join('\n')}`;
  const aisles = [...new Set(toBuy.map((x) => ingredients[x.id].aisle))];
  return (
    <><h2>{rangeLabel(list.from, list.to)}</h2>
      <div className="progress"><p>{total ? `${done} of ${total} bought` : 'Nothing to buy yet'} <button className="link" onClick={edit}>Change dates</button></p>{total > 0 && <span className="bar"><span style={{ width: `${(done / total) * 100}%` }} /></span>}</div>
      <form className="search" onSubmit={add}><input ref={box} aria-label="Add your own items" value={text} maxLength={400} onChange={(e) => setText(e.target.value)} placeholder="Add items: milk 2 L, soap" /><button className="main">Add</button></form>
      {list.own.length > 0 && <><h2>Added by you</h2><ul className="lines">{list.own.map((x) => <li key={x.id} className="own"><label><input type="checkbox" checked={x.done} onChange={() => own(x.id, { done: !x.done })} /><span>{x.text}</span></label><button aria-label={`Remove ${x.text}`} onClick={() => own(x.id)}>✕</button></li>)}</ul></>}
      {!items.length && <p className="hint">No planned meals fall in these dates yet. Add your own items, or add dishes to your plan and their groceries appear here.</p>}
      {aisles.map((a) => <div key={a}><h2>{a}</h2><ul className="lines">{toBuy.filter((x) => ingredients[x.id].aisle === a).map((x) => <Row key={x.id} id={x.id} name={ingredients[x.id].en} right={amount(x.id, x.g)} />)}</ul></div>)}
      {atHome.length > 0 && <><h2>Already in your kitchen</h2><p className="hint">Check you have enough for the plan.</p><ul className="lines">{atHome.map((x) => <Row key={x.id} id={x.id} name={ingredients[x.id].en} right={amount(x.id, x.g)} />)}</ul></>}
      {list.plan?.spices.length > 0 && <><h2>Spices to have at home</h2><ul className="lines">{list.plan.spices.map((id) => <Row key={id} id={`s-${id}`} name={spices[id].en} />)}</ul></>}
      {left.length > 0 && <a className="second" href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noreferrer">Share this list on WhatsApp</a>}</>
  );
}

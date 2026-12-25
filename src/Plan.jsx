import { useMemo, useState } from 'react';
import { byId, ingredients, spices } from './engine/catalog.js';
import { check, nutrition } from './engine/rules.js';
import { SLOTS, GOALS, coverage, dailyCalories, homeFor, kitchenMatch, mealCheck, swapChoices } from './engine/planner.js';
import { cookMessage, amount, spoons, sideText } from './engine/message.js';
import { similar } from './engine/suggest.js';
import { DishArt } from './art.jsx';
import { DishRow, Heart, Icon, Pills, Sheet, cap, dayName, outside, words } from './ui.jsx';

/** "without onion and garlic", "as Jain" */
const skipText = (k) => (k.jain ? 'as Jain' : '') + (k.noOnionGarlic || k.avoid.length ? `${k.jain ? ', ' : ''}without ${[...(k.noOnionGarlic ? ['onion', 'garlic'] : []), ...k.avoid.map((i) => ingredients[i].en.toLowerCase())].filter((x, i, a) => a.indexOf(x) === i).join(', ')}` : '');
const goalText = (home) => GOALS[home.goal].name.toLowerCase();

export function Week({ home, plan, start, setSwapping, update, setDish, fillGaps, build, send, openPlan, target }) {
  const now = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(start).setHours(0, 0, 0, 0)) / 864e5);
  const [day, setDay] = useState(Math.min(Math.max(now, 0), plan.length - 1)); const d = Math.min(day, plan.length - 1); const [whole, setWhole] = useState(false);
  const c = coverage(home, plan); const kcal = home.goal === 'weightLoss' ? dailyCalories(home, plan) : 0;
  const patch = (i, slot, fn) => update({ plan: plan.map((ms, k) => (k === i ? ms.map((m) => (m.slot === slot ? fn(m) : m)) : ms)) });
  const Day = (i) => <div className="day" key={i}><h2>{dayName(start, i)}</h2>
    <ul className="meals">{plan[i].map((m) => {
      const r = m.dish && byId.get(m.dish); const s = r && mealCheck(m, home);
      if (!s?.ok) return <li className="meal empty" key={m.slot}><small>{cap(m.slot)}</small><button type="button" onClick={() => setSwapping({ d: i, slot: m.slot })}><Icon name="plus" />Choose {m.slot}</button></li>;
      const n = nutrition(s); const uses = kitchenMatch(r, home).uses;
      return <li className="meal" key={m.slot}><small>{cap(m.slot)}</small>
        <button type="button" className="open" onClick={() => setDish({ id: m.dish, limits: m.skip ? homeFor(m, home).profile : undefined })}><DishArt id={m.dish} /><span className="text"><b>{r.en}</b><span className="meta">{r.minutes} min, about {Math.round(n.kcal)} kcal, {Math.round(n.protein)} g protein</span>
          {m.anyTime && r.ahead && <span className="meta">{r.ahead.en}</span>}{uses.length > 0 && <span className="have">Uses your {words(uses)}</span>}{m.skip && <span className="meta">Made {skipText(m.skip)}</span>}{!GOALS[home.goal].test(n, m.slot === 'breakfast') && <span className="buy">Misses your {goalText(home)} goal</span>}</span></button>
        <div className="acts"><button type="button" aria-label={`Swap ${r.en}`} onClick={() => setSwapping({ d: i, slot: m.slot })}><Icon name="swap" size={18} />Swap</button>
          <button type="button" aria-pressed={!!m.locked} onClick={() => patch(i, m.slot, (x) => ({ ...x, locked: !x.locked }))}><Icon name="lock" size={18} />{m.locked ? 'Locked' : 'Lock'}</button>
          <button type="button" aria-label={`Remove ${r.en}`} onClick={() => patch(i, m.slot, () => ({ slot: m.slot, dish: null, locked: false }))}><Icon name="close" size={18} />Remove</button></div></li>;
    })}</ul>
    {plan[i].some((m) => m.dish) && <button type="button" className="main" onClick={() => send(i)}><Icon name="send" />Send {dayName(start, i, { weekday: 'long' })} to your cook</button>}</div>;
  return (
    <section className="page">
      <h1>My week</h1>
      <div className="progress"><p>{c.filled} of {c.total} meals planned{c.filled > 0 && `, ${c.onGoal} on your ${goalText(home)} goal`}</p><span className="bar"><span style={{ width: `${(c.filled / c.total) * 100}%` }} /></span></div>
      {c.filled < c.total && <button type="button" className="second strong" onClick={fillGaps}>Fill the empty meals for me</button>}
      {kcal > 0 && <p className="note">These meals come to about {kcal} kcal a day for each person. {target > kcal + 50 ? `Your own target is about ${target} kcal, so add about ${Math.round((target - kcal) / 10) * 10} kcal a day: fruit, milk, curd or a handful of nuts.` : 'Most adults need more than that, even to lose weight slowly, so add fruit, milk, curd or a handful of nuts.'} Not for children or during pregnancy. If you have a health condition, ask a doctor or dietitian first.</p>}
      <div className="strip" role="group" aria-label="Day">{plan.map((ms, i) => <button type="button" key={i} aria-pressed={!whole && i === d} aria-label={`${dayName(start, i)}, ${ms.filter((m) => m.dish).length} of 3 meals planned`} onClick={() => { setWhole(false); setDay(i); }}><span>{dayName(start, i, { weekday: 'short' })}</span><b>{dayName(start, i, { day: 'numeric' })}</b><i>{ms.map((m) => <span key={m.slot} className={m.dish ? 'on' : ''} />)}</i></button>)}</div>
      {plan.length > 1 && <button type="button" className="link" onClick={() => setWhole(!whole)}>{whole ? 'Show one day' : 'Show all days'}</button>}
      <div className={whole ? 'days' : undefined}>{whole ? plan.map((_, i) => Day(i)) : Day(d)}</div>
      <div className="more"><button type="button" onClick={build}>Change the unlocked meals</button><button type="button" onClick={openPlan}>Goal, people and time</button></div>
    </section>
  );
}

export function SwapSheet({ d, slot, home, plan, start, doSwap, close, goHome }) {
  const [more, setMore] = useState(false);
  const { dish: now, skip: asked } = plan[d].find((m) => m.slot === slot); const { matches, others } = swapChoices(home, plan, d, slot);
  const have = home.have.length > 0; const first = have ? matches : others.slice(0, 8); const rest = have ? others : others.slice(8); const limits = asked ? homeFor({ skip: asked }, home).profile : undefined;
  const Row = (x) => { const r = byId.get(x.id); const n = nutrition(check(r, limits ?? home.profile));
    return <li key={x.id} className="dish"><button type="button" className="open choice" onClick={() => { doSwap(d, slot, x.id); close(); }}><DishArt id={x.id} size={56} /><span className="text"><b>{r.en}</b><span className="meta">{r.minutes} min, about {Math.round(n.kcal)} kcal, {Math.round(n.protein)} g protein</span>
      {x.uses.length > 0 && <span className="have">Uses your {words(x.uses)}</span>}{have && x.needs.length > 0 && <span className="meta">Also needs {words(x.needs)}</span>}
      {x.plannedDay !== null && <span className="meta">Already planned for {dayName(start, x.plannedDay, { weekday: 'long' })}</span>}{!x.onGoal && <span className="buy">Misses your {goalText(home)} goal</span>}</span></button></li>; };
  return (
    <Sheet title={`${now ? 'Swap' : 'Choose'} ${dayName(start, d, { weekday: 'long' })} ${slot}`} close={close}>
      {now && <p className="lead">Instead of {byId.get(now).en}. Tap a dish to choose it.</p>}
      {asked && <p className="note">You asked for this meal {skipText(asked)}, so every option here is too.</p>}
      {have ? <p className="hint">{matches.length ? `${matches.length} ${matches.length === 1 ? 'dish uses' : 'dishes use'} what’s in your kitchen.` : 'No other dish for this meal uses what’s in your kitchen.'}</p>
        : <p className="note">Tell us what’s in your kitchen to see matching dishes first. <button type="button" className="link" onClick={goHome}>Add ingredients</button></p>}
      <ul className="dishes">{first.map(Row)}</ul>
      {rest.length > 0 && (more || (have && !matches.length) ? <><h2>{have ? 'Other dishes' : 'More dishes'}</h2><ul className="dishes">{rest.map(Row)}</ul></> : <button type="button" className="second" onClick={() => setMore(true)}>Show {rest.length} other dishes</button>)}
      <p className="hint">Every option fits your cooking time. The dish you choose is locked, so it stays when you change the rest.</p>
    </Sheet>
  );
}

/** One tap on a small week adds the dish. A filled meal asks before it is replaced. */
export function AddSheet({ id, skip, plan, start, home, addDish, close }) {
  const r = byId.get(id); const [length, setLength] = useState(plan?.length ?? home.days); const [ask, setAsk] = useState(null); const [why, setWhy] = useState('');
  const lengths = [[1, '1 day'], [3, '3 days'], [5, '5 days'], [7, 'Weekly']].filter(([n]) => n >= (plan?.length ?? 1));
  const put = (d, slot) => { const out = addDish(id, length, d, slot, skip); if (out.ok) close(); else setWhy(`Not added: ${out.reason}.`); };
  const at = (d, slot) => plan?.[d]?.find((m) => m.slot === slot)?.dish;
  return (
    <Sheet title="Add to your plan" close={close}>
      <div className="adding"><DishArt id={id} size={60} /><p><b>{r.en}</b><br />Tap a meal to add it.</p></div>
      {lengths.length > 1 && <Pills label="Plan length" value={length} set={(n) => { setLength(n); setAsk(null); }} options={lengths} />}
      <table className="grid"><thead><tr><td />{SLOTS.map((s) => <th key={s} scope="col">{cap(s)}</th>)}</tr></thead>
        <tbody>{Array.from({ length }, (_, d) => <tr key={d}><th scope="row">{dayName(start, d, { weekday: 'short' })}<b>{dayName(start, d, { day: 'numeric' })}</b></th>{SLOTS.map((slot) => { const now = at(d, slot); const day = dayName(start, d, { weekday: 'long' });
          return <td key={slot}><button type="button" className={`${now ? 'full' : ''}${r.slots.includes(slot) ? ' suits' : ''}`} aria-label={now ? `${day} ${slot}, has ${byId.get(now)?.en}` : `Add to ${day} ${slot}`} onClick={() => (now && now !== id ? setAsk({ d, slot, now }) : put(d, slot))}>{now ? <DishArt id={now} size={38} /> : <Icon name="plus" />}</button></td>; })}</tr>)}</tbody></table>
      {ask && <div className="note" role="alert"><p>Replace {byId.get(ask.now)?.en} on {dayName(start, ask.d, { weekday: 'long' })} {ask.slot}?</p><div className="pills"><button type="button" className="go" onClick={() => put(ask.d, ask.slot)}>Replace</button><button type="button" onClick={() => setAsk(null)}>Keep it</button></div></div>}
      {why && <p className="note" role="alert">{why}</p>}
      <p className="hint">Green meals suit this dish best.</p>
    </Sheet>
  );
}

export function SendSheet({ first, home, plan, start, lang, update, close, finish, run }) {
  const [day, setDay] = useState(first); const [done, setDone] = useState(''); const [sent, setSent] = useState(false); const [note, setNote] = useState('');
  const took = sent && run ? (run.sec < 90 ? `${run.sec} seconds` : `${Math.round(run.sec / 30) / 2} minutes`) : null;
  const over = () => { finish(); setSent(true); };
  const feedback = `HustleBite feedback\nFood to message: ${took ?? 'not timed'}\nMeals planned: ${plan.flat().filter((m) => m.dish).length}\nWhat confused me: ${note.trim() || 'nothing'}`; const d = Math.min(day, plan.length - 1);
  const { text, missing } = useMemo(() => { const when = new Date(start); when.setDate(when.getDate() + d); return cookMessage(home, plan[d], when, lang); }, [home, plan, start, d, lang]);
  const copy = async () => { try { await navigator.clipboard.writeText(text); over(); setDone('Copied. Paste it into your cook’s chat.'); } catch { setDone('Copying is blocked here. Select the message and copy it.'); } };
  return (
    <Sheet title="Send to your cook" close={close} foot={<><a className="main" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" onClick={over}>Open in WhatsApp</a><button type="button" onClick={copy}>Copy</button></>}>
      <Pills label="Language" hide joined value={lang} set={(l) => update({ lang: l })} options={[['en', 'English'], ['hi', 'हिन्दी']]} />
      {plan.length > 1 && <Pills label="Day" hide value={d} set={setDay} options={plan.map((_, i) => [i, dayName(start, i, { weekday: 'short', day: 'numeric' })])} />}
      {missing > 0 && <p className="note">{missing} {missing === 1 ? 'meal is' : 'meals are'} not decided. The message says so.</p>}
      {sent && <div className="note"><p><b>{took ? `Food to message in ${took}.` : 'Message ready.'}</b> Was anything confusing?</p><input aria-label="What was confusing" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Where you got stuck" /><p><a href={`https://wa.me/?text=${encodeURIComponent(feedback)}`} target="_blank" rel="noreferrer">Share feedback on WhatsApp</a></p></div>}
      <div className="chat"><pre lang={lang}>{text}</pre></div>
      <p className="hint" role="status">{done || 'You choose the chat and press send. HustleBite can’t see whether your cook read it.'}</p>
    </Sheet>
  );
}

/** People, goal, days and cooking time. The same panel starts a week or just changes settings. */
export function PlanSheet({ home, setHome, build, clear, close, planning }) {
  const p = home.profile;
  return (
    <Sheet title={planning ? 'Plan my whole week' : 'Your home'} close={close} foot={planning ? <button type="button" className="main" onClick={build}>Plan my week</button> : <button type="button" className="main" onClick={close}>Done</button>}>
      <Pills label="How many people eat?" value={home.people} set={(people) => setHome({ people })} options={[1, 2, 3, 4, 5, 6].map((n) => [n, n])} />
      {planning && <Pills label="How many days?" value={home.days} set={(days) => setHome({ days })} options={[1, 3, 5, 7].map((n) => [n, n])} />}
      <Pills label="Longest cooking time" value={p.maxMinutes} set={(m) => setHome({ profile: { maxMinutes: m, allowSoaking: m > 30 } })} options={[[20, '20 min'], [30, '30 min'], [60, 'Up to 60']]} />
      <p className="hint">{p.maxMinutes > 30 ? 'Includes dishes that need soaking.' : 'No soaking, nothing longer than this.'} Used when the app picks meals.</p>
      <Pills label="Food goal" value={home.goal} set={(goal) => setHome({ goal })} options={Object.entries(GOALS).map(([k, g]) => [k, g.name])} />
      <p className="hint">{GOALS[home.goal].rule}. Estimated per person, not medical advice.</p>
      {planning ? <p className="hint">Uses your ingredients first, but a whole week may need some shopping. Dishes you added stay where you put them.</p>
        : <p className="hint">Your kitchen, plan and lists stay in this browser. Nutrition is an estimate. For an allergy, check every ingredient and packet yourself. <button type="button" className="link" onClick={clear}>Clear my data</button></p>}
    </Sheet>
  );
}

export function Recipe({ id, limits, people, home, saved, toggle, add, open, close }) {
  const r = byId.get(id); const profile = limits ? { ...limits, lighter: home.profile.lighter } : home.profile; const n = people ?? home.people;
  const s = r && check(r, profile, { ignoreTime: true }); const like = useMemo(() => (s?.ok ? similar(id, { ...home, profile }) : []), [id]);
  if (!s?.ok) return null;
  const n1 = nutrition(s);
  return (
    <Sheet title={r.en} close={close} foot={<><button type="button" className="main" onClick={add}>Add to plan</button>{!r.mine && <Heart on={saved} toggle={toggle} name={r.en} />}</>}>
      <div className="dishhead"><DishArt id={id} size={132} /><div><p className="hi" lang="hi">{r.hi}</p><p>{r.minutes} minutes, for {n}</p><p>About {Math.round(n1.kcal)} kcal and {Math.round(n1.protein)} g protein a person</p>{r.ahead && <p><b>{r.ahead.en}</b></p>}</div></div>
      {s.leftOut.length > 0 && <p className="note">Skip {s.leftOut.map((i) => ingredients[i].en.toLowerCase()).join(' and ')} wherever a step mentions it. The dish works without it.</p>}
      {s.labelCheck.length > 0 && <p className="note">Check the packet of {s.labelCheck.map((i) => spices[i].en.toLowerCase()).join(', ')} for onion or garlic powder.</p>}
      <h2>Ingredients</h2><ul className="lines">{s.items.map((i) => <li key={i.id}><span>{ingredients[i.id].en}</span><b>{amount(i.id, i.g * n)}</b></li>)}{r.spices.map((x) => <li key={x.id}><span>{spices[x.id].en}</span><b>{spoons(x.tsp * n)}</b></li>)}</ul>
      {s.sides.length > 0 && <p>With {s.sides.map((x) => sideText(x, n, 'en', s.saladJain)).join(', ')}</p>}
      <h2>Steps</h2><ol>{r.steps.map((t) => <li key={t}>{t}</li>)}</ol>
      <h2>Video</h2><p className="links">{r.videos.map((v) => <a key={v.id} href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer">{v.channel}</a>)}{!r.videos.length && <a href={outside(`veg ${r.en} recipe`)} target="_blank" rel="noreferrer">Search YouTube for {r.en.toLowerCase()}</a>}</p>
      <p className="hint">{r.library ? `From the HustleBite library, written in our own words. It hasn’t been kitchen-tested yet, so taste and adjust. Record ${r.id}.` : r.mine ? 'You made this one from fixed cooking rules. It hasn’t been kitchen-tested.' : `The chef may use other ingredients. Follow the list above. Record ${r.id}, links checked 23 Dec 2026.`} The picture is a drawing, not a photo.</p>
      {like.length > 0 && <><h2>You might also like</h2><ul className="dishes">{like.map((x) => <DishRow key={x} id={x} home={home} limits={limits} people={people} open={open} />)}</ul></>}
    </Sheet>
  );
}

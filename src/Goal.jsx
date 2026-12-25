import { useMemo, useRef, useState } from 'react';
import { byId } from './engine/catalog.js';
import { ACTIVITY, PACE, bodyPlan, checkpoints, dayMenu, healthy, problems, stop } from './engine/body.js';
import { DishArt } from './art.jsx';
import { Icon, Pills } from './ui.jsx';

const n0 = (x) => Math.round(x).toLocaleString('en-IN');
const kg1 = (x) => `${Math.round(x * 10) / 10} kg`;
const later = (weeks, opts = { month: 'short', year: 'numeric' }) => { const d = new Date(); d.setDate(d.getDate() + weeks * 7); return d.toLocaleDateString('en-IN', opts); };
const span = (a, b) => { // "about 9 to 11 months"
  if (!b) return a < 9 ? `${a} weeks or longer` : `${Math.round(a / 4.35)} months or longer`;
  if (b < 13) return a === b ? `${a} weeks` : `${a} to ${b} weeks`;
  const [x, y] = [a, b].map((w) => Math.max(1, Math.round(w / 4.35))); return x === y ? `${x} months` : `${x} to ${y} months`;
};
const PORTION = { 1: '1 serving', 1.25: '1¼ servings', 1.5: '1½ servings', 1.75: '1¾ servings', 2: '2 servings' };
const VERB = { lose: 'lose weight', maintain: 'stay at your weight', gain: 'gain weight' };
const FOOD = {
  lose: [['Fill half your plate', 'Sabzi, salad and leafy greens. They fill you up for few calories.'], ['Have at every meal', 'Dal, chana, rajma, curd, paneer, tofu or soya. Protein keeps you full and protects muscle.'], ['Measure these', 'Roti, rice, oil, ghee, nuts. Good food, but easy to over-serve.'], ['Keep for sometimes', 'Fried snacks, sweets, sugary chai, juice and cold drinks.']],
  maintain: [['Fill half your plate', 'Sabzi, salad, leafy greens and fruit.'], ['Have at every meal', 'Dal, chana, rajma, curd, paneer, tofu or soya.'], ['Choose more often', 'Atta, jowar, bajra, ragi, oats and dalia over maida.'], ['Keep for sometimes', 'Fried snacks, sweets and sugary drinks.']],
  gain: [['Add to every meal', 'An extra roti or katori of rice, plus dal, paneer, soya or curd.'], ['Snack between meals', 'Milk, banana, roasted chana, peanuts and almonds.'], ['Cook with a little more', 'A spoon of ghee, peanut or til on top adds calories without bulk.'], ['Don’t rely on', 'Sweets, fried snacks and cold drinks. They add weight but little protein.']],
};
const BLANK = { age: '', sex: null, unit: 'cm', cm: '', ft: '', inch: '', kg: '', activity: null, goal: null, target: '', pace: 'gentle', condition: false };
const num = (s) => (String(s).trim() === '' ? NaN : Number(s));
export const readBody = (saved) => read({ ...BLANK, ...saved });
const read = (f) => ({ age: num(f.age), sex: f.sex, cm: f.unit === 'cm' ? num(f.cm) : Math.round((num(f.ft) * 12 + (f.inch === '' ? 0 : num(f.inch))) * 2.54 * 10) / 10, kg: num(f.kg), activity: f.activity, goal: f.goal, target: num(f.target), pace: f.pace, condition: f.condition });

export default function Goal({ saved, save, home, add, setDish, planWeek }) {
  const [f, setF] = useState(() => ({ ...BLANK, ...saved })); const [shown, setShown] = useState(() => (saved ? read({ ...BLANK, ...saved }) : null)); const [wrong, setWrong] = useState(null);
  const out = useRef(null); const set = (k) => (v) => { setF((x) => ({ ...x, [k]: v })); setWrong(null); }; const type = (k) => (e) => set(k)(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''));
  const now = read(f); const range = now.cm >= 120 && now.cm <= 220 ? healthy(now.cm) : null;
  const plan = shown && bodyPlan(shown); const stale = shown && JSON.stringify(read(f)) !== JSON.stringify(shown);
  const submit = (e) => {
    e.preventDefault(); const p = read(f); const why = stop(p); const bad = why ? null : problems(p); setWrong(bad);
    if (bad) { setShown(null); requestAnimationFrame(() => document.querySelector('.goal .bad')?.scrollIntoView({ block: 'center' })); return; }
    setShown(p); save(why ? null : f); // nothing about age under 18 or a health condition is ever stored
    requestAnimationFrame(() => out.current?.focus());
  };
  const forget = () => { setF(BLANK); setShown(null); save(null); };
  const Bad = ({ k }) => (wrong?.[k] ? <p className="bad" id={`bad-${k}`} role="alert">{wrong[k]}</p> : null);
  const field = (k) => ({ inputMode: 'decimal', autoComplete: 'off', maxLength: 6, value: f[k], onChange: type(k) });
  return (
    <section className="page goal">
      <div className="ask"><h1>What to eat, how much, and how long it takes</h1>
        <p className="lead">Tell us about you and see your daily calories, a day of food that adds up to them, and a realistic date.</p>
        <form className="details" onSubmit={submit} noValidate>
          <div className="row"><label className="field">Age<span className="unit"><input {...field('age')} aria-describedby="bad-age" /><i>years</i></span></label>
            <label className="field">Weight now<span className="unit"><input {...field('kg')} aria-describedby="bad-kg" /><i>kg</i></span></label></div><Bad k="age" /><Bad k="kg" />
          <Pills label="Gender" joined value={f.sex} set={set('sex')} options={[['female', 'Female'], ['male', 'Male']]} /><Bad k="sex" />
          <Pills label="Height" joined value={f.unit} set={set('unit')} options={[['cm', 'cm'], ['ft', 'feet and inches']]} />
          {f.unit === 'cm' ? <span className="unit"><input {...field('cm')} aria-label="Height in cm" /><i>cm</i></span> : <div className="row"><span className="unit"><input {...field('ft')} aria-label="Feet" /><i>ft</i></span><span className="unit"><input {...field('inch')} aria-label="Inches" /><i>in</i></span></div>}<Bad k="cm" />
          <fieldset className="levels"><legend>Activity level</legend>{Object.entries(ACTIVITY).map(([k, a]) => <button type="button" key={k} aria-pressed={f.activity === k} onClick={() => set('activity')(k)}><b>{a.name}</b><span>{a.hint}</span></button>)}</fieldset><Bad k="activity" />
          <Pills label="Goal" value={f.goal} set={set('goal')} options={[['lose', 'Weight loss'], ['maintain', 'Maintain weight'], ['gain', 'Gain weight']]} /><Bad k="goal" />
          {f.goal && f.goal !== 'maintain' && <><label className="field">Target weight<span className="unit"><input {...field('target')} /><i>kg</i></span></label>
            {range && <p className="hint">A healthy weight for your height is {range[0]} to {range[1]} kg.</p>}<Bad k="target" />
            <Pills label="Pace" joined value={f.pace} set={set('pace')} options={Object.entries(PACE).map(([k, x]) => [k, x.name])} />
            <p className="hint">{f.goal === 'lose' ? `${f.pace === 'gentle' ? 'About 10% less than you burn. Easiest to keep up.' : 'About 20% less than you burn, never more than 500 kcal.'} There is no faster choice, because crash diets cost muscle and rarely last.` : `About ${PACE[f.pace].gain} kcal a day more than you burn.`}</p></>}
          <label className="check"><input type="checkbox" checked={f.condition} onChange={(e) => set('condition')(e.target.checked)} /><span>I’m pregnant or breastfeeding, have diabetes, or kidney, heart or thyroid disease, or have had an eating disorder</span></label>
          <button className="main">{shown && !plan?.stop ? 'Update my plan' : 'Show my plan'}</button>
          <p className="hint">Your details stay in this browser. We never send them anywhere. {saved && <button type="button" className="link" onClick={forget}>Delete my details</button>}</p>
        </form></div>
      <div className="answer" ref={out} tabIndex={-1} aria-live="polite">
        {!plan ? <div className="soon"><h2>You’ll see</h2><ul className="lines">{['Calories your body burns at rest (BMR)', 'Calories to stay at your weight (TDEE)', 'Calories, protein, carbs and fat for your goal', 'When you could reach your target', 'A full day of food with your portions'].map((t) => <li key={t}><span>{t}</span></li>)}</ul></div>
          : plan.stop ? <Stopped why={plan.stop} /> : <Result {...{ plan, home, add, setDish, planWeek, stale }} />}
      </div>
    </section>
  );
}

const Stopped = ({ why }) => why === 'age' ? <div className="note"><h2>This page is for adults</h2><p>Under 18, your body is still growing, so a calorie target isn’t right. Regular meals and being active are. If your weight worries you, talk to a parent and a doctor. You’re welcome to use Cook and My week.</p></div>
  : why === 'condition' ? <div className="note"><h2>You deserve a plan made for you</h2><p>A calculator can’t account for what you ticked, and a wrong number could do harm, so we don’t show one. A doctor or registered dietitian can set the right amount with you. You can still use Cook and My week for everyday meals.</p><p>We haven’t saved your details.</p></div> : null;

function Result({ plan: r, home, add, setDish, planWeek, stale }) {
  const { p } = r; const [seed, setSeed] = useState(1); const menu = useMemo(() => dayMenu(r, home, seed), [JSON.stringify(p), home.profile, seed]);
  const lose = p.goal === 'lose'; const best = r.best?.weeks; const slow = r.slow?.weeks; const m = r.macros; const kcal = m.protein * 4 + m.carbs * 4 + m.fat * 9;
  const band = { under: 'below the healthy range', healthy: 'in the healthy range', over: 'a little above the healthy range', high: 'above the healthy range' }[r.band];
  return (
    <>
      {stale && <p className="note">You changed something. Tap Update my plan to see new numbers.</p>}
      <div className="headline"><p>To {VERB[p.goal]}, eat about</p><strong>{n0(r.eat)} kcal a day</strong>
        {r.tight ? <p>That is what you burn now. See why below.</p> : best ? <p>You could reach <b>{p.target} kg</b> in about <b>{span(best, slow)}</b>{slow ? `, around ${later(best) === later(slow) ? later(best) : `${later(best)} to ${later(slow)}`}` : ''}.</p> : p.goal !== 'maintain' ? <p>At this amount your weight would level off near <b>{kg1(r.best.stuck)}</b>, before {p.target} kg.</p> : <p>That should keep you close to {kg1(p.kg)}.</p>}</div>
      {r.tight && <p className="note">You already burn so little that eating less wouldn’t be safe. Being more active is the better way for you: a daily walk and some strength exercise. A dietitian can help you further.</p>}
      {!r.tight && p.goal !== 'maintain' && !best && <p className="note">We won’t suggest less than this, because it is hard to get enough nutrition below it. Moving more is what closes the rest. Try a higher target first.</p>}
      {r.onlyGentle && <p className="note">Your weight is already healthy for your height, so you don’t need to lose any for your health. We’ve kept this to the gentle pace.</p>}

      <h2>How we got there</h2>
      <ul className="lines sums"><li><span>Your body at rest burns<small>BMR</small></span><b>{n0(r.bmr)} kcal</b></li>
        <li><span>With your daily activity<small>Maintenance calories, or TDEE</small></span><b>{n0(r.need)} kcal</b></li>
        {p.goal !== 'maintain' && <li><span>{lose ? 'Eat this much less' : 'Eat this much more'}<small>{lose ? `${Math.round((r.gap / r.need) * 100)}% ${r.floored ? 'less, held at the lowest safe amount' : 'less than you burn'}` : 'A small daily extra'}</small></span><b>{lose ? '−' : '+'} {n0(r.gap)} kcal</b></li>}
        <li className="sum"><span>Your day</span><b>{n0(r.eat)} kcal</b></li></ul>
      <p>Your BMI is {r.bmi.toFixed(1)}, {band} for Indian adults ({r.healthy[0]} to {r.healthy[1]} kg at your height).</p>
      {r.walk > 0 && <p><b>Rather not cut that much food?</b> Eat {n0(r.gap - r.walk)} kcal less and add a brisk 30-minute walk a day. It comes to the same.</p>}

      <h2>Protein, carbs and fat each day</h2>
      <ul className="macros">{[['Protein', m.protein, 4, 'dal, paneer, curd, soya'], ['Carbs', m.carbs, 4, 'roti, rice, oats, fruit'], ['Fat', m.fat, 9, 'oil, ghee, nuts']].map(([t, g, k, eg]) => <li key={t}><b>{g} g</b><span>{t}<small>{eg}</small></span><span className="bar"><span style={{ width: `${((g * k) / kcal) * 100}%` }} /></span><small>{Math.round(((g * k) / kcal) * 100)}%</small></li>)}</ul>
      <p className="hint">Aim for about {m.fibre} g of fibre too, from vegetables, dals and whole grains.</p>

      {best && !r.tight && <><h2>Your weight, step by step</h2>
        <ol className="road">{checkpoints(r.best.path).map((x, i, all) => <li key={x.week}><b>{i === all.length - 1 ? `${p.target} kg` : kg1(x.kg)}</b><span>{x.week ? later(x.week, { month: 'short', year: '2-digit' }) : 'Now'}</span></li>)}</ol>
        <p>About {r.rate.toFixed(1)} kg a week at first, slower later, because a {lose ? 'lighter body burns less' : 'heavier body burns more'}. {slow ? 'The later date allows for one off-plan day in four.' : ''}</p>
        {r.first?.week && <p className="note"><b>Aim for {r.first.kg} kg first</b>, around {later(r.first.week)}. That is 5% of your weight, and it already helps your health.</p>}
        <p className="hint">Come back every 4 weeks, enter your new weight and update. If the scale moves much faster or slower than this, trust the scale and adjust.</p></>}

      <h2>What to eat in a day</h2>
      {menu ? <><ul className="dishes">{menu.meals.map((x) => { const d = byId.get(x.id); return <li className="dish" key={x.slot}><button type="button" className="open" onClick={() => setDish({ id: x.id })}><DishArt id={x.id} /><span className="text"><small>{x.slot[0].toUpperCase() + x.slot.slice(1)}</small><b>{d.en}</b><span className="have">{PORTION[x.portion]}, about {n0(x.n.kcal * x.portion)} kcal</span></span></button><button type="button" className="add" aria-label={`Add ${d.en}`} onClick={() => add(x.id)}>Add</button></li>; })}</ul>
        <ul className="lines">{menu.snacks.map((s) => <li key={s.id}><span>1 {s.text} <small>({s.g} {s.id === 'milk' ? 'ml' : 'g'})</small></span><b>{n0(s.n.kcal)} kcal</b></li>)}<li className="sum"><span>Total, with {n0(menu.total.protein)} g protein</span><b>{n0(menu.total.kcal)} kcal</b></li></ul>
        <button type="button" className="second" onClick={() => setSeed(seed + 1)}>Show another day</button></> : <p className="note">Our dishes don’t add up neatly to your number. Use the guide below and ask a dietitian for a full plan.</p>}
      <button type="button" className="main" onClick={() => planWeek(r)}>Plan my week for this goal</button>
      <p className="hint">The week plan cooks one serving of each dish for everyone at home. Use the portions above for yourself.</p>

      <h2>Your everyday guide</h2>
      <ul className="lines guide">{FOOD[p.goal].map(([t, d]) => <li key={t}><span><b>{t}</b>{d}</span></li>)}</ul>

      {(r.older || r.band === 'under' || r.bmi >= 35) && <p className="note">{r.older ? 'After 65, losing weight can also cost muscle and strength. Please check with your doctor before you start.' : r.band === 'under' ? 'You are below the healthy range for your height. Please see a doctor, especially if you lost weight without trying.' : 'A doctor can offer more help than an app at your weight, and can check your blood pressure and sugar too.'}</p>}
      <details><summary>How sure are these numbers?</summary><p>They are estimates. The resting formula (Mifflin-St Jeor, 1990) misses by more than 10% for about one person in three, and most people overrate their activity. Recipe calories are estimates too.</p><p>Weight ranges follow the Indian consensus: healthy up to a BMI of 22.9. Protein is {({ lose: 1.2, maintain: 0.9, gain: 1.4 })[p.goal]} g for each kg of healthy weight. This page is not medical advice.</p></details>
    </>
  );
}

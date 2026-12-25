import { useEffect, useRef } from 'react';
import { byId, ingredients } from './engine/catalog.js';
import { check, nutrition } from './engine/rules.js';
import { DishArt } from './art.jsx';

export const outside = (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
export const plain = (id) => ingredients[id].en.replace(/\s*\(.*\)/, '').replace(/ \/ .*/, '');
export const words = (ids) => { const w = ids.map((id) => plain(id).toLowerCase()); return w.length < 2 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w.at(-1)}`; };
export const cap = (s) => s[0].toUpperCase() + s.slice(1);
export const dayName = (start, i, opts = { weekday: 'long', day: 'numeric', month: 'short' }) => { const d = new Date(start); d.setDate(d.getDate() + i); return d.toLocaleDateString('en-IN', opts); };

const PATHS = {
  cook: 'M4 11h16l-1.2 7.2A2 2 0 0 1 16.8 20H7.2a2 2 0 0 1-2-1.8L4 11ZM2 11h20M9 7c0-2 2-2 2-4M14 7c0-2 2-2 2-4', week: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h3M13 14h3M8 17h3', shop: 'M5 8h14l-1 12H6L5 8ZM9 8V6a3 3 0 0 1 6 0v2', find: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM16 16l5 5',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  goal: 'M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4M12 12l8-8M16 4v4h4',
  heart: 'M12 20C5 15 3 12 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5C21 12 19 15 12 20Z', people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 11a3 3 0 1 0-1-5.8M17.5 14.3c2.5.6 4 2.5 4 5.7', back: 'M14 5l-7 7 7 7', close: 'M6 6l12 12M18 6 6 18', plus: 'M12 5v14M5 12h14', check: 'M5 13l4.5 4.5L19 7', swap: 'M4 8h14l-4-4M20 16H6l4 4', lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3', play: 'M8 5l11 7-11 7V5Z', next: 'M9 5l7 7-7 7', pot: 'M5 9h14v8a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V9ZM3 9h18M10 5h4v4', send: 'M4 12 20 4l-5 16-3.5-6.5L4 12Z',
};
export const Icon = ({ name, size = 22, fill = false }) => <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name]} /></svg>;

/** A panel over the page. The browser's own dialog keeps focus inside it and closes it with Escape. */
export function Sheet({ title, close, children, foot }) {
  const box = useRef(null);
  useEffect(() => { const d = box.current; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={box} className="sheet" aria-label={title} onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="inner"><div className="sheethead"><h1>{title}</h1><button className="icon" aria-label="Close" onClick={close}><Icon name="close" /></button></div>{children}</div>
      {foot && <div className="foot">{foot}</div>}
    </dialog>
  );
}

export const Pills = ({ label, value, options: list, set, hide, joined }) => (
  <fieldset className={joined ? 'joined' : undefined}><legend className={hide ? 'sr' : undefined}>{label}</legend><div className="pills">{list.map(([v, text]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => set(v)}>{text}</button>)}</div></fieldset>
);

export const Heart = ({ on, toggle, name }) => <button type="button" className="icon heart" aria-pressed={on} aria-label={`${on ? 'Remove' : 'Save'} ${name} ${on ? 'from' : 'to'} favourites`} onClick={toggle}><Icon name="heart" fill={on} /></button>;

/** One dish in any list: tap it for the recipe, tap Add for the plan. */
export function DishRow({ id, home, limits, people, open, add, addLabel = 'Add', children }) {
  const r = byId.get(id); if (!r) return null;
  const s = check(r, limits ?? home.profile, { ignoreTime: true }); const n = s.ok ? nutrition(s) : null; const planned = home.planned?.includes(id);
  return (
    <li className="dish">
      <button type="button" className="open" onClick={() => open({ id, limits, people })}><DishArt id={id} />
        <span className="text"><b>{r.en}</b><span className="meta facts"><span>{r.minutes} min{n && `, about ${Math.round(n.kcal)} kcal`}</span>{r.videos.length > 0 && <span className="tag"><Icon name="play" size={12} fill />Video</span>}{planned && <span className="tag plan">In your plan</span>}</span>
          {r.ahead && <span className="meta">{r.ahead.en}</span>}{children}</span></button>
      {add && <button type="button" className="add" aria-label={`${addLabel} ${r.en}`} onClick={add}>{addLabel}</button>}
    </li>
  );
}

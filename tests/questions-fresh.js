// 20 more questions, written after the first run's bugs were fixed and scored once, to check the fixes generalise.
const has = (...ids) => (r) => ids.every((id) => r.items.some((i) => i.id === id));
const any = (...ids) => (r) => ids.some((id) => r.items.some((i) => i.id === id));
const kind = (...k) => (r) => k.includes(r.kind); const from = (...c) => (r) => c.includes(r.cuisine);
const slot = (s) => (r) => r.slots.includes(s); const within = (m) => (r) => r.minutes <= m; const both = (...f) => (r) => f.every((x) => x(r));
export const fresh = [
  ['named', 'baingan bharta', both(has('brinjal'), kind('sabzi'))], ['named', 'tomato rasam', both(has('tomato'), kind('rasam'))], ['named', 'makhana kheer', has('makhana', 'milk')], ['named', 'spinach idli', both(has('spinach'), kind('idli'))], ['named', 'chole chaat', both(has('chole'), kind('salad'))],
  ['ingredients', 'leftover cauliflower and potatoes', has('cauliflower', 'potato')], ['ingredients', 'ragi and carrot', has('ragi', 'carrot')], ['ingredients', 'raw mango', has('rawmango')], ['ingredients', 'tofu and capsicum in 25 minutes', both(has('tofu', 'capsicum'), within(25))], ['ingredients', 'लौकी और मूंग दाल', has('lauki', 'moongdal')],
  ['limits', 'dinner in 15 minutes', both(slot('dinner'), within(15))], ['limits', 'jain gujarati snack', from('Gujarati')], ['limits', 'breakfast without rava or bread', both(slot('breakfast'), (r) => !any('rava', 'bread')(r))], ['limits', 'soup without onion under 25 minutes', both(kind('soup'), within(25))], ['limits', 'quick dal', both(kind('dal', 'sambar', 'rasam', 'khichdi'), within(30))],
  ['vague', 'something cooling in summer', kind('raita', 'salad', 'rice')], ['vague', 'party starter', kind('bites', 'tikki', 'pakora')], ['vague', 'rajasthani dinner', both(from('Rajasthani'), slot('dinner'))], ['vague', 'travel food that stays good', kind('roti', 'paratha', 'sabzi')], ['vague', 'soft food for grandmother', kind('khichdi', 'idli', 'porridge', 'soup', 'dal', 'dhokla', 'muthia')],
];

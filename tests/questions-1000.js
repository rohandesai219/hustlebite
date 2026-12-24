// 40 new questions for the larger catalog, written before the library and before any search ran on it.
// Each has a plain rule for what counts as a relevant dish. The rules were drafted with AI help.
const has = (...ids) => (r) => ids.every((id) => r.items.some((i) => i.id === id));
const any = (...ids) => (r) => ids.some((id) => r.items.some((i) => i.id === id));
const kind = (...k) => (r) => k.includes(r.kind);
const from = (...c) => (r) => c.includes(r.cuisine);
const slot = (s) => (r) => r.slots.includes(s);
const within = (m) => (r) => r.minutes <= m;
const both = (...f) => (r) => f.every((x) => x(r));
const PULSE = any('moongdal', 'moong', 'toor', 'chanadal', 'rajma', 'chole', 'kalachana', 'lobia', 'urad', 'masoor', 'besan', 'soya', 'tofu', 'paneer', 'sprouts');
export const questions = [
  ['named', 'aloo gobi', has('potato', 'cauliflower')],
  ['named', 'methi paratha', both(has('methi', 'atta'), kind('paratha', 'roti'))],
  ['named', 'lemon rice', has('lemon', 'rice')],
  ['named', 'beetroot poriyal', both(has('beetroot'), from('South Indian'))],
  ['named', 'karela sabzi', has('karela')],
  ['named', 'lauki kofta', both(has('lauki'), kind('kofta'))],
  ['named', 'corn soup', both(has('corn'), kind('soup'))],
  ['named', 'cucumber raita', both(has('cucumber', 'curd'), kind('raita'))],
  ['named', 'masoor dal', has('masoor')],
  ['named', 'bajra roti', has('bajra')],
  ['ingredients', 'I have cabbage and peas', has('cabbage', 'peas')],
  ['ingredients', 'something with mushroom and paneer', has('mushroom', 'paneer')],
  ['ingredients', 'tofu dinner', both(has('tofu'), slot('dinner'))],
  ['ingredients', 'use up spinach and moong dal', has('spinach', 'moongdal')],
  ['ingredients', 'kaddu aur chana dal', has('pumpkin', 'chanadal')],
  ['ingredients', 'broccoli for breakfast', both(has('broccoli'), slot('breakfast'))],
  ['ingredients', 'quinoa lunch', both(has('quinoa'), slot('lunch'))],
  ['ingredients', 'भिंडी की सब्ज़ी', has('bhindi')],
  ['limits', 'paneer dinner in 20 minutes', both(has('paneer'), slot('dinner'), within(20))],
  ['limits', 'jain breakfast without besan', both(slot('breakfast'), (r) => !any('besan')(r))],
  ['limits', 'sabzi without onion and tomato in 25 minutes', both(within(25), (r) => !r.items.some((i) => ['onion', 'tomato'].includes(i.id) && !i.optional))],
  ['limits', 'dal under 30 minutes no soaking', both(PULSE, within(30), (r) => !r.ahead)],
  ['limits', 'rice dish without garlic in 30 minutes', both(any('rice'), within(30))],
  ['limits', 'quick soya dish', both(has('soya'), within(30))],
  ['vague', 'south indian breakfast', both(from('South Indian'), slot('breakfast'))],
  ['vague', 'gujarati dinner ideas', both(from('Gujarati'), slot('dinner'))],
  ['vague', 'maharashtrian food', from('Maharashtrian')],
  ['vague', 'bengali style vegetables', from('Bengali')],
  ['vague', 'one pot comfort food', kind('khichdi', 'pulao')],
  ['vague', 'light dinner for a hot day', kind('raita', 'salad', 'soup', 'rice', 'khichdi')],
  ['vague', 'tiffin for school kids', kind('sandwich', 'paratha', 'wrap', 'tikki', 'idli', 'chilla', 'roti')],
  ['vague', 'steamed and oil free', kind('idli', 'dhokla', 'muthia')],
  ['vague', 'crispy evening snack', kind('tikki', 'pakora', 'bites')],
  ['vague', 'warm bowl for a rainy day', kind('soup', 'khichdi', 'dal', 'rasam')],
  ['vague', 'high protein vegetarian dinner', both(PULSE, slot('dinner'))],
  ['vague', 'something creamy and rich for guests', kind('kofta', 'gravy')],
  ['vague', 'millet based meals', any('millet', 'bajra', 'jowar', 'ragi')],
  ['vague', 'sweet breakfast', kind('porridge')],
  ['vague', 'tangy lentil soup from the south', both(kind('sambar', 'rasam', 'dal'), from('South Indian'))],
  ['vague', 'what to eat during fasting without grains', both(any('sabudana', 'kuttu', 'makhana', 'potato', 'sweetpotato', 'arbi', 'suran', 'rawbanana'), (r) => !any('rice', 'atta', 'rava', 'maida', 'besan')(r) && !r.sides.some((s) => s.id === 'roti' || s.id === 'rice'))],
];

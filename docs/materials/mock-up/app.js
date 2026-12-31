// A mock-up of Madav HR. Everything is kept in this page: nobody in it is real, and nothing is sent anywhere.
{
const M = window.Madav, { React, Page, Section, Card, Tile, TileHead, TileName, TileSub, TileChips, TileFoot, Deck, Rows, Item, Chip, Button, Ic, Face, Num, Seg, Select, Input, Textarea, Field, Pop, Drawer, PageTabs, Table, Th, Tr, Td, Sidebar, TopBar, List, Li, Lh, Steps, Toast, ToastHost, Honest, Quiet, Strip, IconButton } = M;
const h = React.createElement, { useState, useEffect } = React;
let G = {};
const named = (id) => id.replace(/(^|-)([a-z])/g, (_, a, b) => b.toUpperCase());
const ic = (id) => (G[named(id)] ? h(Ic, { of: G[named(id)] }) : null);

const STAGES = ['Applied', 'Resume review', 'Interview', 'Offer', 'Hired'];
const JOBS = [
  { id: 'fe', title: 'Frontend Engineer', dept: 'Product', loc: 'Main office', type: 'Full-time', manager: 'Priya Nair', text: 'Build the screens our customers use every day.' },
  { id: 'pay', title: 'Payroll Specialist', dept: 'Finance', loc: 'Remote', type: 'Part-time', manager: 'Tom Becker', text: 'Keep pay correct and on time, every month.' },
];
const FIELDS = [
  ['Personal', 'born', 'Date of birth', 'Required'], ['Personal', 'gender', 'Gender', 'Optional'], ['Personal', 'marital', 'Marital status', 'Hidden'],
  ['Contact', 'phone', 'Phone number', 'Required'], ['Contact', 'address', 'Street address', 'Required'], ['Contact', 'emergency', 'Emergency contact', 'Optional'],
  ['National ID', 'idno', 'ID number', 'Required'], ['National ID', 'idexp', 'Expiry date', 'Optional'],
  ['Pay', 'paygroup', 'Pay group', 'Optional'],
].map(([group, id, name, rule]) => ({ group, id, name, rule }));
const DOCS = [
  { id: 'letter', name: 'Signed offer letter', must: true }, { id: 'gov', name: 'Government ID or passport', must: true }, { id: 'tax', name: 'Tax and payroll form', must: false },
];
const TASKS = [
  { id: 'laptop', name: 'Laptop and email address', who: 'Sam, IT', when: 'Three days before' }, { id: 'code', name: 'Access to the code', who: 'Sam, IT', when: 'Three days before', extra: 'Product team' },
  { id: 'hello', name: 'Welcome message and first-day plan', who: 'Priya, HR', when: 'One week before' }, { id: 'rules', name: 'Read and confirm the staff handbook', who: 'The new person', when: 'First week' },
  { id: 'week', name: 'Talk after the first week', who: 'The manager', when: 'Day 5' }, { id: 'trial', name: 'End of the trial period', who: 'The manager', when: 'Month 3' },
];
const START = () => ({
  role: 'hr', fields: Object.fromEntries(FIELDS.map((f) => [f.id, f.rule])), brand: { name: 'Larkfield', words: 'Welcome to Larkfield. Good to have you here.', picture: 'Hills' },
  systems: [['Email', 'mail'], ['Calendar', 'calendar-days'], ['Payroll', 'wallet'], ['Files', 'folder'], ['Training', 'graduation-cap'], ['IT help desk', 'life-buoy']],
  news: [{ id: 1, title: 'New fire exit in the main office', text: 'From Monday, use the stairs next to the kitchen. The old door is closed.', to: 'Main office', by: 'Priya Nair', day: '29 Dec 2026', must: true, read: ['EMP-1001'] }, { id: 2, title: 'Two new jobs are open', text: 'Do you know a good Frontend Engineer or Payroll Specialist? Tell us.', to: 'Everybody', by: 'Priya Nair', day: '28 Dec 2026', must: false, read: [] }],
  next: 1004, nextCan: 2004, seen: [], changes: [], reqs: [{ id: 1, who: 'EMP-1003', kind: 'letter', text: 'For my bank, for a loan.', state: 'Open' }],
  people: [
    { id: 'EMP-1001', first: 'Priya', last: 'Nair', title: 'HR Manager', dept: 'People', loc: 'Main office', manager: 'None', type: 'Full-time', status: 'Active', hired: '3 Mar 2021', email: 'priya.nair@example.com', own: 'priya@mail.example', phone: '555 0101', born: '14 Jun 1988', idtype: 'Passport', idno: 'X4418207', idexp: '30 Jan 2027', pay: '72,000 a year', freq: 'Monthly',
      history: [['1 Apr 2025', 'Pay change', 'Yearly review', '66,000 to 72,000'], ['1 Jan 2023', 'Promotion', 'New role', 'HR Generalist to HR Manager'], ['3 Mar 2021', 'Hired', 'New hire', 'HR Generalist, Main office']] },
    { id: 'EMP-1002', first: 'Maria', last: 'Lopez', title: 'Accounts Assistant', dept: 'Finance', loc: 'Remote', manager: 'Tom Becker', type: 'Full-time', status: 'Left', hired: '10 May 2021', email: 'maria.lopez@example.com', own: 'maria@mail.example', phone: '555 0144', born: '2 Feb 1992', idtype: 'Passport', idno: 'M7720915', idexp: '11 Sep 2029', pay: '41,000 a year', freq: 'Monthly',
      history: [['29 Sep 2023', 'Left', 'Moved to another city', 'Can be hired again: yes'], ['10 May 2021', 'Hired', 'New hire', 'Accounts Assistant, Remote']] },
    { id: 'EMP-1003', first: 'Tom', last: 'Becker', title: 'Finance Lead', dept: 'Finance', loc: 'Main office', manager: 'Priya Nair', type: 'Full-time', status: 'Active', hired: '15 Aug 2022', email: 'tom.becker@example.com', own: 'tom@mail.example', phone: '555 0118', born: '27 Nov 1985', idtype: 'Passport', idno: 'B9031446', idexp: '4 May 2031', pay: '68,000 a year', freq: 'Monthly',
      history: [['1 Jul 2024', 'Transfer', 'Team change', 'Remote to Main office'], ['15 Aug 2022', 'Hired', 'New hire', 'Finance Lead, Remote']] },
  ],
  cands: [
    { id: 'CAN-2001', first: 'Asha', last: 'Rao', job: 'fe', stage: 'Interview', ready: true, from: 'LinkedIn', email: 'asha@mail.example', phone: '555 0162', cv: 'Six years building web apps. Led a team of three.', notes: ['Priya: Clear, calm, strong examples. Yes from me.', 'Tom: Yes.'] },
    { id: 'CAN-2002', first: 'Daniel', last: 'Kim', job: 'fe', stage: 'Interview', from: 'An agency', email: 'daniel@mail.example', phone: '555 0177', cv: 'Two years of front-end work at an agency.', notes: [] },
    { id: 'CAN-2003', first: 'Maria', last: 'Lopez', job: 'pay', stage: 'Applied', from: 'Recommended by staff', email: 'maria@mail.example', phone: '555 0144', cv: 'Payroll and accounts, five years.', notes: [] },
  ],
});
const full = (p) => `${p.first} ${p.last}`.trim();
const split = (name) => { const [first, ...rest] = name.trim().split(/\s+/); return { first, last: rest.join(' ') }; };
const jobOf = (c) => JOBS.find((j) => j.id === c.job);
const before = (s, c) => s.people.find((p) => p.own.toLowerCase() === c.email.toLowerCase());
const mustLeft = (o) => DOCS.filter((d) => d.must && o.docs[d.id] !== 'Verified by HR');
const TONE = { Active: 'ok', 'On leave': 'warn', 'Not started yet': 'accent', Uploaded: 'warn', 'Verified by HR': 'ok' };
const facts = (rows) => h('dl', { className: 'hr-facts' }, rows.map(([k, v]) => h('div', { key: k }, h('dt', null, k), h('dd', null, v))));
const face = (p) => h(Face, { initial: p.first[0] });
const text = (value, on, more) => h(Input, { value, onChange: (e) => on(e.target.value), ...more });
const later = (v) => new Date(`${v}T00:00`) > new Date();
const day = (v) => (/^\d{4}-/.test(v) ? new Date(`${v}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : v);

// ---- HR: today
const KINDS = { letter: ['A letter', 'file-text', 'For a bank, a visa or a landlord'], details: ['A change of my details', 'pencil', 'New address or bank account'], question: ['A question to HR', 'message-square', 'Anything else'] };
function Answer({ q, p, close, done }) {
  const [say, setSay] = useState('');
  const letter = `To whom it may concern,\n\n${full(p)} has worked with us since ${p.hired}, now as ${p.title} in ${p.dept}, ${p.type.toLowerCase()}.\n\nPriya Nair, HR Manager`;
  return h(Pop, { open: true, title: `${KINDS[q.kind][0]}: ${full(p)}`, onClose: close, actions: [h(Button, { key: 1, onClick: close }, 'Later'), h(Button, { key: 2, kind: 'primary', disabled: q.kind === 'question' && !say.trim(), onClick: () => done(q, q.kind === 'question' ? say.trim() : q.kind === 'letter' ? 'The letter is in your documents.' : 'Checked. The new account counts from now on.') }, { letter: 'Send the letter', details: 'Accept the change', question: 'Send the answer' }[q.kind])] },
    h('div', { className: 'hr-stack' }, h(Card, { title: `${p.first} wrote` }, q.text),
      q.kind === 'letter' && h(Card, { title: 'The letter, filled in from your model' }, h('div', { className: 'hr-letter' }, letter)),
      q.kind === 'details' && h(Quiet, null, 'A bank account waits for you, so that nobody can send the pay somewhere else. Call the person if you are not sure.'),
      q.kind === 'question' && h(Textarea, { value: say, 'aria-label': 'Your answer', placeholder: 'Your answer', onChange: (e) => setSay(e.target.value) })));
}
function Ask({ s, p, ask }) {
  const [kind, setKind] = useState(null), [f, setF] = useState({ what: 'Address', text: '' });
  const mine = s.reqs.filter((q) => q.who === p.id);
  return h(Page, { title: 'Ask HR.', sub: 'One place for every request. You see here when it is answered.' },
    h(Deck, { row: true }, Object.entries(KINDS).map(([id, [name, icon, sub]]) => h(Tile, { key: id, className: 'dg-tile', onClick: () => { setKind(id); setF({ what: 'Address', text: '' }); } }, h(TileHead, { icon: ic(icon) }, h(TileName, null, name)), h(TileSub, null, sub)))),
    h(Section, { title: 'My requests' }, mine.length ? h(Rows, null, mine.map((q) => h(Item, { key: q.id, icon: ic(KINDS[q.kind][1]), name: KINDS[q.kind][0], sub: q.answer || q.text, tail: h(Chip, { tone: q.state === 'Open' ? 'warn' : 'ok' }, q.state === 'Open' ? 'Waiting for HR' : 'Answered') }))) : h(Card, { empty: true }, 'Nothing asked yet.')),
    kind && h(Pop, { open: true, title: KINDS[kind][0], onClose: () => setKind(null), actions: [h(Button, { key: 1, onClick: () => setKind(null) }, 'Cancel'), h(Button, { key: 2, kind: 'primary', disabled: !f.text.trim(), onClick: () => { ask(p, kind, f); setKind(null); } }, 'Send')] },
      h('div', { className: 'hr-stack' }, kind === 'details' && h(Field, { label: 'What changes' }, h(Seg, { label: 'What changes', value: f.what, onChange: (what) => setF({ ...f, what }), items: ['Address', 'Bank account'].map((id) => ({ id, label: id })) })),
        h(Field, { label: { letter: 'What is it for?', details: `The new ${f.what.toLowerCase()}`, question: 'Your question' }[kind] }, text(f.text, (v) => setF({ ...f, text: v }))),
        kind === 'details' && h(Quiet, null, f.what === 'Address' ? 'This counts at once.' : 'HR checks this first, to protect your pay.'))));
}
function Figures({ s, say }) {
  const here = s.people.filter((p) => p.status === 'Active'), teams = [...new Set(here.map((p) => p.dept))], sum = (list) => list.reduce((n, p) => n + Number(p.pay.replace(/\D/g, '')), 0).toLocaleString('en-US');
  const from = [...new Set(s.cands.map((c) => c.from || 'The jobs page'))], tab = (heads, rows) => h(Table, { fill: true }, h('thead', null, h('tr', null, heads.map((t) => h(Th, { key: t }, t)))), h('tbody', null, rows.map((row, i) => h(Tr, { key: i }, row.map((v, k) => h(Td, { key: k }, v))))));
  const copy = async () => { const words = [['From', 'Person', 'Number', 'What', 'New'], ...s.changes].map((row) => row.join('\t')).join('\n'); try { await navigator.clipboard.writeText(words); say('Copied. Paste it into Excel.'); } catch { say('Your browser did not allow copying.'); } };
  return h(Page, { full: true, title: 'The figures.', sub: 'Only what a small company really looks at. Each reader sees what their role allows.' },
    h(Deck, { row: true }, [['People now', here.length, 'users'], ['Starting soon', s.people.filter((p) => p.status === 'Not started yet').length, 'user-plus'], ['Leaving', s.people.filter((p) => p.leaving).length, 'door-open'], ['Candidates', s.cands.filter((c) => !['Hired', 'Rejected'].includes(c.stage)).length, 'user-search']].map(([n, v, i]) => h(Tile, { key: n, inert: true }, h(TileHead, { icon: ic(i) }, h(TileName, null, n)), h('span', { className: 'hr-big' }, v)))),
    h(Section, { title: 'People and pay by team', sub: 'The sum of a team with fewer than three people is hidden, because it would give away a salary.' }, tab(['Team', 'People', 'Pay in a year'], [...teams.map((t) => { const l = here.filter((p) => p.dept === t); return [t, l.length, l.length < 3 ? 'Hidden, too few people' : l.every((p) => /^0 /.test(p.pay)) ? 'Not given yet' : sum(l)]; }), ['Whole company', here.length, sum(here)]])),
    h(Section, { title: 'Where candidates come from' }, tab(['Way', 'Candidates', 'In interview or further'], from.map((w) => { const l = s.cands.filter((c) => (c.from || 'The jobs page') === w); return [w, l.length, l.filter((c) => ['Interview', 'Offer', 'Hired'].includes(c.stage)).length]; }))),
    h(Section, { title: 'For payroll: what changed since the last file', sub: 'Only the changes, so nobody has to search for them.', tail: h(Button, { kind: 'primary', disabled: !s.changes.length, onClick: copy }, 'Copy for Excel') }, s.changes.length ? tab(['From', 'Person', 'Number', 'What', 'New'], s.changes) : h(Card, { empty: true }, 'Nothing yet. Hire somebody, change a job or accept a new bank account, and it stands here.')));
}
function hrTasks({ s, go, open, reply }) {
  const todo = [];
  for (const q of s.reqs) if (q.state === 'Open') { const p = s.people.find((x) => x.id === q.who); todo.push([KINDS[q.kind][1], `${full(p)} asks: ${KINDS[q.kind][0].replace('my', 'their').toLowerCase()}`, q.text, () => reply(q.id), 'Answer']); }
  for (const c of s.cands) {
    if (c.ready && c.stage === 'Interview') todo.push(['hand-coins', `Make ${full(c)} an offer`, `Both interviewers said yes. ${jobOf(c).title}.`, () => open(c.id), 'Open']);
    else if (c.stage === 'Interview' && !c.notes.length) todo.push(['message-square', `Interview feedback for ${full(c)}`, 'Nobody has written any yet.', () => open(c.id), 'Open']);
    else if (c.stage === 'Applied') todo.push(['file-text', `New application: ${full(c)}`, before(s, c) ? 'Worked here before. The old record was found.' : jobOf(c).title, () => open(c.id), 'Open']);
    else if (c.offer && c.stage === 'Offer') {
      const up = DOCS.filter((d) => c.offer.docs[d.id] === 'Uploaded');
      if (up.length) todo.push(['file-check', `Check ${up.length} document${up.length > 1 ? 's' : ''} from ${full(c)}`, up.map((d) => d.name).join(', '), () => go('joining'), 'Check']);
      else if (c.offer.answer === 'Accepted' && !mustLeft(c.offer).length) todo.push(['user-plus', `${full(c)} is ready to be hired`, `Starts ${day(c.offer.start)}.`, () => go('joining'), 'Open']);
    }
  }
  todo.push(['id-card', "Priya Nair's passport ends on 30 January 2027", 'Ask for the new one in good time.', () => go('people', 'EMP-1001'), 'Open']);
  return todo;
}
const PICTURES = {
  Hills: [['M0 150 Q160 60 340 130 T720 90 T1200 140 V220 H0Z', '--part-3'], ['M0 180 Q220 110 480 170 T1200 150 V220 H0Z', '--accent-down']],
  Harbour: [['M0 160 H1200 V220 H0Z', '--accent-down'], ['M180 160 L250 60 V160Z M262 160 V80 L320 160Z M760 160 L850 40 V160Z M864 160 V70 L930 160Z', '--plate'], ['M0 185 H1200 V220 H0Z', '--part-3']],
  City: [['M40 220 V110 H130 V70 H220 V140 H300 V40 H400 V120 H520 V80 H600 V220Z M640 220 V100 H740 V50 H850 V130 H960 V90 H1060 V150 H1160 V220Z', '--accent-down'], ['M0 200 H1200 V220 H0Z', '--part-4']],
};
const Picture = ({ of }) => h('svg', { className: 'hr-picture', viewBox: '0 0 1200 220', preserveAspectRatio: 'xMidYMax slice', role: 'img', 'aria-label': `The company's picture: ${of}` }, h('circle', { cx: 980, cy: 58, r: 30, style: { fill: 'var(--part-4)' } }), PICTURES[of].map(([d, ink], i) => h('path', { key: i, d, style: { fill: `var(${ink})` } })));
const readers = (s, n) => s.people.filter((p) => p.status === 'Active' && ['Everybody', p.dept, p.loc].includes(n.to));
function Home({ s, go, open, reply, me, news, system, brand, confirm, say }) {
  const hr = me.id === 'EMP-1001', [q, setQ] = useState(''), [who, setWho] = useState(null), [pop, setPop] = useState(''), [f, setF] = useState({});
  const mine = s.news.filter((n) => hr || readers(s, n).some((p) => p.id === me.id));
  const todo = [...mine.filter((n) => n.must && !n.read.includes(me.id) && readers(s, n).some((p) => p.id === me.id)).map((n) => ['megaphone', `Please read: ${n.title}`, n.text, () => confirm(n.id, me.id), 'I have read it']),
    ...(hr ? hrTasks({ s, go, open, reply }) : s.reqs.filter((x) => x.who === me.id && x.state === 'Open').map((x) => [KINDS[x.kind][1], `Waiting for HR: ${KINDS[x.kind][0].toLowerCase()}`, x.text, () => go('ask'), 'Look']))];
  const found = q.trim() ? s.people.filter((p) => p.status !== 'Left' && `${full(p)} ${p.title} ${p.dept} ${p.loc}${hr ? p.id : ''}`.toLowerCase().includes(q.trim().toLowerCase())) : [];
  const see = (p) => (hr ? go('people', p.id) : p.id === me.id ? go('me') : setWho(p));
  const start = (name, value) => { setPop(name); setF(value); }, foot = (word, ok, on) => [h(Button, { key: 1, onClick: () => setPop('') }, 'Cancel'), h(Button, { key: 2, kind: 'primary', disabled: !ok, onClick: () => { on(); setPop(''); } }, word)];
  const teams = ['Everybody', ...new Set(s.people.filter((p) => p.status === 'Active').flatMap((p) => [p.loc, p.dept]))];
  return h(React.Fragment, null, h(Picture, { of: s.brand.picture }),
    h(Page, { full: true, title: `Good morning, ${me.first}.`, sub: s.brand.words, tail: h('span', { className: 'hr-row' }, hr && h(Button, { onClick: () => start('look', s.brand) }, 'Change the look'), h(Button, { onClick: () => see(me) }, 'My record')) },
      h('div', { className: 'hr-find' }, h(M.Search, { value: q, placeholder: 'Find a colleague by name, job, team or place', 'aria-label': 'Find a colleague', onChange: (e) => setQ(e.target.value) }),
        q.trim() && (found.length ? h(Rows, null, found.map((p) => h(Item, { key: p.id, icon: face(p), name: full(p), sub: `${p.title}, ${p.dept}, ${p.loc}`, onOpen: () => see(p) }))) : h(Card, { empty: true }, 'Nobody has that name, job or team.'))),
      h('div', { className: 'hr-two' },
        h(Section, { title: hr ? 'Needs you' : 'My open tasks', sub: 'One list, from every part of the app.' }, todo.length ? h(Rows, null, todo.map(([i, name, sub, on, word]) => h(Item, { key: name, icon: ic(i), name, sub, tail: h(Button, { onClick: on }, word) }))) : h(Card, { empty: true }, 'Nothing is waiting for you.')),
        h(Section, { title: 'News', sub: hr ? 'You see all news. Others see what is meant for them.' : 'For everybody, your team and your place.', tail: hr && h(Button, { kind: 'primary', onClick: () => start('news', { title: '', text: '', to: 'Everybody', must: false }) }, 'Write news') },
          h('div', { className: 'hr-stack' }, mine.map((n) => { const all = readers(s, n), got = all.filter((p) => n.read.includes(p.id)); return h(Card, { key: n.id, title: n.title }, h('div', { className: 'hr-stack' }, n.text, h('div', { className: 'hr-line' }, h(Chip, null, n.to), h(Quiet, null, `${n.by}, ${n.day}`), n.must && (hr ? h(Chip, { tone: got.length === all.length ? 'ok' : 'warn' }, `${got.length} of ${all.length} confirmed`) : n.read.includes(me.id) && h(Chip, { tone: 'ok' }, 'You confirmed'))))); })))),
      h(Section, { title: 'Our systems', sub: 'One press opens the other system and its own sign-in.', tail: hr && h(Button, { onClick: () => start('system', { name: '', at: '' }) }, 'Add a system') }, h('div', { className: 'hr-apps' }, s.systems.map(([name, icon]) => h(Tile, { key: name, onClick: () => say(`In the real app, this opens the sign-in page of ${name}.`) }, h(TileHead, { icon: ic(icon) }, h(TileName, null, name))))))),
    who && h(Pop, { open: true, title: full(who), onClose: () => setWho(null), actions: [h(Button, { key: 1, kind: 'primary', onClick: () => setWho(null) }, 'Close')] }, h('div', { className: 'hr-stack' }, facts([['Job', who.title], ['Team', who.dept], ['Place', who.loc], ['Work email', who.email], ['Manager', who.manager]]), h(Quiet, null, 'Colleagues see work details only. HR sees the whole record.'))),
    pop === 'news' && h(Pop, { open: true, title: 'Write news', onClose: () => setPop(''), actions: foot('Publish', f.title.trim() && f.text.trim(), () => news(f)) }, h('div', { className: 'hr-stack' }, h(Field, { label: 'Title' }, text(f.title, (title) => setF({ ...f, title }))), h(Field, { label: 'What do you want to say?' }, h(Textarea, { value: f.text, onChange: (e) => setF({ ...f, text: e.target.value }) })), h(Field, { label: 'For whom' }, h(Select, { label: 'For whom', value: f.to, onChange: (to) => setF({ ...f, to }), options: teams.map((value) => ({ value, label: value })) })), h(M.Toggle, { control: h(M.Switch, { on: f.must, label: 'Please confirm', onChange: (must) => setF({ ...f, must }) }) }, 'Ask people to confirm that they have read it'))),
    pop === 'system' && h(Pop, { open: true, title: 'Add a system', onClose: () => setPop(''), actions: foot('Add', f.name.trim() && /^https?:\/\/\S+\.\S+/.test(f.at), () => system(f.name.trim())) }, h('div', { className: 'hr-stack' }, h(Field, { label: 'Name' }, text(f.name, (name) => setF({ ...f, name }))), h(Field, { label: 'Web address of its sign-in page', hint: 'It begins with https://' }, text(f.at, (at) => setF({ ...f, at }))), h(Quiet, null, 'In the real app you can add the system\u2019s own icon, and choose which teams see it.'))),
    pop === 'look' && h(Pop, { open: true, title: 'Change the look', onClose: () => setPop(''), actions: foot('Save', f.name.trim() && f.words.trim(), () => brand(f)) }, h('div', { className: 'hr-stack' }, h(Field, { label: 'Company name' }, text(f.name, (name) => setF({ ...f, name }))), h(Field, { label: 'Welcome words' }, text(f.words, (words) => setF({ ...f, words }))), h(Field, { label: 'Picture' }, h(Seg, { label: 'Picture', value: f.picture, onChange: (picture) => setF({ ...f, picture }), items: Object.keys(PICTURES).map((id) => ({ id, label: id })) })), h(Quiet, null, 'In the real app you upload your own logo and picture.'))));
}

// ---- HR: hiring
function Hiring({ s, open }) {
  const [job, setJob] = useState('all');
  const list = s.cands.filter((c) => job === 'all' || c.job === job);
  return h(Page, { full: true, title: 'Your candidates.', sub: 'Each card is a person. Open one to read, add feedback or move them on.', under: h(PageTabs, { label: 'Jobs', value: job, onChange: setJob, items: [{ id: 'all', label: 'All jobs' }, ...JOBS.map((j) => ({ id: j.id, label: j.title }))] }) },
    h('div', { className: 'hr-cols' }, STAGES.map((st) => { const at = list.filter((c) => c.stage === st); return h('div', { className: 'hr-col', key: st },
      h('header', null, h('span', null, st), h('span', null, at.length)),
      at.map((c) => h(Tile, { key: c.id, onClick: () => open(c.id) }, h(TileHead, { face: face(c) }, h(TileName, null, full(c))), h(TileSub, null, jobOf(c).title),
        h(TileChips, null, c.ready && st === 'Interview' && h(Chip, { tone: 'ok' }, 'Ready for offer'), before(s, c) && st !== 'Hired' && h(Chip, { tone: 'accent' }, 'Worked here before'), c.offer && st === 'Offer' && h(Chip, { tone: c.offer.answer === 'Accepted' ? 'ok' : 'warn' }, c.offer.answer || 'Waiting for answer')))),
      !at.length && h('div', { className: 'hr-slot' }, 'Nobody here')); })),
    s.cands.some((c) => c.stage === 'Rejected') && h(Section, { title: 'Not going on' }, h(Rows, null, s.cands.filter((c) => c.stage === 'Rejected').map((c) => h(Item, { key: c.id, icon: face(c), name: full(c), sub: jobOf(c).title, onOpen: () => open(c.id) })))));
}
function Candidate({ s, c, set, close, say, go }) {
  const [note, setNote] = useState(''), [offer, setOffer] = useState(null);
  const old = before(s, c), j = jobOf(c), done = c.stage === 'Hired';
  const move = (stage) => { set(c.id, { stage }); say(`${full(c)} moved to ${stage}.`); };
  if (offer) { const ok = offer.title && offer.start && offer.pay;
    return h(Pop, { open: true, onClose: () => setOffer(null), title: `Offer for ${full(c)}`, actions: [h(Button, { key: 1, onClick: () => setOffer(null) }, 'Cancel'), h(Button, { key: 2, kind: 'primary', disabled: !ok, onClick: () => { set(c.id, { stage: 'Offer', offer: { ...offer, answer: '', docs: { letter: 'Pending', gov: 'Pending', tax: 'Pending' } } }); say('Offer sent. Look at it as the candidate.'); close(); go('joining'); } }, 'Send the offer')] },
      h('div', { className: 'hr-form' }, h(Field, { label: 'Job title offered' }, text(offer.title, (title) => setOffer({ ...offer, title }))), h(Field, { label: 'Start date' }, text(offer.start, (start) => setOffer({ ...offer, start }), { type: 'date' })), h(Field, { label: 'Base salary, a year' }, text(offer.pay, (pay) => setOffer({ ...offer, pay }), { inputMode: 'numeric' })))); }
  return h(Drawer, { open: true, onClose: close, title: full(c), sub: `${c.id} · ${j.title}`, actions: done ? null : [
    c.stage !== 'Rejected' && h(Button, { key: 'r', kind: 'danger', onClick: () => move('Rejected') }, 'Reject'),
    ['Applied', 'Resume review'].includes(c.stage) && h(Button, { key: 'n', kind: 'primary', onClick: () => move(STAGES[STAGES.indexOf(c.stage) + 1]) }, `Move to ${STAGES[STAGES.indexOf(c.stage) + 1]}`),
    c.stage === 'Interview' && h(Button, { key: 'o', kind: 'primary', onClick: () => setOffer({ title: j.title, start: '2027-02-01', pay: '58000' }) }, 'Make an offer'),
    c.stage === 'Offer' && h(Button, { key: 'j', kind: 'primary', onClick: () => { close(); go('joining'); } }, 'See their joining list'),
    c.stage === 'Rejected' && h(Button, { key: 'b', onClick: () => move('Resume review') }, 'Take back'),
  ].filter(Boolean) },
    h('div', { className: 'hr-stack' },
      old && h(Card, { accent: true, title: 'Worked here before' }, `The email matches ${full(old)}, ${old.id}, who ${old.status === 'Left' ? 'left on 29 Sep 2023' : 'works here'}. A hire goes onto that same record: no second employee number.`),
      facts([['Stage', c.stage], ['Came through', c.from || 'The jobs page'], ['Email', c.email], ['Phone', c.phone], ['Resume', c.cv]]),
      h('div', { className: 'hr-stack' }, h('b', null, 'Interview feedback'), c.notes.length ? c.notes.map((n) => h(Card, { key: n }, n)) : h(Quiet, null, 'Nothing written yet.'),
        h(Textarea, { value: note, placeholder: 'What did you think?', 'aria-label': 'Interview feedback', onChange: (e) => setNote(e.target.value) }),
        h('div', { className: 'hr-row' }, h(Button, { disabled: !note.trim(), onClick: () => { set(c.id, { notes: [...c.notes, `Priya: ${note.trim()}`] }); setNote(''); } }, 'Add feedback')))));
}

// ---- HR: joining
function Joining({ s, set, go, hire, open, role }) {
  const list = s.cands.filter((c) => c.stage === 'Offer');
  return h(Page, { title: 'Who is joining.', sub: 'From the offer to the first day, one short list for each person.' },
    !list.length && h(Card, { empty: true }, 'Nobody is joining right now. ', s.cands.some((c) => c.id === 'CAN-2001' && c.stage === 'Interview') && h(Button, { kind: 'primary', onClick: () => { go('hiring'); open('CAN-2001'); } }, 'Make Asha an offer')),
    list.map((c) => { const o = c.offer, left = mustLeft(o), at = 1 + (o.answer === 'Accepted') + (o.answer === 'Accepted' && !left.length);
      return h(Section, { key: c.id, title: full(c), sub: `${o.title}, starts ${day(o.start)}`, tail: h(Button, { kind: 'primary', disabled: at < 3, onClick: () => hire(c.id) }, 'Convert to hire') },
        h('div', { className: 'hr-stack' }, h(Steps, { of: 3, at, label: 'Offer sent, offer accepted, ready to hire' }),
          h(Quiet, null, at === 1 ? 'Offer sent. Waiting for the answer: choose Candidate at the top right to answer it yourself.' : at === 2 ? `Accepted. Still needed before day one: ${left.map((d) => d.name).join(', ')}.` : 'Everything needed before day one is here.'),
          h(Rows, null, DOCS.map((d) => { const st = o.docs[d.id]; return h(Item, { key: d.id, icon: ic('file-text'), name: d.name, sub: d.must ? 'Needed before day one' : 'Can follow in the first week', tail: h('span', { className: 'hr-line' }, h(Chip, { tone: TONE[st] }, st), st === 'Uploaded' && h(Button, { onClick: () => set(c.id, { offer: { ...o, docs: { ...o.docs, [d.id]: 'Verified by HR' } } }) }, 'Verify')) }); })),
          h('b', null, 'Getting ready, and the first weeks'), h(Quiet, null, 'Everybody gets the main list. Extras come by team, place or job. Each person gets an email with a button.'),
          h(Rows, null, TASKS.map((t) => h(Item, { key: t.id, name: t.name, sub: `${t.who} · ${t.when}`, tail: h('span', { className: 'hr-line' }, t.extra && h(Chip, null, t.extra), (o.tasks || {})[t.id] ? h(Chip, { tone: 'ok' }, 'Done') : h(Button, { onClick: () => set(c.id, { offer: { ...o, tasks: { ...o.tasks, [t.id]: true } } }) }, 'Tick off')) }))))); }));
}
function Hire({ s, c, close, finish }) {
  const old = before(s, c), o = c.offer;
  const [f, setF] = useState({ legal: full(c), called: c.first, phone: c.phone, start: o.start, ...(old ? { born: old.born, idno: old.idno } : {}) }), [tried, setTried] = useState(false);
  const show = FIELDS.filter((x) => s.fields[x.id] !== 'Hidden');
  const need = [['legal', 'Full legal name'], ['called', 'What to call them'], ['start', 'Start date'], ...show.filter((x) => s.fields[x.id] === 'Required').map((x) => [x.id, x.name])].filter(([k]) => !(f[k] || '').trim());
  const one = (id, name, req) => { const bad = tried && req && !(f[id] || '').trim(); return h(Field, { key: id, label: req ? name : `${name} (optional)`, fixit: bad ? `${name} is missing` : undefined }, text(f[id] || '', (v) => setF({ ...f, [id]: v }), { bad })); };
  return h(Pop, { open: true, size: 'l', onClose: close, title: `Hire ${full(c)}`, actions: [h(Button, { key: 1, onClick: close }, 'Cancel'), h(Button, { key: 2, kind: 'primary', onClick: () => (need.length ? setTried(true) : finish(c, f, old)) }, 'Finish the hire')] },
    h('div', { className: 'hr-stack' },
      old ? h(Card, { accent: true, title: `This person keeps ${old.id}` }, 'They worked here before, so the hire goes onto the same record.') : h(Quiet, null, `Filled in from the application. The new number will be EMP-${s.next}.`),
      tried && need.length > 0 && h(Card, { bad: true }, `Still missing: ${need.map((n) => n[1]).join(', ')}.`),
      h('div', { className: 'hr-form' }, one('legal', 'Full legal name', true), one('called', 'What to call them', true), h(Field, { label: 'Start date' }, text(f.start, (start) => setF({ ...f, start }), { type: 'date' })), show.map((x) => one(x.id, x.name, s.fields[x.id] === 'Required'))),
      h(Quiet, null, 'Which fields stand here is decided on the screen Fields.')));
}

// ---- People
function Team({ s, open }) {
  const here = s.people.filter((p) => p.status !== 'Left');
  const node = (p) => { const under = here.filter((x) => x.manager === full(p) && x.id !== p.id); return h('div', { className: 'dg-tree', key: p.id }, h('div', { className: 'dg-root' }, h(Tile, { className: 'dg-tile', ...(open ? { onClick: () => open(p) } : { inert: true }) }, h(TileHead, { face: face(p) }, h(TileName, null, full(p))), h(TileSub, null, `${p.title}, ${p.loc}`))),
    under.length > 0 && h('div', { className: 'dg-stem' }), under.length > 0 && h('div', { className: 'dg-kids n', style: { '--n': under.length } }, under.map((x) => h('div', { key: x.id }, node(x))))); };
  return h(React.Fragment, null, here.filter((p) => !here.some((x) => full(x) === p.manager)).map(node));
}
function Colleagues({ s }) {
  const list = s.people.filter((p) => p.status !== 'Left');
  return h(Page, { full: true, title: 'Your colleagues.', sub: 'What every employee sees: work details, and nothing private.' },
    h(Table, { fill: true }, h('thead', null, h('tr', null, ['Name', 'Job', 'Team', 'Place', 'Work email', 'Manager'].map((t) => h(Th, { key: t }, t)))), h('tbody', null, list.map((p) => h(Tr, { key: p.id }, [full(p), p.title, p.dept, p.loc, p.email, p.manager].map((v, i) => h(Td, { key: i }, v)))))),
    h(Section, { title: 'Who reports to whom' }, h(Team, { s })));
}
function People({ s, go }) {
  const [q, setQ] = useState(''), [who, setWho] = useState('now');
  const list = s.people.filter((p) => (who === 'all' || p.status !== 'Left') && `${full(p)} ${p.id} ${p.title} ${p.dept}`.toLowerCase().includes(q.toLowerCase()));
  return h(Page, { full: true, title: 'Your people.', sub: 'One record for each person, for as long as you know them.', under: h('div', { className: 'hr-row' }, h(M.Search, { value: q, placeholder: 'Name, number, team', 'aria-label': 'Search people', onChange: (e) => setQ(e.target.value) }), h(Seg, { label: 'Who', value: who, onChange: setWho, items: [{ id: 'now', label: 'Here now' }, { id: 'all', label: 'Everybody' }, { id: 'team', label: 'Team picture' }] })) },
    who === 'team' ? h(Team, { s, open: (p) => go('people', p.id) }) : list.length ? h(Table, { fill: true }, h('thead', null, h('tr', null, ['Name', 'Number', 'Job', 'Team', 'Manager', 'Status'].map((t) => h(Th, { key: t }, t)))), h('tbody', null, list.map((p) => h(Tr, { key: p.id, go: true, tabIndex: 0, onClick: () => go('people', p.id), onKeyDown: (e) => e.key === 'Enter' && go('people', p.id) }, h(Td, null, full(p)), h(Td, null, p.id), h(Td, null, p.title), h(Td, null, p.dept), h(Td, null, p.manager), h(Td, null, h(Chip, { tone: TONE[p.status] }, p.status)))))) : h(Card, { empty: true }, 'Nobody matches.'));
}
const PAPERS = [['Employment contract', 'Signed on the first day'], ['Staff handbook, confirmed', 'First week']];
const GOING = [['back', 'Laptop, phone and keys back', 'Sam, IT', 'Last day'], ['close', 'Close email and programs', 'Sam, IT', 'Last day'], ['pay', 'Final pay and open leave days', 'Payroll', 'One week before'], ['letter', 'Letters from the company', 'Priya, HR', 'Last day'], ['fetch', 'Download your own papers', 'The person', 'Before the last day'], ['talk', 'Exit talk', 'Priya, HR', 'Last week']];
function Leave({ s, p, close, leave }) {
  const team = s.people.filter((x) => x.manager === full(p) && x.status !== 'Left'), others = s.people.filter((x) => x.id !== p.id && x.status === 'Active');
  const [f, setF] = useState({ day: '2027-02-26', why: 'New job elsewhere', again: 'Yes', next: '' });
  return h(Pop, { open: true, title: `${full(p)} is leaving`, onClose: close, actions: [h(Button, { key: 1, onClick: close }, 'Cancel'), h(Button, { key: 2, kind: 'primary', disabled: !f.day || (team.length > 0 && !f.next), onClick: () => { leave(p, f); close(); } }, 'Start the leaving list')] },
    h('div', { className: 'hr-stack' }, h('div', { className: 'hr-form' }, h(Field, { label: 'Last day' }, text(f.day, (day) => setF({ ...f, day }), { type: 'date' })),
      h(Field, { label: 'Why' }, h(Select, { value: f.why, label: 'Why', onChange: (why) => setF({ ...f, why }), options: ['New job elsewhere', 'Moving away', 'Retiring', 'Contract ends', 'Dismissed'].map((value) => ({ value, label: value })) })),
      h(Field, { label: 'May be hired again' }, h(Seg, { label: 'May be hired again', value: f.again, onChange: (again) => setF({ ...f, again }), items: ['Yes', 'No'].map((id) => ({ id, label: id })) })),
      team.length > 0 && h(Field, { label: 'Who takes over the team' }, h(Select, { value: f.next, label: 'Who takes over the team', onChange: (next) => setF({ ...f, next }), options: [{ value: '', label: 'Choose a person' }, ...others.map((x) => ({ value: full(x), label: full(x) }))] }))),
      team.length > 0 && h(Quiet, null, `${team.map(full).join(' and ')} report${team.length > 1 ? '' : 's'} to ${p.first}. Nobody is left without a manager.`),
      h(Quiet, null, 'Only HR and the owner see the reason and whether the person may come back.')));
}
function Profile({ s, p, go, me, look, change, leave, tick }) {
  const [out, setOut] = useState(false);
  const [tab, setTab] = useState('person'), [show, setShow] = useState(''), [ch, setCh] = useState(null);
  const on = (id) => s.fields[id] !== 'Hidden';
  const secret = (kind, value) => h('span', { className: 'hr-line' }, !value ? 'Not given' : show === kind ? value : `•••••${value.slice(-3)}`, value && h(Button, { onClick: () => { if (show !== kind) look(p, kind); setShow(show === kind ? '' : kind); } }, show === kind ? 'Hide' : 'Show'));
  const seen = (kind) => !me && h(Quiet, null, s.seen.filter((x) => x.id === p.id && x.kind === kind).map((x) => `Priya Nair looked, ${x.at}`).join('. ') || 'Every press on Show is written down here.');
  const box = (title, rows, more) => h(Card, { title, key: title }, h('div', { className: 'hr-stack' }, rows && facts(rows.filter(Boolean)), more));
  const bank = p.bank || (/^0 /.test(p.pay) ? '' : `4471 0092 ${p.id.slice(-4)}`);
  const tabs = [['person', 'Person'], ['work', 'Work'], ['pay', 'Pay'], ['papers', 'Documents']];
  const part = {
    person: () => [
      box('Personal', [['Full legal name', full(p)], ['Called', p.called || p.first], on('born') && ['Date of birth', p.born || 'Not given'], on('gender') && ['Gender', p.gender || 'Not given'], on('marital') && ['Marital status', p.marital || 'Not given']]),
      box('Contact', [['Work email', p.email], ['Own email', p.own], on('phone') && ['Phone', p.phone], on('address') && ['Address', p.address || '12 Sample Street'], on('emergency') && ['Emergency contact', p.emergency || 'Not given']]),
      on('idno') && box('National ID', [['Kind', p.idtype], ['Number', secret('ID number', p.idno || '')], on('idexp') && ['Ends on', p.idexp || 'Not given']], seen('ID number')),
      box('Dependants, skills and education', [['Dependants', 'None given'], ['Education', p.study || 'Not given'], ['Languages', p.langs || 'English']]),
    ],
    work: () => [
      p.leaving && !me && h(Section, { key: 'going', title: 'Leaving', sub: `Last day ${day(p.leaving.day)}. ${p.leaving.why}. May be hired again: ${p.leaving.again.toLowerCase()}.` }, h(Rows, null, GOING.map(([id, name, who, when]) => h(Item, { key: id, name, sub: `${who} · ${when}`, tail: p.leaving.done?.[id] ? h(Chip, { tone: 'ok' }, 'Done') : h(Button, { onClick: () => tick(p, id) }, 'Tick off') })))),
      box('Job', [['Employee number', p.id], ['Hire date', p.hired], ['Job title', p.title], p.soon && ['Coming up', p.soon], ['Team', p.dept], ['Location', p.loc], ['Manager', p.manager], ['Employment', p.type], ['Status', p.status]]),
      box('Equipment', [['Laptop', p.status === 'Not started yet' ? 'Being prepared' : 'Handed over'], ['Door key', p.loc === 'Remote' ? 'Not needed' : 'Handed over']]),
      h(Section, { key: 'history', title: 'History', sub: 'Every change with its day and its reason. Nothing is overwritten.' }, h(Table, { fill: true }, h('thead', null, h('tr', null, ['From', 'What', 'Why', 'Change'].map((t) => h(Th, { key: t }, t)))), h('tbody', null, p.history.map((r, i) => h(Tr, { key: i }, h(Td, null, r[0]), h(Td, null, r[1]), h(Td, null, r[2]), h(Td, { kind: 'wrap' }, r[3])))))),
    ],
    pay: () => [box('Pay', [['Base pay', /^0 /.test(p.pay) ? 'Not given' : p.pay], ['Paid', p.freq], ['Since', p.history.find((r) => ['Hired', 'Hired again', 'Pay change'].includes(r[1]))?.[0]], on('paygroup') && ['Pay group', p.paygroup || 'Not given']]), box('Bank account', [['Account', secret('bank account', bank)]], seen('bank account'))],
    papers: () => h(Rows, null, [...PAPERS, on('idno') && p.idno && [`${p.idtype} copy`, on('idexp') && p.idexp ? `Ends on ${p.idexp}. Reminders go out 90, 30 and 7 days before.` : 'No end date given']].filter(Boolean).map(([name, sub]) => h(Item, { key: name, icon: ic('file-text'), name, sub }))),
  };
  return h(Page, { title: me ? 'My details.' : `${full(p)}.`, sub: `${p.title}, ${p.dept} · ${p.id}${p.soon ? ` · ${p.soon}` : ''}`, tail: !me && h('span', { className: 'hr-row' }, h(Button, { onClick: () => go('people') }, 'All people'), p.status !== 'Left' && !p.leaving && h(Button, { onClick: () => setOut(true) }, 'Start leaving'), p.status !== 'Left' && h(Button, { kind: 'primary', onClick: () => setCh({ title: p.title, from: '2027-02-01', why: 'Promotion' }) }, 'Change the job')), under: h(PageTabs, { label: 'Parts of the record', value: tab, onChange: setTab, items: tabs.map(([id, label]) => ({ id, label })) }) },
    h('div', { className: 'hr-stack' }, part[tab]()),
    me && h(Quiet, null, 'An employee opens only their own record, and nobody else\u2019s.'),
    out && h(Leave, { s, p, close: () => setOut(false), leave: (...a) => { leave(...a); setTab('work'); } }),
    ch && h(Pop, { open: true, title: `Change the job of ${full(p)}`, onClose: () => setCh(null), actions: [h(Button, { key: 1, onClick: () => setCh(null) }, 'Cancel'), h(Button, { key: 2, kind: 'primary', disabled: !ch.title.trim() || ch.title === p.title || !ch.from, onClick: () => { change(p, ch); setCh(null); setTab('work'); } }, 'Save the change')] },
      h('div', { className: 'hr-stack' }, h('div', { className: 'hr-form' }, h(Field, { label: 'New job title' }, text(ch.title, (title) => setCh({ ...ch, title }))), h(Field, { label: 'From which day' }, text(ch.from, (from) => setCh({ ...ch, from }), { type: 'date' })), h(Field, { label: 'Why' }, h(Select, { value: ch.why, label: 'Why', onChange: (why) => setCh({ ...ch, why }), options: ['Promotion', 'Team change', 'Correction'].map((value) => ({ value, label: value })) }))), ch.from && !later(ch.from) && h(Card, { bad: true, title: 'This day is not in the future' }, 'Pay may have to be corrected. Payroll is told, with your reason.'), h(Quiet, null, 'The old job is never overwritten. It stays in the history with its dates.'))));
}

// ---- Set-up: bringing in the staff from Excel
const SHEET = [
  { name: 'Lena Vogel', job: 'Designer', dept: 'Product', start: '4 Sep 2023', email: 'lena@mail.example' }, { name: 'Omar Haddad', job: 'Support Agent', dept: 'Support', start: '', email: 'omar@mail.example' },
  { name: 'Grace Osei', job: 'Support Lead', dept: 'Support', start: '11 Jan 2022', email: 'grace(at)mail.example' }, { name: 'T. Becker', job: 'Finance Lead', dept: 'Finance', start: '15 Aug 2022', email: 'tom@mail.example' }, { name: 'Suharto', job: 'Driver', dept: 'Support', start: '2 May 2024', email: 'suharto@mail.example' },
];
function Setup({ s, bring, go }) {
  const [step, setStep] = useState(0), [rows, setRows] = useState(SHEET);
  const put = (i, more) => setRows(rows.map((x, k) => (k === i ? { ...x, ...more } : x)));
  const wrong = (x) => (x.out ? '' : s.people.some((p) => p.own === x.email) ? 'twice' : !x.start.trim() ? 'start' : !/^\S+@\S+\.\S+$/.test(x.email) ? 'email' : '');
  const bad = rows.filter(wrong).length, good = rows.filter((x) => !x.out && !wrong(x));
  return h(Page, { title: 'Bring in your staff.', sub: 'From the Excel file you have today. Nothing is saved before you say yes.' },
    h(Steps, { of: 3, at: step + 1, label: 'Choose the file, check it, bring the people in' }),
    step === 0 && h(Card, { empty: true }, 'Any Excel list will do. The app finds out by itself which column is what. ', h(Button, { kind: 'primary', onClick: () => setStep(1) }, 'Use the sample file')),
    step === 1 && h(Section, { title: bad ? `${bad} thing${bad > 1 ? 's' : ''} to look at` : 'Everything is in order', sub: 'The file has 5 rows. Mend what is wrong here, not in Excel.', tail: h(Button, { kind: 'primary', disabled: bad > 0, onClick: () => { bring(good); setStep(2); } }, `Bring in ${good.length} people`) },
      h(Rows, null, rows.map((x, i) => { const w = wrong(x); return h(Item, { key: i, icon: h(Face, { initial: x.name[0] }), name: x.name, faint: x.out, sub: { twice: `Tom Becker is already here with the same email, as EMP-1003`, start: 'The start date is missing', email: `This email address is not right: ${x.email}` }[w] || (x.out ? 'Left out: already here' : `${x.job}, ${x.dept}, since ${x.start}`), tail: w === 'twice' ? h(Button, { onClick: () => put(i, { out: true }) }, 'Leave out') : w === 'start' ? h(Button, { onClick: () => put(i, { start: '1 Mar 2024' }) }, 'Add 1 Mar 2024') : w === 'email' ? h(Button, { onClick: () => put(i, { email: 'grace@mail.example' }) }, 'Correct it') : h(Chip, { tone: x.out ? undefined : 'ok' }, x.out ? 'Left out' : 'Good') }); }))),
    step === 2 && h(Card, { ok: true, title: 'Your people are in' }, h('div', { className: 'hr-stack' }, 'Each has a record and a number. They hear about it when you invite them, not before.', h('div', { className: 'hr-row' }, h(Button, { kind: 'primary', onClick: () => go('people') }, 'See them')))));
}

// ---- Settings
function Fields({ s, rule }) {
  return h(Page, { title: 'Which fields to ask.', sub: 'Each company decides for itself. A change here changes the hire form and the records at once.' },
    h(Section, { title: 'Always asked', sub: 'The app cannot work without these, so they are locked.' }, h('div', { className: 'hr-line' }, ['Full legal name', 'What to call them', 'Email', 'Start date', 'Job title', 'Employee number'].map((n) => h(Chip, { key: n }, n)))),
    [...new Set(FIELDS.map((f) => f.group))].map((g) => h(Section, { key: g, title: g }, h(Rows, { className: 'hr-fields' }, FIELDS.filter((f) => f.group === g).map((f) => h(Item, { key: f.id, name: f.name, tail: h(Seg, { label: f.name, value: s.fields[f.id], onChange: (v) => rule(f.id, v), items: ['Required', 'Optional', 'Hidden'].map((id) => ({ id, label: id })) }) }))))));
}

// ---- The candidate's side
function Careers({ apply }) {
  const [on, setOn] = useState(null), [f, setF] = useState({}), [id, setId] = useState('');
  const ok = f.name && /\S@\S/.test(f.email || '') && f.phone && f.cv;
  const field = (k, label, more) => h(Field, { label, key: k }, text(f[k] || '', (v) => setF({ ...f, [k]: v }), more));
  return h(Page, { title: 'Open jobs.', sub: 'What a candidate sees. No account is needed to apply.' },
    id && h(Card, { ok: true, title: 'Thank you, we have it' }, `Your number is ${id}. We write to you when there is news.`),
    h(Deck, null, JOBS.map((j) => h(Tile, { key: j.id }, h(TileHead, { icon: ic('briefcase') }, h(TileName, null, j.title)), h(TileSub, null, j.text), h(TileChips, null, [j.dept, j.loc, j.type].map((x) => h(Chip, { key: x }, x))), h(TileFoot, null, h(Button, { kind: 'primary', onClick: () => { setOn(j); setF({}); setId(''); } }, 'Apply'))))),
    on && h(Pop, { open: true, title: `Apply: ${on.title}`, onClose: () => setOn(null), actions: [h(Button, { key: 1, onClick: () => setOn(null) }, 'Cancel'), h(Button, { key: 2, kind: 'primary', disabled: !ok, onClick: () => { setId(apply(on, f)); setOn(null); } }, 'Send my application')] },
      h('div', { className: 'hr-stack' }, h('div', { className: 'hr-form' }, field('name', 'Full name'), field('email', 'Email', { type: 'email' }), field('phone', 'Phone number', { type: 'tel' }), field('link', 'LinkedIn or portfolio (optional)')), h(Field, { label: 'Resume, pasted as words' }, h(Textarea, { value: f.cv || '', onChange: (e) => setF({ ...f, cv: e.target.value }) })))));
}
function Mine({ s, set, say }) {
  const c = s.cands.find((x) => x.offer) || s.cands[0], o = c.offer;
  const put = (more) => set(c.id, { offer: { ...o, ...more } });
  return h(Page, { title: `Hello, ${c.first}.`, sub: `Your application for ${jobOf(c).title}.` },
    !o && h(Card, { empty: true }, 'You are at the interview stage. When HR makes an offer, it stands here. Choose HR at the top right to make one.'),
    o && !o.answer && h(Card, { accent: true, big: true, title: 'You have an offer' }, h('div', { className: 'hr-stack' }, facts([['Job', o.title], ['First day', day(o.start)], ['Salary, a year', Number(o.pay).toLocaleString('en-US')]]), h('div', { className: 'hr-row' }, h(Button, { kind: 'primary', onClick: () => { put({ answer: 'Accepted' }); say('Accepted. Now the documents.'); } }, 'Accept the offer'), h(Button, { onClick: () => { set(c.id, { stage: 'Rejected', offer: { ...o, answer: 'Declined' } }); say('Declined. HR is told.'); } }, 'Decline')))),
    o && o.answer === 'Declined' && h(Card, null, 'You said no to this offer. Thank you for telling us.'),
    o && c.stage === 'Hired' && h(Card, { ok: true, title: 'Welcome' }, `Your first day is ${day(o.start)}.`),
    o && o.answer === 'Accepted' && c.stage === 'Offer' && h(Section, { title: 'What we need from you', sub: 'Send them in any order. We tell you when each one is checked.' }, h(Rows, null, DOCS.map((d) => h(Item, { key: d.id, icon: ic('file-text'), name: d.name, sub: d.must ? 'Before your first day' : 'In your first week is fine', tail: o.docs[d.id] === 'Pending' ? h(Button, { onClick: () => put({ docs: { ...o.docs, [d.id]: 'Uploaded' } }) }, d.id === 'letter' ? 'Sign' : 'Upload') : h(Chip, { tone: TONE[o.docs[d.id]] }, o.docs[d.id] === 'Uploaded' ? 'Being checked' : 'Checked') })))));
}

// ---- The diagrams
const LANDS = {
  any: { name: 'Any country', id: 'ID number, in any form', where: 'Address, written freely', money: 'The currency the company chooses', date: '29 Dec 2026', papers: "The company's own list" },
  in: { name: 'India', id: 'PAN: 10 letters and digits', where: 'State and PIN code', money: 'Indian rupee', date: '29/12/2026', papers: 'PAN card, appointment letter' },
  us: { name: 'United States', id: 'Social Security number: 9 digits', where: 'State and ZIP code', money: 'US dollar', date: '12/29/2026', papers: 'Form I-9, Form W-4' },
  uk: { name: 'United Kingdom', id: 'National Insurance number: 9 letters and digits', where: 'Town and postcode', money: 'Pound sterling', date: '29/12/2026', papers: 'Right to work check, P45' },
};
function How({ go }) {
  const [land, setLand] = useState('any'), L = LANDS[land];
  const box = (icon, name, sub, to) => h(Tile, { key: name, className: 'dg-tile', ...(to ? { onClick: () => go(...to) } : { inert: true }) }, h(TileHead, { icon: ic(icon) }, h(TileName, null, name)), h(TileSub, null, sub));
  const yes = h(Chip, { tone: 'ok' }, 'Yes'), no = h(Quiet, null, 'No'), own = h(Chip, null, 'Own only'), team = h(Chip, null, 'Own team');
  return h(Page, { full: true, title: 'How it all fits.', sub: 'Five pictures. Press a box in the first one to open its screen.' },
    h(Section, { title: '1. The way of one person', sub: 'Every screen is one stop on this line. The person moves along it, and nothing is typed twice.' }, h('div', null,
      h('div', { className: 'dg-way' }, box('megaphone', 'Job', 'The company opens a job', ['hiring']), box('user-search', 'Candidate', 'Someone applies and is interviewed', ['hiring']), box('user-plus', 'Joining', 'Offer, yes or no, documents', ['joining']), box('user-check', 'Employee', 'Hired, with a number and a record', ['people']), box('trending-up', 'Changes', 'Promotion, new team, new pay', ['people', 'EMP-1001']), box('door-open', 'Leaving', 'Last day, reason, things handed back', ['people', 'EMP-1003'])),
      h('div', { className: 'dg-back' }, 'They come back later? The app finds the same person, not a new one'))),
    h(Section, { title: '2. One person, one record', sub: 'The most important choice. Many HR systems make a new record each time, and then nobody knows which one is true.' }, h('div', { className: 'dg-tree' },
      h('div', { className: 'dg-root' }, box('user', 'Maria Lopez, the person', 'Name, birth date, own email, national ID. Kept once.')), h('div', { className: 'dg-stem' }),
      h('div', { className: 'dg-kids' }, [['file-text', 'First application', '2021: Accounts Assistant'], ['briefcase', 'First time here', 'EMP-1002, from May 2021 to September 2023'], ['file-text', 'Second application', '2026: Payroll Specialist'], ['briefcase', 'Second time here', 'If hired: the same number, a new start date']].map((x) => h('div', { key: x[1] }, box(...x)))))),
    h(Section, { title: '3. Who sees what', sub: 'The sign-in decides it, not the screen. My proposal, for us to talk through.' }, h(Table, { fill: true }, h('thead', null, h('tr', null, ['', 'HR', 'Manager', 'Employee', 'Candidate'].map((t, i) => h(Th, { key: i }, t)))), h('tbody', null,
      [['Applications', yes, team, no, own], ['Interview feedback', yes, team, no, no], ['Name, job and team', yes, yes, yes, no], ['Pay', yes, team, own, no], ['National ID, hidden until asked for', yes, no, own, own], ['Settings', yes, no, no, no]].map((r) => h(Tr, { key: r[0] }, r.map((c, i) => h(Td, { key: i }, c))))))),
    h(Section, { title: '4. How it is built', sub: 'Three layers, like a shop: the counter, the staff and the safe.' }, h('div', { className: 'dg-layers' },
      h(Card, { lead: ic('monitor-smartphone'), title: 'The screens' }, 'What people see, on a computer and a phone. The counter.'), h('div', { className: 'dg-stem' }),
      h(Card, { lead: ic('shield-check'), title: 'The rules' }, 'Checks every request: who are you, may you see this, is anything missing. It writes down what was done. The staff.'), h('div', { className: 'dg-stem' }),
      h(Card, { lead: ic('database'), title: 'The records' }, 'Where the information is kept, each company apart from the others. The safe.'))),
    h(Section, { title: '5. One app, many countries', sub: 'One core that works everywhere. What differs by country is a small pack beside it, added one at a time.' }, h('div', { className: 'dg-tree' },
      h('div', { className: 'dg-root' }, box('globe', 'The core, the same everywhere', 'People, jobs, hiring, joining, changes, leaving, history, who may see what.')), h('div', { className: 'dg-stem' }),
      h('div', { className: 'dg-kids' }, [['flag', 'India pack', 'Its ID number, papers and wording'], ['flag', 'United States pack', 'Its ID number, papers and wording'], ['flag', 'United Kingdom pack', 'Its ID number, papers and wording'], ['plus', 'The next country', 'Added without touching the core']].map((x) => h('div', { key: x[1] }, box(...x)))))),
    h(Section, { title: 'Try it: the same form in each country', sub: 'With no pack, the app still works. A pack only makes it ask better.', tail: h(Seg, { label: 'Country', value: land, onChange: setLand, items: Object.entries({ any: 'No pack', in: 'India', us: 'US', uk: 'UK' }).map(([id, label]) => ({ id, label })) }) },
      h(Card, { title: L.name }, facts([['It asks for this ID', L.id], ['It asks for this address', L.where], ['Pay is shown in', L.money], ['A date looks like', L.date], ['First papers, for example', L.papers]]))));
}

// ---- Light and dark. Dark is the theme's own start; what you choose is remembered in this browser and wins over the viewer's.
const root = document.documentElement;
let chosen = null;
try { const kept = localStorage.getItem('madav-hr-face'); if (kept === 'light' || kept === 'dark') chosen = kept; } catch { /* nothing remembered */ }
const faceNow = () => (root.dataset.theme === 'light' ? 'light' : 'dark');
const wear = () => { if (chosen && root.dataset.theme !== chosen) root.dataset.theme = chosen; };
wear();
function FaceSwitch() {
  const [face, setFace] = useState(faceNow);
  useEffect(() => { const seen = new MutationObserver(() => { wear(); setFace(faceNow()); }); seen.observe(root, { attributes: true, attributeFilter: ['data-theme'] }); return () => seen.disconnect(); }, []);
  const to = face === 'dark' ? 'light' : 'dark';
  return h(IconButton, { boxed: true, title: `Change to ${to} mode`, onClick: () => { chosen = to; try { localStorage.setItem('madav-hr-face', to); } catch { /* it holds until the page closes */ } wear(); setFace(to); } }, ic(to === 'light' ? 'sun' : 'moon'));
}

// ---- The frame
const NAV = {
  hr: [['home', 'Home', 'house'], ['hiring', 'Hiring', 'user-search'], ['joining', 'Joining', 'user-plus'], ['people', 'People', 'users'], ['figures', 'Figures', 'chart-column'], ['setup', 'Bring in staff', 'file-up'], ['fields', 'Fields', 'sliders-horizontal'], ['how', 'How it all fits', 'map']],
  employee: [['home', 'Home', 'house'], ['me', 'My details', 'user'], ['ask', 'Ask HR', 'message-square'], ['mates', 'Colleagues', 'users']],
  candidate: [['jobs', 'Open jobs', 'briefcase'], ['mine', 'My application', 'file-text']],
};
function App({ kept }) {
  const [s, setS] = useState(kept || START), [at, setAt] = useState(() => { const id = location.hash.slice(1); return NAV.hr.some((n) => n[0] === id) ? [id] : ['home']; });
  const [cand, setCand] = useState(null), [req, setReq] = useState(null), [hiring, setHiring] = useState(null), [msg, setMsg] = useState('');
  useEffect(() => { window.claude?.hot?.snapshot?.(() => s); }, [s]);
  useEffect(() => { const f = () => { const id = location.hash.slice(1); if (NAV[s.role].some((n) => n[0] === id)) setAt((a) => (a[0] === id ? a : [id])); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, [s.role]);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 4500); return () => clearTimeout(t); }, [msg]);
  const go = (...to) => { setAt(to); try { history.replaceState(null, '', `#${to[0]}`); } catch { /* the page still works */ } };
  const set = (id, more) => setS((x) => ({ ...x, cands: x.cands.map((c) => (c.id === id ? { ...c, ...more } : c)) }));
  const as = (role) => { setS({ ...s, role }); go(role === 'candidate' && s.cands.some((c) => c.offer) ? 'mine' : role === 'hr' ? (s.cands.some((c) => c.stage === 'Offer') ? 'joining' : 'home') : NAV[role][0][0]); };
  const apply = (j, f) => { const id = `CAN-${s.nextCan}`; setS({ ...s, nextCan: s.nextCan + 1, cands: [...s.cands, { ...f, ...split(f.name), id, job: j.id, stage: 'Applied', notes: [] }] }); return id; };
  const finish = (c, f, old) => {
    const o = c.offer, id = old ? old.id : `EMP-${s.next}`, row = [day(f.start), old ? 'Hired again' : 'Hired', old ? 'Came back' : 'New hire', `${o.title}, ${jobOf(c).loc}`];
    const p = { ...(old || {}), ...f, ...split(f.legal), id, title: o.title, dept: jobOf(c).dept, loc: jobOf(c).loc, manager: jobOf(c).manager, type: jobOf(c).type, status: later(f.start) ? 'Not started yet' : 'Active', hired: day(f.start), email: old ? old.email : `${full(split(f.legal)).toLowerCase().replace(/\s+/g, '.')}@example.com`, own: c.email, idtype: 'Passport', pay: `${Number(o.pay).toLocaleString('en-US')} a year`, freq: 'Monthly', history: [row, ...(old ? old.history : [])] };
    setS({ ...s, changes: [...s.changes, [day(f.start), full(p), id, old ? 'Hired again' : 'New person', p.pay]], next: old ? s.next : s.next + 1, people: old ? s.people.map((x) => (x.id === id ? p : x)) : [...s.people, p], cands: s.cands.map((x) => (x.id === c.id ? { ...x, stage: 'Hired' } : x)) });
    setHiring(null); setMsg(`${full(p)} is hired as ${id}.`); go('people', id);
  };
  const change = (p, ch) => { setS({ ...s, changes: [...s.changes, [day(ch.from), full(p), p.id, 'New job', ch.title]], people: s.people.map((x) => (x.id === p.id ? { ...x, ...(later(ch.from) ? { soon: `${ch.title} from ${day(ch.from)}` } : { title: ch.title }), history: [[day(ch.from), ch.why === 'Promotion' ? 'Promotion' : 'Job change', ch.why, `${p.title} to ${ch.title}`], ...x.history] } : x)) }); setMsg(later(ch.from) ? `Saved. It takes effect on ${day(ch.from)}.` : 'Saved, with its date and reason.'); };
  const confirm = (id, by) => { setS({ ...s, news: s.news.map((n) => (n.id === id ? { ...n, read: [...n.read, by] } : n)) }); setMsg('Thank you. HR sees that you have read it.'); };
  const news = (f) => { setS({ ...s, news: [{ ...f, id: s.news.length + 1, by: 'Priya Nair', day: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), read: f.must ? ['EMP-1001'] : [] }, ...s.news] }); setMsg(`Published for: ${f.to}.`); };
  const system = (name) => { setS({ ...s, systems: [...s.systems.filter((x) => x[0] !== name), [name, 'globe']] }); setMsg(`${name} stands on everybody's home page.`); };
  const brand = (f) => { setS({ ...s, brand: f }); setMsg('The home page has its new look.'); };
  const bring = (list) => { setS({ ...s, next: s.next + list.length, people: [...s.people, ...list.map((x, i) => ({ ...split(x.name), id: `EMP-${s.next + i}`, title: x.job, dept: x.dept, loc: 'Main office', manager: x.dept === 'Support' && x.name !== 'Grace Osei' ? 'Grace Osei' : 'Priya Nair', type: 'Full-time', status: 'Active', hired: x.start, email: `${x.name.toLowerCase().replace(/\s+/g, '.')}@example.com`, own: x.email, phone: 'Not given', idtype: 'Not given', idno: '', pay: '0 a year', freq: 'Monthly', history: [[x.start, 'Hired', 'Brought in from Excel', `${x.job}, Main office`]] }))] }); setMsg(`${list.length} people brought in.`); };
  const ask = (p, kind, f) => {
    const now = kind === 'details' && f.what === 'Address', words = kind === 'details' ? `New ${f.what.toLowerCase()}: ${f.text.trim()}` : f.text.trim();
    setS({ ...s, reqs: [{ id: s.reqs.length + 1, who: p.id, kind, text: words, value: f.text.trim(), state: now ? 'Done' : 'Open', answer: now ? `${words}. It counts at once.` : '' }, ...s.reqs], people: now ? s.people.map((x) => (x.id === p.id ? { ...x, address: f.text.trim() } : x)) : s.people });
    setMsg(now ? 'Saved. It counts at once.' : 'Sent to HR.');
  };
  const done = (q, answer) => { const p = s.people.find((x) => x.id === q.who), bank = q.kind === 'details'; setS({ ...s, reqs: s.reqs.map((x) => (x.id === q.id ? { ...x, state: 'Done', answer } : x)), people: bank ? s.people.map((x) => (x.id === p.id ? { ...x, bank: q.value } : x)) : s.people, changes: bank ? [...s.changes, [new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), full(p), p.id, 'New bank account', q.value]] : s.changes }); setReq(null); setMsg(`${full(p)} is told.`); };
  const leave = (p, f) => { setS({ ...s, changes: [...s.changes, [day(f.day), full(p), p.id, 'Leaves', 'Last day']], people: s.people.map((x) => (x.id === p.id ? { ...x, leaving: f, soon: `Last day ${day(f.day)}` } : f.next && x.manager === full(p) ? { ...x, manager: full(x) === f.next ? p.manager : f.next, history: [[day(f.day), full(x) === f.next ? 'Takes over the team' : 'New manager', `${full(p)} is leaving`, full(x) === f.next ? `From ${full(p)}` : `${full(p)} to ${f.next}`], ...x.history] } : x)) }); setMsg('Everybody on the list gets an email with their task.'); };
  const tick = (p, id) => setS({ ...s, people: s.people.map((x) => (x.id === p.id ? { ...x, leaving: { ...x.leaving, done: { ...x.leaving.done, [id]: true } } } : x)) });
  const look = (p, kind) => setS({ ...s, seen: [{ id: p.id, kind, at: new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) }, ...s.seen] });
  const nav = NAV[s.role], on = nav.some((n) => n[0] === at[0]) ? at : [nav[0][0]], person = on[0] === 'people' && s.people.find((p) => p.id === on[1]);
  const c = cand && s.cands.find((x) => x.id === cand), hc = hiring && s.cands.find((x) => x.id === hiring);
  const all = { s, go, set, say: setMsg, open: setCand, reply: setReq };
  const rq = req && s.reqs.find((x) => x.id === req);
  const page = { how: () => h(How, all), home: () => h(Home, { ...all, me: s.people.find((p) => p.id === (s.role === 'hr' ? 'EMP-1001' : 'EMP-1003')), confirm, news, system, brand }), hiring: () => h(Hiring, all), joining: () => h(Joining, { ...all, hire: setHiring }), people: () => (person ? h(Profile, { ...all, key: person.id, p: person, look, change, leave, tick }) : h(People, all)), fields: () => h(Fields, { s, rule: (id, v) => setS({ ...s, fields: { ...s.fields, [id]: v } }) }), me: () => h(Profile, { ...all, p: s.people.find((p) => p.id === 'EMP-1003'), me: true, look: () => {} }), mates: () => h(Colleagues, { s }), ask: () => h(Ask, { s, ask, p: s.people.find((p) => p.id === 'EMP-1003') }), figures: () => h(Figures, all), setup: () => h(Setup, { ...all, bring }), jobs: () => h(Careers, { apply }), mine: () => h(Mine, all) }[on[0]]();
  return h('div', { className: 'hr' },
    h(Sidebar, { foot: h(React.Fragment, null, h(List, null, h(Li, { icon: ic('rotate-ccw'), onClick: () => { setS(START()); setCand(null); go('home'); setMsg('The made-up company is as it was.'); } }, 'Start again')), h('p', null, h(Quiet, null, 'A mock-up. Nobody here is real.'))) }, h('div', { className: 'hr-brand' }, h(Face, { initial: s.brand.name[0] }), h('span', null, s.brand.name)), h(List, null, nav.map(([id, label, i]) => h(Li, { key: id, icon: ic(i), on: on[0] === id, onClick: () => go(id) }, label)))),
    h('div', { className: 'hr-main' },
      h(TopBar, { end: h('span', { className: 'hr-line' }, h('span', { className: 'hr-seen' }, 'Seen by'), h(Seg, { label: 'Seen by', value: s.role, onChange: as, items: [{ id: 'hr', label: 'HR' }, { id: 'employee', label: 'Employee' }, { id: 'candidate', label: 'Candidate' }] }), h(FaceSwitch)) }, h('div', { className: 'hr-nav' }, h(Select, { label: 'Screen', value: on[0], onChange: (id) => go(id), options: nav.map(([value, label]) => ({ value, label })) }))),
      h('div', { className: 'hr-scroll', key: on.join() }, page),
      h(ToastHost, null, msg && h(Toast, { tone: 'ok', onClose: () => setMsg('') }, msg))),
    rq && h(Answer, { key: rq.id, q: rq, p: s.people.find((p) => p.id === rq.who), close: () => setReq(null), done }),
    c && h(Candidate, { ...all, key: c.id, c, close: () => setCand(null) }), hc && h(Hire, { s, c: hc, close: () => setHiring(null), finish }));
}
const boot = async (kept) => {
  try { const all = await M.everyGlyph(); G = Object.fromEntries(all.map((g) => [g.id, g.of])); } catch { /* the words stand without their glyphs */ }
  M.createRoot(document.getElementById('root')).render(h(App, { kept: kept && kept.brand ? kept : null }));
};
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data);
}

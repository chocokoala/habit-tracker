'use strict';
const view = document.getElementById('view');
const tabsEl = document.getElementById('tabs');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const shortDay = (s) => { if (s === today()) return 'today'; const d = parseDay(s); return MONTHS[d.getMonth()].slice(0, 3) + ' ' + d.getDate(); };
const clockTime = (local) => { if (!local) return ''; const h = Number(local.slice(11, 13)); return ((h % 12) || 12) + ':' + local.slice(14, 16) + (h < 12 ? ' am' : ' pm'); };
const dur = (m) => m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m + 'm';
const clock = (s) => (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60);
const sum = (list) => list.reduce((s, e) => s + Number(e.minutes || 0), 0);

/* Screen state that should survive a redraw but not a reload. */
const ui = { month: null, calDay: null, open: {}, shareFilter: 'all', drafts: {}, message: '' };

const ICONS = {
  today: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/>',
  sit: '<circle cx="12" cy="5" r="2.2"/><path d="M12 8v5M7 11l5 2 5-2M4 19c3-3 13-3 16 0"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  work: '<rect x="4" y="8" width="16" height="11" rx="2"/><path d="M9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M4 13h16"/>',
  profile: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6"/>'
};
const NAV = [['today', '#home'], ['sit', '#meditate'], ['work', '#work'], ['calendar', '#calendar'], ['profile', '#profile']];
function drawTabs(route, work) {
  const active = work ? 'work' : { home: 'today', meditate: 'sit', calendar: 'calendar', profile: 'profile', journal: 'profile' }[route];
  tabsEl.innerHTML = NAV.map(([n, h]) => `<a href="${h}" class="${n === active ? 'on' : ''}"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg><span>${n}</span></a>`).join('');
}

const stat = (label, value) => `<div class="stat"><span class="label">${label}</span><b>${value}</b></div>`;
const back = (href, label) => `<a class="back" href="${href}">← ${label}</a>`;
function progress(tracker) {
  const t = TRACKERS[tracker], v = Store.minutesOn(tracker, today()), g = Store.goal(tracker, today());
  return `<div class="between"><b style="font-size:18px">today</b><span class="muted">${v} / ${g} min${v >= g ? ' · goal met' : ''}</span></div>
  <div class="bar" style="background:${t.light}"><div style="width:${Math.min(v / g, 1) * 100}%;background:${t.color}"></div></div>`;
}

/* ---------- home ---------- */
function home() {
  const day = today(), d = new Date();
  const keys = Object.keys(TRACKERS);
  const radii = [88, 70, 52, 34];
  const rings = keys.map((k, i) => {
    const t = TRACKERS[k], r = radii[i], c = 2 * Math.PI * r, f = Store.fraction(k, day);
    return `<circle cx="100" cy="100" r="${r}" stroke="${t.light}"/>` + (f > 0 ? `<circle cx="100" cy="100" r="${r}" stroke="${t.color}" stroke-dasharray="${(f * c).toFixed(1)} ${c.toFixed(1)}"/>` : '');
  }).join('');
  const href = { meditation: '#meditate', movement: '#movement', reading: '#reading', share: '#shares' };
  const rows = keys.map((k) => {
    const t = TRACKERS[k], g = Store.goal(k, day);
    const v = k === 'share' ? Store.sharesInWeek(day) : Store.minutesOn(k, day);
    return `<a class="row" href="${href[k]}"><span class="dot" style="background:${t.color}"></span><b class="grow">${k === 'share' ? 'social shares' : t.label}</b><span class="muted">${v} / ${g}${k === 'share' ? ' this week' : ' min'}${v >= g ? ' ✓' : ''}</span></a>`;
  }).join('');
  const name = Store.data.settings.name;
  return `<div><div class="label">${WEEKDAYS[d.getDay()]} · ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}</div>
  <h1 style="font-size:40px">hi${name ? ', ' + esc(name) : ''}</h1></div>
  ${runningBanner()}
  <div class="card">
    <svg width="200" height="200" viewBox="0 0 200 200" style="align-self:center" role="img" aria-label="today's rings"><g transform="rotate(-90 100 100)" fill="none" stroke-linecap="round" stroke-width="14">${rings}</g></svg>
    <div class="list" style="padding:0">${rows}</div>
  </div>
  <div class="grid2">
    <a class="btn dark" href="#meditate">meditate</a><a class="btn" href="#movement">log movement</a>
    <a class="btn" href="#reading">log reading</a><a class="btn" href="#share">share a post</a>
  </div>`;
}
function runningBanner() {
  const t = Store.data.timer, u = Store.data.unsaved;
  const name = (k) => k === 'meditation' ? 'sit' : k;
  if (t) return `<a class="banner" href="#timer">${name(t.tracker)} in progress →</a>`;
  if (u) return `<a class="banner" href="#save">you have an unsaved ${name(u.tracker)} session →</a>`;
  return '';
}

/* ---------- trackers ---------- */
function openTimerCard(tracker) {
  const gong = Store.data.settings.gong;
  return `<div class="card" style="align-items:center">
    <div class="between" style="align-self:stretch"><span class="label">open timer</span>${tracker === 'meditation' ? `<button class="chip" data-act="gong" style="${gong ? 'background:#E8F4E8;border-color:#E8F4E8;color:#3B7A3B' : ''}">${gong ? '🔔' : '🔕'} gong ${gong ? 'on' : 'off'}</button>` : ''}</div>
    <div class="big">00:00</div>
    <button class="btn dark" data-act="start" data-tracker="${tracker}">${tracker === 'meditation' ? 'start sitting' : WORK[tracker] ? WORK[tracker].start : tracker === 'movement' ? 'start moving' : 'start reading'}</button>
    <span class="muted">${tracker === 'meditation' ? 'counts up until you end it' : 'counts up until you stop it. you can pause.'}</span></div>`;
}
function draft(key, fallback) { return ui.drafts[key] !== undefined ? ui.drafts[key] : fallback; }
const dayField = (k) => `<label class="field">day<input type="date" data-draft="${k}.day" max="${today()}" value="${esc(draft(k + '.day', today()))}"></label>`;
/* Movement fills in the current time on its own; you can change or clear it. */
const nowHM = () => localStr(new Date()).slice(11, 16);
const autoTime = (k) => k === 'movement' || !!WORK[k];
const timeField = (k) => `<label class="field">time ${autoTime(k) ? '' : '(optional)'}<input type="time" data-draft="${k}.time" value="${esc(draft(k + '.time', autoTime(k) ? nowHM() : ''))}"></label>`;
/* Start and end of an entry whose time you typed in. No time given, no times stored. */
function timesFor(day, time, minutes) {
  if (!time) return { start_local: '', end_local: '' };
  const start = new Date(day + 'T' + time + ':00');
  return { start_local: localStr(start), end_local: localStr(new Date(start.getTime() + minutes * 60000)) };
}
function minuteChips(tracker, options) {
  const chosen = Number(draft(tracker + '.minutes', 30));
  return `<div class="label">minutes</div><div class="chips">${options.map((m) => `<button class="chip ${m === chosen ? 'on' : ''}" data-act="pick" data-key="${tracker}.minutes" data-val="${m}">${m}</button>`).join('')}
  <input type="number" inputmode="numeric" min="1" max="1440" data-draft="${tracker}.minutes" placeholder="other" aria-label="other minutes" style="width:90px" value="${options.includes(chosen) ? '' : esc(chosen || '')}"></div>`;
}
function titleField(value, attrs) {
  const titles = [...new Set(Store.all('reading').map((e) => e.title).filter(Boolean))].slice(0, 20);
  return `<label class="field">title<input ${attrs} list="titles" placeholder="what are you reading?" value="${esc(value)}"></label><datalist id="titles">${titles.map((t) => `<option value="${esc(t)}">`).join('')}</datalist>`;
}
function recent(tracker) {
  const list = Store.all(tracker).slice(0, 5);
  if (!list.length) return '';
  return `<div class="label">recent</div><div class="list">${list.map((e) => `<a class="between" href="#edit/${esc(e.id)}"><b style="font-size:15px">${esc(e.activity || e.title || tracker)} · ${e.minutes} min${e.words ? ' · ' + esc(e.words) + ' words' : ''}</b><span class="muted">${shortDay(e.day)}</span></a>`).join('')}</div>
  <a class="link" href="#journal/${tracker}">all ${tracker} entries →</a>`;
}

function meditate() {
  const all = Store.all('meditation');
  const month = today().slice(0, 7);
  const todays = all.filter((e) => e.day === today());
  const n = Store.streak('meditation');
  return `${back('#home', 'today')}<h1>meditation</h1>${runningBanner()}${openTimerCard('meditation')}
  <div class="grid3">${stat('streak', n + (n === 1 ? ' day' : ' days'))}${stat('this month', dur(sum(all.filter((e) => e.day.startsWith(month)))))}${stat('total', dur(sum(all)))}</div>
  <a class="link" style="align-self:flex-end" href="#journal/meditation">every sit + journal →</a>
  <div class="card">${progress('meditation')}${todays.map((e) => entryRow(e)).join('')}</div>
  <div class="card panel"><b>sat without the timer?</b>
    <div class="grid2">${dayField('meditation')}${timeField('meditation')}</div>
    <label class="field">minutes<input type="number" inputmode="numeric" min="1" max="1440" data-draft="meditation.minutes" value="${esc(draft('meditation.minutes', 20))}"></label>
    <label class="field">journal<textarea data-draft="meditation.note" placeholder="how was it?">${esc(draft('meditation.note', ''))}</textarea></label>
    <button class="btn dark" data-act="log" data-tracker="meditation">log sit</button></div>`;
}
const MOVES = ['yoga', 'barre', 'pilates', 'aerial', 'run', 'gym', 'other'];
/* The "what" choice, shared by the hand log and the save screen after a timed session. */
function activityPicker() {
  const kind = draft('movement.activity', 'yoga');
  const own = [...new Set(Store.all('movement').map((e) => e.activity).filter((a) => a && !MOVES.includes(a)))].slice(0, 20);
  const otherBox = kind === 'other' ? `<input data-draft="movement.other" list="activities" aria-label="what did you do?" placeholder="what did you do?" value="${esc(draft('movement.other', ''))}"><datalist id="activities">${own.map((a) => `<option value="${esc(a)}">`).join('')}</datalist>` : '';
  return `<div class="label">what</div><div class="chips">${MOVES.map((k) => `<button class="chip ${k === kind ? 'on' : ''}" data-act="pick" data-key="movement.activity" data-val="${k}">${k}</button>`).join('')}</div>${otherBox}`;
}
function movement() {
  return `${back('#home', 'today')}<h1>movement</h1>${runningBanner()}${openTimerCard('movement')}
  <div class="card">${progress('movement')}</div>
  <div class="card panel"><b>moved without the timer?</b><div class="grid2">${dayField('movement')}${timeField('movement')}</div>${minuteChips('movement', [15, 30, 45, 60, 90])}
    ${activityPicker()}
    <label class="field">note (optional)<textarea data-draft="movement.note" placeholder="how did it feel?">${esc(draft('movement.note', ''))}</textarea></label>
    <button class="btn dark" data-act="log" data-tracker="movement">log movement</button></div>
  ${recent('movement')}`;
}
function reading() {
  return `${back('#home', 'today')}<h1>reading</h1>${runningBanner()}${openTimerCard('reading')}
  <div class="card">${progress('reading')}</div>
  <div class="card panel"><b>read without the timer?</b><div class="grid2">${dayField('reading')}${timeField('reading')}</div>${minuteChips('reading', [10, 20, 30, 45, 60])}
    ${titleField(draft('reading.title', ''), 'data-draft="reading.title"')}
    <label class="field">note (optional)<textarea data-draft="reading.note" placeholder="a line you liked?">${esc(draft('reading.note', ''))}</textarea></label>
    <button class="btn dark" data-act="log" data-tracker="reading">log reading</button></div>
  ${recent('reading')}`;
}

/* ---------- work tab ---------- */
const weekMinutes = (k, ws) => Store.all(k).filter((e) => e.day >= ws && e.day <= addDays(ws, 6)).reduce((s, e) => s + Number(e.minutes || 0), 0);
const hoursLabel = (m) => { if (!m) return ''; const h = Math.round(m / 6) / 10; return h + 'h'; };
function workHome() {
  const d = new Date(), day = today(), ws = weekStart(day), keys = Object.keys(WORK);
  const todayMin = (k) => Store.minutesOn(k, day);
  const total = keys.reduce((s, k) => s + todayMin(k), 0);
  const bar = total ? keys.filter((k) => todayMin(k)).map((k) => `<div style="flex:${todayMin(k)};background:${WORK[k].color}"></div>`).join('') : '';
  const rows = keys.map((k) => `<div class="row" style="padding:12px 0;${k === 'memoir' ? '' : 'border-bottom:1px solid var(--soft)'}"><span class="dot" style="background:${WORK[k].color};width:12px;height:12px"></span>
    <a class="grow" href="#log/${k}" style="display:flex;flex-direction:column;gap:2px"><b style="font-size:16px">${k}</b><span class="muted" style="font-size:13px">${dur(todayMin(k))} today · ${dur(weekMinutes(k, ws))} this week</span></a>
    <button class="btn dark" data-act="start" data-tracker="${k}" style="min-height:44px;padding:0 18px;font-size:14px">start</button></div>`).join('');
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(ws, i));
  const sums = days.map((x) => keys.reduce((s, k) => s + Store.minutesOn(k, x), 0));
  const top = Math.max(60, ...sums);
  const cols = days.map((x, i) => `<div class="${x === day ? 'now' : ''}"><small>${hoursLabel(sums[i])}</small><div class="col">${keys.map((k) => { const m = Store.minutesOn(k, x); return m ? `<div style="height:${Math.max(3, Math.round(m / top * 116))}px;background:${WORK[k].color}"></div>` : ''; }).join('')}</div><span>${'MTWTFSS'[i]}</span></div>`).join('');
  const weekTotal = sums.reduce((a, b) => a + b, 0);
  return `<div><div class="label">${WEEKDAYS[d.getDay()]} · ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}</div>
  <h1 style="font-size:40px">work</h1><span class="muted">time on work and writing. kept apart from your habit rings.</span></div>
  ${runningBanner()}
  <div class="card"><div class="between"><span class="label">today</span><b style="font-size:30px;letter-spacing:-1px">${dur(total)}</b></div>
    <div style="display:flex;height:10px;border-radius:5px;overflow:hidden;gap:2px;background:var(--soft)">${bar}</div>
    <div>${rows}</div></div>
  <div class="card"><div class="between"><span class="label">this week</span><b style="font-size:14px">${dur(weekTotal)}</b></div><div class="weekbars">${cols}</div></div>
  <a class="link" href="#journal/work">every work + writing entry →</a>`;
}
function logPage(k) {
  if (!WORK[k]) k = 'work';
  const t = WORK[k], day = today(), ws = weekStart(day);
  const whats = [...new Set(Store.all(k).map((e) => e.title).filter(Boolean))].slice(0, 20);
  const whatBox = (attrs, value) => `<label class="field">what (optional)<input ${attrs} list="whats" placeholder="${t.hint}" value="${esc(value)}"></label><datalist id="whats">${whats.map((w) => `<option value="${esc(w)}">`).join('')}</datalist>`;
  const words = (attrs, value) => k === 'memoir' ? `<label class="field">words written (optional)<input type="number" inputmode="numeric" min="0" ${attrs} value="${esc(value)}"></label>` : '';
  return `${back('#work', 'work')}<h1>${k}</h1>${runningBanner()}${openTimerCard(k)}
  <div class="grid2">${stat('today', dur(Store.minutesOn(k, day)))}${stat('this week', dur(weekMinutes(k, ws)))}</div>
  <div class="card panel"><b>${t.verb} without the timer?</b><div class="grid2">${dayField(k)}${timeField(k)}</div>${minuteChips(k, [15, 30, 45, 60, 90])}
    ${whatBox('data-draft="' + k + '.title"', draft(k + '.title', ''))}${words('data-draft="memoir.words"', draft('memoir.words', ''))}
    <label class="field">note (optional)<textarea data-draft="${k}.note" placeholder="how did it go?">${esc(draft(k + '.note', ''))}</textarea></label>
    <button class="btn dark" data-act="log" data-tracker="${k}">log ${k}</button></div>
  ${recent(k)}`;
}
const homeOf = (k) => k === 'meditation' ? '#meditate' : k === 'movement' ? '#movement' : WORK[k] ? '#log/' + k : '#reading';

/* ---------- timer ---------- */
/* Time that counts: wall time since the start, minus any pauses (reading can pause). */
const activeMs = (t, now) => Math.max(0, (now || Date.now()) - t.start - (t.pausedTotal || 0) - (t.pausedAt ? (now || Date.now()) - t.pausedAt : 0));
const elapsed = () => Store.data.timer ? Math.floor(activeMs(Store.data.timer) / 1000) : 0;
function timer() {
  const t = Store.data.timer;
  if (!t) { location.replace(Store.data.unsaved ? '#save' : '#home'); return ''; }
  const sit = t.tracker === 'meditation';
  return `<div class="full ${sit ? 'night' : ''}">
    <span class="label">${sit ? 'open sit · ' + (Store.data.settings.gong ? '🔔 gong on' : '🔕 gong off') : t.pausedAt ? t.tracker + ' · paused' : t.tracker}</span>
    <div class="circle" id="clock"${WORK[t.tracker] ? ` style="border-color:${WORK[t.tracker].color}"` : ''}>${clock(elapsed())}</div>
    <div style="display:flex;flex-direction:column;align-items:center;gap:16px">
      <span class="muted">${t.pausedAt ? 'paused. the clock is stopped until you resume.' : 'wakeLock' in navigator ? 'your screen stays on while the timer runs.' : 'it keeps counting even if the screen locks.'}</span>
      ${sit ? '' : `<button class="btn" data-act="pause">${t.pausedAt ? 'resume' : 'pause'}</button>`}
      <button class="btn ${sit ? '' : 'dark'}" data-act="stop">${sit ? 'end sitting' : 'stop ' + t.tracker}</button></div></div>`;
}
function save() {
  const u = Store.data.unsaved;
  if (!u) { location.replace(Store.data.timer ? '#timer' : '#home'); return ''; }
  const sit = u.tracker === 'meditation';
  const secs = Math.round(activeMs(u, u.end) / 1000), mins = Math.max(1, Math.round(secs / 60));
  const verb = sit ? 'sat' : u.tracker === 'movement' ? 'moved' : WORK[u.tracker] ? WORK[u.tracker].verb : 'read';
  const whats = WORK[u.tracker] ? [...new Set(Store.all(u.tracker).map((e) => e.title).filter(Boolean))].slice(0, 20) : [];
  const extra = u.tracker === 'movement' ? activityPicker() : u.tracker === 'reading' ? titleField(u.title || '', 'data-unsaved="title"')
    : WORK[u.tracker] ? `<label class="field">what (optional)<input data-unsaved="title" list="whats" placeholder="${WORK[u.tracker].hint}" value="${esc(u.title || '')}"></label><datalist id="whats">${whats.map((w) => `<option value="${esc(w)}">`).join('')}</datalist>` + (u.tracker === 'memoir' ? `<label class="field">words written (optional)<input type="number" inputmode="numeric" min="0" data-unsaved="words" value="${esc(u.words || '')}"></label>` : '') : '';
  return `<div class="card" style="align-items:center"><span class="label">you ${verb} for</span><div class="big" style="font-size:64px">${clock(secs)}</div><span>log <b>${mins} min</b>?</span></div>
  ${extra}
  <label class="field">${sit ? 'journal' : 'note (optional)'}<textarea data-unsaved="note" style="min-height:150px" placeholder="${sit ? 'how was it? object, distractions, quality, questions' : u.tracker === 'movement' ? 'how did it feel?' : WORK[u.tracker] ? 'how did it go?' : 'a line you liked?'}">${esc(u.note || '')}</textarea></label>
  <div class="row"><button class="btn dark grow" data-act="keep">save</button><button class="btn" data-act="discard">discard</button></div>`;
}

/* Gong: a few decaying sine partials, so there is no audio file to load. */
let audio = null;
function unlockAudio() {
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return;
  if (!audio) audio = new C();
  /* iPhone: play even when the ring/silent switch is on silent, and wake audio after a screen lock. */
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  if (audio.state !== 'running') audio.resume();
}
function gong() {
  if (!audio) return;
  [[196, 0.3], [392.5, 0.35], [529, 0.22], [811, 0.12]].forEach(([f, v]) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2);
    o.connect(g).connect(audio.destination);
    o.start(t); o.stop(t + 2);
  });
}
let wake = null;
async function keepAwake() {
  if (!('wakeLock' in navigator) || !Store.data.timer || document.visibilityState !== 'visible') return;
  try { wake = await navigator.wakeLock.request('screen'); } catch (e) { wake = null; }
}
const letSleep = () => { if (wake) wake.release().catch(() => {}); wake = null; };

/* ---------- shares ---------- */
function platformOf(link) {
  let host = '';
  try { host = new URL(link).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  const map = [['instagram.com', 'instagram'], ['tiktok.com', 'tiktok'], ['substack.com', 'substack'], ['linkedin.com', 'linkedin'], ['lnkd.in', 'linkedin'], ['twitter.com', 'twitter/x'], ['x.com', 'twitter/x'], ['facebook.com', 'facebook'], ['fb.watch', 'facebook'], ['pinterest.com', 'pinterest'], ['pin.it', 'pinterest'], ['reddit.com', 'reddit'], ['threads.net', 'threads'], ['threads.com', 'threads'], ['youtube.com', 'youtube'], ['youtu.be', 'youtube'], ['xiaohongshu.com', 'rednote'], ['xhslink.com', 'rednote']];
  const hit = map.find(([d]) => host === d || host.endsWith('.' + d));
  return hit ? hit[1] : host;
}
function cleanLink(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  try { const u = new URL(s); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : ''; } catch (e) { return ''; }
}
function share() {
  const link = draft('share.link', ''), p = platformOf(cleanLink(link)), n = Store.sharesInWeek(today()), g = Store.goal('share', today());
  return `${back('#home', 'today')}<h1>share a post</h1>
  <div class="card"><label class="field">link to your post<input type="url" inputmode="url" data-draft="share.link" placeholder="https://…" value="${esc(link)}"></label>
  <span class="muted" id="detected">${p ? esc(p) + ' · detected from the link' : ''}</span>
  <label class="field">caption (optional)<textarea data-draft="share.note" placeholder="a line about this post">${esc(draft('share.note', ''))}</textarea></label>
  ${dayField('share')}
  <button class="btn dark" data-act="log" data-tracker="share">save share</button>
  <span class="muted" style="text-align:center">this week so far: ${n} of ${g}</span></div>`;
}
function shares() {
  const all = Store.all('share');
  const platforms = [...new Set(all.map((e) => e.platform).filter(Boolean))];
  const f = platforms.includes(ui.shareFilter) ? ui.shareFilter : 'all';
  const list = all.filter((e) => f === 'all' || e.platform === f);
  return `${back('#home', 'today')}<div class="between"><h1>your shares</h1><a class="btn dark" href="#share">+ share</a></div>
  <div class="grid2">${stat('this week', Store.sharesInWeek(today()) + ' of ' + Store.goal('share', today()))}${stat('all time', all.length + (all.length === 1 ? ' post' : ' posts'))}</div>
  ${platforms.length ? `<div class="chips">${['all', ...platforms].map((p) => `<button class="chip ${p === f ? 'on' : ''}" data-act="shareFilter" data-val="${esc(p)}">${esc(p)}</button>`).join('')}</div>` : ''}
  ${list.map((e) => `<div class="card" style="gap:6px"><div class="between"><span class="tag">${esc(e.platform)} · ${shortDay(e.day)}</span><a class="link" href="${esc(cleanLink(e.link))}" target="_blank" rel="noopener noreferrer">open ↗</a></div>
    ${e.note ? `<span>${esc(e.note)}</span>` : ''}<a class="link" href="#edit/${esc(e.id)}">edit</a></div>`).join('') || '<p class="muted">no shares yet. add your first one.</p>'}`;
}

/* ---------- calendar ---------- */
const thisMonth = () => ui.month || today().slice(0, 7);
function monthCells(month) {
  const [y, m] = month.split('-').map(Number);
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const days = new Date(y, m, 0).getDate();
  const cells = Array(lead).fill('');
  for (let d = 1; d <= days; d++) cells.push(month + '-' + pad(d));
  return cells;
}
function monthHead(title, sub) {
  return `<div class="between"><div><h1>${title}</h1>${sub ? `<span class="muted">${sub}</span>` : ''}</div><div class="row"><button class="chip" aria-label="previous month" data-act="month" data-val="-1">←</button><button class="chip" aria-label="next month" data-act="month" data-val="1">→</button></div></div>`;
}
const dayValue = (tracker, day) => tracker === 'share' ? Store.all('share').filter((e) => e.day === day).length : Store.minutesOn(tracker, day);
function shade(tracker, day, value) {
  if (!value) return '#EFEBE4';
  const goal = tracker === 'share' ? 1 : Store.goal(tracker, day);
  const f = value / goal;
  return TRACKERS[tracker].shades[f < 0.34 ? 0 : f < 0.67 ? 1 : f < 1 ? 2 : 3];
}
const EMOJI = { meditation: '🧘🏻', movement: '🤸🏻', reading: '📖', share: '🤳🏻' };
function calendar(tracker) {
  const month = thisMonth(), [y, m] = month.split('-').map(Number);
  const title = MONTHS[m - 1] + (y === new Date().getFullYear() ? '' : ' ' + y);
  const cells = monthCells(month);
  if (tracker && TRACKERS[tracker]) return trackerCalendar(tracker, month, title, y, cells);
  const cards = Object.entries(TRACKERS).map(([k, t]) => {
    const entries = Store.all(k).filter((e) => e.day.startsWith(month));
    const met = k === 'share' ? 0 : cells.filter((d) => d && dayValue(k, d) >= Store.goal(k, d)).length;
    const total = k === 'share' ? entries.length + (entries.length === 1 ? ' post' : ' posts') : dur(sum(entries));
    const sub = k === 'share' ? Store.sharesInWeek(today()) + ' of ' + Store.goal(k, today()) + ' this week' : 'goal met ' + met + (met === 1 ? ' day' : ' days');
    const grid = cells.map((d) => `<span class="mini" style="background:${!d ? 'transparent' : d > today() ? '#F6F3EE' : shade(k, d, dayValue(k, d))};${d === today() ? 'outline:1.5px solid #1F1D1A;outline-offset:1px' : ''}"></span>`).join('');
    return `<a class="card" href="#calendar/${k}" style="padding:12px;gap:8px"><div class="row" style="gap:6px"><span class="dot" style="background:${t.color}"></span><b style="font-size:14px">${t.label}</b></div><div class="grid7" style="gap:3px">${grid}</div><div><b>${total}</b><br><span class="muted" style="font-size:12px">${sub}</span></div></a>`;
  }).join('');
  return `${monthHead(title)}<div class="grid2">${cards}</div><p class="muted">darker = closer to the goal. tap a tracker to see its full month.</p>`;
}
function trackerCalendar(k, month, title, year, cells) {
  const t = TRACKERS[k];
  const inMonth = ui.calDay && ui.calDay.startsWith(month);
  const sel = inMonth ? ui.calDay : (today().startsWith(month) ? today() : month + '-01');
  const grid = cells.map((d) => {
    if (!d) return '<span></span>';
    const future = d > today(), v = future ? 0 : dayValue(k, d);
    const met = v >= (k === 'share' ? 1 : Store.goal(k, d));
    return `<button class="cell" data-act="calDay" data-val="${d}" style="background:${v ? t.light : future ? '#F6F3EE' : '#EFEBE4'};color:${future ? '#A8A196' : '#1F1D1A'};${d === sel ? 'outline:2px solid #1F1D1A' : ''}"><span>${Number(d.slice(8))}</span><span class="face${met ? '' : ' faded'}" aria-hidden="true">${v ? EMOJI[k] : ''}</span><span>${v && k !== 'share' ? v + 'm' : ''}</span></button>`;
  }).join('');
  const entries = Store.all(k).filter((e) => e.day.startsWith(month));
  const total = k === 'share' ? entries.length + ' posts' : dur(sum(entries));
  const dayEntries = Store.all(k).filter((e) => e.day === sel);
  const href = { meditation: '#meditate', movement: '#movement', reading: '#reading', share: '#shares' }[k];
  return `${back('#calendar', 'all trackers')}${monthHead(t.label, title + ' ' + year)}
  <div class="card" style="padding:14px 10px;gap:6px"><div class="grid7 tag" style="text-align:center">${'MTWTFSS'.split('').map((c) => `<span>${c}</span>`).join('')}</div><div class="grid7">${grid}</div></div>
  <p class="muted" style="font-size:13px">${k === 'share' ? EMOJI[k] + ' a day you shared' : EMOJI[k] + ' goal met · faded = under goal'} · tap a day to see it</p>
  <div class="card"><b>${shortDay(sel)}</b>${dayEntries.map((e) => entryRow(e)).join('') || '<span class="muted">nothing logged</span>'}</div>
  <div class="banner between"><span>this month</span><span>${total}</span></div>
  <a class="btn" href="${href}">${k === 'share' ? 'see your shares' : 'go to ' + t.label}</a>`;
}

/* ---------- journal + edit ---------- */
function entryRow(e, showDate) {
  const t = KINDS[e.tracker];
  const text = e.note || '';
  const long = text.length > 90, open = ui.open[e.id];
  const bits = [e.method === 'timed' ? 'timed' : 'by hand'];
  const when = clockTime(e.start_local);
  const heading = e.title || e.activity || (e.tracker === 'share' ? e.platform : '');
  return `<div class="entry"><div class="row" style="gap:8px"><span class="dot" style="background:${t.color}"></span><b>${e.tracker === 'share' ? 'share' : e.minutes + ' min'}</b><span class="muted">${showDate ? '· ' + shortDay(e.day) : ''}${when ? ' · ' + when : ''}</span><span class="tag">${bits[0]}</span><span class="grow"></span><a class="link noprint" href="#edit/${esc(e.id)}">edit</a></div>
    ${heading || e.words ? `<span style="font-size:13px;font-weight:600;color:${t.color}">${esc(heading)}${e.words ? (heading ? ' · ' : '') + esc(e.words) + ' words' : ''}</span>` : ''}
    ${text ? `<p class="note">${esc(long && !open ? text.slice(0, 88) + '…' : text)}</p>` : ''}
    ${long ? `<button class="link noprint" style="align-self:flex-start" data-act="more" data-val="${esc(e.id)}">${open ? 'show less' : 'read more'}</button>` : ''}</div>`;
}
function journal(filter) {
  const work = !!WORK[filter];
  const keys = work ? Object.keys(WORK) : ['all', 'meditation', 'movement', 'reading'];
  const f = keys.includes(filter) ? filter : 'meditation';
  const list = Store.all(f === 'all' ? null : f).filter((e) => e.tracker !== 'share' && (f !== 'all' || !WORK[e.tracker]));
  const months = [...new Set(list.map((e) => e.day.slice(0, 7)))];
  const sheet = Store.data.settings.sheetUrl;
  return `${work ? back('#work', 'work') : back('#profile', 'profile')}<h1>${work ? 'work log' : 'journal'}</h1><p class="muted">everything you’ve logged, newest first, with your notes.</p>
  <div class="chips noprint">${keys.map((k) => `<a class="chip row ${k === f ? 'on' : ''}" href="#journal/${k}">${k}</a>`).join('')}</div>
  <div class="grid3">${stat('total', dur(sum(list)))}${stat('days', new Set(list.map((e) => e.day)).size)}${stat('with notes', list.filter((e) => e.note).length)}</div>
  <div class="row noprint">${sheet ? `<a class="btn dark grow" href="${esc(sheet)}" target="_blank" rel="noopener noreferrer">open google sheet ↗</a>` : ''}<button class="btn" data-act="print">print / pdf</button></div>
  ${months.map((mo) => {
    const rows = list.filter((e) => e.day.startsWith(mo));
    return `<div><b style="font-size:18px">${MONTHS[Number(mo.slice(5)) - 1]} ${mo.slice(0, 4)}</b> <span class="muted">(${dur(sum(rows))})</span></div><div class="list">${rows.map((e) => entryRow(e, true)).join('')}</div>`;
  }).join('') || '<p class="muted">nothing here yet.</p>'}`;
}
function edit(id) {
  const e = Store.get(id);
  if (!e) return `${back('#home', 'today')}<p>that entry is gone.</p>`;
  const isShare = e.tracker === 'share';
  const when = e.method === 'timed' ? 'timed ' + clockTime(e.start_local) + ' – ' + clockTime(e.end_local) : 'logged by hand ' + (e.logged_at ? shortDay(e.logged_at.slice(0, 10)) + ' ' + clockTime(e.logged_at) : '');
  const timeBox = isShare ? '' : `<label class="field">time (optional)<input type="time" name="time" value="${esc((e.start_local || '').slice(11, 16))}"></label>`;
  return `<button class="back" data-act="back">← back</button><h1>edit ${KINDS[e.tracker].label}</h1>
  <p class="muted">${esc(when)}${e.tz ? ' · ' + esc(e.tz.replace(/_/g, ' ')) : ''}</p>
  <form class="card" data-id="${esc(e.id)}">
    <label class="field">day<input type="date" name="day" required value="${esc(e.day)}"></label>
    ${timeBox}
    ${isShare ? `<label class="field">link<input type="url" name="link" value="${esc(e.link)}"></label>` : `<label class="field">minutes<input type="number" name="minutes" min="1" max="1440" required value="${esc(e.minutes)}"></label>`}
    ${e.tracker === 'reading' ? `<label class="field">title<input name="title" value="${esc(e.title)}"></label>` : ''}
    ${e.tracker === 'movement' ? `<label class="field">what<input name="activity" value="${esc(e.activity)}"></label>` : ''}
    ${WORK[e.tracker] ? `<label class="field">what<input name="title" value="${esc(e.title)}"></label>` : ''}
    ${e.tracker === 'memoir' ? `<label class="field">words written<input type="number" name="words" min="0" value="${esc(e.words)}"></label>` : ''}
    <label class="field">${isShare ? 'caption' : e.tracker === 'meditation' ? 'journal' : 'note'}<textarea name="note" style="min-height:160px">${esc(e.note)}</textarea></label>
    <button class="btn dark" type="submit">save changes</button>
    <button class="btn danger" type="button" data-act="delete" data-val="${esc(e.id)}">delete entry</button>
  </form>`;
}

/* ---------- profile ---------- */
const SYNC_TEXT = { off: 'not connected. entries are saved on this phone only.', syncing: 'syncing…', synced: 'synced to your google sheet.', waiting: 'saved on this phone. will sync when online.', badkey: 'the key was not accepted. check it and connect again.', error: 'the sheet returned an error.', oldscript: 'work entries are waiting: the sheet script needs the new version (see SETUP.md).' };
function profile() {
  const s = Store.data.settings, all = Store.all();
  const first = all.length ? all.reduce((a, e) => e.day < a ? e.day : a, today()) : '';
  const waiting = Object.keys(Store.data.pending).length;
  const goals = Object.entries(TRACKERS).map(([k, t]) => `<div class="row"><span class="dot" style="background:${t.color}"></span><b class="grow" style="font-size:15px">${t.label}</b>
    <button class="chip" aria-label="less" data-act="goal" data-tracker="${k}" data-val="-1">−</button><span style="min-width:96px;text-align:center;font-size:14px;font-weight:600">${Store.goal(k, today())}${t.unit}</span><button class="chip" aria-label="more" data-act="goal" data-tracker="${k}" data-val="1">+</button></div>`).join('');
  const link = (href, label, right) => `<a class="between" href="${href}"><b style="font-size:15px">${label}</b><span class="muted">${right || ''} →</span></a>`;
  return `<div><h1>${esc(s.name || 'profile')}</h1>${first ? `<span class="muted">tracking since ${MONTHS[Number(first.slice(5, 7)) - 1].slice(0, 3)} ${first.slice(0, 4)}</span>` : ''}</div>
  <div class="card"><span class="label">goals</span>${goals}<span class="muted" style="font-size:12px">a new goal counts from today. past days keep their old goal.</span></div>
  <div class="list">${link('#journal/meditation', 'meditation journal')}${link('#shares', 'your shares')}${link('#movement', 'movement history')}${link('#reading', 'reading history')}${link('#journal/work', 'work + writing log')}</div>
  <div class="card"><div class="between"><b style="font-size:15px">gong at start and end</b><button class="chip" data-act="gong">${s.gong ? 'on' : 'off'}</button></div>
    <label class="field">your name<input data-setting="name" value="${esc(s.name)}" placeholder="name"></label></div>
  <div class="card"><span class="label">google sheet</span><span class="muted">${SYNC_TEXT[Store.syncState]}${Store.connected() && waiting ? ' ' + waiting + ' waiting.' : ''}</span>
    ${ui.editSheet || !Store.connected() || Store.syncState === 'badkey' || Store.syncState === 'error' ? `<label class="field">web app url<input data-draft="sheet.url" type="url" placeholder="https://script.google.com/…/exec" value="${esc(draft('sheet.url', s.url))}"></label>
    <label class="field">secret key<input data-draft="sheet.key" type="password" autocomplete="off" value="${esc(draft('sheet.key', s.key))}"></label>
    <button class="btn dark" data-act="connect">connect</button>` : `<button class="link" style="align-self:flex-start" data-act="editSheet">change connection</button>`}
    ${s.sheetUrl ? `<a class="btn" href="${esc(s.sheetUrl)}" target="_blank" rel="noopener noreferrer">open google sheet ↗</a>` : ''}</div>
  <div class="card"><span class="label">your data</span>
    <label class="field">import a journal file (.json)<input type="file" accept=".json,application/json" data-act="import"></label>
    <button class="btn" data-act="backup">download a backup</button>
    ${ui.message ? `<span class="muted">${esc(ui.message)}</span>` : ''}</div>`;
}

/* ---------- router ---------- */
const ROUTES = { home, meditate, movement, reading, work: workHome, log: logPage, timer, save, share, shares, calendar, journal, edit, profile };
/* Work screens get the cooler look and the work tab highlighted. */
function isWorkRoute(route, arg) {
  if (route === 'work' || route === 'log') return true;
  if (route === 'journal') return !!WORK[arg];
  if (route === 'edit') { const e = Store.get(arg); return !!(e && WORK[e.tracker]); }
  if (route === 'timer') return !!(Store.data.timer && WORK[Store.data.timer.tracker]);
  if (route === 'save') return !!(Store.data.unsaved && WORK[Store.data.unsaved.tracker]);
  return false;
}
let current = '';
function render() {
  const [name, arg] = location.hash.replace(/^#/, '').split('/');
  const route = ROUTES[name] ? name : 'home';
  const changed = current !== location.hash;
  current = location.hash;
  const param = arg ? decodeURIComponent(arg) : undefined;
  view.innerHTML = ROUTES[route](param);
  const cool = isWorkRoute(route, param);
  document.body.classList.toggle('cool', cool);
  const full = route === 'timer' || route === 'save' || route === 'share';
  tabsEl.hidden = full; tabsEl.style.display = full ? 'none' : '';
  drawTabs(route, cool);
  if (changed) window.scrollTo(0, 0);
}

/* "other" takes whatever you type; left empty it stays "other". */
function activityName() {
  const kind = draft('movement.activity', 'yoga');
  return kind === 'other' ? draft('movement.other', '').trim() || 'other' : kind;
}

function logByHand(tracker) {
  if (tracker === 'share') {
    const link = cleanLink(draft('share.link', ''));
    if (!link) return alert('Paste the full link to your post first.');
    Store.add({ tracker, day: draft('share.day', today()) || today(), link, platform: platformOf(link), note: draft('share.note', '').trim() });
    ['link', 'note', 'day'].forEach((k) => delete ui.drafts['share.' + k]);
    location.hash = '#shares';
    return;
  }
  const minutes = Math.round(Number(draft(tracker + '.minutes', tracker === 'meditation' ? 20 : 30)));
  const day = draft(tracker + '.day', today()) || today();
  if (!(minutes >= 1 && minutes <= 1440)) return alert('Enter the minutes, between 1 and 1440.');
  if (day > today()) return alert('That day is in the future.');
  const time = draft(tracker + '.time', autoTime(tracker) ? nowHM() : '');
  if (day === today() && time && time > localStr(new Date()).slice(11, 16)) return alert('That time is in the future.');
  Store.add({ tracker, day, minutes, ...timesFor(day, time, minutes), note: draft(tracker + '.note', '').trim(), title: tracker === 'reading' || WORK[tracker] ? draft(tracker + '.title', '').trim() : '', words: tracker === 'memoir' ? String(draft('memoir.words', '')).trim() : '', activity: tracker === 'movement' ? activityName() : '' });
  ['note', 'title', 'day', 'minutes', 'time', 'other', 'words'].forEach((k) => delete ui.drafts[tracker + '.' + k]);
  render();
}

const ACTIONS = {
  start(el) {
    unlockAudio();
    if (!Store.data.timer && !Store.data.unsaved) {
      Store.data.timer = { tracker: el.dataset.tracker, start: Date.now(), tz: timeZone() };
      Store.persist();
      if (el.dataset.tracker === 'meditation' && Store.data.settings.gong) gong();
    }
    location.hash = Store.data.timer ? '#timer' : '#save';
    keepAwake();
  },
  pause() {
    const t = Store.data.timer;
    if (!t || t.tracker === 'meditation') return;
    if (t.pausedAt) { t.pausedTotal = (t.pausedTotal || 0) + Date.now() - t.pausedAt; t.pausedAt = 0; keepAwake(); }
    else { t.pausedAt = Date.now(); letSleep(); }
    Store.persist(); render();
  },
  stop() {
    unlockAudio();
    const t = Store.data.timer;
    if (!t) return;
    Store.data.unsaved = Object.assign({ end: Date.now() }, t);
    const u = Store.data.unsaved;
    if (u.pausedAt) { u.pausedTotal = (u.pausedTotal || 0) + u.end - u.pausedAt; u.pausedAt = 0; }
    Store.data.timer = null;
    Store.persist(); letSleep();
    if (t.tracker === 'meditation' && Store.data.settings.gong) gong();
    location.hash = '#save';
  },
  keep() {
    const u = Store.data.unsaved;
    if (!u) return;
    const start = new Date(u.start), end = new Date(u.end);
    /* Add first: saving starts a sync, which redraws, and the save screen must still exist then. */
    Store.add({ tracker: u.tracker, day: dayStr(start), minutes: Math.max(1, Math.round(activeMs(u, u.end) / 60000)), method: 'timed', start_local: localStr(start), end_local: localStr(end), tz: u.tz || timeZone(), note: (u.note || '').trim(), title: (u.title || '').trim(), words: String(u.words || '').trim(), activity: u.tracker === 'movement' ? activityName() : '' });
    if (u.tracker === 'movement') ['activity', 'other'].forEach((k) => delete ui.drafts['movement.' + k]);
    Store.data.unsaved = null; Store.persist();
    location.hash = homeOf(u.tracker);
  },
  discard() {
    const u = Store.data.unsaved;
    if (!u || !confirm('Discard this session?')) return;
    Store.data.unsaved = null; Store.persist();
    location.hash = homeOf(u.tracker);
  },
  log: (el) => logByHand(el.dataset.tracker),
  pick(el) { ui.drafts[el.dataset.key] = el.dataset.val; render(); },
  gong() {
    const on = !Store.data.settings.gong;
    Store.setSetting('gong', on);
    if (on) { unlockAudio(); gong(); }
    render();
  },
  goal(el) {
    const k = el.dataset.tracker, step = k === 'share' ? 1 : 5;
    Store.setGoal(k, Math.max(step, Store.goal(k, today()) + step * Number(el.dataset.val)));
    render();
  },
  month(el) {
    const [y, m] = thisMonth().split('-').map(Number);
    ui.month = dayStr(new Date(y, m - 1 + Number(el.dataset.val), 1, 12)).slice(0, 7);
    render();
  },
  calDay(el) { ui.calDay = el.dataset.val; render(); },
  more(el) { ui.open[el.dataset.val] = !ui.open[el.dataset.val]; render(); },
  shareFilter(el) { ui.shareFilter = el.dataset.val; render(); },
  editSheet() { ui.editSheet = true; render(); },
  print: () => window.print(),
  back: () => history.length > 1 ? history.back() : (location.hash = '#home'),
  delete(el) {
    if (!confirm('Delete this entry?')) return;
    Store.remove(el.dataset.val);
    ACTIONS.back();
  },
  async connect() {
    const s = Store.data.settings;
    const url = draft('sheet.url', s.url).trim(), key = draft('sheet.key', s.key).trim();
    if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url) || !key) return alert('Paste the web app URL (it ends in /exec) and the secret key.');
    if (url !== s.url) Object.keys(Store.data.entries).forEach((id) => { Store.data.pending[id] = true; });
    s.url = url; s.key = key; Store.persist();
    ui.editSheet = false;
    await Store.sync();
    render();
  },
  backup() {
    const blob = new Blob([JSON.stringify({ name: Store.data.settings.name, entries: Object.values(Store.data.entries), goals: Object.values(Store.data.goals) }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'habit-tracker-backup-' + today() + '.json';
    document.body.appendChild(a); a.click(); a.remove();
  }
};

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('button[data-act]');
  if (el && ACTIONS[el.dataset.act]) { ev.preventDefault(); ACTIONS[el.dataset.act](el); }
});
document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (el.dataset.draft) ui.drafts[el.dataset.draft] = el.value;
  if (el.dataset.unsaved && Store.data.unsaved) { Store.data.unsaved[el.dataset.unsaved] = el.value; Store.persist(); }
  if (el.dataset.setting) { Store.data.settings[el.dataset.setting] = el.value.trim(); Store.persist(); }
  if (el.dataset.draft === 'share.link') { const p = platformOf(cleanLink(el.value)); document.getElementById('detected').textContent = p ? p + ' · detected from the link' : ''; }
});
document.addEventListener('change', async (ev) => {
  const el = ev.target;
  if (el.dataset.setting) return Store.setSetting(el.dataset.setting, el.value.trim());
  if (el.dataset.act !== 'import' || !el.files[0]) return;
  try {
    const added = Store.importData(JSON.parse(await el.files[0].text()));
    ui.message = added ? 'added ' + added + ' entries.' : 'nothing new in that file.';
  } catch (e) { ui.message = 'could not read that file.'; }
  render();
});
document.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const form = ev.target, data = Object.fromEntries(new FormData(form).entries());
  if ('minutes' in data) data.minutes = Math.round(Number(data.minutes));
  if ('link' in data) {
    data.link = cleanLink(data.link);
    if (!data.link) return alert('That link does not look right.');
    data.platform = platformOf(data.link);
  }
  if ('time' in data) {
    const old = Store.get(form.dataset.id), time = data.time;
    delete data.time;
    /* Leave a timed entry's exact start and end alone unless you changed something. */
    if (time !== (old.start_local || '').slice(11, 16) || data.day !== old.day || data.minutes !== Number(old.minutes)) Object.assign(data, timesFor(data.day, time, data.minutes));
  }
  Store.update(form.dataset.id, data);
  ACTIONS.back();
});

window.addEventListener('hashchange', render);
window.addEventListener('online', () => Store.sync());
window.addEventListener('focus', () => Store.sync());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { keepAwake(); Store.sync(); render(); } });
setInterval(() => { const c = document.getElementById('clock'); if (c && Store.data.timer) c.textContent = clock(elapsed()); }, 500);

Store.load();
/* A finished sync redraws, unless you are in the middle of typing. */
Store.onChange = () => { const a = document.activeElement; if (!a || !/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) render(); };
render();
Store.sync();
keepAwake();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

/* Data layer: entries live on the phone first, then sync to the Google Sheet. */
'use strict';
const TRACKERS = {
  meditation: { label: 'meditation', color: '#4352C9', light: '#E3E5F8', shades: ['#E3E5F8', '#A9B0EA', '#7480DC', '#4352C9'], goal: 30, unit: ' min / day' },
  movement: { label: 'movement', color: '#E07A2E', light: '#FBE3D2', shades: ['#FBE3D2', '#F3B78B', '#EA9858', '#E07A2E'], goal: 30, unit: ' min / day' },
  reading: { label: 'reading', color: '#1F8A78', light: '#D6EFEA', shades: ['#D6EFEA', '#93D0C5', '#55AD9E', '#1F8A78'], goal: 30, unit: ' min / day' },
  share: { label: 'shares', color: '#C93A6E', light: '#F8DCE6', shades: ['#F8DCE6', '#E9A2BC', '#D96E95', '#C93A6E'], goal: 3, unit: ' / week' }
};

/* Work trackers: time only, no rings and no goals. They live on the work tab. */
const WORK = {
  work: { label: 'work', color: '#2F7BF6', light: '#DCE9FF', start: 'start work', verb: 'worked', hint: 'project or task' },
  writing: { label: 'writing', color: '#7BC62D', light: '#E7F6CE', start: 'start writing', verb: 'wrote', hint: 'piece or chapter' },
  memoir: { label: 'memoir', color: '#F49AB8', light: '#FDE3EC', start: 'start memoir', verb: 'wrote memoir', hint: 'chapter or section' }
};
const KINDS = Object.assign({}, TRACKERS, WORK);

const pad = (n) => String(n).padStart(2, '0');
const dayStr = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const localStr = (d) => dayStr(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
const parseDay = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const addDays = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return dayStr(d); };
const today = () => dayStr(new Date());
const weekStart = (s) => addDays(s, -((parseDay(s).getDay() + 6) % 7));
const timeZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } };
const newId = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);

const Store = {
  KEY: 'dailyrings.v1',
  data: null,
  syncState: 'off',
  onChange: () => {},

  blank() { return { entries: {}, goals: {}, pending: {}, pendingGoals: {}, settings: { name: '', gong: true, url: '', key: '', sheetUrl: '' }, timer: null, unsaved: null }; },
  load() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { saved = null; }
    const b = this.blank();
    this.data = Object.assign(b, saved || {});
    this.data.settings = Object.assign(this.blank().settings, (saved || {}).settings);
    this.syncState = this.connected() ? 'waiting' : 'off';
  },
  persist() { localStorage.setItem(this.KEY, JSON.stringify(this.data)); },

  all(tracker) {
    return Object.values(this.data.entries)
      .filter((e) => !e.deleted && (!tracker || e.tracker === tracker))
      .sort((a, b) => (b.day + (b.start_local || b.logged_at || '').slice(11)).localeCompare(a.day + (a.start_local || a.logged_at || '').slice(11)) || (b.saved_utc || '').localeCompare(a.saved_utc || ''));
  },
  get(id) { const e = this.data.entries[id]; return e && !e.deleted ? e : null; },

  /* A new entry records when it was logged and in which time zone. */
  add(fields) {
    const now = new Date();
    const e = Object.assign({ id: newId(), day: today(), minutes: 0, method: 'hand', start_local: '', end_local: '', logged_at: localStr(now), tz: timeZone(), saved_utc: now.toISOString(), note: '', title: '', activity: '', link: '', platform: '', words: '', deleted: false }, fields);
    e.updated_at = now.toISOString();
    this.data.entries[e.id] = e;
    this.data.pending[e.id] = true;
    this.persist(); this.sync();
    return e;
  },
  update(id, fields) {
    const e = this.data.entries[id];
    if (!e) return;
    Object.assign(e, fields, { updated_at: new Date().toISOString() });
    this.data.pending[id] = true;
    this.persist(); this.sync();
  },
  remove(id) { this.update(id, { deleted: true }); },

  goal(tracker, day) {
    const list = Object.values(this.data.goals).filter((g) => g.tracker === tracker && g.from <= day).sort((a, b) => a.from.localeCompare(b.from));
    return list.length ? Number(list[list.length - 1].value) : TRACKERS[tracker].goal;
  },
  /* A changed goal applies from today; earlier days keep theirs. */
  setGoal(tracker, value) {
    const from = today(), id = tracker + '@' + from;
    this.data.goals[id] = { id, tracker, from, value, updated_at: new Date().toISOString() };
    this.data.pendingGoals[id] = true;
    this.persist(); this.sync();
  },

  /* Name and gong follow you between devices. They ride in the Goals tab of the sheet,
     as rows with tracker "setting" and the value in the "from" column. */
  setSetting(name, value) {
    const id = 'setting@' + name;
    this.data.settings[name] = value;
    this.data.goals[id] = { id, tracker: 'setting', from: String(value), value: 0, updated_at: new Date().toISOString() };
    this.data.pendingGoals[id] = true;
    this.persist(); this.sync();
  },
  applySettings() {
    const d = this.data, name = d.goals['setting@name'], gong = d.goals['setting@gong'];
    if (name) d.settings.name = name.from;
    if (gong) d.settings.gong = gong.from === 'true';
  },

  minutesOn(tracker, day) { return this.all(tracker).filter((e) => e.day === day).reduce((s, e) => s + Number(e.minutes || 0), 0); },
  sharesInWeek(day) { const a = weekStart(day), b = addDays(a, 6); return this.all('share').filter((e) => e.day >= a && e.day <= b).length; },
  fraction(tracker, day) {
    const v = tracker === 'share' ? this.sharesInWeek(day) : this.minutesOn(tracker, day);
    return Math.min(v / this.goal(tracker, day), 1);
  },
  streak(tracker) {
    const days = new Set(this.all(tracker).map((e) => e.day));
    let d = today(), n = 0;
    if (!days.has(d)) d = addDays(d, -1);
    while (days.has(d)) { n++; d = addDays(d, -1); }
    return n;
  },

  /* Import is safe to run twice: rows keep their ids. */
  importData(obj) {
    if (!obj || !Array.isArray(obj.entries)) throw new Error('This file has no entries in it.');
    let added = 0;
    obj.entries.forEach((e) => {
      if (!e.id || !KINDS[e.tracker] || !/^\d{4}-\d{2}-\d{2}$/.test(e.day) || this.data.entries[e.id]) return;
      this.data.entries[e.id] = Object.assign({ deleted: false, updated_at: e.saved_utc || new Date().toISOString() }, e);
      this.data.pending[e.id] = true;
      added++;
    });
    this.persist();
    if (obj.name && !this.data.settings.name) this.setSetting('name', String(obj.name));
    this.sync();
    return added;
  },

  connected() { return !!(this.data.settings.url && this.data.settings.key); },
  setSync(state) { this.syncState = state; this.onChange(); },

  syncing: null,
  again: false,
  sync() {
    if (!this.connected()) { this.syncState = 'off'; return Promise.resolve(false); }
    if (this.syncing) { this.again = true; return this.syncing; }
    this.syncing = this.runSync().finally(() => {
      this.syncing = null;
      if (this.again) { this.again = false; this.sync(); }
    });
    return this.syncing;
  },
  async runSync() {
    const d = this.data;
    const sent = Object.keys(d.pending).map((id) => d.entries[id]).filter(Boolean).map((e) => Object.assign({}, e));
    const sentGoals = Object.keys(d.pendingGoals).map((id) => d.goals[id]).filter(Boolean).map((g) => Object.assign({}, g));
    this.setSync('syncing');
    try {
      /* text/plain avoids a CORS preflight, which Apps Script cannot answer. */
      const res = await fetch(d.settings.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: d.settings.key, entries: sent, goals: sentGoals }) });
      const out = await res.json();
      if (!out.ok) { this.setSync(out.error === 'bad key' ? 'badkey' : 'error'); return false; }
      this.merge(out, sent, sentGoals);
      /* A sheet script from before the work tab ignores work entries: keep them waiting. */
      this.setSync((out.v || 1) < 2 && sent.some((e) => WORK[e.tracker]) ? 'oldscript' : 'synced');
      return true;
    } catch (e) {
      this.setSync('waiting');
      return false;
    }
  },
  merge(out, sent, sentGoals) {
    const d = this.data;
    const clear = (pending, local, list) => list.forEach((x) => { if (local[x.id] && local[x.id].updated_at === x.updated_at) delete pending[x.id]; });
    clear(d.pending, d.entries, sent.filter((e) => !WORK[e.tracker] || out.v >= 2));
    clear(d.pendingGoals, d.goals, sentGoals);
    (out.entries || []).forEach((e) => { if (!d.pending[e.id]) d.entries[e.id] = e; });
    (out.goals || []).forEach((g) => { if (!d.pendingGoals[g.id]) d.goals[g.id] = g; });
    d.settings.sheetUrl = out.sheetUrl || d.settings.sheetUrl;
    this.applySettings();
    this.persist();
    /* A choice made before settings synced gets sent up once, if the sheet has none. */
    if (!d.goals['setting@name'] && d.settings.name) this.setSetting('name', d.settings.name);
    if (!d.goals['setting@gong'] && !d.settings.gong) this.setSetting('gong', false);
  }
};

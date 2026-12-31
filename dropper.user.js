// ==UserScript==
// @name         Dropper for Twitch
// @namespace    twitch-drops-helper
// @version      5.0.0
// @description  A browser-only Twitch companion for the streams you choose to watch: track credited reward progress, manage campaigns, and collect earned rewards.
// @icon         https://raw.githubusercontent.com/ExtraPotions/Dropper/main/assets/dropper-launcher.svg
// @homepageURL  https://github.com/ExtraPotions/Dropper
// @supportURL   https://github.com/ExtraPotions/Dropper/issues
// @updateURL    https://github.com/ExtraPotions/Dropper/releases/latest/download/dropper.user.js
// @downloadURL  https://github.com/ExtraPotions/Dropper/releases/latest/download/dropper.user.js
// @tag          Twitch
// @tag          Kick
// @tag          Drops
// @tag          Rewards
// @author       expDARE
// @license      MIT
// @match        https://www.twitch.tv/*
// @match        https://player.twitch.tv/*
// @match        https://embed.twitch.tv/*
// @match        https://kick.com/*
// @run-at       document-start
// @noframes
// @grant        unsafeWindow
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_listValues
// @connect      gql.twitch.tv
// @connect      api.github.com
// ==/UserScript==
// Dropper notes: ["The card and the menu are one now, cut from the metal of Dropper's icon. The menu unfolds from the card, news appears in it, and the drop fills up with your reward.","Sync keeps your game order, ignored games, claims and channel lists the same on all your devices, through a small service of your own or a file. One device earns at a time. Off until you set it up under System.","Kick has the same menu and switches as Twitch. A Reset on one of them clears both.","Current Stream is gone; its lock is now Stream Lock in Settings. Your records move into your script manager a week after the update; going back to 4.x after that would lose them."]


// Dropper Manager Metadata
// Description: Track Twitch-credited progress, collect free earned rewards, and manage campaigns while respecting your playback and stream choices.
// Tags: Twitch, Drops, Rewards

// Copyright (c) 2026 expDARE
// MIT License. Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
// associated documentation files (the "Software"), to deal in the Software without restriction, including without
// limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the
// Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
// The above copyright notice and this permission notice shall be included in all copies or substantial portions of
// the Software.
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
// THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
// TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.

(() => {
'use strict';
if (window.top !== window.self) return;
/* What a product keeps. Everything is in the script manager: all tabs share it, and no site can read it there.

   A Reset begins anew under other names: from then on every name has the number of that Reset in front. What stands under
   an older one is read by nobody again, whoever saved it and whenever, and it is deleted: at once, and each time a page
   loads. A page saves nothing more once it sees that there was a Reset. Where that can't be read nothing is saved
   either. And a value that could not be read is not saved over: the new one was made without knowing it. All this holds
   only as long as every name goes through here. */
const ExpKeep = (() => {
  // Made anew by the script itself: in some browsers structuredClone returns an object of the page, out of the script's reach.
  const copy = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  // older: the name an earlier version had for its count of Resets. Tabs that still run that version look there, so it goes
  // along. stays(key): what outlives a Reset.
  function open(id, { older, stays = () => false } = {}) {
    const COUNT = `exp:resets:${id}`, SINCE = `exp:since:${id}`, counts = older ? [COUNT, older] : [COUNT], number = key => Number(GM_getValue(key, 0)) || 0, state = () => [...counts, SINCE].map(number);
    let misses = 0, loaded = null, since = 0, resets = 0, heard = false, refused = null, listed = null, sign = ''; const unknown = new Set(), missed = () => { misses++; };
    try { const now = state(); since = now.at(-1); resets = since || now.reduce((sum, value) => sum + value); loaded = now.join(); } catch {}
    const front = since ? `exp:${since}:` : '', name = key => stays(key) ? key : front + key, before = key => (Number(/^exp:(\d+):/.exec(key)?.[1]) || 0) < number(SINCE);
    // sign: a name that had a value when it was last read or saved. As long as it has one, a list without it is no list.
    const list = () => { const all = GM_listValues(); if (sign && !all.includes(sign) && GM_getValue(sign) !== undefined) throw Error('Not all names'); return all; };
    const names = start => { try { return list().filter(key => key.startsWith(front + start)).map(key => key.slice(front.length)); } catch { missed(); return []; } };
    // A manager that failed may say nothing: then the name is on its list, but has no value. One list does for all that is read in a row.
    const inList = key => { if (typeof GM_listValues !== 'function') return false; if (!listed) { listed = new Set(list()); queueMicrotask(() => { listed = null; }); } return listed.has(key); };
    function read(key, fallback) {
      let value; unknown.add(key);
      try { value = GM_getValue(name(key)); if (value !== undefined) sign = name(key); if (value !== undefined || !inList(name(key))) unknown.delete(key); } catch {}
      if (unknown.has(key)) missed();
      return value ?? fallback;
    }
    // What run() gives, or null when something could not be read on the way: that is not the same as nothing being there.
    function sure(run) { const had = misses, value = run(); return misses === had ? value : null; }
    const outdated = () => { try { return state().join() !== loaded; } catch { return false; } };
    // What is left from before the last Reset. A list without the count is no list.
    function left() { const all = GM_listValues(); if (!all.includes(COUNT)) throw Error('Not all names'); return all.filter(key => before(key) && ![...counts, SINCE].includes(key) && !stays(key)); }
    const sweep = () => { try { left().forEach(key => GM_deleteValue(key)); } catch {} };
    if (since) sweep();
    // Since a Reset this page did not know of, what it saved after it goes as well.
    function refuse() { if (!heard) { heard = true; sweep(); } refused?.(); return false; }
    // True once the value has arrived. Not before a value that could not be read has been read.
    function set(key, value) {
      if (outdated()) return refuse();
      if (unknown.has(key)) return false;
      try { state(); listed = null; GM_setValue(name(key), copy(value)); if (JSON.stringify(GM_getValue(name(key))) !== JSON.stringify(value)) return false; sign = name(key); return true; } catch { return false; }
    }
    // True once it is gone.
    function remove(key) {
      if (outdated()) return refuse();
      try { state(); listed = null; GM_deleteValue(name(key)); if (GM_getValue(name(key)) !== undefined || inList(name(key))) return false; unknown.delete(key); return true; } catch { return false; }
    }
    // Throws when the Reset can't be noted, or the manager doesn't name what it has: then nothing has changed. And when
    // something could not be deleted: it is out of use, but still there.
    function reset() {
      const was = state(), put = values => [...counts, SINCE].forEach((key, index) => { GM_setValue(key, values[index]); if (number(key) !== values[index]) throw Error('Reset not counted'); });
      try { put([...was.slice(0, -1).map(value => value + 1), Math.max(Date.now(), was.at(-1) + 1)]); left(); } catch (error) { try { put(was); } catch {} throw error; }
      sweep(); if (left().length) throw Error('Something is left');
    }
    // name: what a value is called in the manager. resets: the number of the last Reset before the page loaded, 0 when there
    // was none. unread: that could not be read. missed: for a product that reads on its own and could not. onRefused: told of
    // every value that was not saved because of a Reset.
    return Object.freeze({ name, read, set, remove, names, sure, missed, reset, outdated, resets, unread: loaded === null, onRefused(run) { refused = run; } });
  }
  return Object.freeze({ open, copy });
})();

/* The one merge rule of Sync, used by the products and by the sync service (service/), so that every copy ends up the same.

   Records are grouped as { kind: { id: { value, at } } }; at is the device's time of the last change in milliseconds. What was
   removed is noted under _deleted as { "<kind> <id>": { id, at } } and forgotten after 90 days. A record without a time counts
   as 0: it fills a gap and never replaces anything. */
const ExpMerge = (() => {
  const DELETED = '_deleted', KEPT_MS = 90 * 24 * 60 * 60 * 1000, UNSAFE = new Set(['__proto__', 'prototype', 'constructor']);
  const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const stamp = record => Number(record?.at) || 0;
  const names = group => plain(group) ? Object.keys(group).filter(name => !UNSAFE.has(name)) : [];

  // Puts incoming into local; of two with the same time local's stays. changed: whether the result differs from local. When it
  // does not, nothing has to be written, and that keeps two devices from echoing each other.
  function merge(local, incoming, now = Date.now()) {
    const records = Object.create(null), oldest = now - KEPT_MS;
    for (const kind of names(local)) { records[kind] = Object.create(null); for (const id of names(local[kind])) records[kind][id] = local[kind][id]; }
    const deleted = records[DELETED] ||= Object.create(null); let changed = false;
    for (const key of names(incoming?.[DELETED])) {
      const at = stamp(incoming[DELETED][key]); if (at <= oldest || at <= stamp(deleted[key])) continue;
      deleted[key] = { id: key, at }; changed = true;
    }
    for (const kind of names(incoming)) {
      if (kind === DELETED) continue;
      for (const id of names(incoming[kind])) {
        const record = incoming[kind][id], mine = records[kind]?.[id], gone = deleted[kind + ' ' + id], at = stamp(record);
        if (!plain(record) || gone && stamp(gone) >= at || mine && stamp(mine) >= at) continue;
        (records[kind] ||= Object.create(null))[id] = record; changed = true;
      }
    }
    // A record that is not newer than its removal goes; one saved again afterwards stays.
    for (const kind of Object.keys(records)) {
      if (kind === DELETED) continue;
      for (const id of Object.keys(records[kind])) { const gone = deleted[kind + ' ' + id]; if (gone && stamp(records[kind][id]) <= stamp(gone)) { delete records[kind][id]; changed = true; } }
      if (!Object.keys(records[kind]).length) delete records[kind];
    }
    // Forgetting an old removal is not a change worth another round.
    for (const key of Object.keys(deleted)) if (stamp(deleted[key]) <= oldest) delete deleted[key];
    if (!Object.keys(deleted).length) delete records[DELETED];
    return { records, changed };
  }
  return Object.freeze({ DELETED, plain, merge });
})();

/* Sync: the same records on every device that has the same address entered, the address of the person's own sync service
   (service/). Without one it does nothing: nothing is compared, kept or sent.

   A change gets the time it was noticed at, and the later one wins everywhere (merge.js). A device that joins takes what the
   others have agreed on; what only it has is added. Every account has a state of its own: what this device last knew of it.
   Only the records of the account that is signed in are sent and taken; what else the service holds is nobody's removal here.

   ExpSync.create({ id, keep,
     route,                    where the service keeps this product's records, such as '/ward'
     part,                     the name of a second set of the same product: Dropper on Kick
     account(), waiting,       whose records they are, '' while nobody is known, and what is said meanwhile
     kinds,                    { name: { time(value), blank(value, id), fixed } }: the time a record brings along, if it has one;
                               whether it is only a default; and fixed: all ids there are, where the product alone knows them, so
                               that none is ever removed
     read(account),            what the product holds, { name: { id: value } }: without a kind it has nothing saved of, also when
                               it has a default for it, and null instead of it all while that can't be read or saved. What
                               keep could not read is noticed here
     write(account, values, differs)  saves what the devices agreed on, each kind from the oldest change to the newest; differs
                               names the kinds that are not as they were. False when something was not saved
     rows(), leads(), looked() rows of the product's own; whether this tab's report counts more than another's; called with every
                               look, and once when the address is gone }) */
const ExpSync = (() => {
  const { DELETED, plain, merge } = ExpMerge, FIRST_MS = 3000, LOOK_MS = 5000, SOON_MS = 2000, ANSWER_MS = 15000, LATE_MS = 5000, QUICK_MS = 2000, SLACK_MS = 100, REPORT_MS = 5 * 60 * 1000, QUIET_MS = 12 * 60 * 1000, AHEAD_MS = 24 * 60 * 60 * 1000, CLOCK_MS = 60 * 1000, REFUSED = 'The script manager refused to read or save.';
  const ADDRESS = /^https:\/\/[a-z0-9.-]+(:\d+)?(\/[\w.~-]+)*$/i, stamp = record => Number(record?.at) || 0;
  const sorted = value => Array.isArray(value) ? value.map(sorted) : plain(value) ? Object.fromEntries(Object.keys(value).sort().map(key => [key, sorted(value[key])])) : value;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b) || JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
  const random = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, '0')).join('');
  // For a product that has lost what it had: that was not removed. The device joins anew, and everything comes back from the others.
  // False when something of it may still be there. The address and the device's number are read first: a list without one that is there
  // is no list (keep.js).
  const forget = (keep, id, part) => Boolean(keep.sure(() => { for (const what of ['address', 'device']) keep.read(`exp:v1:${id}-sync:${what}`); return keep.names(`exp:v1:${id}-sync:state${part ? '-' + part : ''}:`); })?.every(key => keep.remove(key)));

  function create(options) {
    const { id, keep, route, part, kinds, account } = options, name = what => `exp:v1:${id}-sync:${what}`, own = what => name(part ? `${what}-${part}` : what), product = part ? `${id}-${part}` : id;
    const address = () => String(keep.read(name('address'), '') || ''), place = user => `${own('state')}:${user}`;
    // ahead: by how much this device's clock is before the service's, as far as that is known. Every time given here is the service's.
    // timed: once that is known. due: when the next look is to be; woke: when one came long after that, because the page had been asleep.
    let stopped = true, busy = false, again = false, timer = 0, soon = 0, due = 0, woke = 0, seen = null, told = null, facts = null, ahead = 0, timed = false, fastest = QUICK_MS, self = '', reported = 0, changed = () => {};
    const clock = () => Date.now() - ahead;
    const say = (value, tone, sub) => { told = { value, tone, sub }; changed(); };

    // What the product holds, or null when something of it can't be read: what is missing then was not removed.
    const holds = user => keep.sure(() => options.read(user));
    // Compares what the product holds with what was last known. What is known already is newer than the copy it was made from, even
    // when this device's clock is slow. So is what was removed and is there again: somebody put it back, by an undo or an import.
    // Something new has the time it brings along; else the time of now, or next to none on a device that joins: there it must
    // not beat what the others have agreed on. Nothing comes from the future: a time that is more than most ahead was given while
    // a clock was wrong. That is looked at only when this one has just been compared; else it may be the one that is slow.
    function notice(user, most = Infinity) {
      const [held, saved] = keep.sure(() => [options.read(user), keep.read(place(user), null)]) || []; if (!held) return null;
      const joins = !plain(saved), state = joins ? {} : ExpKeep.copy(saved), now = clock(), after = record => Math.max(now, stamp(record) + 1);
      // The state is there, so a list of names without it is no list.
      if (!joins && !keep.names(place(user)).includes(place(user))) return null;
      let found = false;
      for (const [what, { time, blank, fixed }] of Object.entries(kinds)) {
        const kind = `${user}/${what}`, known = state[kind] ||= {}, have = held[what];
        // Nothing is saved where something was known. That is no removal, which leaves an empty record behind, but for example a Reset
        // of an older version that knows of no Sync. It is forgotten here, and comes back from the others.
        if (!have) { if (Object.keys(known).length) { state[kind] = {}; found = true; } continue; }
        for (const [key, value] of Object.entries(have)) {
          if (known[key] && same(known[key].value, value)) continue;
          const gone = state[DELETED]?.[`${kind} ${key}`];
          known[key] = { value, at: known[key] ? after(known[key]) : gone ? after(gone) : time ? Number(time(value)) || 0 : blank?.(value, key) ? 0 : joins ? 1 : now }; found = true;
        }
        if (!fixed) for (const key of Object.keys(known)) if (!Object.hasOwn(have, key)) { (state[DELETED] ||= {})[`${kind} ${key}`] = { id: `${kind} ${key}`, at: after(known[key]) }; delete known[key]; found = true; }
      }
      for (const group of Object.values(state)) for (const record of Object.values(group)) if (stamp(record) > now + most) { record.at = now; found = true; }
      found ||= joins; return !found || keep.set(place(user), state) ? { state, found } : null;
    }
    // Gives the product what was agreed on; of what is fixed only what this version knows, the rest belongs to a newer one. What
    // the product made of it is what is known from now on, so that it does not look like a change made here. When something was
    // not saved or not removed nothing is remembered, and the next time tries again.
    function take(user, records) {
      const before = holds(user), names = Object.keys(kinds); if (!before) return false;
      const agreed = what => Object.entries(records[`${user}/${what}`] || {}).filter(([key]) => !kinds[what].fixed || kinds[what].fixed.includes(key)).sort(([a, one], [b, other]) => stamp(one) - stamp(other) || (a < b ? -1 : 1));
      const values = Object.fromEntries(names.map(what => [what, Object.fromEntries(agreed(what).map(([key, record]) => [key, record.value]))])), differs = names.filter(what => !same(before[what] || {}, values[what]));
      if (differs.length && !options.write(user, values, differs)) return false;
      const held = differs.length ? holds(user) : before; if (!held) return false;
      if (differs.some(what => Object.keys(held[what] || {}).some(key => !Object.hasOwn(values[what], key)))) return false;
      for (const what of differs) for (const [key, record] of agreed(what)) if (Object.hasOwn(held[what] || {}, key)) record.value = held[what][key];
      return keep.set(place(user), records);
    }
    // From outside: of this account only. A time more than a day ahead would win for good, and what is fixed can't be removed.
    function sane(records, user) {
      const latest = clock() + AHEAD_MS, mine = name => name.startsWith(user + '/'), stays = key => Object.entries(kinds).some(([what, { fixed }]) => fixed && key.slice(0, key.indexOf(' ')).endsWith('/' + what));
      return Object.fromEntries(Object.entries(plain(records) ? records : {}).filter(([kind, group]) => plain(group) && (kind === DELETED || mine(kind))).map(([kind, group]) =>
        [kind, Object.fromEntries(Object.entries(group).filter(([key, record]) => Number.isFinite(record?.at) && record.at >= 0 && record.at <= latest && (kind === DELETED ? mine(key) && !stays(key) : record.value !== undefined)))]));
    }

    // For a file there is no other clock to compare with. A time more than a day ahead would not be taken by anybody.
    function known(user) { const now = user && notice(user, AHEAD_MS); if (!now) throw Error(user ? REFUSED : options.waiting); return now; }
    // A page that was asleep gets an old answer, or its next timer, before it has heard of what other tabs have saved since. It would
    // save what it knew before over that. So it does nothing with it, and looks and asks again a moment later.
    const late = time => Date.now() - time > LATE_MS, wakes = () => { const slept = Boolean(due) && late(due); if (slept) woke = Date.now(); due = 0; return slept; };
    const ask = (method, where, data) => { let limit = 0; return new Promise((resolve, reject) => {
      const since = Date.now(), ends = run => value => late(since + ANSWER_MS) && (since < woke || due && late(due)) ? reject(Object.assign(Error('Asleep'), { asleep: true })) : run(value);
      // A script manager that was started again meanwhile says nothing any more, not even that the time is up.
      limit = setTimeout(ends(() => reject(Error('Timed out'))), ANSWER_MS + LATE_MS);
      GM_xmlhttpRequest({ method, url: address() + where, data, headers: { 'Content-Type': 'application/json' }, anonymous: true, timeout: ANSWER_MS,
        onload: ends(({ status, responseText }) => { fastest = Math.min(fastest, Date.now() - since); try { if (status !== 200) throw Error('Status ' + status); resolve(JSON.parse(responseText)); } catch (error) { reject(error); } }), onerror: ends(() => reject(Error('Not reached'))), ontimeout: ends(() => reject(Error('Timed out'))) });
    }).finally(() => clearTimeout(limit)); }, post = (what, body) => ask('POST', route + what, JSON.stringify(body));
    // The service's time, before anything is noticed or saved. A page hears of what other tabs have saved before it gets the answer to
    // what it asked later, as long as it is awake. An answer that took longer than the fastest on this page may have waited for a page
    // that slept or stood still, however shortly; so it asks again.
    // shortcut: the fifth answer counts, however long it took, and the fastest is measured anew: the connection has become a slower one.
    async function time() { for (let tries = 1; ; tries++) { const since = Date.now(), answer = await ask('GET', '/'); if (Date.now() - since < fastest + SLACK_MS) return answer; if (tries === 5) { fastest = Infinity; return answer; } } }
    const refused = () => say('Not Saved', 'bad', REFUSED);
    async function sync() {
      const user = account(), home = address(); if (stopped || !home) return;
      if (!user) return say('Waiting', 'warn', options.waiting);
      if (busy) { again = true; return; }
      busy = true;
      // After an answer: what time the service has, and whether it is still about the same account and address.
      function current({ now }) {
        const off = Date.now() - now; ahead = Math.abs(off) > CLOCK_MS ? off : 0; timed = true;
        if (stopped || !address()) return false;
        if (account() === user && address() === home) return true;
        again = true; return false;
      }
      try {
        // Its time first: what has changed here gets one now, and nobody knows how long this clock has been wrong.
        if (!current(await time())) return;
        const before = notice(user, CLOCK_MS); if (!before) return refused();
        const answer = await post('/sync', { records: before.state }); if (!plain(answer?.records)) throw Error('Not a sync service');
        if (!current(await time())) return;
        // The product may have saved something meanwhile. The service has everything that was sent, so of two with the same time
        // its record counts: all devices end up with the same one.
        const now = notice(user, CLOCK_MS); if (!now || !take(user, merge(sane(answer.records, user), now.state, clock()).records)) return refused();
        if (now.found) again = true;
        say('Synced ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
      } catch ({ asleep }) {
        if (asleep) { again = true; return; }
        if (account() === user) notice(user); say('Not Reached', 'bad', 'This device keeps working on its own.');
      }
      finally { busy = false; if (again) { again = false; later(); } }
    }
    function later() { clearTimeout(soon); soon = setTimeout(sync, SOON_MS); }

    // The report Diagnostics shows, for the service to keep: at most every five minutes for the device, whichever tab it is from.
    // Where one tab counts more than the others, these send theirs only once that one has gone quiet.
    async function report(now = false) {
      const age = Date.now() - (reported || Number(keep.read(own('reported'), 0)) || 0), every = options.leads?.() === false ? QUIET_MS : REPORT_MS;
      if (stopped || !address() || !now && age >= 0 && age < every) return;
      reported = keep.set(own('reported'), Date.now()) ? 0 : Date.now();
      try { await post('/diagnostics', { device: device(), label: label(), account: account(), report: facts() }); } catch { /* the next one is not far */ }
    }
    // The same one for as long as the page is open, also where it can't be saved: else this device would take itself for another.
    function device() {
      if (!self) { self = String(keep.read(name('device'), '')); if (!/^[a-z0-9]{16,32}$/.test(self)) keep.set(name('device'), self = random()); }
      return self;
    }
    const chosen = () => String(keep.read(name('device-name'), '') || '');
    function kindOfDevice() { const agent = navigator.userAgent || ''; return /iPad/.test(agent) || /Macintosh/.test(agent) && navigator.maxTouchPoints > 1 ? 'iPad' : (agent.match(/iPhone|Android|Windows|Macintosh|CrOS|Linux/) || ['Unknown'])[0]; }
    const label = () => chosen() || kindOfDevice();

    // Changes are looked for while the page is on screen; the first time, and when somebody else has signed in, in any case. Not while the
    // service is being asked for its time for the first time: a change would get the time of a clock that may be wrong.
    function look() {
      clearTimeout(timer); timer = 0; options.looked?.(); if (stopped) return;
      if (!address()) { if (told) { told = null; changed(); } return; }
      const slept = wakes(), next = slept ? FIRST_MS : LOOK_MS; due = Date.now() + next; timer = setTimeout(look, next); const user = account();
      if (user !== seen) { seen = user; sync(); } else if (!slept && !document.hidden && user && (timed || !busy) && notice(user)?.found) later();
      if (!document.hidden || options.leads?.()) report();
    }
    // Shown again, or given an address: at once.
    const afresh = () => { wakes(); seen = null; look(); }, shown = () => { if (!document.hidden) afresh(); };

    return Object.freeze({
      get address() { return stopped ? '' : address(); }, get status() { return told || { value: address() ? 'On' : 'Off' }; }, get chosen() { return chosen(); }, get kindOfDevice() { return kindOfDevice(); },
      rows: () => address() && options.rows?.() || [], post, report, device, label,
      // Only a person changes where the records go: a page can send events of its own to the field.
      use(text, event) {
        if (!event?.isTrusted) return;
        const typed = String(text).trim().replace(/^https?:\/\//i, '').replace(/\/+$/, ''), next = typed && 'https://' + typed;
        if (next && !ADDRESS.test(next)) return say('Not an Address', 'bad');
        if (!(next ? keep.set(name('address'), next) : keep.remove(name('address')))) return refused();
        told = null; afresh();
      },
      call(text) { const next = String(text).replace(/\s+/g, ' ').trim().slice(0, 30); if (next) keep.set(name('device-name'), next); else keep.remove(name('device-name')); },
      // The same records as a file, for devices without a service. True when it brought something new.
      write() { return { product, records: known(account()).state }; },
      read(file) {
        const user = account(), now = known(user);
        if (!plain(file?.records)) throw Error('This is not a sync file.');
        if (file.product !== product) throw Error('This sync file is from another product or site.');
        const next = merge(now.state, sane(file.records, user), clock()); if (!take(user, next.records)) throw Error(REFUSED);
        if (address()) later(); return next.changed;
      },
      start(wired) { ({ report: facts, changed } = wired); stopped = false; document.addEventListener('visibilitychange', shown); timer = setTimeout(look, FIRST_MS); },
      stop() { stopped = true; clearTimeout(timer); clearTimeout(soon); document.removeEventListener('visibilitychange', shown); },
    });
  }
  return Object.freeze({ create, forget });
})();

/* What happens on a page after it has loaded. onAddress tells about every change of the address, whoever made it: sites
   change it without loading a page. onChange tells which elements got or lost children. */
const ExpPage = (() => {
  function onAddress(callback) {
    const undo = []; let last = location.href;
    const look = () => { if (location.href === last) return; last = location.href; callback(last); };
    const on = (target, type) => { target.addEventListener(type, look); undo.push(() => target.removeEventListener(type, look)); };
    on(globalThis, 'popstate'); on(globalThis, 'hashchange');
    // The page's own calls are only seen here: a script manager may keep the script apart from the page.
    if (globalThis.navigation) on(navigation, 'currententrychange');
    else for (const name of ['pushState', 'replaceState']) {
      const original = history[name], wrapped = function (...args) { const result = Reflect.apply(original, this, args); look(); return result; };
      history[name] = wrapped; undo.push(() => { if (history[name] === wrapped) history[name] = original; });
    }
    return () => { for (const step of undo.splice(0)) step(); };
  }
  // In batches of at most 32, and after 8 ms of work the page gets a turn: one task with a whole page's changes froze
  // Reddit for seconds. Changes inside our own elements, or of nothing but them, are not told.
  function onChange(callback) {
    const WAIT = 60, BATCH = 32, WORK = 8, changed = new Set(), own = node => node.nodeType === 1 && node.dataset?.expOwned === '1'; let timer = 0;
    function tell() {
      const from = performance.now(); timer = 0;
      while (changed.size) {
        const roots = []; for (const node of changed) { changed.delete(node); if (node.isConnected) roots.push(node); if (roots.length === BATCH) break; }
        if (roots.length) callback(roots);
        if (changed.size && performance.now() - from >= WORK) { timer = setTimeout(tell, 0); return; }
      }
    }
    const observer = new MutationObserver(records => {
      for (const { target, addedNodes, removedNodes } of records) if (target.nodeType === 1 && !target.closest('[data-exp-owned="1"]') && ![...addedNodes, ...removedNodes].every(own)) changed.add(target);
      if (changed.size && !timer) timer = setTimeout(tell, WAIT);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    return () => { observer.disconnect(); clearTimeout(timer); changed.clear(); };
  }
  return Object.freeze({ onAddress, onChange });
})();

/* The colours a product gives its site: the menu's charcoal, with the product's own colour shaded so that it can be read (4.5:1)
   on the page, on panels and on raised parts. System follows the device while it is chosen. */
const ExpSiteColors = (() => {
  const CHARCOAL = Object.freeze({
    light: Object.freeze({ bg: '#dcdad7', panel: '#ebe9e6', raised: '#d2cfcb', inset: '#d8d5d1', line: '#86807a', text: '#1c1a19', muted: '#57524d', onAccent: '#ffffff' }),
    dark: Object.freeze({ bg: '#141416', panel: '#1d1d20', raised: '#29292d', inset: '#0f0f11', line: '#6c6c74', text: '#ececee', muted: '#a8a8ae', onAccent: '#141416' }),
  });
  const ACCENT = Object.freeze({ dropper: Object.freeze({ light: '#7529d2', dark: '#ae74f6' }), ward: Object.freeze({ light: '#0c653e', dark: '#1fbf7a' }), thread: Object.freeze({ light: '#a62d00', dark: '#ff5414' }) });
  const device = () => matchMedia('(prefers-color-scheme: dark)');
  // choice: light or dark; anything else is the device's.
  function sitePalette(choice, product) {
    const id = choice === 'light' || choice === 'dark' ? choice : 'system', mode = id !== 'system' ? id : device().matches ? 'dark' : 'light';
    return { ...CHARCOAL[mode], accent: ACCENT[product][mode], id, mode };
  }
  // css(palette, scope) returns the styles; scope is a selector that only matches while they are wanted.
  function createSiteColors({ product, css }) {
    const root = document.documentElement, scope = `html[data-exp-site-colors="${product}"]`; let choice = 'system', watching = null, style = null;
    function paint() {
      const palette = sitePalette(choice, product), text = css(palette, scope);
      if (!style?.isConnected) { style = document.createElement('style'); style.id = 'exp-site-colors-' + product; style.dataset.expOwned = '1'; (document.head || root).append(style); }
      if (style.textContent !== text) style.textContent = text;
      root.dataset.expSiteColors = product; root.dataset.expSitePalette = 'charcoal-' + palette.mode;
    }
    const follow = () => { if (choice === 'system') paint(); };
    return Object.freeze({
      apply(next) { choice = next; if (!watching) { watching = device(); watching.addEventListener('change', follow); } paint(); },
      clear() { watching?.removeEventListener('change', follow); watching = null; style?.remove(); style = null; if (root.dataset.expSiteColors === product) { delete root.dataset.expSiteColors; delete root.dataset.expSitePalette; } },
    });
  }
  return Object.freeze({ sitePalette, createSiteColors });
})();

/* Where a closed menu may sit: clear of what a site keeps in place, such as a chat button or the buttons in its header.
   What scrolls under it is not avoided, or it would jump around while the page scrolls. */
const ExpPlace = (() => {
  const CONTROL = 'a[href],button,input,select,textarea,summary,iframe,[role=button],[role=link],[role=menuitem],[role=tab]';
  const CLEAR = 8, STEP = 16;
  const up = node => node.parentElement || (node.parentNode instanceof ShadowRoot ? node.parentNode.host : null);

  // The control at a point, if it stays there while the page scrolls.
  function pinnedAt(x, y, own) {
    let hit = document.elementsFromPoint(x, y).find(node => node !== document.documentElement && node !== document.body && node !== own);
    // A widget in an open shadow root (Allbirds' "Shop Deals") hit-tests as its host: look inside.
    for (let depth = 0, inner; hit?.shadowRoot && depth < 4 && (inner = hit.shadowRoot.elementsFromPoint(x, y).find(node => node.getRootNode() === hit.shadowRoot)); depth++) hit = inner;
    let control = hit; while (control && !control.matches(CONTROL)) control = up(control);
    if (!control) return null;
    let scrolls = false;
    for (let node = control; node && node !== document.body && node !== document.documentElement; node = up(node)) {
      if (node.matches('[role=banner]') || node.matches('header') && !node.parentElement?.closest('article,aside,main,nav,section')) return control;
      const style = getComputedStyle(node), scroller = node !== control && /auto|scroll/.test(style.overflowY) && node.scrollHeight > node.clientHeight;
      // An app that scrolls inside a container covering the whole window: its content is the page.
      if (scroller && node.clientWidth >= innerWidth * .9 && node.clientHeight >= innerHeight * .9) return null;
      scrolls ||= scroller;
      if (style.position === 'fixed') return control;
      // A sticky bar stays put; a tall sticky column (Reddit's sidebar) is page content.
      if (style.position === 'sticky') return node.getBoundingClientRect().height <= innerHeight * .25 ? control : null;
    }
    // A window that never scrolls (Twitch signed out) keeps everything outside its scrolling containers in place.
    const page = document.scrollingElement || document.documentElement;
    return !scrolls && page.scrollHeight <= page.clientHeight + 1 ? control : null;
  }
  // Each sample is a full hit test, so the grid is as coarse as the smallest control worth avoiding allows.
  function controlsUnder(box, own) {
    const found = new Set();
    for (let y = box.top; y <= box.bottom; y += STEP) for (let x = box.left; x <= box.right; x += STEP) if (x >= 0 && y >= 0 && x < innerWidth && y < innerHeight) { const control = pinnedAt(x, y, own); if (control) found.add(control); }
    return [...found].map(node => node.getBoundingClientRect()).filter(rect => rect.width && rect.height);
  }
  // How far a box in the window has to move up (negative) or down to be clear of them: as little as possible, and 0 when it
  // is clear already or there is no such place. own: the element whose place this is; known: boxes a product knows of itself.
  function shift({ left, top, right, bottom }, own, known = []) {
    const wide = { left: left - CLEAR, right: right + CLEAR }, at = by => ({ ...wide, top: top - CLEAR + by, bottom: bottom + CLEAR + by });
    const hits = (by, all) => all.some(box => box.left < wide.right && box.right > wide.left && box.top < at(by).bottom && box.bottom > at(by).top);
    const free = (by, all) => top + by >= CLEAR && bottom + by <= innerHeight - CLEAR && !hits(by, all);
    let blockers = [...known], by = 0;
    for (let round = 0; round < 4; round++) {
      const more = controlsUnder(at(by), own); if (!more.length && !hits(by, known)) return by;
      blockers = blockers.concat(more);
      const places = blockers.flatMap(box => [Math.floor(box.top - bottom - CLEAR), Math.ceil(box.bottom - top + CLEAR)]).filter(next => free(next, blockers));
      if (!places.length) return 0;
      by = places.reduce((best, next) => Math.abs(next) < Math.abs(best) ? next : best);
    }
    return by;
  }
  // Such buttons come and go after a page has loaded. check() runs once changes and scrolling pause, and at most every two
  // seconds while they go on (an endless feed never pauses). It returns whether it found something new: a page that keeps
  // changing but gives the same answer is asked less and less often, down to every four seconds.
  function watch(check) {
    const PAUSE = 300, LIMIT = 2000, REST = 4000;
    let timer = 0, changed = 0, since = 0, last = -REST, gap = 0;
    const poke = () => { changed = performance.now(); if (!timer) { since = changed; timer = setTimeout(look, Math.max(PAUSE, last + gap - changed)); } };
    const look = () => {
      const now = performance.now(), wait = Math.min(changed + PAUSE, since + LIMIT) - now;
      if (wait > 1) { timer = setTimeout(look, wait); return; }
      // A hidden page is not measured at all; its next change after it is shown again is.
      timer = 0; if (document.hidden) return;
      last = now; gap = check() ? 0 : Math.min(REST, Math.max(1000, gap * 2));
    };
    const observer = new MutationObserver(poke); observer.observe(document.documentElement, { childList: true, subtree: true });
    addEventListener('scroll', poke, { passive: true, capture: true }); addEventListener('resize', poke);
    poke();
    return () => { clearTimeout(timer); observer.disconnect(); removeEventListener('scroll', poke, { capture: true }); removeEventListener('resize', poke); };
  }
  return Object.freeze({ shift, watch });
})();

/* The menu: one object per product. Its closed form (Dropper's card, an edge tab) is the top of the open menu, and
   messages are drawers of the same object. A product describes what is in it; only this file touches its DOM.

   describe(state) returns { title, sub, percent, quick, card, drawers }. The state is one of open, tab, card (the top with the
   card's details), line (the top alone) and none; closed() chooses among the last four.
   quick    { icon, label, press }                a button in the top itself, while the menu is closed
   card     { big, small, state, tone, buttons }
   drawer   { id, name, icon, live, rows }        rows may be a function: it is only asked while the drawer is open
   row      { kind, id, label, … }, one of
     switch  on, set(on)                           pick   value, options [value | [value, label]], set(value)
     field   value, placeholder, number, set(text, event)  find   value, placeholder, set(text) with every key
     line    sub, value, tone, bar (0 to 1), buttons; with options (they may be a function) and set(value) the value is a choice
     more    a line with rows and open: its details unfold
     wide    buttons                               text   value, to read and select
     gap
   button   { id, label, tone, press(), disabled, pressed } */
const ExpMenu = (() => {
  const ICONS = Object.freeze({
    gift: '<path d="M4 9h16v3H4zM5.5 12v8h13v-8M12 9v11M12 9C9 9 7.5 7.8 7.5 6.200S9.700 4 12 9c2.300-5 4.500-4.400 4.500-2.800S15 9 12 9Z"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h9M17 17h3M13 5v4M7 10v4M13 15v4"/>',
    pen: '<path d="M5 19l1-4L16.500 4.500l3 3L9 18l-4 1ZM14.500 6.500l3 3"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.500v3M12 17.500v3M3.500 12h3M17.500 12h3M6 6l2.100 2.100M15.900 15.900 18 18M18 6l-2.100 2.100M8.100 15.900 6 18"/>',
    shield: '<path d="M12 3.500 19 6v5.500c0 4.300-2.900 7.400-7 9-4.100-1.600-7-4.700-7-9V6l7-2.500Z"/>',
    bag: '<path d="M5.500 8.500h13l-.800 11.500H6.300L5.500 8.500ZM9 8.500V7a3 3 0 0 1 6 0v1.500"/>',
    feed: '<path d="M4.500 5h15v14h-15zM8 9h8M8 12h8M8 15h5"/>',
    book: '<path d="M12 6.500C10 5 7.500 4.500 4 4.500v13c3.500 0 6 .500 8 2 2-1.500 4.500-2 8-2v-13c-3.500 0-6 .500-8 2Zm0 0v13"/>',
    funnel: '<path d="M4 5h16l-6.200 7.500V19l-3.600-2v-4.500L4 5Z"/>',
    notes: '<path d="M6 3.500h12v17H6zM9 8h6M9 12h6M9 16h4"/>',
    chat: '<path d="M5 5h14a1.500 1.500 0 0 1 1.500 1.500v8A1.500 1.500 0 0 1 19 16h-6.500L8.500 19.500V16H5a1.500 1.500 0 0 1-1.500-1.500v-8A1.500 1.500 0 0 1 5 5Z"/>',
    unchat: '<path d="M7.500 5H19a1.500 1.500 0 0 1 1.500 1.500v8c0 .8-.6 1.400-1.300 1.500M15 16h-2.500L8.500 19.500V16H5a1.500 1.500 0 0 1-1.500-1.500v-8c0-.4.200-.8.400-1M4 3l16 17"/>',
    heart: '<path d="M12 20C5 15.500 3.500 12 3.500 9A4.500 4.500 0 0 1 12 6.700 4.500 4.500 0 0 1 20.500 9c0 3-1.500 6.500-8.500 11Z" fill="currentColor" stroke="none"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
  });
  const MESSAGE_MS = 30000;
  let pulls = 0;

  // One of our own drawings, element by element: some pages allow scripts no markup.
  function drawn(markup) {
    const all = document.createDocumentFragment(), into = [all];
    for (const [, end, tag, attributes, single, words] of markup.matchAll(/<(\/?)([\w-]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>|([^<]+)/g)) {
      if (end) into.pop();
      else if (!tag) { if (words.trim()) into.at(-1).append(words); }
      else {
        const node = document.createElementNS('http://www.w3.org/2000/svg', tag); into.at(-1).append(node); if (!single) into.push(node);
        for (const [, name, value] of attributes.matchAll(/([\w:-]+)="([^"]*)"/g)) if (name !== 'xmlns') node.setAttribute(name, value);
      }
    }
    return all.firstElementChild;
  }
  const icon = name => drawn(`<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`);
  // A cup pull like on an apothecary's chest: back plate, cup, and the shadow under its lip.
  const pull = () => { const id = 'pull' + ++pulls; return drawn(`<svg class="pull" viewBox="0 0 32 14" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--r1)"/><stop offset=".22" stop-color="var(--r2)"/><stop offset=".48" stop-color="var(--r4)"/><stop offset=".6" stop-color="var(--r2)"/><stop offset="1" stop-color="var(--r5)"/></linearGradient></defs><path class="lip" d="M3.500 6.500h25c0 4.200-4.800 6.700-12.500 6.700S3.500 10.700 3.500 6.500Z"/><path class="cup" fill="url(#${id})" d="M2.500.8h27c.7 0 1.200.5 1.200 1.200v1.200c0 5-5.400 7.900-14.700 7.900S1.300 8.200 1.300 3.200V2C1.300 1.300 1.800.8 2.500.8Z"/><path class="glint" d="M4 2.300h24"/></svg>`); };
  const el = (tag, className = '', ...children) => { const node = document.createElement(tag); if (className) node.className = className; if (tag === 'button') node.type = 'button'; node.append(...children); return node; };
  // Every write is compared first: the menu is described again on each change, and most of it stays the same.
  const text = (node, value) => { const next = String(value ?? ''); if (node.textContent !== next) node.textContent = next; };
  const attribute = (node, name, value) => { if (value == null || value === false) { if (node.hasAttribute(name)) node.removeAttribute(name); } else if (node.getAttribute(name) !== String(value)) node.setAttribute(name, value); };
  const hide = (node, hidden) => { if (node.hidden !== Boolean(hidden)) node.hidden = Boolean(hidden); };
  const named = (node, id) => attribute(node, 'id', id || null);

  // Keeps the children of a parent in step with a list of descriptions, reusing what is there.
  function sync(parent, items, keyOf, build, update) {
    const have = new Map([...parent.children].map(node => [node.expKey, node])), used = new Map();
    let at = parent.firstElementChild;
    for (const item of items) {
      let key = keyOf(item); const count = used.get(key) || 0; used.set(key, count + 1); if (count) key += ' ' + count;
      let node = have.get(key);
      if (node) have.delete(key); else { node = build(item); node.expKey = key; }
      node.expItem = item;
      if (node === at) at = at.nextElementSibling; else parent.insertBefore(node, at);
      update(node, item);
    }
    for (const node of have.values()) node.remove();
  }

  const syncButtons = (parent, buttons = []) => sync(parent, buttons.filter(Boolean), button => button.id || button.label, () => el('button', 'btn'), (node, button) => {
    text(node, button.label); named(node, button.id); attribute(node, 'data-tone', button.tone); attribute(node, 'aria-pressed', button.pressed == null ? null : String(Boolean(button.pressed)));
    attribute(node, 'aria-label', button.name); if (node.disabled !== Boolean(button.disabled)) node.disabled = Boolean(button.disabled);
  });

  // The words, value and progress a line and the summary of its details share.
  const LINE = row => [el('span', 'words', el('span'), el('small')), row.options ? CHOICE() : el('em'), el('span', 'btns'), el('i', 'bar', el('i'))];
  const CHOICE = () => el('label', 'pick', el('b'), el('select'));
  function fill(select, list) {
    const options = list.map(option => Array.isArray(option) ? option : [option, option]), listed = JSON.stringify(options);
    if (select.expOptions !== listed) { select.replaceChildren(...options.map(([value, name]) => new Option(name, value))); select.expOptions = listed; }
    return options;
  }
  function updateChoice(node, row, name) {
    const [shown, select] = node.children, later = typeof row.options === 'function';
    // A list given as a function is long: it is filled in when someone goes for it, and stays while they are at it.
    const options = !later ? fill(select, row.options) : select.getRootNode().activeElement === select ? [] : fill(select, [row.value]);
    if (select.value !== String(row.value)) select.value = row.value;
    text(shown, options.find(([value]) => String(value) === String(row.value))?.[1] ?? row.value); attribute(select, 'aria-label', name); named(select, row.id);
    if (select.disabled !== Boolean(row.disabled)) select.disabled = Boolean(row.disabled);
  }
  function updateLine(node, row) {
    const [words, value, buttons, bar] = node.children;
    text(words.firstChild, row.label); text(words.lastChild, row.sub); hide(words.lastChild, !row.sub);
    if (row.options) updateChoice(value, row, row.name || row.label);
    else { text(value, row.value); hide(value, row.value == null || row.value === ''); attribute(value, 'data-tone', row.tone); }
    syncButtons(buttons, row.buttons); hide(buttons, !row.buttons?.length);
    hide(bar, row.bar == null); if (row.bar != null) { const width = Math.round(Math.max(0, Math.min(1, row.bar)) * 1000) / 10 + '%'; if (bar.firstChild.style.width !== width) bar.firstChild.style.width = width; }
  }

  // What is being typed stays until it is done, or belongs to nobody any more: forget, or a row with another owner. Then the field shows
  // what was saved.
  const typed = (input, row) => { if (input.expOwner !== row.owner) { input.expOwner = row.owner; input.expTyping = false; } if (!input.expTyping && input.value !== String(row.value ?? '')) input.value = row.value ?? ''; };

  const KINDS = {
    gap: { build: () => el('div', 'gap'), update() {} },
    switch: {
      build: () => { const button = el('button', 'sw', el('i')); button.setAttribute('role', 'switch'); return el('div', 'row', el('span'), button); },
      update(node, row) {
        const [label, button] = node.children;
        text(label, row.label); attribute(button, 'aria-label', row.label); attribute(button, 'aria-checked', String(Boolean(row.on))); named(button, row.id);
        if (button.disabled !== Boolean(row.disabled)) button.disabled = Boolean(row.disabled);
      },
    },
    pick: {
      build: () => el('div', 'row', el('span'), CHOICE()),
      update(node, row) { text(node.firstChild, row.label); updateChoice(node.lastChild, row, row.label); },
    },
    field: {
      build: () => el('div', 'row', el('span'), el('input')),
      update(node, row) {
        const [label, input] = node.children;
        text(label, row.label); attribute(input, 'aria-label', row.label); attribute(input, 'placeholder', row.placeholder); attribute(input, 'inputmode', row.number ? 'numeric' : null); attribute(input, 'class', row.number ? 'num' : null); named(input, row.id);
        typed(input, row);
      },
    },
    find: {
      build: () => { const input = el('input'); input.type = 'search'; return el('div', 'row find', input); },
      update(node, row) {
        const input = node.firstChild;
        attribute(input, 'aria-label', row.label || row.placeholder); attribute(input, 'placeholder', row.placeholder); named(input, row.id);
        typed(input, row);
      },
    },
    line: { build: row => el('div', 'row line', ...LINE(row)), update(node, row) { updateLine(node, row); if (!row.options) named(node, row.id); } },
    wide: { build: () => el('div', 'row wide'), update(node, row) { syncButtons(node, row.buttons); } },
    text: { build: () => { const node = el('pre', 'row text'); node.tabIndex = 0; return node; }, update(node, row) { text(node, row.value); named(node, row.id); } },
    more: {
      build: row => {
        const summary = el('summary', 'row line', ...LINE({})), rows = el('div', 'rows'), node = el('details', 'more', summary, rows);
        node.open = Boolean(row.open);
        node.addEventListener('toggle', () => { drawMore(node); node.dispatchEvent(new CustomEvent('exp-menu-height', { bubbles: true })); });
        return node;
      },
      update(node, row) { updateLine(node.firstChild, row); named(node, row.id); drawMore(node); },
    },
  };
  const drawMore = node => { if (node.open) drawRows(node.lastChild, node.expItem.rows); };
  const drawRows = (parent, rows) => sync(parent, (typeof rows === 'function' ? rows() : rows || []).filter(Boolean), row => row.kind + (row.options ? '? ' : ' ') + (row.id || row.label || row.placeholder || ''), row => KINDS[row.kind].build(row), (node, row) => KINDS[row.kind].update(node, row));

  // options: { name, mark, describe(state), closed(), place(unit, state): true when it sits somewhere else now, onState(state), drawer, onDrawer(id), actions: [{ icon, label, press }] }
  function create(options) {
    const grip = el('button', 'grip'), mark = el('span', 'mark'), name = el('span'), sub = el('small'), ruler = el('i', 'ruler'), title = el('h2', '', name, sub, ruler), percent = el('b'), actions = el('span', 'acts');
    const quick = el('button', 'quick', el('span')), head = el('header', 'head', grip, mark, title, el('span', 'swap', el('span', 'shut', quick, percent, pull()), actions));
    const edge = el('i', 'bar edge', el('i')), minutes = el('span', 'min', el('b'), el('span')), state = el('em', 'state'), cardButtons = el('span', 'btns');
    const fold = (name, child) => el('div', 'fold ' + name, el('div', '', child));
    const card = fold('f-card', el('section', 'card', minutes, state, cardButtons)), slot = el('div', 'drawers'), drawers = el('div', 'drawers'), messages = fold('f-msg', slot), all = fold('f-menu', drawers);
    const unit = el('article', 'unit', el('div', 'in', head, edge, el('div', 'scroll', card, messages, all)));
    unit.setAttribute('aria-label', options.name); edge.setAttribute('role', 'progressbar'); edge.setAttribute('aria-label', 'Progress');
    let opened = false, shown = null, openDrawer = options.drawer || null, message = null, timer = 0, left = 0, since = 0, measured = '';

    mark.append(typeof options.mark === 'string' ? drawn(options.mark) : options.mark);
    for (const action of [...(options.actions || []), { icon: 'close', label: 'Close Menu', press: () => close(true) }]) {
      const button = el('button', '', icon(action.icon)); button.setAttribute('aria-label', action.label); button.expItem = action; actions.append(button);
    }

    const place = () => options.place?.(unit, unit.dataset.state);
    const choose = id => { openDrawer = id; options.onDrawer?.(id); };
    // How high all of it is once it has unfolded, whatever the window has room for.
    const height = () => [[card, !card.hidden && /card|open/.test(unit.dataset.state)], [messages, unit.hasAttribute('data-msg')], [all, opened]].reduce((sum, [part, out]) => sum + (out ? part.firstElementChild.scrollHeight : 0), 3 + parseFloat(getComputedStyle(unit).getPropertyValue('--head')) + edge.offsetHeight);
    const form = () => opened ? 'open' : options.closed?.() || 'tab';
    function setState() {
      const next = form(), changed = unit.dataset.state !== next;
      if (changed) unit.dataset.state = next;
      attribute(grip, 'aria-label', (opened ? 'Close ' : 'Open ') + options.name + ' Menu'); attribute(grip, 'aria-expanded', String(opened));
      return changed;
    }
    // A name too long for one line gets two, except where the top is a single line. Measured only when something of it has changed.
    function wrap() {
      const now = [unit.dataset.state, name.textContent, percent.textContent, quick.hidden, unit.dataset.size, unit.style.getPropertyValue('--w')].join('|'); if (now === measured || !name.clientWidth) return; measured = now;
      const wide = node => node.getBoundingClientRect().width, long = wide(ruler) > wide(name); if (long !== unit.hasAttribute('data-long')) { unit.toggleAttribute('data-long', long); place(); }
    }
    // The page has changed around it: another place, or another closed form.
    const settle = () => { if (form() !== unit.dataset.state || place()) update(); else wrap(); };
    function update() {
      const changed = setState(); shown = options.describe(unit.dataset.state);
      text(name, shown.title || options.name); text(ruler, name.textContent); text(sub, shown.sub); hide(sub, !shown.sub);
      const share = shown.percent == null ? null : Math.max(0, Math.min(100, shown.percent));
      text(percent, share == null ? '' : Math.floor(share) + '%'); hide(edge, share == null); if (share != null && edge.firstChild.style.width !== share + '%') edge.firstChild.style.width = share + '%';
      attribute(edge, 'aria-valuenow', share == null ? null : Math.floor(share));
      hide(quick, !shown.quick); if (shown.quick) { quick.expItem = shown.quick; if (quick.expIcon !== shown.quick.icon) { quick.expIcon = shown.quick.icon; quick.replaceChildren(icon(quick.expIcon)); } attribute(quick, 'aria-label', shown.quick.label); }
      hide(card, !shown.card);
      if (shown.card) { text(minutes.firstChild, shown.card.big); text(minutes.lastChild, shown.card.small); hide(minutes, !shown.card.big && !shown.card.small); text(state, shown.card.state); attribute(state, 'data-tone', shown.card.tone); syncButtons(cardButtons, shown.card.buttons); }
      openDrawer ??= shown.drawers[0]?.id;
      sync(drawers, shown.drawers, drawer => drawer.id, drawer => {
        const front = el('button', 'front', icon(drawer.icon), el('span'), el('em'), pull());
        const node = el('section', 'drawer', front, el('div', 'body')); node.dataset.drawer = drawer.id; return node;
      }, (node, drawer) => {
        const [front, body] = node.children, on = drawer.id === openDrawer && message?.kind !== 'changelog';
        text(front.children[1], drawer.name); text(front.children[2], drawer.live); attribute(front, 'aria-expanded', String(on)); attribute(node, 'data-open', on ? '' : null); node.style.setProperty('--i', [...drawers.children].indexOf(node));
        if (opened && on) drawRows(body, drawer.rows);
      });
      place(); wrap(); if (changed) options.onState?.(unit.dataset.state);
    }

    function open(drawer) { if (drawer) choose(drawer); if (opened && !drawer) return; opened = true; update(); }
    function close(focus = false) {
      if (!opened) return; opened = false; if (message?.kind === 'changelog') dismiss(); update();
      if (focus) grip.focus({ preventScroll: true });
    }

    // A message is a drawer that is pulled out: { kind, title, version, notes, buttons, stay }. Unless it stays it goes
    // after 30 seconds, and the time stands still while the pointer or the focus is on it.
    const run = () => { clearTimeout(timer); since = performance.now(); timer = setTimeout(dismiss, left); attribute(slot, 'data-held', null); };
    const hold = () => { if (!timer) return; clearTimeout(timer); timer = 0; left -= performance.now() - since; attribute(slot, 'data-held', ''); };
    function say(next) {
      const node = el('section', 'drawer msg'), heading = el('span'), shut = el('button', 'x', icon('close')), list = el('ul', '', ...(next.notes || []).map(note => el('li', '', note))), buttons = el('div', 'btns end');
      message = next; clearTimeout(timer); timer = 0; heading.textContent = next.title; shut.setAttribute('aria-label', 'Close Message'); syncButtons(buttons, next.buttons);
      const front = el('div', 'front', icon('notes'), heading, el('em', '', next.version || ''), shut); front.setAttribute('role', 'heading'); front.setAttribute('aria-level', '3');
      node.setAttribute('data-open', ''); node.setAttribute('role', 'status'); node.append(front, el('div', 'body', list, buttons)); if (!next.stay) node.append(el('i', 'time'));
      slot.replaceChildren(node); attribute(unit, 'data-msg', next.kind || 'note'); if (!next.stay) { left = next.ms || MESSAGE_MS; node.style.setProperty('--left', left + 'ms'); run(); } update();
    }
    // The focus was in the message: it stays in the menu.
    function dismiss() {
      if (!message) return; const old = message, focused = slot.contains(unit.getRootNode().activeElement); message = null; clearTimeout(timer); timer = 0; attribute(unit, 'data-msg', null);
      update(); if (focused) grip.focus({ preventScroll: true }); old.closed?.();
    }

    // Only a person changes something here. A page can reach the menu and press its buttons as well: that counts for nothing.
    unit.addEventListener('click', event => {
      if (!event.isTrusted) return;
      const button = event.target.closest('button'), more = event.target.closest('summary')?.parentElement;
      // What unfolds is there from its first moment on.
      if (!button && more && !more.open) drawRows(more.lastChild, more.expItem.rows);
      if (!button || button.disabled) return;
      if (button === grip) return opened ? close(true) : open();
      if (button.classList.contains('front')) { const id = button.parentElement.expItem.id; if (message?.kind === 'changelog') { choose(id); dismiss(); } else { choose(openDrawer === id ? '' : id); update(); } return; }
      if (button.classList.contains('x')) return dismiss();
      if (button.classList.contains('sw')) { const row = button.parentElement.expItem; row.set(!row.on); return update(); }
      const item = button.expItem; if (item?.press) { event.preventDefault(); item.press(event); update(); }
    });
    unit.addEventListener('change', event => {
      const control = event.target, row = control.closest('.row')?.expItem; control.expTyping = false; if (!event.isTrusted || !row?.set || row.kind === 'find') return;
      row.set(control.value, event); update();
      // A row that took another place has lost the focus on the way.
      if (control.isConnected && control.getRootNode().activeElement !== control) control.focus({ preventScroll: true });
    });
    for (const type of ['pointerdown', 'focusin']) unit.addEventListener(type, event => {
      const select = event.target.matches?.('select') ? event.target : event.target.closest?.('.pick')?.lastChild, row = select?.closest('.row')?.expItem;
      if (typeof row?.options !== 'function') return; const value = select.value; fill(select, row.options()); select.value = value;
    }, true);
    unit.addEventListener('input', event => { const row = event.target.closest('.row')?.expItem; event.target.expTyping = true; if (row?.kind === 'find') { row.set(event.target.value); update(); } });
    unit.addEventListener('focusout', event => { event.target.expTyping = false; });
    unit.addEventListener('exp-menu-height', place);
    // The icon grows and shrinks with the form, and the room beside it with the icon.
    head.addEventListener('transitionend', event => { if (event.target === head || event.target === mark) { measured = ''; wrap(); } });
    slot.addEventListener('pointerenter', hold); slot.addEventListener('focusin', hold);
    for (const type of ['pointerleave', 'focusout']) slot.addEventListener(type, event => { if (message && !message.stay && !timer && !slot.contains(event.relatedTarget)) run(); });
    // Escape takes the last thing that opened: the message, then the menu.
    unit.addEventListener('keydown', event => { if (event.key !== 'Escape' || !message && !opened) return; event.preventDefault(); event.stopPropagation(); if (message) dismiss(); else close(true); });

    // What is being typed was somebody else's.
    function forget() { for (const input of unit.querySelectorAll('input')) input.expTyping = false; update(); }
    return Object.freeze({ element: unit, update, forget, settle, open, close, toggle: () => { if (opened) return close(true); open(); grip.focus({ preventScroll: true }); }, say, dismiss, height, get hasCard() { return !card.hidden; }, get isOpen() { return opened; }, get message() { return message; }, focus: () => grip.focus({ preventScroll: true }) });
  }
  // The build puts menu.css here.
  const css = "/* The look \"Metal\": rim, pulls, switches and progress are cut from the product icon's own metal (ramp r1 to r6), the\n   rest is neutral. Everything a product draws in its menu is one of the parts below; none needs a rule of its own. */\n/* The element it hangs on, out of reach of the page's own styles. */\n:host { all: initial !important; position: fixed !important; top: 0 !important; left: 0 !important; right: auto !important; bottom: auto !important; display: block !important; width: 0 !important; height: 0 !important; min-width: 0 !important; min-height: 0 !important; max-width: none !important; max-height: none !important; margin: 0 !important; padding: 0 !important; border: 0 !important; overflow: visible !important; visibility: visible !important; opacity: 1 !important; pointer-events: auto !important; z-index: 2147483647 !important; isolation: isolate !important; transform: none !important; filter: none !important; clip: auto !important; clip-path: none !important; contain: none !important; content-visibility: visible !important; mix-blend-mode: normal !important; }\n.unit { --e: cubic-bezier(.2,.8,.2,1); --t: .24s; --head: 50px; --row: 34px; --font: 13px; --small: 12px; all: initial; position: fixed; z-index: 1; box-sizing: border-box; display: flex; flex-direction: column; width: var(--w, 340px); max-width: calc(100vw - 16px); max-height: var(--room, calc(100vh - 16px)); padding: 1.5px; border-radius: 14px; color: var(--text); color-scheme: var(--mode); background: linear-gradient(135deg, var(--r1), var(--r2) 9%, var(--r3) 24%, var(--r5) 44%, var(--r2) 58%, var(--r4) 78%, var(--r5)); box-shadow: 0 22px 48px -12px #000a, 0 4px 12px #0005; font: 400 var(--font)/1.35 \"Segoe UI\", system-ui, -apple-system, sans-serif; text-align: left; -webkit-font-smoothing: antialiased; pointer-events: auto; transition: border-radius var(--t) var(--e); }\n/* It glides when its form changes. While it follows the page or a finger it doesn't. */\n.unit[data-moves] { transition: width var(--t) var(--e), right var(--t) var(--e), top var(--t) var(--e), border-radius var(--t) var(--e); }\n.unit[data-size=standard] { --row: 38px; --font: 14px; --small: 13px; }\n.unit[data-size=mini] { --row: 30px; --font: 12px; --small: 11px; }\n.unit * { box-sizing: border-box; }\n.unit [hidden] { display: none !important; }\n.unit { --r1: #ffe3c9; --r2: #ffc285; --r3: #f89167; --r4: #f05442; --r5: #a31b45; --r6: #741236; --deep: #a31b45; }\n.unit[data-product=dropper] { --r1: #f2d9ff; --r2: #e0afff; --r3: #c97bff; --r4: #8b35d6; --r5: #60219d; --r6: #3d116e; --deep: #6420a8; }\n.unit[data-product=ward] { --r1: #f0ffd9; --r2: #caf899; --r3: #9bf04b; --r4: #2db85c; --r5: #1a8045; --r6: #0b5233; --deep: #0f6636; }\n.unit[data-product=thread] { --r1: #ffebd2; --r2: #ffcc8e; --r3: #ff9e3d; --r4: #d94826; --r5: #942d1e; --r6: #571a12; --deep: #a1321c; }\n.unit { --mode: dark; --bg: #141416; --panel: #1d1d20; --inset: #0e0e10; --text: #ececee; --muted: #a8a8ae; --hair: #ffffff12; --edge: #ffffff24; --good: #5fd38d; --bad: #ff8f8f; --warn: #f0c25a; --ink: var(--r3); --tint: var(--r6); --tint-top: 62%; --tint-low: 26%; --lit: #ffffff1c; }\n.unit[data-mode=light] { --mode: light; --bg: #dcdad7; --panel: #ebe9e6; --inset: #d3d0cc; --text: #1c1a19; --muted: #57524d; --hair: #0000001a; --edge: #00000038; --good: #0f6437; --bad: #a3202b; --warn: #7a5200; --ink: var(--deep); --tint: var(--r2); --tint-top: 60%; --tint-low: 24%; --lit: #fffc; box-shadow: 0 18px 34px -14px #0006, 0 3px 8px #0002; }\n\n.unit button, .unit input, .unit select { margin: 0; font: inherit; color: inherit; letter-spacing: inherit; }\n.unit button { cursor: pointer; }\n.unit button:disabled, .unit select:disabled { cursor: default; opacity: .5; }\n.unit svg { display: block; flex: none; width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }\n.unit em { font-style: normal; color: var(--muted); }\n.unit [data-tone=good] { color: var(--good); }\n.unit [data-tone=bad], .unit .btn[data-tone=danger] { color: var(--bad); }\n.unit [data-tone=warn] { color: var(--warn); }\n.unit[data-marks] em[data-tone=good]::before { content: \"✓ \"; }\n.unit[data-marks] em:is([data-tone=bad], [data-tone=warn])::before { content: \"! \"; }\n.unit :focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }\n.in { display: flex; flex-direction: column; min-height: 0; overflow: hidden; border-radius: 12.5px; background: linear-gradient(180deg, color-mix(in oklab, var(--tint) var(--tint-top), var(--bg)), color-mix(in oklab, var(--tint) var(--tint-low), var(--bg)) 52px, var(--bg) 150px); }\n\n/* The top: the icon, the name with the buttons beside it, and a line that runs on under both. Closed, all of it opens the menu; the pull on the right says so. */\n.head { position: relative; flex: none; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 0 10px; align-content: center; align-items: center; width: calc(var(--w, 340px) - 3px); height: var(--head); padding: 0 6px 0 12px; transition: height var(--t) var(--e), padding var(--t) var(--e); }\n.head > :not(.grip) { position: relative; pointer-events: none; }\n.grip { position: absolute; inset: 0; padding: 0; border: 0; border-radius: 12px; background: none; }\n.unit .grip:focus-visible { outline-offset: -3px; }\n.mark { grid-row: 1 / 3; margin-block: -20px; width: 34px; height: 34px; transition: width var(--t) var(--e), height var(--t) var(--e); }\n.unit .mark > * { display: block; width: 100%; height: 100%; }\n.head h2 { display: contents; font-size: calc(var(--font) + 1.5px); font-weight: 650; line-height: 1.25; }\n.head h2 > * { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.head h2 > .ruler { position: absolute; visibility: hidden; font-style: normal; }\n/* A name too long for one line gets two, except where the top is a single line. */\n.unit[data-long]:not([data-state=line], [data-state=tab]) { --head: 69px; }\n.unit[data-long]:not([data-state=line], [data-state=tab]) h2 > span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; white-space: normal; overflow-wrap: anywhere; }\n.head h2 > small { grid-area: 2 / 2 / auto / 4; margin-top: 1px; font-size: calc(var(--small) + .5px); font-weight: 400; color: var(--muted); }\n.swap { grid-area: 1 / 3; display: grid; justify-items: end; align-items: center; margin-block: -22px; }\n.swap > * { grid-area: 1/1; transition: opacity .16s, visibility 0s; }\n.shut { display: flex; align-items: center; gap: 10px; padding-right: 8px; }\n.shut b { font-size: calc(var(--font) + 3px); font-weight: 650; font-variant-numeric: tabular-nums; }\n.acts { display: flex; justify-content: end; }\n.unit .quick { position: relative; display: grid; place-items: center; width: 32px; height: 34px; margin: 0 -4px; padding: 0; border: 0; border-radius: 6px; background: none; opacity: .75; pointer-events: auto; }\n.quick:hover { opacity: 1; background: color-mix(in srgb, var(--text) 10%, transparent); }\n.acts button { position: relative; display: grid; place-items: center; width: 32px; height: 36px; padding: 0; border: 0; border-radius: 6px; background: none; opacity: .75; pointer-events: auto; }\n.acts button:hover { opacity: 1; background: color-mix(in srgb, var(--text) 10%, transparent); }\n.unit:not([data-state=open]) .acts, .unit[data-state=open] .shut { opacity: 0; visibility: hidden; }\n.pull { width: 32px !important; height: 14px !important; stroke: none !important; }\n.pull .lip { fill: #000; opacity: .55; }\n.pull .glint { stroke: #fff; stroke-opacity: .75; stroke-width: 1; }\n.unit[data-mode=light] .pull .lip { opacity: .28; }\n\n.bar { display: block; height: 5px; border-radius: 2.5px; overflow: hidden; background: var(--inset); box-shadow: inset 0 1px 2px #0007; }\n.bar > i { display: block; height: 100%; border-radius: inherit; background: linear-gradient(180deg, #fff6, #fff0 50%, #0003), linear-gradient(90deg, var(--r5), var(--r4) 35%, var(--r3) 85%, var(--r1)); }\n.edge { flex: none; border-radius: 0; }\n.edge > i { border-radius: 0 2.5px 2.5px 0; }\n\n/* What unfolds: the card's details, a message, the drawers. */\n.fold { display: grid; grid-template-rows: 0fr; visibility: hidden; transition: grid-template-rows var(--t) var(--e), visibility 0s var(--t); }\n.fold > div { min-height: 0; overflow: hidden; }\n.unit:is([data-state=card], [data-state=open]) .f-card, .unit[data-msg] .f-msg, .unit[data-state=open] .f-menu { grid-template-rows: 1fr; visibility: visible; transition: grid-template-rows var(--t) var(--e), visibility 0s; }\n/* Everything below the top scrolls together, so a low window still reaches all of it. It has its full width at once:\n   while the menu widens nothing wraps anew, and its height is known from the start. */\n.scroll { width: calc(var(--w, 340px) - 3px); min-height: 0; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: thin; }\n.card { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px 12px; padding: 10px 12px 11px; }\n.min { font-variant-numeric: tabular-nums; color: var(--muted); }\n.min b { margin-right: 4px; font-size: calc(var(--font) + 6px); font-weight: 650; color: var(--text); }\n.state { margin-right: auto; font-weight: 600; }\n.unit .state:not([data-tone]) { color: var(--ink); }\n\n.drawers { display: flex; flex-direction: column; gap: 6px; padding: 8px; }\n.unit[data-msg] .f-menu .drawers { padding-top: 0; }\n.f-menu .drawer { opacity: 0; transform: translateY(-10px); transition: opacity .14s, transform .14s; }\n.unit[data-state=open] .f-menu .drawer { opacity: 1; transform: none; transition: opacity .12s calc(var(--i) * 24ms), transform var(--t) calc(var(--i) * 24ms) var(--e); }\n.front { position: relative; display: flex; align-items: center; gap: 10px; width: 100%; height: calc(var(--row) + 8px); padding: 0 12px; border: 0; border-radius: 8px; background: linear-gradient(180deg, color-mix(in srgb, var(--text) 5%, var(--panel)), var(--panel) 60%, color-mix(in srgb, #000 12%, var(--panel))); box-shadow: inset 0 1px 0 var(--lit), inset 0 0 0 1px var(--hair), 0 1px 2px #0006; text-align: left; font-size: calc(var(--font) + .5px) !important; font-weight: 600 !important; }\n.unit[data-mode=light] .front { box-shadow: inset 0 1px 0 var(--lit), inset 0 0 0 1px #0000001f, 0 1px 2px #0002; }\nbutton.front:hover { background: color-mix(in srgb, var(--text) 8%, var(--panel)); }\n.front > span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.front em { font-size: var(--font); font-weight: 400; }\n.front > svg:first-child { color: var(--ink); }\n[data-open] > .front, [data-open] > button.front:hover { border-radius: 8px 8px 0 0; background: linear-gradient(180deg, color-mix(in oklab, var(--r4) 46%, var(--panel)), color-mix(in oklab, var(--r5) 46%, var(--panel))); }\n.unit[data-mode=light] [data-open] > .front { background: linear-gradient(180deg, color-mix(in oklab, var(--r3) 42%, var(--panel)), color-mix(in oklab, var(--r4) 30%, var(--panel))); }\n[data-open] > .front > svg:first-child { color: var(--r2); }\n.unit[data-mode=light] [data-open] > .front > svg:first-child { color: var(--deep); }\n[data-open] > .front em { color: inherit; opacity: .85; }\n[data-open] > .front .cup { fill: var(--r1); }\n[data-open] > .front .pull { transform: translateY(1px); }\n.body { padding: 6px 12px 8px; border-radius: 0 0 8px 8px; background: var(--inset); box-shadow: inset 0 7px 9px -7px #000a, inset 0 0 0 1px var(--hair); }\n.unit[data-mode=light] .body { box-shadow: inset 0 7px 9px -7px #0004, inset 0 0 0 1px #00000014; }\n.drawer:not([data-open]) > .body { display: none; }\n\n/* Rows. */\n.row { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: var(--row); padding: 3px 0; border-bottom: 1px solid var(--hair); }\n.row > span:first-child { min-width: 0; overflow-wrap: anywhere; }\n.row:last-child, .row:has(+ .gap), .more:last-child:not([open]) > .row { border-bottom: 0; }\n.gap { height: 10px; }\n.btns { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }\n.btn { min-height: calc(var(--row) - 8px); padding: 0 11px; border: 1px solid var(--edge); border-radius: 6px; background: color-mix(in srgb, var(--text) 6%, transparent); white-space: nowrap; }\n.btn:hover:not(:disabled) { background: color-mix(in srgb, var(--text) 13%, transparent); }\n.btn[aria-pressed=true] { border-color: var(--ink); background: color-mix(in srgb, var(--ink) 22%, transparent); }\n.btn[data-tone=danger] { border-color: color-mix(in srgb, var(--bad) 45%, transparent); }\n.btn[data-tone=main] { border-color: transparent; font-weight: 600; color: var(--r6); background: linear-gradient(180deg, var(--r2), var(--r3)); }\n.unit[data-mode=light] .btn[data-tone=main] { color: #fff; background: var(--deep); }\n.text { display: block; max-height: 240px; margin: 4px 0; padding: 8px; border: 1px solid var(--hair); border-radius: 6px; overflow: auto; font: var(--small)/1.45 ui-monospace, Consolas, monospace; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; }\n.wide { flex-wrap: wrap; gap: 6px; border: 0; }\n.wide .btn { flex: 1; min-height: calc(var(--row) - 5px); }\n.line { flex-wrap: wrap; gap: 5px 10px; }\n/* Where a name would get less than this, the buttons go below it. */\n.line .words { flex: 1 1 8em; }\n.line .btns { margin-left: auto; }\n.line small { display: block; font-size: var(--small); color: var(--muted); }\n.line em { text-align: right; font-variant-numeric: tabular-nums; }\n.line .bar { order: 1; flex: 0 0 100%; margin-bottom: 4px; }\n.pick { position: relative; display: flex; align-items: center; gap: 7px; min-width: 0; cursor: pointer; }\n.pick b { font-weight: 400; text-align: right; }\n.pick::after, summary::after { content: \"\"; flex: none; width: 6px; height: 6px; margin: -3px 2px 0 0; border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); opacity: .8; }\n.pick select { position: absolute; inset: -6px 0; width: 100%; opacity: 0; cursor: pointer; }\n.pick:has(select:focus-visible) { outline: 2px solid var(--ink); outline-offset: 4px; border-radius: 4px; }\n.pick:has(select:disabled) { opacity: .5; }\n.unit input { width: 55%; min-width: 0; height: calc(var(--row) - 8px); padding: 0 8px; border: 1px solid var(--edge); border-radius: 6px; background: var(--inset); }\n.unit input:placeholder-shown { text-overflow: ellipsis; }\n.unit input.num { width: 64px; text-align: right; }\n.unit input::placeholder { color: var(--muted); opacity: 1; }\n.find { border: 0; }\n.find input { width: 100%; height: calc(var(--row) - 4px); }\n.sw { flex: none; position: relative; width: 38px; height: 22px; padding: 0; border: 0; border-radius: 6px; background: color-mix(in srgb, var(--text) 20%, transparent); }\n.sw i { position: absolute; top: 4px; left: 4px; width: 14px; height: 14px; border-radius: 3.5px; background: var(--text); transition: transform .16s var(--e); }\n.sw[aria-checked=true] { background: linear-gradient(180deg, #fff4, #fff0 50%, #0002), linear-gradient(90deg, var(--r4), var(--r3)); }\n.sw[aria-checked=true] i { transform: translateX(16px); background: linear-gradient(90deg, #fff 0 50%, var(--r1) 50%); box-shadow: 0 0 0 1px var(--r5), 0 1px 2px #0006; }\n.unit[data-mode=light] .sw[aria-checked=true] { background: linear-gradient(180deg, #fff3, #fff0 50%, #0002), linear-gradient(90deg, var(--r5), var(--r4)); }\n/* A finger gets more than is drawn, but never what belongs to the neighbour. */\n.sw::before { content: \"\"; position: absolute; inset: -6px; }\n.acts button::before, .quick::before { content: \"\"; position: absolute; inset: -6px 0; }\nsummary { position: relative; list-style: none; cursor: pointer; }\nsummary::-webkit-details-marker { display: none; }\nsummary::after { margin: 0 3px; transform: rotate(-45deg); transition: transform .16s; }\ndetails[open] > summary::after { transform: rotate(45deg); }\n/* A row with buttons has no room for the arrow at its end: it stands before the name. */\nsummary:has(> .btns:not([hidden]))::after { position: absolute; left: -17px; top: calc(50% - 4px); }\n.rows { padding-left: 14px; }\n\n/* A message is a drawer that is pulled out; the line at its foot is the time it has left. */\n.msg { position: relative; }\n.msg .front { cursor: default; }\n.x { position: relative; display: grid; place-items: center; width: 30px; height: 30px; margin-right: -6px; padding: 0; border: 0; border-radius: 6px; background: none; opacity: .8; }\n.x:hover { opacity: 1; background: #8883; }\n.msg ul { margin: 4px 0 10px; padding: 0; list-style: none; line-height: 1.45; }\n.msg li { position: relative; padding: 3px 0 3px 15px; }\n.msg li::before { content: \"\"; position: absolute; left: 1px; top: 10px; width: 6px; height: 6px; border-radius: 2px; background: var(--ink); }\n.end { padding-bottom: 4px; }\n/* In a low window the notes scroll, and the buttons under them stay in view. */\n@media (max-height: 420px) { .msg ul { max-height: max(3em, calc(var(--room, 100vh) - 160px)); overflow: hidden auto; } }\n.time { position: absolute; left: 8px; right: 8px; bottom: 0; height: 2px; border-radius: 1px; background: var(--ink); transform-origin: left; animation: time var(--left) linear forwards; }\n[data-held] .time { animation-play-state: paused; }\n@keyframes time { to { transform: scaleX(0); } }\n\n/* A low, wide window: the top stays where it is and the drawers unfold beside it, over the window's whole height. */\n.unit[data-low][data-state=open] { width: calc(var(--w, 340px) * 2); height: var(--room); }\n.unit[data-low][data-state=open] .in { flex: 1; display: grid; grid-template: \"menu head\" auto \"menu edge\" auto \"menu card\" auto \"menu msg\" minmax(0, 1fr) / minmax(0, 1fr) var(--w, 340px); }\n.unit[data-low][data-state=open] .scroll { display: contents; }\n.unit[data-low][data-state=open] .head { grid-area: head; justify-self: end; }\n.unit[data-low][data-state=open] .edge { grid-area: edge; }\n.unit[data-low][data-state=open] .f-card { grid-area: card; }\n.unit[data-low][data-state=open] .f-msg { grid-area: msg; overflow: hidden auto; }\n.unit[data-low][data-state=open] .f-menu { grid-area: menu; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: thin; border-right: 1px solid var(--hair); }\n.unit[data-low][data-state=open] .f-menu > div { overflow: visible; }\n\n/* The left edge of the open menu can be pulled. */\n.side { position: absolute; inset: 0 auto 0 0; width: 7px; cursor: ew-resize; touch-action: none; }\n.side::after { content: \"\"; position: absolute; inset: 14px auto 14px 2px; width: 3px; border-radius: 1.5px; }\n.side:hover::after, .side:focus-visible::after { background: var(--ink); }\n.unit .side:focus-visible { outline: none; }\n\n/* For fingers everything is larger. A field with smaller letters than 16px makes an iPad zoom into the page. */\n@media (pointer: coarse) {\n  .unit { --row: 42px; }\n  .unit[data-size=standard] { --row: 46px; }\n  .unit[data-size=mini] { --row: 38px; }\n  .unit :is(input, select) { font-size: 16px; }\n  .unit input.num { width: 76px; }\n  .unit .quick, .acts button { width: 38px; }\n  .acts button::before, .quick::before { inset: 0 0 -12px; }\n  .x { width: 40px; height: 40px; }\n  .sw { width: 46px; height: 28px; }\n  .sw i { width: 20px; height: 20px; }\n  .sw[aria-checked=true] i { transform: translateX(18px); }\n  .side { width: 12px; }\n}\n\n/* A tab on the window's edge that widens into the top of the menu. */\n.unit[data-state=tab]:not([data-msg]) { width: 34px; padding-right: 0; border-radius: 12px 0 0 12px; }\n.unit[data-state=tab]:not([data-msg]) .in { border-radius: 10.5px 0 0 10.5px; }\n.unit[data-state=tab]:not([data-msg]) { --head: 41px; }\n.unit[data-state=tab]:not([data-msg]) .head { padding-left: 3px; }\n.unit[data-state=tab]:not([data-msg]) .mark { width: 27px; height: 27px; }\n.unit[data-state=tab]:not([data-msg]) :is(h2, .swap, .edge) { visibility: hidden; }\n/* A finger moves the closed menu, not the page under it. */\n.unit:not([data-state=open]) .grip { touch-action: none; }\n.unit[data-state=none]:not([data-msg]) { display: none; }\n/* The top alone, as high with progress as without. */\n.unit[data-state=line] { --head: 36px; }\n.unit[data-state=line]:has(> .in > .edge[hidden]) { --head: 41px; }\n.unit[data-state=line] .mark { width: 28px; height: 28px; }\n.unit[data-state=line] .shut b { font-size: calc(var(--font) + 2px); }\n.unit[data-state=line] .acts { width: 0; }\n.unit[data-state=line] .shut .pull { translate: 0 2px; }\n.unit[data-state=line] .quick { height: 20px; }\n.unit[data-state=line] .quick::before { inset: 0 0 -16px; }\n/* One of the site's own menus is open over it. */\n.unit[inert] { opacity: 0; }\n\n/* Nothing moves: what would unfold is there at once, and a message goes without showing the time it has left. */\n.unit[data-still], .unit[data-still] * { transition: none !important; }\n.unit[data-still] .time { display: none; }\n@media (prefers-reduced-motion: reduce) { .unit, .unit * { transition: none !important; } .time { display: none; } }\n@media (forced-colors: active) { .unit, .front, .body, .sw, .btn { border: 1px solid; } .sw[aria-checked=true] { background: Highlight; } .bar > i { background: Highlight; } }";
  return Object.freeze({ create, drawn, icon, ICONS, css });
})();

/* New versions: asks GitHub for the newest release, remembers which news were shown and which version ran last.
   Everything is in the script manager. The request goes without cookies and says nothing about the person. */
const ExpUpdates = (() => {
  const EVERY = 12 * 60 * 60 * 1000, LEASE = 30 * 1000, SHOWN = 20, VERSION = /^\d+\.\d+\.\d+$/;
  // Whether version a came after version b.
  function later(a, b) {
    const [one, other] = [a, b].map(version => String(version).split('.').map(Number)), at = one.findIndex((part, index) => part !== other[index]);
    return at >= 0 && one[at] > other[at];
  }
  // The first section of a release's text: its bullets, and whether the heading says "(quiet)".
  function details(body, version) {
    const [heading = '', ...lines] = (String(body || '').split(/^## +/m)[1] || '').split(/\r?\n/);
    const notes = lines.map(line => line.match(/^\s*[-*]\s+(.+)/)?.[1].replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[`*_]/g, '').trim().slice(0, 220)).filter(Boolean).slice(0, 4);
    return { details: notes, quiet: heading.replace(/^v/, '').startsWith(version) && /\(quiet\)\s*$/.test(heading) };
  }
  function create({ id, version, repository, enabled, keep }) {
    const { read, set: write } = keep;
    const cache = `exp:v3:${id}:update-cache`, shown = `exp:v3:${id}:notices-shown`, ran = `exp:v3:${id}:installed-version`;
    const page = `https://github.com/${repository}/releases`, result = (state, name) => ({ state: name, latest: state.latest || '', details: state.details || [], quiet: Boolean(state.quiet), available: Boolean(state.latest && later(state.latest, version)), installUrl: `${page}/latest/download/${id}.user.js` });
    const request = () => new Promise((resolve, reject) => GM_xmlhttpRequest({ method: 'GET', url: `https://api.github.com/repos/${repository}/releases/latest`, anonymous: true, timeout: 10000, headers: { Accept: 'application/vnd.github+json', 'Cache-Control': 'no-cache' },
      onload: answer => answer.status === 200 ? resolve(answer.responseText) : reject(Error('HTTP ' + answer.status)), onerror: () => reject(Error('Network')), ontimeout: () => reject(Error('Timeout')) }));
    async function check(force = false) {
      if (!enabled() && !force) return result({}, 'disabled');
      // The first check of a version starts afresh: what the last one knew was about an older script.
      let state = read(cache, {}); if (state.for !== version) state = { for: version };
      const now = Date.now();
      if (!force && state.busy > now) return result(state, 'checking');
      if (!force && now - (state.at || 0) < EVERY) return result(state, 'known');
      write(cache, { ...state, at: now, busy: now + LEASE });
      try {
        const answer = JSON.parse(await request()), latest = String(answer.tag_name || '').replace(/^v/, ''); if (!VERSION.test(latest)) throw Error('Version');
        state = { for: version, at: Date.now(), latest, ...details(answer.body, latest) }; write(cache, state); return result(state, 'checked');
      } catch { write(cache, { ...state, at: now, busy: 0 }); return result(state, 'failed'); }
    }
    // True the first time a piece of news is claimed, in whichever tab.
    function claim(news) { const list = read(shown, []), had = Array.isArray(list) ? list : []; if (had.includes(news)) return false; write(shown, [...had, news].slice(-SHOWN)); return true; }
    // The version that ran here before this one, once; '' when nothing changed or another tab has said it.
    function installed() { const before = String(read(ran, '') || ''); if (before === version) return ''; write(ran, version); return before && claim('updated:' + version) ? before : ''; }
    return Object.freeze({ check, claim, installed });
  }
  return Object.freeze({ create, details, later });
})();

/* What a person can hand over when something is wrong: a long report for Diagnostics and a short one for GitHub. Both
   stay on this device until they are pasted somewhere. Page text, forms and addresses are left out. */
const ExpReport = (() => {
  const LIMIT = 100, entries = [], hooks = [], startedAt = new Date().toISOString();
  let omitted = 0, recording = false, active = true;
  // The names pages give to sign-in data: inside a text, as the key of a value, or beside a value they log.
  const HEADERS = 'authorization|cookie', SIGN_IN = 'token|passw|passphrase|secret|credential|csrf|session[-_]?id(?!ent)|api[-_]?key';
  const HEADER_TEXT = new RegExp(`((?:${HEADERS})[\\w-]{0,40})[\\\\"'\`]*\\s*[:=]\\s*[^\\n]*`, 'gi');
  const SIGN_IN_TEXT = new RegExp(`((?:${SIGN_IN})[\\w-]{0,40})[\\\\"'\`]*\\s*[:=]\\s*(?!\\[redacted\\])(?:"(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|[^\\n]*)`, 'gi');
  const SIGN_IN_NAME = new RegExp(`${HEADERS}|${SIGN_IN}`, 'i');
  // Cut before matching: a page can log any amount of text, and every pattern below runs on it.
  const MATCHED = 4000;
  const namesSignIn = value => typeof value === 'string' && SIGN_IN_NAME.test(value.slice(0, MATCHED));
  const redact = value => String(value).slice(0, MATCHED)
    .replace(/\b(?:https?|wss?|file):\/\/[^\s"<>]+/gi, '[url]')
    .replace(/[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){0,8}\.[a-z]{2,24}/gi, '[email]')
    // What names itself sign-in data goes: a header, which can hold several values, with all that follows on its line,
    // anything else up to the closing quote, or without quotes the same way. A stored text is cleaned again in a report.
    .replace(HEADER_TEXT, '$1=[redacted]')
    .replace(SIGN_IN_TEXT, '$1=[redacted]')
    .replace(/\b(Bearer|Basic|OAuth)\s+\S+/gi, '$1 [redacted]')
    .replace(/\b\d{3}-\d{7}-\d{7}\b/g, '[order-id]')
    .replace(/\b(?:eyJ[\w-]+(?:\.[\w-]+)+|[A-Za-z0-9_-]{40,})\b/g, '[opaque-id]')
    // Twitch's sign-in token (30 lowercase letters and digits) and 32-digit hex device IDs.
    .replace(/\b(?:[a-z0-9]{30}|[a-f0-9]{32})\b/g, '[opaque-id]')
    .slice(0, 2000);
  // Addresses without their https: another host's, a path of the page's own, and a query or fragment by itself.
  const withoutPaths = text => text
    .replace(/(?<![\w:/])\/\/[^\s"'`<>]+/g, '[url]')
    .replace(/(?<![\w/)\]])\.{0,2}\/(?!\/)[^\s"'`<>]+/g, '[path]')
    // A relative one: two slashes or more, or a folder and a file.
    .replace(/(?<![\w./%~+-])[\w.%~+-]+(?:(?:\/[\w.%~+-]+){2}|\/[\w.%~+-]*\.[a-z][a-z0-9]{1,4}\b)[^\s"'`<>]*/gi, '[path]')
    .replace(/[?&#][^\s"'`<>=]{1,60}=[^\s"'`<>]*/g, '[query]');
  // Error messages quote the selectors, JSON and paths they failed on. For messages only (not every report string,
  // and not stacks below their first line): quoted text goes unless it is one identifier such as a property name,
  // page paths and runs of three or more digits go, and the message is capped at 200 characters.
  const cleanErrorMessage = value => withoutPaths(redact(value)
    .replace(/(?<![\w])(["'`])((?:\\.|(?!\1)[^\\])*)\1(?![\w])/g, (match, quote, inner) => /^[A-Za-z_$][\w$]{0,40}$/.test(inner) ? match : quote + '…' + quote))
    .replace(/\d{3,}/g, '#')
    .replace(/\s*\n\s*/g, ' ')
    .slice(0, 200);
  // A stack repeats the message before its frames ("Name: message" in V8). That known header is removed whole,
  // then only lines that look like frames are kept (redacted) under the cleaned message, so the stack cannot carry
  // what the message drops, even when message text resembles a frame.
  const STACK_FRAME = /^\s*at\s|@.*:\d+:\d+\)?\s*$/;
  const cleanErrorStack = (stack, message, name) => {
    if (!stack) return '';
    const label = String(name || 'Error'), text = String(message ?? '');
    const raw = String(stack);
    const first = raw.split('\n')[0];
    // The exact header first: "Name: message", "message", or "Name" alone for an error without a message (V8).
    const head = [`${label}: ${text}`, text, text ? '' : label].find(value => value && raw.startsWith(value + '\n'));
    let frames = [];
    if (head) frames = raw.slice(head.length + 1).split('\n').filter(line => STACK_FRAME.test(line));
    // Frames only (Firefox, Safari): kept, unless the first line is a header in disguise ("Name: …@file:1:2").
    else if (STACK_FRAME.test(first) && first !== label && !first.startsWith(label + ':')) frames = raw.split('\n').filter(line => STACK_FRAME.test(line));
    // Any other header (a stack captured before the message changed) is not trusted: no frames.
    // The script's own lines lie at the address of the extension that runs it, and say where the fault is.
    const cleaned = redact(frames.join('\n')).split('\n').map(line => /-extension:\/\//.test(line) ? line : withoutPaths(line)).join('\n');
    return `${redact(label)}: ${cleanErrorMessage(text)}` + (frames.length ? '\n' + cleaned : '');
  };
  const RESOURCE_INITIATOR_TYPES = new Set(['audio','beacon','css','embed','fetch','font','iframe','img','link','navigation','object','ping','script','track','video','xmlhttprequest','other']);
  const resourceInitiatorType = value => {
    const type = String(value || '').trim().toLowerCase();
    return RESOURCE_INITIATOR_TYPES.has(type) ? type : 'other';
  };
  function clean(value, depth = 0, seen = new WeakSet(), text = redact, logged = false) {
    if (depth > 8) return '[depth limit]';
    if (typeof value === 'string') return text(value);
    if (typeof value === 'bigint') return String(value);
    if (typeof value === 'function' || typeof value === 'symbol') return undefined;
    if (!value || typeof value !== 'object') return value;
    if (value instanceof Node || value === window) return undefined;
    if (seen.has(value)) return '[circular]';
    seen.add(value);
    // In what a page logs or rejects, a value can also stand beside its name: console.log('token', value), { name: 'password', value }.
    const cleanAll = items => {
      const named = logged && items.some(namesSignIn);
      return items.map(item => named && !namesSignIn(item) ? '[redacted]' : clean(item, depth + 1, seen, text, logged));
    };
    try {
      if (value instanceof Error) return { name: redact(value.name), message: cleanErrorMessage(value.message), stack: cleanErrorStack(value.stack || '', value.message, value.name) };
      if (Array.isArray(value)) return cleanAll(value.slice(0, 100));
      const fields = Object.entries(Object.getOwnPropertyDescriptors(value)).slice(0, 150).filter(([key, field]) => 'value' in field
        && !namesSignIn(key) && !/pageText|innerHTML|outerHTML|formValue|matchText|__proto__|constructor|prototype/i.test(key));
      const items = cleanAll(fields.map(([, field]) => field.value)), result = {};
      fields.forEach(([key], index) => {
        const safeKey = text(key);
        if (items[index] !== undefined && safeKey) result[safeKey] = items[index];
      });
      return result;
    } catch { return '[unavailable]'; } finally { seen.delete(value); }
  }
  function record(level, kind, values) {
    if (recording || !active) return;
    recording = true;
    try {
      entries.push({ at: new Date().toISOString(), level, kind, values: clean(values.slice(0, 10), 0, new WeakSet(), value => withoutPaths(redact(value)), /console|rejection/.test(kind)) });
      if (entries.length > LIMIT) { entries.shift(); omitted += 1; }
    } catch {} finally { recording = false; }
  }
  // Something in the product itself went wrong and was caught.
  const failed = (error, where) => record('error', 'product-error', [error instanceof Error ? error : Error(String(error)), { where, code: error?.code }]);
  for (const level of ['debug', 'log', 'info', 'warn', 'error']) {
    try {
      const original = console[level];
      if (typeof original !== 'function') continue;
      const wrapped = function(...args) { record(level, 'console', args); return Reflect.apply(original, this, args); };
      console[level] = wrapped;
      if (console[level] === wrapped) hooks.push({ level, original, wrapped });
    } catch {}
  }
  function resourceErrorDetails(target) {
    const element = target?.tagName || 'unknown';
    const root = target?.getRootNode?.();
    const host = root?.host || null;
    const owned = host?.dataset?.expOwned === '1' || target?.dataset?.expOwned === '1';
    let assetHost = null;
    try {
      const raw = target?.currentSrc || target?.src || target?.href || '';
      assetHost = raw ? new URL(raw, location.href).hostname : null;
    } catch {}
    return {
      element,
      owner: owned ? 'extrapotions' : 'page',
      assetHost,
    };
  }
  const onError = event => record('error', event.target === window ? 'runtime-error' : 'resource-error',
    event.target === window
      ? [event.error || cleanErrorMessage(event.message || ''), { line: event.lineno, column: event.colno }]
      : [resourceErrorDetails(event.target)]);
  const onRejection = event => record('error', 'unhandled-rejection', [event.reason]);
  addEventListener('error', onError, true);
  addEventListener('unhandledrejection', onRejection);

  // Diagnostics: the hardest-to-read text on screen and what covers the page, so a washed-out site can be
  // diagnosed from a copied report. Records colors and element names only, never page text.
  function readabilityScan({limit=25,budget=6000}={}){
    const RGB_RE=/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/;
    const colorCache=new Map();
    let context=null;
    const rgba=color=>{
      const key=String(color||'');
      const cached=colorCache.get(key);
      if(cached)return cached;
      const m=RGB_RE.exec(key);
      let out;
      if(m){
        out=[Number(m[1])/255,Number(m[2])/255,Number(m[3])/255,m[4]===undefined?1:Math.max(0,Math.min(1,Number(m[4])))];
      }else{
        if(!context){const canvas=document.createElement('canvas');canvas.width=canvas.height=1;context=canvas.getContext('2d',{willReadFrequently:true});}
        context.clearRect(0,0,1,1);context.fillStyle='#000';context.fillStyle=key;context.fillRect(0,0,1,1);
        out=[...context.getImageData(0,0,1,1).data].map(n=>n/255);
      }
      colorCache.set(key,out);
      return out;
    };
    const channel=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4,luminance=c=>.2126*channel(c[0])+.7152*channel(c[1])+.0722*channel(c[2]);
    const up=node=>node.parentElement||node.getRootNode?.().host||null;
    const css=color=>'rgb('+color.slice(0,3).map(v=>Math.round(v*255)).join(', ')+')';
    const name=node=>({tag:node.tagName.toLowerCase(),id:node.id?String(node.id).slice(0,40):'',cls:String(node.className?.baseVal??node.className??'').slice(0,80),host:node.getRootNode?.().host?.tagName.toLowerCase()||''});
    const WHITE=[1,1,1],styleCache=new WeakMap(),backdropCache=new WeakMap();
    const styleOf=node=>{let s=styleCache.get(node);if(!s){s=getComputedStyle(node);styleCache.set(node,s);}return s;};
    const backdrop=node=>{
      const trail=[];
      let base=WHITE,n=node;
      while(n){
        if(backdropCache.has(n)){base=backdropCache.get(n);break;}
        const c=rgba(styleOf(n).backgroundColor);
        trail.push([n,c]);
        if(c[3]>=.99)break;
        n=up(n);
      }
      for(let i=trail.length-1;i>=0;i--){
        const [el,c]=trail[i];
        if(c[3]>0)base=[c[0]*c[3]+base[0]*(1-c[3]),c[1]*c[3]+base[1]*(1-c[3]),c[2]*c[3]+base[2]*(1-c[3])];
        backdropCache.set(el,base);
      }
      return base;
    };
    const isOwned=node=>node.dataset?.expOwned==='1';
    const nodes=[];
    const walk=root=>{
      const stack=[],initial=root.children||[];
      for(let i=initial.length-1;i>=0;i--)stack.push(initial[i]);
      while(stack.length&&nodes.length<budget){
        const node=stack.pop();
        if(isOwned(node))continue;
        nodes.push(node);
        const kids=node.children||[];
        for(let i=kids.length-1;i>=0;i--)stack.push(kids[i]);
        if(node.shadowRoot){
          const shadowKids=node.shadowRoot.children||[];
          for(let i=shadowKids.length-1;i>=0;i--)stack.push(shadowKids[i]);
        }
      }
    };
    walk(document);
    const rows=[];
    for(const node of nodes){
      const text=[...node.childNodes].reduce((sum,child)=>sum+(child.nodeType===3?child.textContent.trim().length:0),0);
      if(!text)continue;
      const box=node.getBoundingClientRect();
      if(!box.width||!box.height||box.bottom<0||box.top>innerHeight*2)continue;
      const style=styleOf(node),fg=rgba(style.color),bg=backdrop(node),mixed=fg.slice(0,3).map((v,i)=>v*fg[3]+bg[i]*(1-fg[3]));
      const a=luminance(mixed),b=luminance(bg);
      rows.push({ratio:Math.round((Math.max(a,b)+.05)/(Math.min(a,b)+.05)*100)/100,...name(node),textLength:text,color:style.color,background:css(bg),opacity:style.opacity,
        ...(style.filter!=='none'?{filter:style.filter}:{})});
    }
    rows.sort((x,y)=>x.ratio-y.ratio);
    const layer=node=>{const style=styleOf(node);return {...name(node),background:style.backgroundColor,opacity:style.opacity,position:style.position,...(style.filter!=='none'?{filter:style.filter}:{}),...(style.backdropFilter&&style.backdropFilter!=='none'?{backdropFilter:style.backdropFilter}:{}),...(style.mixBlendMode!=='normal'?{blend:style.mixBlendMode}:{})};};
    const points=[[.5,.4],[.1,.4],[.5,.85]].map(([x,y])=>{
      const px=Math.round(innerWidth*x),py=Math.round(innerHeight*y);
      const stack=document.elementsFromPoint(px,py).filter(node=>!node.closest('[data-exp-owned="1"]')).slice(0,6).map(layer);
      let root=document,deepest=null;for(let i=0;i<20;i++){const hit=root.elementFromPoint(px,py);if(!hit||hit===deepest)break;deepest=hit;if(!hit.shadowRoot)break;root=hit.shadowRoot;}
      const chain=[];for(let n=deepest;n&&chain.length<10;n=up(n))chain.push(layer(n));
      return {x:px,y:py,stack,chain};
    });
    // Click-through layers (pointer-events:none) never show up at a point, so list large painted layers too.
    const overlays=[];
    for(const node of nodes){
      if(overlays.length>=8)break;
      const style=styleOf(node);if(style.position!=='fixed'&&style.position!=='absolute'&&style.position!=='sticky')continue;
      const box=node.getBoundingClientRect(),area=Math.max(0,Math.min(box.right,innerWidth)-Math.max(box.left,0))*Math.max(0,Math.min(box.bottom,innerHeight)-Math.max(box.top,0));
      if(area<innerWidth*innerHeight*.5)continue;
      const painted=rgba(style.backgroundColor)[3]>0||style.filter!=='none'||(style.backdropFilter&&style.backdropFilter!=='none')||style.mixBlendMode!=='normal';
      if(painted)overlays.push({...layer(node),coverage:Math.round(area/(innerWidth*innerHeight)*100)/100,pointerEvents:style.pointerEvents,zIndex:style.zIndex});
    }
    return {scanned:nodes.length,truncated:nodes.length>=budget,viewport:{width:innerWidth,height:innerHeight},colorScheme:styleOf(document.documentElement).colorScheme,worst:rows.slice(0,limit),overlays,points};
  }
  // options: { id, name, version, own, unit, scan }. scan adds the hardest-to-read text and what covers the page, for the
  // products that change a site's colours.
  function long({ id, name, version, own = {}, unit = null, scan = false }) {
    const count = selector => document.querySelectorAll(selector).length;
    const navigation = performance.getEntriesByType('navigation')[0];
    const resources = performance.getEntriesByType('resource');
    const byType = {};
    for (const entry of resources) {
      const summary = byType[resourceInitiatorType(entry.initiatorType)] ||= { count: 0, durationMs: 0, transferBytes: 0 };
      summary.count++; summary.durationMs += Math.round(entry.duration); summary.transferBytes += entry.transferSize || 0;
    }
    const page = { origin: location.origin, protocol: location.protocol, readyState: document.readyState, contentType: document.contentType, characterSet: document.characterSet, compatibilityMode: document.compatMode, language: document.documentElement?.lang || null, direction: document.documentElement?.dir || 'auto',
      structure: { elements: count('*'), headings: count('h1,h2,h3,h4,h5,h6'), links: count('a[href]'), forms: count('form'), inputs: count('input,select,textarea'), buttons: count('button,[role="button"]'), images: count('img'), videos: count('video'), audio: count('audio'), frames: count('iframe'), scripts: count('script'), stylesheets: document.styleSheets.length },
      layout: { documentWidth: document.documentElement?.scrollWidth || 0, documentHeight: document.documentElement?.scrollHeight || 0, scrollX, scrollY, horizontalOverflow: (document.documentElement?.scrollWidth || 0) > innerWidth },
      preferences: { reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, darkColorScheme: matchMedia('(prefers-color-scheme: dark)').matches, forcedColors: matchMedia('(forced-colors: active)').matches },
      performance: { navigation: navigation ? { type: navigation.type, durationMs: Math.round(navigation.duration), responseMs: Math.round(navigation.responseEnd), domInteractiveMs: Math.round(navigation.domInteractive), domContentLoadedMs: Math.round(navigation.domContentLoadedEventEnd), loadMs: Math.round(navigation.loadEventEnd), redirectCount: navigation.redirectCount } : null, resources: { count: resources.length, byType }, paint: performance.getEntriesByType('paint').map(e => ({ name: e.name, startMs: Math.round(e.startTime) })) },
      privacy: { pageText: 'excluded', formValues: 'excluded', urlPathsAndQueries: 'excluded', resourceUrls: 'excluded', cookiesAndStorage: 'excluded' } };
    const environment = { hostname: location.hostname, topLevelContext: window.top === window.self, visibility: document.visibilityState, online: navigator.onLine, language: navigator.language, userAgent: navigator.userAgent, viewport: { width: innerWidth, height: innerHeight, pixelRatio: devicePixelRatio } };
    const rect = node => { const box = node.getBoundingClientRect(); return { left: Math.round(box.left), top: Math.round(box.top), width: Math.round(box.width), height: Math.round(box.height) }; };
    let manager = null;
    try { if (typeof GM_info === 'object') manager = { name: GM_info.scriptHandler || null, version: GM_info.version || null, injectInto: GM_info.injectInto || null }; } catch {}
    return { ...clean(own), report: name + ' Diagnostics', product: { id, version }, generatedAt: new Date().toISOString(), manager, page, environment,
      menu: unit ? { state: unit.dataset.state, size: unit.dataset.size, theme: unit.dataset.mode, box: rect(unit) } : null,
      console: { startedAt, limit: LIMIT, omitted, hooks: hooks.map(h => ({ level: h.level, installed: console[h.level] === h.wrapped })), entries: clean(entries) },
      ...(scan ? { readability: (() => { try { return readabilityScan(); } catch (error) { return { error: String(error?.message || error) }; } })() } : {}) };
  }
  const plain=(value,limit=200)=>String(value||'').replace(/https?:\/\/\S+/gi,'[link]').replace(/\S+@\S+/g,'[address]').replace(/\s+/g,' ').trim().slice(0,limit);
  function browserName(agent=''){
    const version=pattern=>(agent.match(pattern)||[])[1];
    const name=version(/Edg\/(\d+)/)?'Edge '+version(/Edg\/(\d+)/):version(/OPR\/(\d+)/)?'Opera '+version(/OPR\/(\d+)/):version(/Firefox\/(\d+)/)?'Firefox '+version(/Firefox\/(\d+)/):version(/Chrome\/(\d+)/)?'Chrome '+version(/Chrome\/(\d+)/):version(/Version\/(\d+)[^ ]* Safari/)?'Safari '+version(/Version\/(\d+)[^ ]* Safari/):'Unknown browser';
    const os=/Windows/.test(agent)?'Windows':/Android/.test(agent)?'Android':/iPhone|iPad/.test(agent)?'iOS':/Mac OS X/.test(agent)?'macOS':/CrOS/.test(agent)?'ChromeOS':/Linux/.test(agent)?'Linux':'Unknown OS';
    return name+' · '+os;
  }
  // The minimum to look into a problem, short enough to be read before it is pasted. changed: the settings that differ
  // from the defaults.
  function short(report, { name, status, changed } = {}) {
    const lines = [], add = (label, value) => { if (value) lines.push('- ' + label + ': ' + value); }, env = report.environment || {};
    add('Product', name + ' ' + report.product.version); add('Status', [plain(status?.value), plain(status?.reason)].filter(Boolean).join(' - '));
    add('Userscript manager', report.manager?.name ? plain(report.manager.name + ' ' + (report.manager.version || ''), 60) : '');
    add('Browser', env.userAgent ? browserName(env.userAgent) : ''); add('Site', plain(env.hostname, 100));
    if (env.viewport) add('Window', env.viewport.width + '×' + env.viewport.height + ' @' + env.viewport.pixelRatio + 'x');
    if (changed) add('Changed settings', Object.entries(changed).slice(0, 25).map(([key, value]) => key + ': ' + plain(JSON.stringify(value), 60)).join(', ') || 'none');
    // A recorded message is a list of values: texts, and errors with a name and a message.
    const said = entry => (entry.values || []).map(value => typeof value === 'string' ? value : value?.message ? [value.name, value.message].filter(Boolean).join(': ') : '').filter(Boolean).join(' ');
    const errors = (report.console?.entries || []).filter(entry => /error|warn/.test(entry.level)).map(said).filter(Boolean).slice(-5);
    if (errors.length) lines.push('- Recent errors:', ...errors.map(error => '  - ' + plain(error, 200)));
    const recent = (Array.isArray(report.activity) ? report.activity : []).filter(entry => entry?.message).slice(-5);
    if (recent.length) lines.push('- Recent activity:', ...recent.map(entry => '  - ' + new Date(entry.at).toLocaleTimeString() + ' · ' + plain(entry.message, 120)));
    return lines.join('\n');
  }
  // The address of GitHub's form says only the product and its version.
  function issueUrl({ name, version, repository, copied }) {
    const body = 'Product: ' + name + ' v' + version + '\n\nWhat happened?\n\nSteps to reproduce\n1. \n\nExpected behavior\n\nActual behavior\n\n' + (copied ? 'Report\n(It is on your clipboard. Paste it here and remove what you do not want to share.)\n' : 'Browser and userscript manager\n\n');
    return 'https://github.com/' + repository + '/issues/new?title=' + encodeURIComponent('[' + name + ' ' + version + '] Issue') + '&body=' + encodeURIComponent(body);
  }
  function dispose() {
    active = false;
    for (const { level, original, wrapped } of hooks) if (console[level] === wrapped) console[level] = original;
    removeEventListener('error', onError, true); removeEventListener('unhandledrejection', onRejection);
  }
  return Object.freeze({ long, short, issueUrl, failed, dispose, cleanErrorMessage, cleanErrorStack });
})();

/* Puts a product's menu on a page: its host on top of it, its place and look, the rows every product has (Look and
   System) and its messages. What the menu remembers about itself is in the script manager, where a site can't read it.

   ExpProduct.mount({ id, name, version, mark, repository, support, notes, keep, shortcut,
     loud,                           the newest version that was not marked quiet: only news of that kind is told after an update
     settings(), change(patch),      the product's settings: uiTheme, siteColors, reduceMotion, updateNotifications, marks, …
     describe(),                     { title, sub, percent, card, status: { value, tone, buttons }, drawers, look(), system() }
     closed(),                       which closed form: tab, card, line or none
     spot(state, width),             a place of the product's own for a menu that is this wide while it is closed, or null for the one
                                     on the window's edge: { top, right or left, width or room, at }: exactly this wide, or at
                                     most; at names what it sits on, and it glides when that changes
     placed(state, height),          told how high it is there
     keepClear(),                    boxes of the site's own controls that the closed menu on the window's edge stays off
     siteTheme,                      false where the product does not colour the site
     idle(),                         how long an open menu nobody touches stays, in milliseconds (0: until it is closed)
     report(), changed(), scan,      facts for Diagnostics; settings that differ from the defaults; see ExpReport.long
     ready(),                        whether the settings are the person's own yet; until then no update check
     transfer: { name, write(), read(value) },
     sync,                           see ExpSync.create
     resetting()                     what else to clear at a Reset, before the page loads again }) */
const ExpProduct = (() => {
  const WIDTH = Object.freeze({ compact: 304, standard: 324, mini: 252 }), EDGE = 8, TAB = { width: 34, height: 44 }, ARM_MS = 4000, TOLD_MS = 2000, IDLE_MS = 15000, READ_MS = 30000, LARGEST = 200e6, WIDEST = 720, PAGE_ROOM = 160, LOW = 420, STAYS = 400, GLIDE_MS = 300, HOLD_MS = 2000;
  const MODES = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']], SIZES = [['compact', 'Compact'], ['standard', 'Standard'], ['mini', 'Mini']];

  // Size, width, the tab's place on the edge and the last drawer. Up to 4.x they were in every site's own storage: they
  // move here once, and what is left there is deleted as soon as they are saved. What can't be read there is tried again
  // on the next page: until then only what the person has chosen is saved. After a Reset nothing older is taken any more.
  function memory(id, keep) {
    const key = `exp:v3:${id}:menu`, old = name => { try { return keep.resets ? null : localStorage.getItem(name); } catch { closed = true; return null; } };
    let value = keep.read(key, null), closed = false, moved = true, chosen = value?.later ? value : { later: true };
    const save = () => keep.set(key, closed ? chosen : value);
    if (!value || typeof value !== 'object' || value.later) {
      const size = old('exp:suite:menu-size'); value = { size: Object.hasOwn(WIDTH, size) ? size : 'compact', width: Number(old('exp:suite:menu-width')) || 0, drawer: '' };
      const delta = Number(old('exp:v3:launcher-grid-delta')); if (delta) value.top = Math.max(0, Math.min(1, (innerHeight - 60 + delta) / innerHeight)); value = { ...value, ...chosen }; delete value.later; moved = !closed && save();
    }
    if (moved) for (const name of ['exp:suite:menu-size', 'exp:suite:menu-width', 'exp:suite:menu-tab:' + id, 'exp:v3:launcher-order', 'exp:v3:launcher-grid-delta', `exp:v3:${id}:update-cache`]) try { localStorage.removeItem(name); } catch {}
    return Object.freeze({ get: name => value[name], set(name, next) { if (value[name] === next) return; value = { ...value, [name]: next }; chosen = { ...chosen, [name]: next }; save(); } });
  }

  // Sites take foreign elements out, hide them or build their page anew. The menu's comes back each time, in the top layer.
  function hold(host) {
    const root = document.documentElement, attributes = ['hidden', 'inert', 'aria-hidden', 'popover']; host.dataset.expOwned = '1';
    function ensure() {
      if (host.parentNode !== root) root.append(host);
      for (const name of attributes.slice(0, 3)) host.removeAttribute(name);
      if (host.getAttribute('popover') !== 'manual') host.setAttribute('popover', 'manual');
      try { if (!host.matches(':popover-open')) host.showPopover(); } catch {}
    }
    const soon = () => queueMicrotask(ensure), own = new MutationObserver(soon), page = new MutationObserver(() => { if (host.parentNode !== root) soon(); }), timer = setInterval(ensure, HOLD_MS);
    ensure(); own.observe(host, { attributes: true, attributeFilter: attributes }); page.observe(root, { childList: true }); host.addEventListener('toggle', soon);
    return () => { own.disconnect(); page.disconnect(); clearInterval(timer); host.removeEventListener('toggle', soon); };
  }

  function mount(options) {
    const { id, name, version, sync, keep = ExpKeep.open(options.id) } = options, kept = memory(id, keep), host = document.createElement('div'), root = host.attachShadow({ mode: 'open' });
    const dark = matchMedia('(prefers-color-scheme: dark)'), told = new Map(), cleanups = [];
    let shows = false, armed = 0, resetting = false, frame = 0, gone = false, update = null, refused = false, shift = 0, drag = null, idle = 0, pull = null, spot = null, was = '', glide = 0;
    const on = (node, type, run, how) => { node.addEventListener(type, run, how); cleanups.push(() => node.removeEventListener(type, run, how)); };
    host.id = `exp-${id}-root`;
    // A button, known by its label or an id of its own, says for two seconds what came of it; then it has its name again.
    const tell = (button, text) => { told.set(button, text); menu.update(); setTimeout(() => { if (told.get(button) === text) { told.delete(button); if (!gone) menu.update(); } }, TOLD_MS); };
    const button = (label, press, rest = {}) => ({ id: `${id}-${label.toLowerCase().replace(/\W+/g, '-')}`, press, ...rest, label: told.get(rest.id || label) || label });
    const releaseUrl = `https://github.com/${options.repository}/releases`;

    // Look and System: the same rows in the same order everywhere, the product's own after them.
    const look = own => { const now = options.settings(); return [
      { kind: 'pick', id: 'ui-theme', label: 'Menu Theme', options: MODES, value: now.uiTheme, set: uiTheme => options.change({ uiTheme }) },
      options.siteTheme !== false && { kind: 'pick', id: 'site-colors', label: 'Site Theme', options: MODES, value: now.siteColors, set: siteColors => options.change({ siteColors }) },
      { kind: 'pick', id: 'menu-size', label: 'Menu Size', options: kept.get('width') ? [['custom', 'Custom'], ...SIZES] : SIZES, value: kept.get('width') ? 'custom' : kept.get('size'), set: size => { if (size !== 'custom') { kept.set('size', size); kept.set('width', 0); } } },
      { kind: 'switch', id: 'reduce-motion', label: 'Reduce Motion', on: now.reduceMotion, set: reduceMotion => options.change({ reduceMotion }) },
      { kind: 'gap' }, ...(own.look?.() || [])]; };
    const system = own => { const now = options.settings(), status = own.status || {}; return [
      keep.outdated() ? { kind: 'line', id: 'status', label: 'Status', sub: wasReset, value: 'Needs Attention', tone: 'bad', buttons: [reload] }
        : { kind: 'line', id: 'status', label: 'Status', sub: status.reason, value: status.value, tone: status.tone, buttons: status.buttons },
      ...(sync ? [shared()] : []), ...(own.system?.() || []),
      { kind: 'switch', id: 'update-notifications', label: 'Update Notifications', on: now.updateNotifications, set: updateNotifications => { options.change({ updateNotifications }); if (updateNotifications) check(true); } },
      { kind: 'gap' },
      ...(options.transfer ? [{ kind: 'line', label: 'Settings Transfer', buttons: [button('Export', () => save('Export', options.transfer.name, options.transfer.write)), button('Import', () => load('settings', async value => await options.transfer.read(value) !== false && tell('Import', 'Imported')))] }] : []),
      { kind: 'line', label: 'Diagnostics', buttons: [button(shows ? 'Hide' : 'Show', () => { shows = !shows; }), button('Copy', () => { copy('Copy', () => JSON.stringify(report(), null, 2)); sync?.report(true); })] },
      ...(shows ? [{ kind: 'text', id: 'diagnostics', value: JSON.stringify(report(), null, 2) }] : []),
      { kind: 'wide', id: 'report', buttons: [button('Report a Problem', complain)] },
      { kind: 'wide', id: 'reset', buttons: [button(resetting ? 'Resetting…' : armed ? 'Tap Again to Reset' : 'Reset All Settings', reset, { id: `${id}-reset`, tone: 'danger', disabled: resetting })] }]; };
    // Closed until somebody wants it. A file does the same for devices without a service.
    const shared = () => { const { value, tone, sub } = sync.status, saved = `${id}-sync-export`, merged = `${id}-sync-merge`; return { kind: 'more', id: 'sync', label: 'Sync', sub, value, tone, rows: () => [
      { kind: 'field', id: 'sync-address', label: 'Address', placeholder: 'https://', value: sync.address, set: sync.use },
      { kind: 'field', id: 'sync-device', label: 'Device', placeholder: sync.kindOfDevice, value: sync.chosen, set: sync.call }, ...sync.rows(),
      { kind: 'line', id: 'sync-file', label: 'Sync File', buttons: [button('Export', () => save(saved, `${id}-sync.json`, sync.write), { id: saved }), button('Merge', () => load('sync', value => tell(merged, sync.read(value) ? 'Merged' : 'Nothing New')), { id: merged })] }] }; };
    const describe = state => { const own = options.describe(state); return { ...own, drawers: [...own.drawers, { id: 'look', name: 'Look', icon: 'pen', rows: () => look(own) }, { id: 'system', name: 'System', icon: 'gear', rows: () => system(own) }] }; };

    const report = () => ExpReport.long({ id, name, version, unit, own: options.report?.(), scan: options.scan });
    async function copy(label, text) { try { await navigator.clipboard.writeText(text()); tell(label, 'Copied'); return true; } catch { tell(label, 'Copy Failed'); return false; } }
    // GitHub's form gets the product and its version; the short report goes to the clipboard, to be read and pasted.
    async function complain() {
      let copied = false; try { await navigator.clipboard.writeText(ExpReport.short(report(), { name, status: options.describe().status, changed: options.changed?.() })); copied = true; } catch {}
      visit(ExpReport.issueUrl({ name, version, repository: options.repository, copied }));
    }
    function visit(href) { const link = document.createElement('a'); Object.assign(link, { href, target: '_blank', rel: 'noopener noreferrer' }); link.click(); }
    const failed = (title, reason) => menu.say({ kind: 'note', title, notes: [reason] });
    function save(key, file, write) {
      let data; try { data = JSON.stringify(write(), null, 2); } catch (error) { return failed('Not Exported', String(error.message)); }
      const link = document.createElement('a'), url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
      Object.assign(link, { href: url, download: file }); link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); tell(key, 'Saved');
    }
    function load(kind, read) {
      const input = document.createElement('input'); Object.assign(input, { type: 'file', accept: '.json,application/json' });
      input.addEventListener('change', async () => {
        try { const file = input.files[0]; if (!file) return; if (file.size > LARGEST) throw Error(`The file is larger than ${LARGEST / 1e6} MB.`); await read(JSON.parse(await file.text())); }
        catch (error) { failed(kind === 'sync' ? 'Not Merged' : 'Not Imported', error instanceof SyntaxError ? `This is not a ${kind} file.` : String(error.message)); }
      });
      input.click();
    }
    // The first tap arms it, the second within four seconds resets.
    async function reset() {
      if (!armed) { armed = setTimeout(() => { armed = 0; if (!gone) menu.update(); }, ARM_MS); return; }
      clearTimeout(armed); armed = 0; resetting = true;
      try { refused = true; keep.reset(); await options.resetting?.(); location.reload(); }
      catch { resetting = refused = false; menu.say({ kind: 'note', title: 'Reset Did Not Complete', notes: ['The script manager kept something. Try again.'] }); }
    }

    // Another tab has reset the product: said once, when this page first wants to save something.
    const wasReset = keep.unread ? 'Saved settings could not be read. Reload this page to save again.' : `${name} was reset. Reload this page to save again.`, reload = { id: `${id}-reload`, label: 'Reload', tone: 'main', press: () => location.reload() };
    keep.onRefused(() => { if (refused || gone) return; refused = true; menu.say({ kind: 'note', title: keep.unread ? 'Not Saved' : `${name} Was Reset`, notes: ['Reload this page to save again.'], stay: true, buttons: [reload] }); });

    // Messages: after an update, for a new version, and the changelog on request.
    const versionNote = (kind, title, of, notes, buttons = []) => menu.say({ kind, title, version: 'v' + of, notes, stay: kind === 'changelog', buttons: [button('GitHub Release', () => visit(`${releaseUrl}/tag/v${of}`)), ...buttons] });
    const changelog = () => { if (menu.message?.kind === 'changelog') return menu.dismiss(); menu.open(); versionNote('changelog', 'Changelog', version, options.notes); };
    const updates = ExpUpdates.create({ id, version, repository: options.repository, keep, enabled: () => (options.ready?.() ?? true) && options.settings().updateNotifications });
    async function check(force = false) {
      const found = await updates.check(force); if (gone) return found;
      update = found.available ? found : null; if (update) host.dataset.expUpdate = '1'; else delete host.dataset.expUpdate; menu.update();
      if (update && !found.quiet && (force || updates.claim('available:' + found.latest))) versionNote('available', `${name} ${found.latest} Is Ready`, found.latest, found.details, [button('Install Update', () => { visit(found.installUrl); options.installing?.(found.latest); }, { tone: 'main' })]);
      if (force && found.state === 'failed') menu.say({ kind: 'note', title: 'Update Check Failed', notes: ['GitHub did not answer. The next check comes by itself.'], ms: 8000 });
      return found;
    }

    const menu = ExpMenu.create({ name, mark: options.mark, describe, closed: options.closed, place, drawer: kept.get('drawer'), onDrawer: drawer => kept.set('drawer', drawer), onState: state => { used(); if (state === 'open') raise(); options.onState?.(state); },
      actions: [...(options.support ? [{ icon: 'heart', label: 'Support ' + name, press: () => visit(options.support) }] : []), { icon: 'notes', label: 'Changelog', press: changelog }] });
    const unit = menu.element; unit.dataset.product = id;

    // The open menu can be made wider at its left edge, by hand or with the arrow keys, Home and End. A double click or a
    // Menu Size sets it back.
    const side = document.createElement('div'), preset = () => WIDTH[kept.get('size')] || WIDTH.compact, widest = () => Math.min(WIDEST, innerWidth - PAGE_ROOM);
    const fit = width => Math.round(Math.max(WIDTH.mini, Math.min(Math.max(preset(), widest()), width))), wide = () => { const chosen = pull?.to || kept.get('width'); return chosen && fit(chosen); }, widen = width => { kept.set('width', width && fit(width)); menu.update(); };
    side.className = 'side'; side.tabIndex = 0; for (const [key, value] of [['role', 'separator'], ['aria-orientation', 'vertical'], ['aria-label', 'Menu Width'], ['aria-valuemin', WIDTH.mini], ['aria-valuemax', WIDEST]]) side.setAttribute(key, value);
    unit.append(side);
    on(side, 'pointerdown', event => { if (event.button !== 0) return; event.preventDefault(); try { side.setPointerCapture(event.pointerId); } catch {} pull = { from: event.clientX, width: wide() || preset(), to: 0 }; });
    on(side, 'pointermove', event => { if (pull) { pull.to = pull.width + pull.from - event.clientX; layout(); } });
    for (const type of ['pointerup', 'pointercancel']) on(side, type, () => { if (!pull) return; const { to } = pull; pull = null; if (to) widen(to); else layout(); });
    on(side, 'dblclick', () => widen(0));
    on(side, 'keydown', event => { const now = wide() || preset(), next = { ArrowLeft: now + 16, ArrowRight: now - 16, Home: WIDTH.mini, End: WIDEST }[event.key]; if (next) { event.preventDefault(); widen(next); } });
    // Whatever layer the site has opened since, the menu comes on top when it opens.
    function raise() { try { if (host.matches(':popover-open')) host.hidePopover(); host.showPopover(); } catch {} }

    // On the window's edge the closed menu keeps its height, clear of the site's own buttons, and can be moved. The open one
    // starts there and moves up only as far as it must to fit. In a place of the product's own it stays as long as it has
    // STAYS below it.
    const isTab = () => unit.dataset.state === 'tab' && !unit.hasAttribute('data-msg'), closedHeight = () => isTab() ? TAB.height : menu.height();
    const savedTop = () => Math.max(EDGE, Math.min(innerHeight - closedHeight() - EDGE, Math.round(drag?.to ?? (kept.get('top') ?? .2) * innerHeight))), edgeTop = () => savedTop() + shift;
    const move = to => { kept.set('top', Math.max(0, Math.min(1, to / innerHeight))); shift = 0; clear(); layout(); };
    function clear() {
      if (drag || menu.isOpen || spot) return false;
      const tab = unit.dataset.state === 'tab', right = document.documentElement.clientWidth - (tab ? 0 : EDGE), left = right - (tab ? TAB.width : parseFloat(unit.style.getPropertyValue('--w'))), top = savedTop();
      const next = ExpPlace.shift({ left, right, top, bottom: top + (tab ? TAB.height : menu.height()) }, host, options.keepClear?.());
      if (next === shift) return false; shift = next; place(unit, unit.dataset.state); return true;
    }
    function place(node, state) {
      const now = options.settings(), open = state === 'open', message = node.hasAttribute('data-msg');
      const closed = Math.min(innerWidth - 2 * EDGE, preset()); spot = options.spot?.(state, closed) || null;
      const room = spot?.room ?? innerWidth - 2 * EDGE, low = menu.hasCard && innerHeight < LOW && room >= (spot?.width || closed) * 2, whole = low && open;
      const width = spot?.width || Math.min(whole ? Math.floor(room / 2) : room, open && wide() || closed), form = state + message + (spot?.at || '');
      const set = (name, value) => { if (node.style.getPropertyValue(name) !== value) node.style.setProperty(name, value); }, mark = (name, value) => { if (node.dataset[name] !== value) node.dataset[name] = value; };
      mark('mode', now.uiTheme === 'light' || now.uiTheme === 'dark' ? now.uiTheme : dark.matches ? 'dark' : 'light'); mark('size', kept.get('size')); node.toggleAttribute('data-still', now.reduceMotion === true); node.toggleAttribute('data-marks', now.marks === true);
      const moved = Boolean(was) && was !== form; was = form; if (moved) { node.dataset.moves = ''; clearTimeout(glide); glide = setTimeout(() => delete node.dataset.moves, GLIDE_MS); }
      set('--w', width + 'px'); node.toggleAttribute('data-low', low);
      side.hidden = !open || low || Boolean(spot?.width) || Math.min(widest(), room) <= preset(); if (side.getAttribute('aria-valuenow') !== String(width)) side.setAttribute('aria-valuenow', width);
      const high = isTab() ? TAB.height : menu.height(), from = spot ? spot.top : edgeTop(), needs = whole ? innerHeight : spot ? Math.min(high, STAYS) : high;
      const top = Math.max(Math.min(from, EDGE), Math.min(from, innerHeight - EDGE - needs)), wideOut = whole ? width * 2 : width;
      const right = spot ? spot.right ?? innerWidth - spot.left - wideOut : isTab() ? 0 : EDGE, exact = !spot || spot.width && !whole;
      set('--room', innerHeight - EDGE - top + 'px'); set('top', top + 'px'); set('right', (exact ? right : Math.max(EDGE, Math.min(right, innerWidth - EDGE - wideOut))) + 'px');
      if (spot && !open && !message) options.placed?.(state, high);
      return moved;
    }
    // An open menu nobody touches closes by itself, not before there was time to read a message in it.
    function used() { clearTimeout(idle); const after = options.idle?.() ?? IDLE_MS; if (menu.isOpen && after) idle = setTimeout(() => menu.close(), menu.message ? Math.max(after, READ_MS) : after); }
    const layout = () => { if (!frame && !gone) frame = requestAnimationFrame(() => { frame = 0; menu.settle(); }); };
    // A constructed sheet also works where a site's rules forbid style elements. Where the browser doesn't take one, an element.
    try { const sheet = new CSSStyleSheet(); sheet.replaceSync(ExpMenu.css); root.adoptedStyleSheets = [sheet]; } catch {}
    root.append(unit); document.documentElement.append(host);
    if (getComputedStyle(unit).position !== 'fixed') { const style = document.createElement('style'); style.textContent = ExpMenu.css; root.prepend(style); }
    cleanups.push(hold(host));
    on(window, 'resize', layout); on(dark, 'change', layout);
    // A press outside closes the menu. It reaches the page as well: nothing is taken away from the site.
    on(document, 'pointerdown', event => { if (menu.isOpen && !event.composedPath().includes(host)) menu.close(); }, true);
    if (options.shortcut) on(window, 'keydown', event => { if (event.altKey && event.shiftKey && !event.repeat && event.key.toLowerCase() === options.shortcut) { event.preventDefault(); menu.toggle(); } });
    for (const type of ['pointerdown', 'click', 'wheel', 'keydown', 'input', 'change']) on(unit, type, used, { passive: true });
    // On the window's edge the closed menu can be moved along it, by hand or with Alt and the arrow keys.
    on(unit, 'pointerdown', event => { if (!menu.isOpen && !spot && event.button === 0 && event.target.closest('.grip')) drag = { from: event.clientY, top: edgeTop(), to: 0 }; });
    on(window, 'pointermove', event => { if (!drag || !drag.to && Math.abs(event.clientY - drag.from) < 5) return; drag.to = Math.max(1, drag.top + event.clientY - drag.from); shift = 0; layout(); }, true);
    for (const type of ['pointerup', 'pointercancel']) on(window, type, () => {
      if (!drag) return; const { to } = drag; drag = null; if (!to) return;
      move(to); unit.dataset.moved = ''; setTimeout(() => delete unit.dataset.moved, 0);
    }, true);
    on(unit, 'click', event => { if (unit.hasAttribute('data-moved')) { event.stopPropagation(); event.preventDefault(); } }, true);
    on(unit, 'keydown', event => { const by = { ArrowUp: -16, ArrowDown: 16 }[event.key]; if (!by || !event.altKey || menu.isOpen || spot) return; event.preventDefault(); move(edgeTop() + by); });
    cleanups.push(ExpPlace.watch(clear));

    menu.update(); clear();
    const before = updates.installed();
    if (before && options.settings().updateNotifications && ExpUpdates.later(options.loud || version, before)) versionNote('updated', `${name} Updated`, version, options.notes);
    check(); sync?.start({ report, changed: () => { if (!gone) menu.update(); } });
    return Object.freeze({ host, root, menu, layout, button, tell, changelog, check, open: menu.open, close: () => menu.close(), update: menu.update, get newer() { return update; },
      destroy() { gone = true; sync?.stop(); cancelAnimationFrame(frame); for (const timer of [armed, idle, glide]) clearTimeout(timer); for (const undo of cleanups.splice(0)) undo(); host.remove(); } });
  }
  return Object.freeze({ mount });
})();

const APP_VERSION = "5.0.0", NOTES = ["The card and the menu are one now, cut from the metal of Dropper's icon. The menu unfolds from the card, news appears in it, and the drop fills up with your reward.","Sync keeps your game order, ignored games, claims and channel lists the same on all your devices, through a small service of your own or a file. One device earns at a time. Off until you set it up under System.","Kick has the same menu and switches as Twitch. A Reset on one of them clears both.","Current Stream is gone; its lock is now Stream Lock in Settings. Your records move into your script manager a week after the update; going back to 4.x after that would lose them."], LOUD = "5.0.0", ICON = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 128 128\"><style>.sm{display:none}@media (max-width:48px){.fine{display:none}}@media (max-width:28px){.lg{display:none}.sm{display:inline}}</style><g class=\"lg\" transform=\"matrix(0.9156 0 0 0.9156 -27.5594 -24.6295)\"><defs>\n<path id=\"xp\" d=\"M52 114.4A9 9 0 0 1 52 113.6L52.2 110.2A9 9 0 0 1 52.2 109.4L52.7 106.1A9 9 0 0 1 52.8 105.3L53.6 102A9 9 0 0 1 53.8 101.2L54.8 98A9 9 0 0 1 55 97.2L56.3 94.1A9 9 0 0 1 56.7 93.4L58.3 90.3A9 9 0 0 1 58.6 89.7L92.4 36.1A9 9 0 0 1 107.6 36.1L141.4 89.7A9 9 0 0 1 141.7 90.3L143.3 93.4A9 9 0 0 1 143.7 94.1L145 97.2A9 9 0 0 1 145.2 98L146.2 101.2A9 9 0 0 1 146.4 102L147.2 105.3A9 9 0 0 1 147.3 106.1L147.8 109.4A9 9 0 0 1 147.8 110.2L148 113.6A9 9 0 0 1 148 114.4L147.8 117.8A9 9 0 0 1 147.8 118.6L147.3 121.9A9 9 0 0 1 147.2 122.7L146.4 126A9 9 0 0 1 146.2 126.8L145.2 130A9 9 0 0 1 145 130.8L143.7 133.9A9 9 0 0 1 143.3 134.6L141.8 137.7A9 9 0 0 1 141.4 138.3L139.5 141.2A9 9 0 0 1 139.1 141.8L137 144.5A9 9 0 0 1 136.5 145.1L134.2 147.7A9 9 0 0 1 133.7 148.2L131.1 150.5A9 9 0 0 1 130.5 151L127.8 153.1A9 9 0 0 1 127.2 153.5L124.3 155.4A9 9 0 0 1 123.7 155.8L120.6 157.3A9 9 0 0 1 119.9 157.7L116.8 159A9 9 0 0 1 116 159.2L112.8 160.2A9 9 0 0 1 112 160.4L108.7 161.2A9 9 0 0 1 107.9 161.3L104.6 161.8A9 9 0 0 1 103.8 161.8L100.4 162A9 9 0 0 1 99.6 162L96.2 161.8A9 9 0 0 1 95.4 161.8L92.1 161.3A9 9 0 0 1 91.3 161.2L88 160.4A9 9 0 0 1 87.2 160.2L84 159.2A9 9 0 0 1 83.2 159L80.1 157.7A9 9 0 0 1 79.4 157.3L76.3 155.8A9 9 0 0 1 75.7 155.4L72.8 153.5A9 9 0 0 1 72.2 153.1L69.5 151A9 9 0 0 1 68.9 150.5L66.3 148.2A9 9 0 0 1 65.8 147.7L63.5 145.1A9 9 0 0 1 63 144.5L60.9 141.8A9 9 0 0 1 60.5 141.2L58.6 138.3A9 9 0 0 1 58.2 137.7L56.7 134.6A9 9 0 0 1 56.3 133.9L55 130.8A9 9 0 0 1 54.8 130L53.8 126.8A9 9 0 0 1 53.6 126L52.8 122.7A9 9 0 0 1 52.7 121.9L52.2 118.6A9 9 0 0 1 52.2 117.8Z\"/>\n<clipPath id=\"xs0\"><use href=\"#xp\" /></clipPath>\n<clipPath id=\"xL\"><rect x=\"-20\" y=\"-20\" width=\"120\" height=\"240\"/></clipPath><clipPath id=\"xR\"><rect x=\"100\" y=\"-20\" width=\"120\" height=\"240\"/></clipPath>\n<mask id=\"xmring\" maskUnits=\"userSpaceOnUse\" x=\"-20\" y=\"-20\" width=\"240\" height=\"240\"><g clip-path=\"url(#xs0)\"><use href=\"#xp\" fill=\"none\" stroke=\"#fff\" stroke-width=\"32\" stroke-linejoin=\"round\"/></g></mask><mask id=\"xmish\" maskUnits=\"userSpaceOnUse\" x=\"-20\" y=\"-20\" width=\"240\" height=\"240\"><g clip-path=\"url(#xs0)\"><use href=\"#xp\" fill=\"none\" stroke=\"#fff\" stroke-width=\"46\" stroke-linejoin=\"round\"/><use href=\"#xp\" fill=\"none\" stroke=\"#000\" stroke-width=\"32\" stroke-linejoin=\"round\"/></g></mask><mask id=\"xml12\" maskUnits=\"userSpaceOnUse\" x=\"-20\" y=\"-20\" width=\"240\" height=\"240\"><g clip-path=\"url(#xs0)\"><use href=\"#xp\" fill=\"none\" stroke=\"#fff\" stroke-width=\"25.1\" stroke-linejoin=\"round\"/><use href=\"#xp\" fill=\"none\" stroke=\"#000\" stroke-width=\"22.9\" stroke-linejoin=\"round\"/></g></mask><mask id=\"xml11\" maskUnits=\"userSpaceOnUse\" x=\"-20\" y=\"-20\" width=\"240\" height=\"240\"><g clip-path=\"url(#xs0)\"><use href=\"#xp\" fill=\"none\" stroke=\"#fff\" stroke-width=\"22.9\" stroke-linejoin=\"round\"/><use href=\"#xp\" fill=\"none\" stroke=\"#000\" stroke-width=\"21.1\" stroke-linejoin=\"round\"/></g></mask>\n\n\n\n<filter id=\"xbev\" filterUnits=\"userSpaceOnUse\" x=\"44.3\" y=\"23.9\" width=\"111.4\" height=\"145.8\"><feGaussianBlur in=\"SourceAlpha\" stdDeviation=\"2.4\" result=\"b\"/><feSpecularLighting in=\"b\" surfaceScale=\"5\" specularConstant=\"1.15\" specularExponent=\"26\" lighting-color=\"#fff\" result=\"s\"><feDistantLight azimuth=\"225\" elevation=\"38\"/></feSpecularLighting><feComposite in=\"s\" in2=\"SourceAlpha\" operator=\"in\" result=\"si\"/><feComposite in=\"SourceGraphic\" in2=\"si\" operator=\"arithmetic\" k1=\"0\" k2=\"1\" k3=\".9\" k4=\"0\"/></filter>\n<filter id=\"xbevS\" x=\"-15%\" y=\"-15%\" width=\"130%\" height=\"130%\"><feGaussianBlur in=\"SourceAlpha\" stdDeviation=\"1.3\" result=\"b\"/><feSpecularLighting in=\"b\" surfaceScale=\"3\" specularConstant=\"1\" specularExponent=\"22\" lighting-color=\"#fff\" result=\"s\"><feDistantLight azimuth=\"225\" elevation=\"42\"/></feSpecularLighting><feComposite in=\"s\" in2=\"SourceAlpha\" operator=\"in\" result=\"si\"/><feComposite in=\"SourceGraphic\" in2=\"si\" operator=\"arithmetic\" k1=\"0\" k2=\"1\" k3=\".75\" k4=\"0\"/><feDropShadow dx=\"0\" dy=\"1.6\" stdDeviation=\"1.2\" flood-color=\"#000\" flood-opacity=\".45\"/></filter>\n<filter id=\"xsoft\" x=\"-30%\" y=\"-30%\" width=\"160%\" height=\"160%\"><feGaussianBlur stdDeviation=\"3.2\"/></filter>\n\n<linearGradient id=\"xmt\" gradientUnits=\"userSpaceOnUse\" x1=\"38\" y1=\"26\" x2=\"162\" y2=\"174\"><stop offset=\"0\" stop-color=\"#F2D9FF\"/><stop offset=\".16\" stop-color=\"#E0AFFF\"/><stop offset=\".36\" stop-color=\"#C97BFF\"/><stop offset=\".5\" stop-color=\"#60219D\"/><stop offset=\".6\" stop-color=\"#E0AFFF\"/><stop offset=\".8\" stop-color=\"#8B35D6\"/><stop offset=\"1\" stop-color=\"#60219D\"/></linearGradient>\n<radialGradient id=\"xfd\" cx=\"50%\" cy=\"38%\" r=\"72%\"><stop offset=\"0\" stop-color=\"#8B35D6\"/><stop offset=\".55\" stop-color=\"#60219D\"/><stop offset=\"1\" stop-color=\"#3D116E\"/></radialGradient>\n<linearGradient id=\"xgsh\" gradientUnits=\"userSpaceOnUse\" x1=\"0\" y1=\"47.9\" x2=\"0\" y2=\"145.7\"><stop offset=\"0\" stop-color=\"#000\" stop-opacity=\".65\"/><stop offset=\".45\" stop-color=\"#000\" stop-opacity=\"0\"/></linearGradient>\n<linearGradient id=\"xrim\" gradientUnits=\"userSpaceOnUse\" x1=\"40\" y1=\"30\" x2=\"160\" y2=\"170\"><stop offset=\"0\" stop-color=\"#fff\"/><stop offset=\".45\" stop-color=\"#fff\" stop-opacity=\".25\"/><stop offset=\"1\" stop-color=\"#E0AFFF\" stop-opacity=\".7\"/></linearGradient>\n\n\n\n<radialGradient id=\"xdr\" cx=\"46%\" cy=\"62%\" r=\"62%\"><stop offset=\"0\" stop-color=\"#FFFFFF\"/><stop offset=\".38\" stop-color=\"#FFFFFF\"/><stop offset=\".72\" stop-color=\"#E0AFFF\"/><stop offset=\"1\" stop-color=\"#C97BFF\"/></radialGradient>\n<g id=\"xbody\">\n<use href=\"#xp\" fill=\"url(#xfd)\"/>\n<rect x=\"-20\" y=\"-20\" width=\"240\" height=\"240\" fill=\"url(#xgsh)\" mask=\"url(#xmish)\"/>\n<g filter=\"url(#xbev)\"><rect x=\"-20\" y=\"-20\" width=\"240\" height=\"240\" fill=\"url(#xmt)\" mask=\"url(#xmring)\"/></g>\n<rect class=\"fine\" x=\"-20\" y=\"-20\" width=\"240\" height=\"240\" fill=\"#3D116E\" fill-opacity=\".5\" mask=\"url(#xml12)\"/>\n<rect class=\"fine\" x=\"-20\" y=\"-20\" width=\"240\" height=\"240\" fill=\"#F2D9FF\" fill-opacity=\".35\" mask=\"url(#xml11)\"/>\n<path d=\"M81 120.1A3 3 0 0 1 81 119.9L81.1 118.5A3 3 0 0 1 81.1 118.2L81.3 116.8A3 3 0 0 1 81.3 116.6L81.6 115.2A3 3 0 0 1 81.7 115L82.1 113.6A3 3 0 0 1 82.2 113.4L82.7 112.1A3 3 0 0 1 82.8 111.9L83.5 110.5A3 3 0 0 1 83.6 110.5L97.4 84.9A3 3 0 0 1 102.6 84.9L116.4 110.5A3 3 0 0 1 116.5 110.5L117.2 111.9A3 3 0 0 1 117.3 112.1L117.8 113.4A3 3 0 0 1 117.9 113.6L118.3 115A3 3 0 0 1 118.4 115.2L118.7 116.6A3 3 0 0 1 118.7 116.8L118.9 118.2A3 3 0 0 1 118.9 118.5L119 119.9A3 3 0 0 1 119 120.1L118.9 121.5A3 3 0 0 1 118.9 121.8L118.7 123.2A3 3 0 0 1 118.7 123.4L118.4 124.8A3 3 0 0 1 118.3 125L117.9 126.4A3 3 0 0 1 117.8 126.6L117.3 127.9A3 3 0 0 1 117.2 128.1L116.5 129.4A3 3 0 0 1 116.4 129.6L115.6 130.8A3 3 0 0 1 115.5 131L114.6 132.1A3 3 0 0 1 114.5 132.3L113.5 133.3A3 3 0 0 1 113.3 133.5L112.3 134.5A3 3 0 0 1 112.1 134.6L111 135.5A3 3 0 0 1 110.8 135.6L109.6 136.4A3 3 0 0 1 109.4 136.5L108.1 137.2A3 3 0 0 1 107.9 137.3L106.6 137.8A3 3 0 0 1 106.4 137.9L105 138.3A3 3 0 0 1 104.8 138.4L103.4 138.7A3 3 0 0 1 103.2 138.7L101.8 138.9A3 3 0 0 1 101.5 138.9L100.1 139A3 3 0 0 1 99.9 139L98.5 138.9A3 3 0 0 1 98.2 138.9L96.8 138.7A3 3 0 0 1 96.6 138.7L95.2 138.4A3 3 0 0 1 95 138.3L93.6 137.9A3 3 0 0 1 93.4 137.8L92.1 137.3A3 3 0 0 1 91.9 137.2L90.6 136.5A3 3 0 0 1 90.4 136.4L89.2 135.6A3 3 0 0 1 89 135.5L87.9 134.6A3 3 0 0 1 87.7 134.5L86.7 133.5A3 3 0 0 1 86.5 133.3L85.5 132.3A3 3 0 0 1 85.4 132.1L84.5 131A3 3 0 0 1 84.4 130.8L83.6 129.6A3 3 0 0 1 83.5 129.4L82.8 128.1A3 3 0 0 1 82.7 127.9L82.2 126.6A3 3 0 0 1 82.1 126.4L81.7 125A3 3 0 0 1 81.6 124.8L81.3 123.4A3 3 0 0 1 81.3 123.2L81.1 121.8A3 3 0 0 1 81.1 121.5Z\" fill=\"#fff\" opacity=\".75\" filter=\"url(#xsoft)\"/><path d=\"M81 120.1A3 3 0 0 1 81 119.9L81.1 118.5A3 3 0 0 1 81.1 118.2L81.3 116.8A3 3 0 0 1 81.3 116.6L81.6 115.2A3 3 0 0 1 81.7 115L82.1 113.6A3 3 0 0 1 82.2 113.4L82.7 112.1A3 3 0 0 1 82.8 111.9L83.5 110.5A3 3 0 0 1 83.6 110.5L97.4 84.9A3 3 0 0 1 102.6 84.9L116.4 110.5A3 3 0 0 1 116.5 110.5L117.2 111.9A3 3 0 0 1 117.3 112.1L117.8 113.4A3 3 0 0 1 117.9 113.6L118.3 115A3 3 0 0 1 118.4 115.2L118.7 116.6A3 3 0 0 1 118.7 116.8L118.9 118.2A3 3 0 0 1 118.9 118.5L119 119.9A3 3 0 0 1 119 120.1L118.9 121.5A3 3 0 0 1 118.9 121.8L118.7 123.2A3 3 0 0 1 118.7 123.4L118.4 124.8A3 3 0 0 1 118.3 125L117.9 126.4A3 3 0 0 1 117.8 126.6L117.3 127.9A3 3 0 0 1 117.2 128.1L116.5 129.4A3 3 0 0 1 116.4 129.6L115.6 130.8A3 3 0 0 1 115.5 131L114.6 132.1A3 3 0 0 1 114.5 132.3L113.5 133.3A3 3 0 0 1 113.3 133.5L112.3 134.5A3 3 0 0 1 112.1 134.6L111 135.5A3 3 0 0 1 110.8 135.6L109.6 136.4A3 3 0 0 1 109.4 136.5L108.1 137.2A3 3 0 0 1 107.9 137.3L106.6 137.8A3 3 0 0 1 106.4 137.9L105 138.3A3 3 0 0 1 104.8 138.4L103.4 138.7A3 3 0 0 1 103.2 138.7L101.8 138.9A3 3 0 0 1 101.5 138.9L100.1 139A3 3 0 0 1 99.9 139L98.5 138.9A3 3 0 0 1 98.2 138.9L96.8 138.7A3 3 0 0 1 96.6 138.7L95.2 138.4A3 3 0 0 1 95 138.3L93.6 137.9A3 3 0 0 1 93.4 137.8L92.1 137.3A3 3 0 0 1 91.9 137.2L90.6 136.5A3 3 0 0 1 90.4 136.4L89.2 135.6A3 3 0 0 1 89 135.5L87.9 134.6A3 3 0 0 1 87.7 134.5L86.7 133.5A3 3 0 0 1 86.5 133.3L85.5 132.3A3 3 0 0 1 85.4 132.1L84.5 131A3 3 0 0 1 84.4 130.8L83.6 129.6A3 3 0 0 1 83.5 129.4L82.8 128.1A3 3 0 0 1 82.7 127.9L82.2 126.6A3 3 0 0 1 82.1 126.4L81.7 125A3 3 0 0 1 81.6 124.8L81.3 123.4A3 3 0 0 1 81.3 123.2L81.1 121.8A3 3 0 0 1 81.1 121.5Z\" fill=\"url(#xdr)\" filter=\"url(#xbevS)\"/><ellipse cx=\"93\" cy=\"112\" rx=\"4\" ry=\"7\" fill=\"#fff\" opacity=\".9\" transform=\"rotate(20 93 112)\"/>\n<g clip-path=\"url(#xs0)\"><rect x=\"0\" y=\"0\" width=\"100\" height=\"200\" fill=\"#fff\" opacity=\".1\"/><rect x=\"100\" y=\"0\" width=\"100\" height=\"200\" fill=\"#000\" opacity=\".12\"/></g>\n<use href=\"#xp\" fill=\"none\" stroke=\"url(#xrim)\" stroke-width=\"1.6\"/>\n<use href=\"#xp\" fill=\"none\" stroke=\"#000\" stroke-opacity=\".35\" stroke-width=\".8\"/>\n</g>\n</defs>\n\n\n<use class=\"halfL\" href=\"#xbody\" clip-path=\"url(#xL)\"/>\n<use class=\"halfR\" href=\"#xbody\" clip-path=\"url(#xR)\"/>\n<g class=\"seam\" clip-path=\"url(#xs0)\"><path class=\"fine\" d=\"M99.4 0V200\" stroke=\"#000\" stroke-opacity=\".5\" stroke-width=\"1.2\"/><path class=\"fine\" d=\"M100.8 0V200\" stroke=\"#fff\" stroke-opacity=\".28\" stroke-width=\".8\"/></g>\n</g><g class=\"sm\" transform=\"matrix(0.9156 0 0 0.9156 -27.5594 -24.6295)\"><defs><path id=\"ssp\" d=\"M52 114.4A9 9 0 0 1 52 113.6L52.2 110.2A9 9 0 0 1 52.2 109.4L52.7 106.1A9 9 0 0 1 52.8 105.3L53.6 102A9 9 0 0 1 53.8 101.2L54.8 98A9 9 0 0 1 55 97.2L56.3 94.1A9 9 0 0 1 56.7 93.4L58.3 90.3A9 9 0 0 1 58.6 89.7L92.4 36.1A9 9 0 0 1 107.6 36.1L141.4 89.7A9 9 0 0 1 141.7 90.3L143.3 93.4A9 9 0 0 1 143.7 94.1L145 97.2A9 9 0 0 1 145.2 98L146.2 101.2A9 9 0 0 1 146.4 102L147.2 105.3A9 9 0 0 1 147.3 106.1L147.8 109.4A9 9 0 0 1 147.8 110.2L148 113.6A9 9 0 0 1 148 114.4L147.8 117.8A9 9 0 0 1 147.8 118.6L147.3 121.9A9 9 0 0 1 147.2 122.7L146.4 126A9 9 0 0 1 146.2 126.8L145.2 130A9 9 0 0 1 145 130.8L143.7 133.9A9 9 0 0 1 143.3 134.6L141.8 137.7A9 9 0 0 1 141.4 138.3L139.5 141.2A9 9 0 0 1 139.1 141.8L137 144.5A9 9 0 0 1 136.5 145.1L134.2 147.7A9 9 0 0 1 133.7 148.2L131.1 150.5A9 9 0 0 1 130.5 151L127.8 153.1A9 9 0 0 1 127.2 153.5L124.3 155.4A9 9 0 0 1 123.7 155.8L120.6 157.3A9 9 0 0 1 119.9 157.7L116.8 159A9 9 0 0 1 116 159.2L112.8 160.2A9 9 0 0 1 112 160.4L108.7 161.2A9 9 0 0 1 107.9 161.3L104.6 161.8A9 9 0 0 1 103.8 161.8L100.4 162A9 9 0 0 1 99.6 162L96.2 161.8A9 9 0 0 1 95.4 161.8L92.1 161.3A9 9 0 0 1 91.3 161.2L88 160.4A9 9 0 0 1 87.2 160.2L84 159.2A9 9 0 0 1 83.2 159L80.1 157.7A9 9 0 0 1 79.4 157.3L76.3 155.8A9 9 0 0 1 75.7 155.4L72.8 153.5A9 9 0 0 1 72.2 153.1L69.5 151A9 9 0 0 1 68.9 150.5L66.3 148.2A9 9 0 0 1 65.8 147.7L63.5 145.1A9 9 0 0 1 63 144.5L60.9 141.8A9 9 0 0 1 60.5 141.2L58.6 138.3A9 9 0 0 1 58.2 137.7L56.7 134.6A9 9 0 0 1 56.3 133.9L55 130.8A9 9 0 0 1 54.8 130L53.8 126.8A9 9 0 0 1 53.6 126L52.8 122.7A9 9 0 0 1 52.7 121.9L52.2 118.6A9 9 0 0 1 52.2 117.8Z\"/><clipPath id=\"sss\"><use href=\"#ssp\" /></clipPath>\n<mask id=\"ssr\" maskUnits=\"userSpaceOnUse\" x=\"-20\" y=\"-20\" width=\"240\" height=\"240\"><g clip-path=\"url(#sss)\"><use href=\"#ssp\" fill=\"none\" stroke=\"#fff\" stroke-width=\"40\" stroke-linejoin=\"round\"/></g></mask>\n\n<linearGradient id=\"ssm\" gradientUnits=\"userSpaceOnUse\" x1=\"40\" y1=\"30\" x2=\"160\" y2=\"170\"><stop offset=\"0\" stop-color=\"#F2D9FF\"/><stop offset=\".3\" stop-color=\"#E0AFFF\"/><stop offset=\".62\" stop-color=\"#C97BFF\"/><stop offset=\"1\" stop-color=\"#8B35D6\"/></linearGradient>\n<linearGradient id=\"ssd\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#60219D\"/><stop offset=\"1\" stop-color=\"#3D116E\"/></linearGradient>\n<radialGradient id=\"ssg\" cx=\"45%\" cy=\"62%\" r=\"65%\"><stop offset=\"0\" stop-color=\"#fff\"/><stop offset=\".55\" stop-color=\"#fff\"/><stop offset=\"1\" stop-color=\"#E0AFFF\"/></radialGradient>\n</defs>\n<use href=\"#ssp\" fill=\"url(#ssd)\"/><rect x=\"-20\" y=\"-20\" width=\"240\" height=\"240\" fill=\"url(#ssm)\" mask=\"url(#ssr)\"/><path d=\"M79 118.1A3 3 0 0 1 79 117.9L79.1 116.3A3 3 0 0 1 79.1 116L79.3 114.5A3 3 0 0 1 79.3 114.2L79.7 112.7A3 3 0 0 1 79.8 112.4L80.2 110.9A3 3 0 0 1 80.3 110.7L80.9 109.2A3 3 0 0 1 81 109L81.8 107.5A3 3 0 0 1 81.8 107.5L97.4 78.9A3 3 0 0 1 102.6 78.9L118.2 107.5A3 3 0 0 1 118.2 107.5L119 109A3 3 0 0 1 119.1 109.2L119.7 110.7A3 3 0 0 1 119.8 110.9L120.2 112.4A3 3 0 0 1 120.3 112.7L120.7 114.2A3 3 0 0 1 120.7 114.5L120.9 116A3 3 0 0 1 120.9 116.3L121 117.9A3 3 0 0 1 121 118.1L120.9 119.7A3 3 0 0 1 120.9 120L120.7 121.5A3 3 0 0 1 120.7 121.8L120.3 123.3A3 3 0 0 1 120.2 123.6L119.8 125.1A3 3 0 0 1 119.7 125.3L119.1 126.8A3 3 0 0 1 119 127L118.2 128.4A3 3 0 0 1 118.1 128.6L117.3 129.9A3 3 0 0 1 117.1 130.1L116.2 131.4A3 3 0 0 1 116 131.6L114.9 132.8A3 3 0 0 1 114.8 132.9L113.6 134A3 3 0 0 1 113.4 134.2L112.1 135.1A3 3 0 0 1 111.9 135.3L110.6 136.1A3 3 0 0 1 110.4 136.2L109 137A3 3 0 0 1 108.8 137.1L107.3 137.7A3 3 0 0 1 107.1 137.8L105.6 138.2A3 3 0 0 1 105.3 138.3L103.8 138.7A3 3 0 0 1 103.5 138.7L102 138.9A3 3 0 0 1 101.7 138.9L100.1 139A3 3 0 0 1 99.9 139L98.3 138.9A3 3 0 0 1 98 138.9L96.5 138.7A3 3 0 0 1 96.2 138.7L94.7 138.3A3 3 0 0 1 94.4 138.2L92.9 137.8A3 3 0 0 1 92.7 137.7L91.2 137.1A3 3 0 0 1 91 137L89.6 136.2A3 3 0 0 1 89.4 136.1L88.1 135.3A3 3 0 0 1 87.9 135.1L86.6 134.2A3 3 0 0 1 86.4 134L85.2 132.9A3 3 0 0 1 85.1 132.8L84 131.6A3 3 0 0 1 83.8 131.4L82.9 130.1A3 3 0 0 1 82.7 129.9L81.9 128.6A3 3 0 0 1 81.8 128.4L81 127A3 3 0 0 1 80.9 126.8L80.3 125.3A3 3 0 0 1 80.2 125.1L79.8 123.6A3 3 0 0 1 79.7 123.3L79.3 121.8A3 3 0 0 1 79.3 121.5L79.1 120A3 3 0 0 1 79.1 119.7Z\" fill=\"url(#ssg)\"/><use href=\"#ssp\" fill=\"none\" stroke=\"#3D116E\" stroke-width=\"7\" stroke-linejoin=\"round\"/></g></svg>";
// Small helpers shared by every module. normalizeGameName is also the storage key for a game's priority,
  // its place in the order and its ignored record, so it must stay character for character as in 3.x.
  const HOST_ID = 'exp-dropper-root';
  const cleanText = value => String(value || '').replace(/\s+/g, ' ').trim();
  const normalizeGameName = value => cleanText(value).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
  const parseTime = value => { const ms = value ? Date.parse(value) : 0; return Number.isFinite(ms) ? ms : 0; };
  // Twitch's own pages: an address with one of these names is no channel.
  const RESERVED = new Set([
    'activate', 'clips', 'creatorcamp', 'directory', 'downloads', 'drops', 'events', 'friends', 'inventory', 'jobs',
    'login', 'messages', 'moderator', 'p', 'popout', 'prime', 'privacy', 'products', 'redeem', 'rewards', 'search',
    'settings', 'signup', 'store', 'subs', 'subscriptions', 'team', 'teams', 'turbo', 'user', 'videos', 'wallet',
  ]);
  // The computer's clock can be set back while Dropper runs: wrong when the PC starts, corrected minutes later (Desktop,
  // 2026-12-25: 16 hours ahead). A time kept until then lies ahead of the clock, and a wait counted from it would last as
  // long as the step, so a saved time more than a minute ahead does not count.
  const CLOCK_STEP_MS = 60 * 1000;
  const isAhead = (time, at) => Number(time) - at > CLOCK_STEP_MS;
  // An open page keeps dozens of such times, and the tab saves its routing with more. So when the latest time the page has
  // seen, or its saved routing, lies ahead of the clock, the tab starts over: the routing is dropped (its campaign was
  // picked by the wrong time) and the page loaded again. At most once in ten minutes, and not within half a minute of the
  // viewer's last key, which would lose a chat message. Asked on every heartbeat; true when the page is on its way out.
  // While Dropper is off (`paused`) the page is left alone, and the step counts once it is on again.
  const CLOCK_RESTART_EVERY_MS = 10 * 60 * 1000, CLOCK_TYPING_MS = 30 * 1000;
  function createClockWatch({ store, log, now = Date.now, page = window }) {
    let latest = Math.max(now(), Number(store.session.get('controller', null)?.updatedAt) || 0), typedAt = -Infinity;
    page.addEventListener('keydown', event => { if (event.isTrusted) typedAt = page.performance.now(); }, { capture: true, passive: true });
    const sinceRestart = at => Math.abs(at - Number(store.session.get('clockRestartAt', 0)));
    function setBack(paused = false) {
      const at = now();
      latest = Math.max(latest, at);
      if (paused || !isAhead(latest, at) || page.performance.now() - typedAt < CLOCK_TYPING_MS) return false;
      if (sinceRestart(at) < CLOCK_RESTART_EVERY_MS) return false;
      store.session.set('clockRestartAt', at);
      store.session.remove('controller');
      log('lifecycle', "The computer's clock was set back · Loading the page again");
      page.location.reload();
      return true;
    }
    // The load that follows is Dropper's own, not the viewer opening the page.
    return { setBack, restarted: () => sinceRestart(now()) < 20 * 1000 };
  }

// Saved data: the settings, the records of each account, and what one tab remembers.
  const SETTINGS_GM_KEY = 'exp:v3:dropper:settings', SITE_SETTINGS = 'tdh-settings-v3';
  const CAMPAIGN_MEMORY_RESET_VERSION = '3.2.6';
  const CLAIM_HISTORY_LIMIT = 100;

  const SETTING_DEFAULTS = Object.freeze({
    // Off: tracking and the menu stay, everything Dropper does by itself stops.
    enabled: true,
    claimBonus: true,
    keepTabActive: true,
    claimDrops: true,
    progressInTitle: true,
    findNextStream: true,
    muteRestarted: true,
    backgroundEarning: false,
    resumeSessionOnRestart: true,
    restoreChannelPlayer: true,
    rememberContentWarnings: false,
    reduceMotion: false,
    dropDetails: true,
    uiTheme: 'system',
    siteColors: 'system',
    hideTwitchSubscriptionPromos: true,
    campaignStrategy: 'priority',
    protectedChannels: Object.freeze([]),
    excludedChannels: Object.freeze([]),
    switchPolicy: 'normal',
    updateNotifications: true,
  });
  const CHOICES = Object.freeze({
    uiTheme: ['light', 'dark', 'system'],
    siteColors: ['light', 'dark', 'system'],
    switchPolicy: ['normal', 'stopped-earning'],
    campaignStrategy: ['priority', 'deadline', 'completion', 'shortest'],
  });

  // Dropper's records are in the script manager, as text under the names they had in the site's storage up to 4.x. What
  // belongs to one tab is in that tab's session storage and goes with it. Only two things are in the site's own storage,
  // for the tabs to tell each other which one is in charge ('dropper-tab-presence-v1') and, in a browser without locks,
  // which one is claiming ('dropper-claim-lease-v1').
  // How a name goes on: 'global' not at all, 'account' with `:account:<login>`, 'records' with that and `:<id>`.
  const RECORDS = 'exp:v3:dropper:';
  const KEPT = Object.freeze({
    gqlOperations: ['dropper-gql-operations-v1', 'global'],
    categorySlugs: ['dropper-category-slugs-v4', 'global'],
    campaignMemory: ['dropper-campaign-memory-v1', 'account'],
    campaignMemoryReset: ['dropper-campaign-memory-reset-v1', 'account'],
    priorityOrder: ['dropper-campaign-priority-order-v1', 'account'],
    ignoredGames: ['dropper-ignored-campaign-games-v1', 'account'],
    tabInChargeSince: ['dropper-automation-tab-since-v1', 'account'],
    claimVisits: ['dropper-claim-visits-v1', 'account'],
    priority: ['dropper-campaign-priority-v1', 'records'],
    claimHistory: ['dropper-claim-history-v1', 'records'],
    channels: ['dropper-channel-lists-v1', 'account'],
  });
  // One tab's working state, each under `:account:<login>`.
  const TAB = Object.freeze({
    activityLog: 'dropper-activity-log',
    mutePending: 'dropper-mute-pending-v1',
    viewingIntent: 'dropper-viewing-intent-v1',
    viewingNavigation: 'dropper-viewing-navigation-v1',
    viewingSelection: 'dropper-viewing-selection-v1',
    manualStreamLock: 'dropper-manual-stream-lock-v1',
    kickRoutedChannel: 'dropper-kick-routed-channel-v1',
    clientIntegrity: 'dropper-client-integrity-v1',
    campaignCatalog: 'dropper-campaign-catalog',
    campaignPageImport: 'dropper-campaign-page-import-v1',
    networkState: 'dropper-network-state',
    creditedProgressAt: 'dropper-credited-progress-at-v1',
    progressTimeline: 'dropper-progress-timeline-v1',
    recoveryLoop: 'dropper-recovery-loop-v1',
    campaignRestrictions: 'dropper-campaign-restrictions-v1',
    viewerId: 'dropper-viewer-id-v1',
    nativeEarnedRewards: 'dropper-native-earned-rewards-v1',
    controller: 'dropper-controller-v4',
    switchingTab: 'dropper-switching-tab-v1',
    claimDetour: 'dropper-claim-detour-v1',
    claimVisits: 'dropper-claim-visits-v1',
    clockRestartAt: 'dropper-clock-restart-v1',
    standsDown: 'dropper-stands-down-v1',
    ranVersion: 'dropper-ran-version-v1',
  });
  const SHARED = /^dropper-(tab-presence|claim-lease)-v1:/, TAB_ENTRY = /^dropper-tab-presence-v1:/;
  const OURS = /^(dropper|tdh)-/;

  const ourNames = storage => Array.from({ length: storage.length }, (_, index) => storage.key(index)).filter(key => OURS.test(key));
  const pageNames = storage => { try { return ourNames(storage); } catch (_) { return null; } };
  // A tab with 4.x says that it is open, but not which version it has. It signs off when it closes, not when it was only put to
  // sleep: for a day it may come back.
  const isOlderTab = (entry, at) => Boolean(entry) && !entry.version && Math.abs(at - (Number(entry.at) || 0)) < 24 * 60 * 60 * 1000;

  // Up to 4.x the records were in the storage of Twitch and Kick, where the site can read them. After the update they stay there for a
  // week, and as long as a tab with 4.x is open: also one that was only asleep would find its order gone and ask for a claim a second
  // time, and nobody can tell whether there is one. Until then every tab uses them there. Then they move, once and all of them.
  const STAY_MS = 7 * 24 * 60 * 60 * 1000, ON_THE_WAY_MS = 10 * 1000;
  // lost(): the site's storage had nothing, so whatever this browser had there is gone. Before they begin anew, and again each time
  // until it says true: what Sync still knows of them would count as removed. alone(run): runs it a moment later, in one tab of the
  // site at a time, and not at all while another one is at it. A tab that has slept hears first of what the others have done: else it
  // would move its old copy over newer ones. And of two that move at once each could take what the other clears away for removed.
  function createRecords(keep, page = null, { site = '', now = Date.now, lost = () => true, alone = run => run() } = {}) {
    const SITE = 'site', MANAGER = 'manager', HERE = 'dropper-records-here-v1', main = site.replace(/^(player|embed)\./, 'www.'), moved = host => `${RECORDS}moved:${host}`, VERSION = RECORDS + 'installed-version';
    const known = new Set(Object.values(KEPT).map(([name]) => name)), isRecord = name => known.has(name.split(':', 1)[0]), unread = new Set();
    // Where they are, '' while nobody knows: then nothing counts as read, and nothing is saved.
    let place = page ? '' : MANAGER, missing = 0;
    // Another tab may have moved them: then the mark is gone, and the manager says so. Its word comes with its values, and until
    // it is there nothing can be read: that is not the same as nothing being there.
    function atSite() {
      if (place !== SITE || keep.outdated()) return false;
      if (page.getItem(HERE) !== null) return true;
      if (keep.read(moved(site), null) === null) throw new Error('The records are on their way');
      place = MANAGER; return false;
    }
    const olderTab = names => names.some(name => { try { return TAB_ENTRY.test(name) && isOlderTab(JSON.parse(page.getItem(name)), now()); } catch (_) { return false; } });
    // The mark says since when, too. Where not even that fits in, a tab with 4.x can't save anything either: then they move at once.
    // seen: it was there a moment ago. One that has gone since is not set again: another tab has moved them.
    function stay(due, seen) {
      try {
        const since = Number(page.getItem(HERE)) || 0; if (!since && seen) return true;
        if (!since) page.setItem(HERE, String(now()));
        place = SITE; return !due?.(since || now());
      } catch (_) { return false; }
    }
    function drop(name) { try { page.removeItem(name); } catch (_) { /* closed to us */ } }
    // The settings of 3.x, as long as the manager has not taken them.
    function siteSettings() { try { return JSON.parse(page.getItem(SITE_SETTINGS)); } catch (_) { return null; } }
    // With every heartbeat until they are in the manager. While one of the two can't be read nothing is taken and nothing deleted.
    // mine: this is the one tab that may move them now.
    function move(mine = false) {
      try { if (place === MANAGER && !mine || place === SITE && !atSite()) return; missing = 0; } catch (_) {
        // Neither here nor on their way, as far as the manager can be read, for so long: the site's storage was cleared while the page was
        // open. They begin anew there, and not in the manager, which may have those another tab has moved without this one hearing of it.
        if (!keep.sure(() => [keep.read(moved(site), null)])) { missing = 0; return; }
        missing ||= now(); if (Math.abs(now() - missing) >= ON_THE_WAY_MS && (site !== main || lost()) && stay()) missing = 0;
        return;
      }
      const all = pageNames(page), told = all && keep.sure(() => [keep.read(moved(site), null)]); if (!told) return;
      const first = told[0] === null, names = all.filter(name => !SHARED.test(name)), used = place === SITE || names.some(isRecord), older = olderTab(all);
      // After a Reset nothing is taken: what was deleted on one site does not come back from the other one's storage.
      if (keep.resets) { place = MANAGER; names.forEach(drop); return; }
      const settings = siteSettings(); if (settings && keep.read(SETTINGS_GM_KEY, null) === null) keep.set(SETTINGS_GM_KEY, cleanSettings(settings));
      try { const version = page.getItem('dropper-last-version-v2'); if (version !== null && keep.read(VERSION, null) === null) keep.set(VERSION, version); } catch (_) { /* nor a version */ }
      if (first && !used && !mine && site === main && !lost()) return;
      if (first && used && stay(since => !older && Math.abs(now() - since) >= STAY_MS, place === SITE || all.includes(HERE))) return;
      // Moved already, or nothing there to move: from here on every page looks at the manager. What a tab with 4.x leaves behind later
      // is its own for as long as it is open.
      if (!first || !used) place = MANAGER; if (!first && older) return;
      if (!mine) { alone(() => move(true)); return; }
      // The first move replaces what the manager has. The copies of Twitch's player page never do: that page has a storage of its
      // own. had: what was there before, for a try that fails leaves nothing behind.
      const had = new Map(), taken = new Map(), replaces = first && site === main;
      function take(name) {
        const value = page.getItem(name); if (value === null || value === taken.get(name)) return true;
        if (!had.has(name)) { const before = keep.sure(() => [keep.read(RECORDS + name, null)]); if (!before) return false; if (before[0] !== null && !replaces) return true; had.set(name, before[0]); }
        taken.set(name, value); return keep.set(RECORDS + name, value);
      }
      let done = false; try { done = names.filter(isRecord).every(take) && (!first || keep.set(moved(site), now())); } catch (_) { /* one was not given */ }
      if (!done) {
        for (const [name, before] of had) if (before === null) keep.remove(RECORDS + name); else keep.set(RECORDS + name, before);
        return;
      }
      // From here on every tab looks at the manager. What one of them has changed on the site meanwhile comes along.
      place = MANAGER; drop(HERE);
      for (const name of new Set([...taken.keys(), ...(pageNames(page) || names).filter(name => !SHARED.test(name))])) try {
        if (name === SITE_SETTINGS && siteSettings() && keep.read(SETTINGS_GM_KEY, null) === null) continue;
        if (!isRecord(name) || (page.getItem(name) === null ? !taken.has(name) || keep.remove(RECORDS + name) : take(name))) page.removeItem(name);
      } catch (_) { /* it stays there, and nobody reads it */ }
    }
    return Object.freeze({
      get here() { return place === SITE; }, move: () => move(), siteSettings, closed: !page,
      // Whether this page has all records there are: not only the few of Twitch's player's page, and not only what the manager has while
      // the others are in a storage that is closed to it.
      get complete() { return Boolean(page) && site === main || place === MANAGER && (Boolean(keep.resets) || keep.read(moved(main), null) !== null); },
      // What could not be read is not saved over: the new one was made without knowing it.
      getItem(key) {
        unread.add(key); if (!place) { keep.missed(); return null; }
        if (place === SITE) try { const value = page.getItem(key); if (atSite()) { unread.delete(key); return value; } } catch (_) { keep.missed(); return null; }
        unread.delete(key); return keep.read(RECORDS + key, null);
      },
      // Another tab may move them at any moment: what was written where they no longer are is written again.
      setItem(key, value) {
        if (!place || unread.has(key)) throw new Error('Not known what is there');
        if (atSite()) { page.setItem(key, String(value)); if (atSite()) return; }
        if (!keep.set(RECORDS + key, String(value))) throw new Error('The script manager did not save it');
      },
      removeItem(key) {
        if (!place) throw new Error('Not known what is there');
        if (atSite()) { page.removeItem(key); if (atSite()) return; }
        if (!keep.remove(RECORDS + key)) throw new Error('The script manager did not delete it');
      },
      names(prefix) {
        if (!place) { keep.missed(); return []; }
        if (place === SITE) try { const names = ourNames(page).filter(name => name.startsWith(prefix)); if (atSite()) return names; } catch (_) { keep.missed(); return []; }
        return keep.names(RECORDS + prefix).map(name => name.slice(RECORDS.length));
      },
    });
  }
  // After a Reset: this tab's state, and what the tabs told each other.
  function clearPage(...storages) {
    for (const storage of storages) for (const name of pageNames(storage) || []) try { storage.removeItem(name); } catch (_) { /* as above */ }
  }
  // A Reset made in another tab: what this one still has in its own storage goes when its page loads the next time.
  function clearAfterReset(session, keep) {
    const COUNT = 'dropper-resets-v1'; if (keep.unread) return;
    try { if ((Number(session.getItem(COUNT)) || 0) === keep.resets) return; clearPage(session); session.setItem(COUNT, String(keep.resets)); } catch (_) { /* as above */ }
  }

  // The order keeps this many games. When it is full, a new one takes the place of the last one that has no campaign now.
  const ORDER_LIMIT = 250;
  function orderWith(order, added, isOpen) {
    const over = order.length + added.length - ORDER_LIMIT, spare = over > 0 ? order.filter(game => !isOpen(game)).slice(-over) : [];
    return [...order.filter(game => !spare.includes(game)), ...added];
  }

  function settingValue(name, value) {
    const fallback = SETTING_DEFAULTS[name];
    if (typeof fallback === 'boolean') return typeof value === 'boolean' ? value : fallback;
    if (Array.isArray(fallback)) {
      return Array.isArray(value)
        ? [...new Set(value.filter(item => typeof item === 'string').map(item => item.trim().toLowerCase()).filter(item => /^[a-z0-9_]{1,25}$/.test(item)))].slice(0, 100)
        : [];
    }
    const choice = name === 'campaignStrategy' ? cleanText(value).toLowerCase() : value;
    return CHOICES[name].includes(choice) ? choice : fallback;
  }

  // What is kept of stored settings: those there are now, and the one that had another name in 3.x. Not what that version kept to sign in.
  function cleanSettings(value) {
    const stored = value && typeof value === 'object' && !Array.isArray(value) ? value : {}, older = stored.hideChatSubscriptionPromos, all = older == null ? stored : { hideTwitchSubscriptionPromos: older, ...stored };
    return Object.fromEntries(Object.keys(SETTING_DEFAULTS).filter(name => Object.hasOwn(all, name)).map(name => [name, settingValue(name, all[name])]));
  }

  function createStore({ keep, records = createRecords(keep), session, cookie = () => '', now = Date.now } = {}) {
    let writable = true;
    { const stored = keep.read(SETTINGS_GM_KEY, null); if (stored?.authToken !== undefined) keep.set(SETTINGS_GM_KEY, cleanSettings(stored)); }
    const login = () => cleanText(cookie('login') || cookie('name') || '').replace(/^@/, '').toLowerCase();
    const suffix = (account = login()) => encodeURIComponent(cleanText(account).toLowerCase() || 'signed-out');
    const scoped = (key, account) => `${key}:account:${suffix(account)}`;

    const read = (storage, key) => { try { return storage.getItem(key); } catch (_) { return null; } };
    const write = (storage, key, value) => {
      if (!writable) return false;
      try { storage.setItem(key, value); return true; } catch (_) { return false; }
    };
    const remove = (storage, key) => { if (!writable) return false; try { storage.removeItem(key); return true; } catch (_) { return false; } };
    const parse = (raw, fallback) => { if (raw == null) return fallback; try { return JSON.parse(raw); } catch (_) { return fallback; } };

    // Settings: only what was changed is stored, everything else has its default. While they can't be read they are as they were, and
    // Dropper is off where they never could be.
    let latest = { enabled: false };
    function storedSettings() {
      const found = keep.sure(() => [keep.read(SETTINGS_GM_KEY, null)]); if (!found) return latest;
      return latest = cleanSettings(found[0] ?? records.siteSettings?.());
    }
    // The two lists of channels belong to the account. Up to 4.x they were settings, the same for every account here: one that has
    // no lists of its own yet goes on with those. Null when nothing is saved at all.
    const LISTS = ['protectedChannels', 'excludedChannels'];
    function channels(account, stored = storedSettings()) {
      const saved = keptValue.get('channels', null, account) || stored;
      return LISTS.some(name => Object.hasOwn(saved, name)) ? Object.fromEntries(LISTS.map(name => [name, settingValue(name, saved[name])])) : null;
    }
    const setChannels = (lists, account) => keptValue.set('channels', { ...channels(account), ...Object.fromEntries(LISTS.filter(name => lists[name]).map(name => [name, settingValue(name, lists[name])])) }, account);
    function settings() { const stored = storedSettings(); return { ...SETTING_DEFAULTS, ...stored, ...channels(undefined, stored) }; }
    // account: whose lists of channels they are, where it is not the one that is signed in now.
    function saveSettings(patch = {}, account) {
      const stored = { ...storedSettings() }, names = Object.keys(patch).filter(name => Object.hasOwn(SETTING_DEFAULTS, name)), others = names.filter(name => !LISTS.includes(name));
      for (const name of others) stored[name] = settingValue(name, patch[name]);
      if (writable && others.length) keep.set(SETTINGS_GM_KEY, stored);
      if (others.length < names.length) setChannels(patch, account);
      return settings();
    }

    // Account-scoped session values (one tab's working state).
    const sessionValue = {
      get: (name, fallback, account) => parse(read(session, scoped(TAB[name], account)), fallback),
      set: (name, value, account) => write(session, scoped(TAB[name], account), JSON.stringify(value)),
      remove: (name, account) => remove(session, scoped(TAB[name], account)),
    };
    // Records with one value, of an account where KEPT says so.
    const keptKey = (name, account) => KEPT[name][1] === 'account' ? scoped(KEPT[name][0], account) : KEPT[name][0];
    const keptValue = {
      get: (name, fallback, account) => parse(read(records, keptKey(name, account)), fallback),
      set: (name, value, account) => write(records, keptKey(name, account), JSON.stringify(value)),
    };

    // Whether everything that decides on the next stream can be read at this moment. Else nobody knows which games are ignored.
    const known = account => keep.sure(() => [keep.read(SETTINGS_GM_KEY, null), ...['channels', 'priorityOrder', 'ignoredGames'].map(name => read(records, keptKey(name, account)))]) !== null;

    // Priorities: one key per game (-1, 1; 0 is no key) plus the ranked order (normalized names).
    const priorityPrefix = account => scoped(KEPT.priority[0], account) + ':';
    function priority(game, account) {
      const raw = read(records, priorityPrefix(account) + encodeURIComponent(normalizeGameName(game)));
      if (raw == null) return { value: 0, explicit: false };
      const value = Number(raw);
      return { value: [-1, 0, 1].includes(value) ? value : 0, explicit: true };
    }
    function setPriority(game, value, account) {
      if (![-1, 0, 1].includes(value) || !normalizeGameName(game)) return false;
      const key = priorityPrefix(account) + encodeURIComponent(normalizeGameName(game));
      if (value === 0) return remove(records, key);
      return write(records, key, String(value));
    }
    function priorities(account) {
      const prefix = priorityPrefix(account);
      return Object.fromEntries(records.names(prefix).map(key => [decodeURIComponent(key.slice(prefix.length)), Number(read(records, key)) || 0]));
    }
    const cleanOrder = list => [...new Set((Array.isArray(list) ? list : []).map(normalizeGameName).filter(Boolean))].slice(0, ORDER_LIMIT);
    const priorityOrder = account => cleanOrder(parse(read(records, scoped(KEPT.priorityOrder[0], account)), []));
    function setPriorityOrder(list, account) {
      const clean = cleanOrder(list);
      write(records, scoped(KEPT.priorityOrder[0], account), JSON.stringify(clean));
      return clean;
    }

    // Ignored games: { updatedAt, games: { normalized: { game, expiresAt, ignoredAt } } }. Expired entries are
    // left out when read and dropped on the next write, as in 3.x.
    const ignoredCache = new Map();
    function parsedIgnored(account) {
      const key = scoped(KEPT.ignoredGames[0], account), raw = read(records, key);
      const cached = ignoredCache.get(key);
      if (cached && cached.raw === raw) return cached;
      const saved = parse(raw, {});
      const games = saved?.games && typeof saved.games === 'object' ? saved.games : {};
      const updatedAt = Number(saved?.updatedAt || 0);
      const map = new Map();
      for (const [storedKey, record] of Object.entries(games)) {
        const game = cleanText(record?.game || storedKey);
        const norm = normalizeGameName(game || storedKey);
        const expiresAt = Number(record?.expiresAt || 0);
        if (!norm || !Number.isFinite(expiresAt)) continue;
        map.set(norm, { game: game || storedKey, expiresAt, ignoredAt: Number(record?.ignoredAt || saved?.updatedAt || 0) });
      }
      const entry = { raw, updatedAt, map };
      ignoredCache.set(key, entry);
      return entry;
    }
    function ignoredGames(account, at = now()) {
      const { updatedAt, map } = parsedIgnored(account);
      const kept = {};
      for (const [norm, record] of map) {
        if (record.expiresAt <= at) continue;
        kept[norm] = { ...record, ignoredAt: record.ignoredAt || at };
      }
      return { updatedAt, games: kept };
    }
    function setIgnoredGame(game, expiresAt, ignored, account, at = now()) {
      const label = cleanText(game), key = normalizeGameName(label);
      if (!key) return false;
      const current = ignoredGames(account, at);
      if (!ignored) {
        if (!current.games[key]) return false;
        delete current.games[key];
      } else {
        const endMs = Number(expiresAt || 0);
        if (!Number.isFinite(endMs) || endMs <= at) return false;
        const prior = current.games[key];
        current.games[key] = { game: label, expiresAt: Math.max(endMs, Number(prior?.expiresAt || 0)), ignoredAt: Number(prior?.ignoredAt || at) };
      }
      return write(records, scoped(KEPT.ignoredGames[0], account), JSON.stringify({ updatedAt: at, games: current.games }));
    }
    const isIgnored = (game, account, at = now()) => {
      const norm = normalizeGameName(game);
      if (!norm) return false;
      const entry = parsedIgnored(account).map.get(norm);
      return Boolean(entry && entry.expiresAt > at);
    };

    // Claim history: one key per record. DropperActiveViewing.createClaims owns the record rules; this is its storage.
    const claimRecordCache = new Map();
    const claimPrefix = account => scoped(KEPT.claimHistory[0], account) + ':record:';
    function claimRecords(account) {
      const prefix = claimPrefix(account), keys = records.names(prefix), keySet = new Set(keys);
      for (const cachedKey of claimRecordCache.keys()) {
        if (cachedKey.startsWith(prefix) && !keySet.has(cachedKey)) claimRecordCache.delete(cachedKey);
      }
      return keys
        .map(key => {
          const raw = read(records, key);
          let entry = claimRecordCache.get(key);
          if (!entry || entry.raw !== raw) {
            entry = { raw, record: parse(raw, null) };
            claimRecordCache.set(key, entry);
          }
          return { key, record: entry.record ? { ...entry.record } : null };
        })
        .filter(item => item.record)
        // Of two from the same moment every device puts the same one first.
        .sort((a, b) => Number(b.record.updatedAt || 0) - Number(a.record.updatedAt || 0) || (a.key < b.key ? -1 : 1));
    }
    const putClaimRecord = (id, record, account) => write(records, claimPrefix(account) + encodeURIComponent(id), JSON.stringify(record));
    const removeClaimRecord = (id, account) => {
      const key = claimPrefix(account) + encodeURIComponent(id);
      claimRecordCache.delete(key);
      return remove(records, key);
    };
    // The newest hundred stay.
    function pruneClaims(account) {
      if (records.names(claimPrefix(account)).length > CLAIM_HISTORY_LIMIT) for (const { key } of claimRecords(account).slice(CLAIM_HISTORY_LIMIT)) { claimRecordCache.delete(key); remove(records, key); }
    }
    function claimStorage(account = login()) {
      const prefix = claimPrefix(account);
      return {
        // Null when it can't be read: then nobody knows what was asked for already.
        read: () => keep.sure(() => claimRecords(account).slice(0, CLAIM_HISTORY_LIMIT).map(item => item.record)),
        put: record => {
          if (!writable) return;
          const key = prefix + encodeURIComponent(record.key);
          const json = JSON.stringify(record);
          records.setItem(key, json);
          claimRecordCache.set(key, { raw: json, record: { ...record } });
          pruneClaims(account);
        },
      };
    }

    // Campaign memory is valid only under the 3.2.6 reset marker; without it there is no memory yet.
    // It is read once per campaign check (hundreds of times per pass over Twitch's ~120 campaigns), so the parsed
    // value is kept until the stored text changes: parsing it every time blocked Twitch for seconds while loading
    // (CPU profile 2026-11-21: ~6 s of JSON.parse in the first 30 s). Callers copy before changing it.
    const memoryCache = new Map();
    function campaignMemory(account) {
      const markerRaw = read(records, scoped(KEPT.campaignMemoryReset[0], account)), key = scoped(KEPT.campaignMemory[0], account), raw = read(records, key);
      const cached = memoryCache.get(key);
      if (cached && cached.markerRaw === markerRaw && cached.raw === raw) return cached.value;
      const marker = parse(markerRaw, {});
      const saved = cleanText(marker?.version) === CAMPAIGN_MEMORY_RESET_VERSION ? parse(raw, {}) : null;
      const value = saved && typeof saved === 'object' && saved.campaigns && typeof saved.campaigns === 'object' ? saved : { updatedAt: 0, campaigns: {} };
      memoryCache.set(key, { markerRaw, raw, value });
      return value;
    }
    function setCampaignMemory(memory, account) {
      const marker = parse(read(records, scoped(KEPT.campaignMemoryReset[0], account)), {});
      if (cleanText(marker?.version) !== CAMPAIGN_MEMORY_RESET_VERSION) {
        write(records, scoped(KEPT.campaignMemoryReset[0], account), JSON.stringify({ version: CAMPAIGN_MEMORY_RESET_VERSION, at: now() }));
      }
      return write(records, scoped(KEPT.campaignMemory[0], account), JSON.stringify(memory));
    }

    return Object.freeze({
      login, scoped, known, settings, saveSettings, channels, setChannels, session: sessionValue, kept: keptValue,
      priority, setPriority, priorities, priorityOrder, setPriorityOrder,
      ignoredGames, setIgnoredGame, isIgnored, claimRecords, putClaimRecord, removeClaimRecord, pruneClaims, claimStorage, campaignMemory, setCampaignMemory,
      // After a Reset nothing is written until the page has loaded again.
      suspend: () => { writable = false; },
    });
  }

// Twitch requests. The only module that talks to Twitch's servers. One request path: GM transport first (it is
  // not bound by the page's CORS rules), the page's own fetch as fallback; the second client ID after auth,
  // integrity or network failures; a circuit breaker after repeated failures.
  const GQL_URL = 'https://gql.twitch.tv/gql';
  const INTEGRITY_URL = 'https://gql.twitch.tv/integrity';
  const CLIENT_IDS = Object.freeze(['kimne78kx3ncx6brgo4mv6wki5h1ko', 'kd1unb4b3q4t58fwlpcbzcbnm76a8fp']);
  const GQL_HASH_PATTERN = /^[a-f0-9]{64}$/;
  const GQL_OPS = Object.freeze({
    // Inventory: Twitch's own page sends this hash (read 2026-11-21); its earned rewards carry the Drop ID (group.id).
    inventory: { name: 'Inventory', hash: '3ab317a5753b25125f47d4ce962ebe928ff4e85047b77508340c94ebc20b6230', variables: { fetchRewardCampaigns: true } },
    viewerDropsDashboard: { name: 'ViewerDropsDashboard', hash: '69750554e0a81492f2d343558f84bdf3e324767650a2dbb6e79a3c629b4548cf', variables: { fetchRewardCampaigns: true } },
    currentDrop: { name: 'DropCurrentSessionContext', hash: '4d06b702d25d652afb9ef835d2a550031f1cf762b193523a92166f40ea3d142b', variables: {} },
    streamInfo: { name: 'VideoPlayerStreamInfoOverlayChannel', hash: '198492e0857f6aedead9665c81c5a06d67b25b58034649687124083ff288597d', variables: { channel: '' } },
    availableDrops: { name: 'ChannelDropsCampaigns', hash: 'bc073ff0bb13797898f83e93dc8009838545dec95ff7fe92243c8fa3a740f7e7', variables: { channelID: '' } },
    claimDrop: { name: 'DropsPage_ClaimDropRewards', hash: '3b8a08f5a35dc95d7de229dea731a106a9aa9fa2e84c8f693fd159943f273e4f', variables: { input: { dropInstanceID: '' } } },
    // Reward campaigns (badges and emotes for watching a category, such as a game launch celebration): progress is
    // its own request, and the category is found by Twitch's search because the campaign data names no game.
    rewardInventory: { name: 'ViewerRewardDropInventory', hash: '828f9f0bdbc735ce3162519717f918b811902984580389a67ad733c684291e62', variables: {} },
    searchGames: { name: 'SearchResultsPage_SearchResults', hash: 'ee645fed322a59291288b848838f8c307451462ae10e78c66e8e8a11297447f4', variables: { platform: 'web', query: '', options: { targets: null, shouldSkipDiscoveryControl: false }, requestID: '' } },
    // What Twitch's site asks for an address by name (/directory/game/<name>): the category's own address.
    gameAddress: { name: 'DirectoryGameRedirect', hash: '1f0300090caceec51f33c5e20647aceff9017f740f223c3c532ba6fa59f6b6cc', variables: { name: '' } },
    // Twitch's drops page sends this hash when a campaign is opened (read 2026-11-21); the older one answers without the
    // fields Dropper needs (reported as shape-changed, so no campaign details were ever stored).
    dropCampaignDetails: { name: 'DropCampaignDetails', hash: '041f7b93bde5aae60af885c5e0e0c42943736758c2a4e0076c07ed1148df7068', variables: { channelLogin: '', dropID: '' } },
  });
  const READ_ONLY_OPS = new Set(['inventory', 'viewerDropsDashboard', 'streamInfo', 'currentDrop', 'availableDrops', 'dropCampaignDetails', 'rewardInventory', 'searchGames', 'gameAddress']);
  const NETWORK = Object.freeze({ windowMs: 60 * 60 * 1000, softBudget: 180, failureThreshold: 3, errorCooldownMs: 5 * 60 * 1000, rateCooldownMs: 15 * 60 * 1000, authCooldownMs: 10 * 60 * 1000, pageRetryMs: 5 * 60 * 1000 });
  const INTEGRITY_MARGIN_MS = 60 * 1000;

  const valueType = value => value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
  // Bounded GraphQL field names (never values) to describe a changed response in diagnostics.
  const fieldNames = value => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.keys(value).filter(key => /^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(key)).slice(0, 12) : [];

  function inventoryResponseState(row) {
    const data = row?.data, user = data?.currentUser, inventory = user?.inventory, campaigns = inventory?.dropCampaignsInProgress;
    const errors = Array.isArray(row?.errors) ? row.errors : [];
    const types = { data: valueType(data), currentUser: valueType(user), inventory: valueType(inventory), campaigns: valueType(campaigns), errorCount: errors.length };
    const validRows = Array.isArray(campaigns) && campaigns.every(campaign => campaign && typeof campaign === 'object' && !Array.isArray(campaign));
    const valid = validRows && !errors.length;
    const status = valid ? (campaigns.length ? 'ok' : 'empty')
      : errors.length ? (validRows ? 'partial-response' : 'error')
        : data === null || user === null || inventory === null || campaigns === null ? 'unavailable' : 'shape-changed';
    return { valid, status, campaigns: valid ? campaigns : null,
      shape: { ...types, dataFields: fieldNames(data), userFields: fieldNames(user), inventoryFields: fieldNames(inventory) },
      detail: Object.entries(types).map(([key, value]) => `${key}=${value}`).join(';') };
  }

  function sessionResponseState(row) {
    const data = row?.data, user = data?.currentUser;
    const errors = Array.isArray(row?.errors) ? row.errors : [];
    const hasSession = Boolean(user && (Object.hasOwn(user, 'dropCurrentSession') || Object.hasOwn(user, 'dropCurrentSessionContext')));
    const session = user && Object.hasOwn(user, 'dropCurrentSession') ? user.dropCurrentSession : user?.dropCurrentSessionContext;
    const node = session?.currentSession ?? session?.drop ?? session;
    const drop = node?.drop ?? node?.currentDrop ?? node;
    const nodeObject = Boolean(node && typeof node === 'object' && !Array.isArray(node));
    const recognized = Boolean(nodeObject && (drop?.id || drop?.name || node.dropID || session?.dropID));
    const fields = ['dropID', 'currentMinutesWatched', 'requiredMinutesWatched', 'channel', 'game'];
    const expectedFields = Boolean(nodeObject && fields.some(key => Object.hasOwn(node, key)));
    const inactive = nodeObject && !recognized && node.dropID === '' && node.channel === null && node.game === null &&
      node.currentMinutesWatched === 0 && node.requiredMinutesWatched === 0;
    let status = data == null || user == null ? 'unavailable'
      : !hasSession ? 'shape-changed'
        : session === null || (session && Object.hasOwn(session, 'currentSession') && session.currentSession === null) ? 'absent'
          : inactive ? 'inactive' : recognized ? 'ok' : expectedFields ? 'unidentified' : 'shape-changed';
    if (errors.length) status = recognized ? 'partial-response' : 'error';
    return { valid: ['ok', 'absent', 'inactive', 'unidentified'].includes(status), status,
      shape: { data: valueType(data), currentUser: valueType(user), session: valueType(session), node: valueType(node), errorCount: errors.length,
        dataFields: fieldNames(data), userFields: fieldNames(user), sessionFields: fieldNames(session), nodeFields: fieldNames(node) } };
  }

  // A rejected shape alone does not prove a Twitch schema change; missing data is not an empty inventory.
  const GQL_EXPECTED_SHAPES = Object.freeze({
    Inventory: data => inventoryResponseState({ data }).valid,
    ViewerDropsDashboard: data => Array.isArray(data?.currentUser?.dropCampaigns) || data?.currentUser === null,
    DropCampaignDetails: data => {
      const campaign = data?.user?.dropCampaign || data?.dropCampaign;
      return Boolean(campaign?.id && campaign.allow && typeof campaign.allow.isEnabled === 'boolean' && Array.isArray(campaign.timeBasedDrops || campaign.drops));
    },
    ChannelDropsCampaigns: data => Array.isArray(data?.channelDropCampaigns),
    DropCurrentSessionContext: data => sessionResponseState({ data }).valid,
  });

  // An operation Twitch no longer knows, as opposed to an auth failure or a changed response.
  function gqlOperationFailureKind(row) {
    if (row?.data != null || !Array.isArray(row?.errors) || !row.errors.length) return '';
    const errors = row.errors.map(item => ({ message: cleanText(item?.message), code: cleanText(item?.extensions?.code) }));
    if (errors.some(item => /auth|forbidden|integrity|rate.?limit|too.?many|429|401|403/i.test(item.code))) return '';
    const notFound = /^(PersistedQueryNotFound|PERSISTED_QUERY_NOT_FOUND)$/i;
    if (errors.every(item => notFound.test(item.message) || notFound.test(item.code))) return 'hash-not-found';
    if (errors.every(item => /^(?:operation with name ['"][A-Za-z_][A-Za-z0-9_]*['"] not found|unknown operation named ['"][A-Za-z_][A-Za-z0-9_]*['"])[.!]?$/i.test(item.message))) return 'operation-not-found';
    return '';
  }

  const isSoftGqlError = item => /failed integrity check|integritycheckfailed|service error/i.test(cleanText(item?.message)) || /integritycheckfailed/i.test(cleanText(item?.extensions?.code));

  // Rows must match the batch. Soft integrity/service errors pass only with data; an unselectable Inventory passes
  // only in read-only batches that asked for that. Everything else, and any error in a mutation batch, throws.
  function parseGqlRows(json, status = 200, { requests = null, allowInventoryFailure = false } = {}) {
    if (status < 200 || status >= 300) throw new Error(`GQL HTTP ${status}`);
    const rows = Array.isArray(json) ? json : [json];
    if (!rows.length || rows.some(row => !row || typeof row !== 'object' || Array.isArray(row) || (!Object.hasOwn(row, 'data') && !Array.isArray(row.errors)))) {
      throw new Error('Malformed Twitch GQL response');
    }
    if (requests && rows.length !== requests.length) throw new Error('Twitch GQL response count does not match the request batch');
    const readOnly = Array.isArray(requests) && requests.length > 0 && requests.every(request => READ_ONLY_OPS.has(request?.op));
    const hard = [];
    rows.forEach((row, index) => {
      const errors = Array.isArray(row.errors) ? row.errors : [];
      if (!errors.length) return;
      if (row.data != null && typeof row.data === 'object' && errors.every(isSoftGqlError)) return;
      if (allowInventoryFailure === true && readOnly && requests[index]?.op === 'inventory' && gqlOperationFailureKind(row)) return;
      hard.push(...errors);
    });
    if (hard.length) {
      const error = new Error(hard.map(item => cleanText(item?.message)).filter(Boolean).join(' · ') || 'Twitch GQL error');
      error.gqlDefinitionFailure = hard.every(item => gqlOperationFailureKind({ errors: [item] }));
      const inventoryIndex = requests?.findIndex(request => request?.op === 'inventory') ?? -1;
      if (inventoryIndex >= 0 && Array.isArray(rows[inventoryIndex]?.errors) && rows[inventoryIndex].errors.length) error.inventoryRow = rows[inventoryIndex];
      throw error;
    }
    return rows;
  }

  function integrityExpiresAt(expiration, at) {
    const value = Number(expiration || 0);
    if (value > 1e12) return value;
    if (value > 1e9) return value * 1000;
    return at + 10 * 60 * 1000;
  }

  function createTwitch({ store, cookie = () => '', pageFetch = null, gmRequest = null, now = Date.now, log = () => {}, setTimer = setTimeout, clearTimer = clearTimeout, timeoutMs = 15000 } = {}) {
    // Headers Twitch's own page sends, seen by the page network hook.
    let capture = { integrity: '', integrityExpiresAt: 0, clientId: '', deviceId: '', sessionId: '', clientVersion: '' };
    let integrity = { token: '', clientId: '', expiresAt: 0, transport: '', deviceId: '' };
    let integrityRequest = null, lastTransport = '', pageFailedAt = 0;
    // The last page token Twitch refused: the page may keep sending it, and it is never adopted again.
    let rejectedPageToken = '';
    const health = {};
    let learned = (() => { const saved = store.kept.get('gqlOperations', {}); return saved && typeof saved === 'object' ? saved : {}; })();

    const authToken = () => cookie('auth-token');
    const deviceId = () => cleanText(capture.deviceId) || cookie('unique_id') || cookie('unique_id_durable') || 'tdh-device';

    function captureHeaders(headers) {
      const map = {};
      if (headers && typeof headers.forEach === 'function' && !Array.isArray(headers)) headers.forEach((value, key) => { map[String(key).toLowerCase()] = String(value); });
      else if (Array.isArray(headers)) for (const [key, value] of headers) map[String(key).toLowerCase()] = String(value);
      else if (headers && typeof headers === 'object') for (const [key, value] of Object.entries(headers)) map[key.toLowerCase()] = String(value);
      if (map['client-integrity'] && map['client-integrity'] !== rejectedPageToken) {
        const known = map['client-integrity'] === capture.integrity;
        // A new page token puts the page first again after a GM fallback.
        if (!known && lastTransport === 'gm') lastTransport = '';
        capture.integrity = map['client-integrity'];
        // Seen here a token does not say how long it lasts (16 hours in practice), and the page can be quiet for long: it is
        // used until Twitch refuses it or the page has a new one.
        if (!known || Number(capture.integrityExpiresAt) <= now()) capture.integrityExpiresAt = 0;
      }
      if (map['client-id']) capture.clientId = map['client-id'];
      if (map['x-device-id'] || map['device-id']) capture.deviceId = map['x-device-id'] || map['device-id'];
      if (map['client-session-id']) capture.sessionId = map['client-session-id'];
      if (map['client-version']) capture.clientVersion = map['client-version'];
    }
    function capturedIntegrity(clientId = '') {
      const token = cleanText(capture.integrity);
      if (!token) return '';
      if (Number(capture.integrityExpiresAt || 0) && Number(capture.integrityExpiresAt) <= now()) return '';
      if (clientId && capture.clientId && capture.clientId !== clientId) return '';
      return token;
    }

    // Learned operations: Twitch replaces persisted-query hashes every few weeks and an old hash can keep answering
    // with an outdated shape. The page always sends current ones; Dropper keeps each hash and its variable names.
    const learnedOperation = name => GQL_HASH_PATTERN.test(learned[name]?.hash || '') ? learned[name] : null;
    const builtIn = name => Object.values(GQL_OPS).find(op => op.name === name) || null;
    const saveLearned = () => store.kept.set('gqlOperations', learned);
    function learnFromPage(operations, rows) {
      if (!Array.isArray(operations) || !Array.isArray(rows)) return;
      let changed = false;
      operations.forEach((operation, index) => {
        const name = cleanText(operation?.name), hash = cleanText(operation?.hash).toLowerCase(), known = builtIn(name), row = rows[index];
        if (!known || !GQL_HASH_PATTERN.test(hash) || hash === known.hash) return;
        if (!row?.data || (Array.isArray(row.errors) && row.errors.length)) return;
        if (GQL_EXPECTED_SHAPES[name] && !GQL_EXPECTED_SHAPES[name](row.data)) return;
        if (learnedOperation(name)?.hash === hash) return;
        learned[name] = { hash, variableKeys: (operation.variableKeys || []).map(cleanText).filter(Boolean).slice(0, 20), learnedAt: now() };
        changed = true;
        log('gql-operation', `Learned Twitch's current ${name} request`, { operation: name, hash: hash.slice(0, 12) });
      });
      if (changed) saveLearned();
    }
    function forgetLearned(name, reason, expectedHash = '') {
      const current = learnedOperation(name);
      if (!current || (expectedHash && current.hash !== expectedHash)) return;
      delete learned[name];
      saveLearned();
      log('gql-operation', `Dropped the learned ${name} request`, { operation: name, reason });
    }
    function payload(op, variables) {
      const known = learnedOperation(op.name);
      const defaults = known ? Object.fromEntries(Object.entries(op.variables || {}).filter(([key]) => known.variableKeys.includes(key))) : op.variables;
      return { operationName: op.name, variables: { ...defaults, ...(variables || {}) }, extensions: { persistedQuery: { version: 1, sha256Hash: known?.hash || op.hash } } };
    }
    const note = (name, result, detail = '') => { health[name] = { result, detail: cleanText(detail).slice(0, 160), at: now() }; };
    function checkResults(requests, json, status, payloads) {
      if (status < 200 || status >= 300) return;
      const rows = Array.isArray(json) ? json : [json];
      (requests || []).forEach((request, index) => {
        const name = GQL_OPS[request?.op]?.name, row = rows[index];
        if (!name || !row) return;
        const errors = (Array.isArray(row.errors) ? row.errors : []).map(item => cleanText(item?.message));
        const failure = gqlOperationFailureKind(row);
        if (failure) {
          note(name, failure, errors.join(' · ') || failure);
          // A reply to an older payload must not discard a newer hash learned meanwhile.
          forgetLearned(name, failure, payloads[index]?.extensions?.persistedQuery?.sha256Hash || '');
          return;
        }
        if (name === 'Inventory') { const state = inventoryResponseState(row); note(name, state.valid ? 'ok' : state.status, state.detail); return; }
        if (name === 'DropCurrentSessionContext') { const state = sessionResponseState(row); note(name, state.status, JSON.stringify(state.shape)); return; }
        // Twitch withholds a field it fails the integrity check on (null plus an error): that is a refusal, not a new shape.
        if (row.data && GQL_EXPECTED_SHAPES[name] && !GQL_EXPECTED_SHAPES[name](row.data)) { const denied = errors.some(text => /integrity/i.test(text)); note(name, denied ? 'integrity' : 'shape-changed', denied ? errors.join(' · ') : 'expected fields missing'); return; }
        note(name, errors.length ? 'error' : 'ok', errors.join(' · '));
      });
    }

    // Circuit breaker, kept per tab in session storage as in 3.x.
    const freshNetwork = () => ({ requestTimes: [], consecutiveFailures: 0, openUntil: 0, reason: '', lastOpenedAt: 0, softBudgetWarnedAt: 0 });
    let network = { ...freshNetwork(), ...(store.session.get('networkState', null) || {}) };
    const saveNetwork = () => store.session.set('networkState', network);
    function circuit() {
      const at = now();
      network.requestTimes = (network.requestTimes || []).filter(time => at - time < NETWORK.windowMs && !isAhead(time, at));
      if (Number(network.openUntil || 0) && (at >= Number(network.openUntil) || isAhead(network.lastOpenedAt, at))) {
        log('network', 'Circuit breaker closed', { previousReason: network.reason });
        Object.assign(network, { openUntil: 0, reason: '', consecutiveFailures: 0 });
        saveNetwork();
      }
      return { open: Number(network.openUntil || 0) > at, openUntil: Number(network.openUntil || 0), reason: network.reason || '',
        requestsLastHour: network.requestTimes.length, softBudget: NETWORK.softBudget, consecutiveFailures: Number(network.consecutiveFailures || 0) };
    }
    function beforeRequest() {
      const state = circuit();
      if (state.open) { const error = new Error(`Network protection active: ${state.reason || 'cooldown'}`); error.circuitOpen = true; throw error; }
      const at = now();
      network.requestTimes.push(at);
      if (network.requestTimes.length >= NETWORK.softBudget && at - Number(network.softBudgetWarnedAt || 0) >= NETWORK.windowMs) {
        network.softBudgetWarnedAt = at;
        log('network-budget', 'High Dropper GQL request volume', { requestsLastHour: network.requestTimes.length });
      }
      saveNetwork();
    }
    function succeeded() {
      if (network.consecutiveFailures) log('network', 'Twitch GQL recovered', { previousFailures: network.consecutiveFailures });
      network.consecutiveFailures = 0;
      saveNetwork();
    }
    function failed(error) {
      if (error?.circuitOpen) return;
      const message = cleanText(error?.message || String(error));
      network.consecutiveFailures = Number(network.consecutiveFailures || 0) + 1;
      const open = (reason, ms) => Object.assign(network, { openUntil: now() + ms, reason, lastOpenedAt: now() });
      if (/\b429\b|rate.?limit|too many requests/i.test(message)) open('Twitch rate limit response', NETWORK.rateCooldownMs);
      else if (!/integrity/i.test(message) && /\b401\b|\b403\b|unauthorized|forbidden/i.test(message)) open('authorization failures', NETWORK.authCooldownMs);
      else if (network.consecutiveFailures >= NETWORK.failureThreshold) open('repeated Twitch GQL failures', NETWORK.errorCooldownMs);
      saveNetwork();
      log('network-error', 'Twitch GQL request failed', { message, consecutiveFailures: network.consecutiveFailures });
    }

    async function post(url, { clientId, auth, token = '', body = null, transport }) {
      const device = deviceId();
      const headers = { 'Client-ID': clientId, Authorization: `OAuth ${auth}`, 'X-Device-Id': device, 'Device-ID': device, 'Content-Type': 'application/json' };
      if (token) headers['Client-Integrity'] = token;
      if (capture.sessionId) headers['Client-Session-Id'] = capture.sessionId;
      if (capture.clientVersion) headers['Client-Version'] = capture.clientVersion;
      const data = body == null ? '' : typeof body === 'string' ? body : JSON.stringify(body);
      if (transport === 'page') {
        if (typeof pageFetch !== 'function') throw new Error('Twitch page fetch unavailable');
        // OAuth goes in Authorization. With cookies, browsers reject Twitch's `Access-Control-Allow-Origin: *`.
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        let timer;
        const timeout = new Promise((_, reject) => { timer = setTimer(() => { reject(new Error('Twitch request timed out')); controller?.abort(); }, timeoutMs); });
        try {
          return await Promise.race([timeout, (async () => {
            const response = await pageFetch(url, { method: 'POST', credentials: 'omit', headers, body: data, signal: controller?.signal });
            let json = null;
            try { json = await response.json(); } catch (_) {}
            return { status: Number(response.status) || 0, json };
          })()]);
        } finally { clearTimer(timer); }
      }
      if (typeof gmRequest !== 'function') throw new Error('GM_xmlhttpRequest unavailable');
      headers.Origin = 'https://www.twitch.tv';
      headers.Referer = 'https://www.twitch.tv/';
      let limit;
      return new Promise((resolve, reject) => {
        // A script manager that was started again meanwhile says nothing any more, not even that the time is up.
        limit = setTimer(() => reject(new Error('Twitch request timed out')), timeoutMs + 5000);
        gmRequest({
          method: 'POST', url, headers, data, timeout: timeoutMs,
          onload(response) {
            let json = response.response;
            try {
              if (typeof json === 'string') json = JSON.parse(json);
              if (!json && response.responseText) json = JSON.parse(response.responseText);
            } catch (_) { json = null; }
            resolve({ status: Number(response.status) || 0, json });
          },
          ontimeout() { reject(new Error('Twitch request timed out')); },
          onerror(response) { reject(new Error(`Twitch network error${response?.status ? ` (${response.status})` : ''}`)); },
        });
      }).finally(() => clearTimer(limit));
    }

    // Integrity tokens: cached per client ID, transport and device. The page transport only ever uses the token
    // Twitch's page minted; Dropper mints its own only through GM.
    function storeIntegrity(clientId, token, expiresAt, transport) {
      integrity = { token, clientId, expiresAt, transport, deviceId: deviceId() };
      lastTransport = transport;
      store.session.set('clientIntegrity', integrity);
    }
    // The page's own integrity token (bridge.js), already checked: kept for the page transport, as 3.x did.
    function acceptPageIntegrity(token, expiresAt) {
      if (typeof token !== 'string' || !/^[\x21-\x7e]{1,8192}$/.test(token) || !(Number(expiresAt) > now())) return false;
      Object.assign(capture, { integrity: token, integrityExpiresAt: Number(expiresAt) });
      storeIntegrity(capture.clientId || CLIENT_IDS[0], token, Number(expiresAt), 'page');
      return true;
    }
    function clearIntegrity({ clearCapture = false } = {}) {
      integrity = { token: '', clientId: '', expiresAt: 0, transport: '', deviceId: '' };
      integrityRequest = null;
      store.session.remove('clientIntegrity');
      if (clearCapture) {
        if (capture.integrity) rejectedPageToken = capture.integrity;
        Object.assign(capture, { integrity: '', integrityExpiresAt: 0 });
      }
    }
    function cachedIntegrity(clientId, transport) {
      const device = deviceId();
      const fits = saved => saved?.token && saved.clientId === clientId && saved.transport === transport && saved.deviceId === device && Number(saved.expiresAt || 0) - INTEGRITY_MARGIN_MS > now();
      if (fits(integrity)) return integrity.token;
      const saved = store.session.get('clientIntegrity', null);
      if (!fits(saved)) return '';
      integrity = { token: String(saved.token), clientId, expiresAt: Number(saved.expiresAt), transport, deviceId: device };
      return integrity.token;
    }
    function adoptCaptured(clientId) {
      const token = capturedIntegrity(clientId);
      if (!token) return '';
      storeIntegrity(clientId || capture.clientId || CLIENT_IDS[0], token, Number(capture.integrityExpiresAt || 0) || now() + 10 * 60 * 1000, 'page');
      return token;
    }
    async function ensureIntegrity(clientId, { force = false, transport }) {
      // A forced refresh mints a new GM token; it never drops the page's own token. A page token Twitch rejects is
      // cleared where the rejection is handled (request), so it is never adopted again.
      if (force && transport !== 'page') clearIntegrity();
      if (transport === 'page') {
        const adopted = adoptCaptured(clientId);
        if (adopted) return adopted;
        throw new Error('Twitch page integrity unavailable');
      }
      if (!force) {
        const cached = cachedIntegrity(clientId, transport);
        if (cached) return cached;
        if (integrityRequest?.clientId === clientId && integrityRequest.transport === transport) return integrityRequest.promise;
      }
      const promise = (async () => {
        const auth = authToken();
        if (!auth) throw new Error('Not logged in');
        const result = await post(INTEGRITY_URL, { clientId, auth, body: {}, transport });
        const token = result.status >= 200 && result.status < 300 ? cleanText(result.json?.token) : '';
        if (!token) throw new Error('Twitch integrity token missing');
        storeIntegrity(clientId, token, integrityExpiresAt(result.json?.expiration, now()), transport);
        return token;
      })().finally(() => { if (integrityRequest?.promise === promise) integrityRequest = null; });
      integrityRequest = { clientId, transport, promise };
      return promise;
    }

    function transports() {
      const list = [];
      if (typeof gmRequest === 'function') list.push('gm');
      if (typeof pageFetch === 'function') list.push('page');
      // The page goes first with its own token, unless it just failed. GM then leads until the page hands over a new token,
      // for five minutes at most: Twitch refuses the campaign list to Dropper's own token.
      const pageLeads = capturedIntegrity() && list.includes('page') && (lastTransport !== 'gm' || Math.abs(now() - pageFailedAt) >= NETWORK.pageRetryMs);
      const first = pageLeads ? 'page' : list.includes(lastTransport) ? lastTransport : '';
      return first ? [first, ...list.filter(item => item !== first)] : list;
    }

    // requests: [{ op, variables }]. Resolves with one row per request.
    async function request(requests, { allowInventoryFailure = false, refreshIntegrity = false } = {}) {
      const auth = authToken();
      if (!auth) throw new Error('Not logged in');
      // A fresh integrity token over the userscript transport, as 3.x asked for the campaign list.
      if (refreshIntegrity) { clearIntegrity({ clearCapture: true }); lastTransport = 'gm'; }
      const claimOnly = requests.length > 0 && requests.every(item => item?.op === 'claimDrop');
      const body = requests.map(item => payload(GQL_OPS[item.op], item.variables));
      const send = async (clientId, { refresh = false, transport }) => {
        let token = '';
        try { token = await ensureIntegrity(clientId, { force: refresh && transport !== 'page', transport }); } catch (error) {
          if (transport === 'page') token = adoptCaptured(clientId);
          if (!token) throw error;
        }
        beforeRequest();
        const result = await post(GQL_URL, { clientId, auth, token, body, transport });
        checkResults(requests, result.json, result.status, body);
        return parseGqlRows(result.json, result.status, { requests, allowInventoryFailure });
      };
      const pageDeadEnd = error => /page integrity unavailable/i.test(error?.message || '');
      const tryClient = async (clientId, { refresh = false } = {}) => {
        let lastError = null, skipPage = false;
        for (const transport of transports()) {
          if (transport === 'page' && skipPage) continue;
          try {
            const rows = await send(clientId, { refresh: refresh || Boolean(lastError && /failed to fetch|network error|timed out|page integrity unavailable/i.test(lastError.message || '')), transport });
            lastTransport = transport;
            return rows;
          } catch (error) {
            if (transport === 'page' && !pageDeadEnd(error)) pageFailedAt = now();
            // The first actionable failure wins over the page dead end.
            if (!lastError || pageDeadEnd(lastError) || !pageDeadEnd(error)) lastError = error;
            // Only a refused page token drops the page's token; a refused GM token leaves it for the next request.
            if (/integrity/i.test(error?.message || '') && !pageDeadEnd(error)) { clearIntegrity({ clearCapture: transport === 'page' }); lastTransport = transport === 'page' ? 'gm' : (capturedIntegrity() ? '' : 'gm'); }
            if (error?.circuitOpen || error?.gqlDefinitionFailure) throw error;
            if (pageDeadEnd(error)) { skipPage = true; lastTransport = 'gm'; }
            else if (/failed to fetch|network error|timed out/i.test(error?.message || '') && transport === 'page') lastTransport = 'gm';
          }
        }
        throw lastError || new Error('Twitch GQL unavailable');
      };

      if (claimOnly) {
        // Claims go only with the token Twitch's page minted: Twitch refuses a claim made with Dropper's own token.
        // Without one nothing is sent; a refused page token is dropped and never sent again.
        if (typeof pageFetch !== 'function' || !capturedIntegrity(CLIENT_IDS[0])) throw new Error('Twitch page integrity unavailable');
        const refused = rows => rows.some(row => (Array.isArray(row?.errors) ? row.errors : []).some(item => /integrity/i.test(`${item?.message || ''} ${item?.extensions?.code || ''}`)));
        try {
          const rows = await send(CLIENT_IDS[0], { transport: 'page' });
          if (refused(rows)) clearIntegrity({ clearCapture: true });
          else lastTransport = 'page';
          succeeded();
          return rows;
        } catch (error) {
          if (/integrity/i.test(error?.message || '') && !pageDeadEnd(error)) clearIntegrity({ clearCapture: true });
          failed(error);
          throw error;
        }
      }
      try {
        const rows = await tryClient(CLIENT_IDS[0]);
        succeeded();
        return rows;
      } catch (error) {
        let failure = error;
        if (/integrity/i.test(failure?.message || '') && !pageDeadEnd(failure) && !failure?.circuitOpen) {
          try { const rows = await tryClient(CLIENT_IDS[0], { refresh: true }); succeeded(); return rows; } catch (retryError) { failure = retryError; }
        }
        if (/401|403|integrity|failed to fetch|network error|timed out|page integrity unavailable/i.test(failure?.message || '') && !failure?.circuitOpen) {
          try {
            lastTransport = 'gm';
            const rows = await tryClient(CLIENT_IDS[1], { refresh: true });
            succeeded();
            return rows;
          } catch (fallbackError) { failed(fallbackError); throw fallbackError; }
        }
        failed(failure);
        throw failure;
      }
    }

    function snapshot() {
      const saved = integrity.token ? integrity : store.session.get('clientIntegrity', null);
      return {
        integrity: { cached: Boolean(saved?.token) && Number(saved?.expiresAt || 0) - INTEGRITY_MARGIN_MS > now(), transport: saved?.transport || lastTransport || (capture.integrity ? 'page' : null) },
        network: circuit(),
        operations: Object.fromEntries(Object.values(GQL_OPS).map(op => [op.name, {
          source: learnedOperation(op.name) ? 'learned-from-twitch' : 'built-in',
          hash: (learnedOperation(op.name)?.hash || op.hash).slice(0, 12),
          lastResult: health[op.name]?.result || null,
          // Twitch's own error text for a failed result (no request data), so a report shows why it failed.
          ...(health[op.name]?.result && health[op.name].result !== 'ok' && health[op.name].detail ? { lastDetail: health[op.name].detail } : {}),
        }])),
      };
    }

    return Object.freeze({ request, captureHeaders, learnFromPage, acceptPageIntegrity, clearIntegrity, snapshot, deviceId, hasPageIntegrity: () => typeof pageFetch === 'function' && Boolean(capturedIntegrity(CLIENT_IDS[0])), isLoggedIn: () => Boolean(authToken()) });
  }

// BEGIN DROPPER ACTIVE VIEWING
  // Original implementation of the approved Dropper feature specification.
  // No twitch-autoclaim or TwitchDropsMiner implementation is included here.
  const DropperActiveViewing = (() => {
    const text = value => String(value ?? '').trim();
    const number = value => value !== null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
    const terminal = new Set(['confirmed', 'already-claimed', 'blocked', 'unconfirmed', 'discarded']);
    const outcomes = new Set(['pending', 'retryable', ...terminal]);
    const evidenceKinds = new Set(['request', 'page-control', 'control-dismissed', 'claim-result', 'inventory', 'timeout', 'network', 'permission', 'integrity', 'unknown', 'context-change']);
    const claimKinds = new Set(['drop', 'bonus']);

    function createIntent({ now = Date.now, load = () => null, save = () => {} } = {}) {
      let state = null;
      let generation = 0;
      function persist() { try { save({ ...state }); } catch (_) {} }
      function context(account, channel, automaticArrival = false, arrivalSource = '') {
        account = text(account).toLowerCase(); channel = text(channel).toLowerCase();
        if (state && state.account === account && state.channel === channel) return false;
        const sameAccount = state?.account === account;
        const previous = sameAccount ? state : null;
        let restored = null;
        try { restored = load(account); } catch (_) {}
        const saved = restored?.account === account && restored.channel === channel ? restored : null;
        state = {
          account, channel, paused: Boolean(saved?.paused),
          pauseReason: saved?.paused ? (saved.pauseReason === 'viewer' ? 'viewer' : 'unknown') : '',
          manualStream: Boolean(channel && !automaticArrival && (arrivalSource === 'viewer-link' || saved?.manualStream !== false)),
          arrivalSource: text(arrivalSource) || (automaticArrival ? 'dropper-navigation' : saved?.arrivalSource || (saved ? 'restored-selection' : 'unclassified-arrival')),
          playback: 'unknown', changedAt: now(),
          generation: ++generation,
          recoveryAttempts: previous?.channel === channel ? previous.recoveryAttempts || 0 : 0,
          lastRecoveryAt: 0,
        };
        persist();
        return true;
      }
      function pause(knownViewer = false) {
        if (!state?.channel) return;
        state.paused = true;
        if (knownViewer || state.pauseReason !== 'viewer') state.pauseReason = knownViewer ? 'viewer' : 'unknown';
        state.playback = 'paused'; state.changedAt = now(); persist();
      }
      function resume({ explicit = false, remounted = false } = {}) {
        if (!state) return false;
        if (state.paused && (remounted || state.pauseReason === 'viewer') && !explicit) return false;
        state.paused = false; state.pauseReason = ''; state.playback = 'playing';
        state.recoveryAttempts = 0; state.lastRecoveryAt = 0; state.changedAt = now(); persist();
        return true;
      }
      function observe(playback) {
        if (!state) return;
        const next = ['playing', 'paused', 'buffering', 'ended', 'error', 'unknown'].includes(playback) ? playback : 'unknown';
        if (next !== state.playback) { state.playback = next; state.changedAt = now(); }
      }
      function allowSwitching() {
        if (!state) return;
        state.manualStream = false; state.arrivalSource = 'viewer-enabled-switching'; state.changedAt = now(); persist();
      }
      function navigationAllowed(explicit = false) {
        return Boolean(state && (explicit || (!state.paused && !state.manualStream)));
      }
      function takeRecovery(explicit = false) {
        if (!state?.channel) return false;
        if (!explicit && (state.paused || state.manualStream || state.playback === 'unknown')) return false;
        if (!explicit && (state.recoveryAttempts >= 3 || (state.lastRecoveryAt && now() - state.lastRecoveryAt < 30000))) return false;
        if (explicit) { state.paused = false; state.pauseReason = ''; }
        state.recoveryAttempts += 1; state.lastRecoveryAt = now(); persist();
        return true;
      }
      function snapshot() { return state ? { ...state } : { playback: 'unknown', paused: false, manualStream: false, generation }; }
      return Object.freeze({ context, pause, resume, observe, allowSwitching, navigationAllowed, takeRecovery, snapshot });
    }

    // A synchronous, per-record store is used under the caller's reward lock.
    // No asynchronous read/modify/write of a shared history array is performed.
    function createClaims({ now = Date.now, read = () => [], put = () => {}, id = () => Math.random().toString(36).slice(2), limit = 100, onStorageError = () => {} } = {}) {
      let records = new Map();
      let storageFailed = false, known = false;
      function refresh() {
        known = false;
        try {
          const saved = read(); known = Boolean(saved);
          for (const raw of saved || []) {
            if (!raw || !outcomes.has(raw.outcome) || !claimKinds.has(raw.kind) || !text(raw.key)) continue;
            if (text(raw.key).length > 512 || text(raw.rewardId).length > 180 || text(raw.campaignId).length > 180 || text(raw.rewardName).length > 160 || text(raw.game).length > 120) continue;
            if (/https?:|[\r\n<>]/i.test(raw.key + (raw.rewardId || '') + (raw.campaignId || '') + (raw.rewardName || '') + (raw.game || ''))) continue;
            const record = {
              key: text(raw.key), kind: raw.kind, rewardId: text(raw.rewardId), campaignId: text(raw.campaignId),
              rewardName: text(raw.rewardName).slice(0, 160), game: text(raw.game).slice(0, 120),
              attemptId: text(raw.attemptId).slice(0, 100), at: Number(raw.at) || 0,
              updatedAt: Number(raw.updatedAt) || 0, attempts: Math.max(1, Math.min(3, Number(raw.attempts) || 1)),
              outcome: raw.outcome, evidence: evidenceKinds.has(raw.evidence) ? raw.evidence : 'unknown',
              // A retry waits a minute at most: one further ahead was set before the computer's clock was set back.
              nextAttemptAt: Number(raw.nextAttemptAt) - now() > 120000 ? 0 : Math.max(0, Number(raw.nextAttemptAt) || 0),
            };
            const existing = records.get(record.key);
            if (!existing || Number(record.updatedAt || 0) >= Number(existing.updatedAt || 0)) records.set(record.key, record);
          }
        } catch (_) {}
        const sorted = [...records.values()].sort((a, b) => Number(b.updatedAt) - Number(a.updatedAt));
        records = new Map(sorted.slice(0, limit).map(record => [record.key, record]));
      }
      function persist(record) {
        record.updatedAt = now();
        try { put({ ...record }); } catch (_) { storageFailed = true; onStorageError(); return null; }
        storageFailed = false; records.set(record.key, record);
        return { ...record };
      }
      function expire() {
        refresh();
        for (const record of records.values()) {
          if (record.outcome === 'pending' && Math.abs(now() - record.at) >= 45000) {
            persist({ ...record, outcome: 'unconfirmed', evidence: 'timeout' });
          }
        }
      }
      function begin({ key, rewardId = '', campaignId = '', rewardName = '', game = '', kind = 'drop', evidence = 'request' }) {
        expire();
        // What can't be read may hold this very claim.
        if (!known) { onStorageError(); return null; }
        if (!claimKinds.has(kind) || !text(key) || key.length > 512 || /https?:|[\r\n<>]/i.test(key + rewardId + campaignId + rewardName + game)) return null;
        const prior = records.get(key);
        if (prior && (prior.outcome !== 'retryable' || prior.attempts >= 3 || now() < prior.nextAttemptAt)) return null;
        return persist({
          key, rewardId: text(rewardId).slice(0, 180), campaignId: text(campaignId).slice(0, 180),
          rewardName: text(rewardName).slice(0, 160), game: text(game).slice(0, 120), kind,
          attemptId: text(id()), at: now(), updatedAt: now(),
          attempts: (prior?.attempts || 0) + 1, outcome: 'pending', evidence: evidenceKinds.has(evidence) ? evidence : 'request', nextAttemptAt: 0,
        });
      }
      function settle(key, attemptId, outcome, evidence = 'unknown') {
        refresh();
        const record = records.get(key);
        if (!record || record.attemptId !== attemptId || !outcomes.has(outcome) || outcome === 'pending') return null;
        if (record.outcome === 'confirmed' || record.outcome === 'already-claimed' || record.outcome === 'discarded') return null;
        // Authoritative inventory may resolve an earlier timeout. Other late
        // responses must not reopen blocked/unknown records or repeat a count.
        if (record.outcome !== 'pending' && !(outcome === 'confirmed' && evidence === 'inventory')) return null;
        return persist({ ...record, outcome,
          evidence: evidenceKinds.has(evidence) ? evidence : 'unknown',
          nextAttemptAt: outcome === 'retryable' && record.attempts < 3 ? now() + 30000 * record.attempts : 0,
        });
      }
      // Twitch can answer a claim with success and still list the reward as not claimed (an unlinked game account).
      // Its inventory is the authority: such a claim is opened again, within the same three attempts.
      function reopen(key) {
        refresh();
        const record = records.get(key);
        // A claim refused on Twitch's integrity check is opened again too, within the same three attempts.
        const answered = ['confirmed', 'already-claimed'].includes(record?.outcome) && record.evidence !== 'inventory';
        const refused = record?.outcome === 'blocked' && record.evidence === 'integrity' && record.attempts < 3;
        // A press of Twitch's own Claim button (key ending ":page") that went unconfirmed: pressed again, within three.
        const pressed = String(record?.key || '').endsWith(':page') && record.outcome === 'unconfirmed' && record.attempts < 3;
        // A request that never got an answer, because the page was left or the network failed, or whose answer was not
        // used (another account by then; up to 4.3.18 also another campaign): sent again, within three.
        const lost = (record?.outcome === 'discarded' || (record?.outcome === 'unconfirmed' && ['timeout', 'network'].includes(record.evidence))) && record.attempts < 3;
        // Three quick tries without an answer are an outage, not a refusal: one more try each time it is asked for.
        const outage = record?.outcome === 'retryable' && record.evidence === 'network' && record.attempts >= 3;
        if (!answered && !refused && !pressed && !lost && !outage) return null;
        return persist({ ...record, attempts: outage ? 2 : record.attempts, outcome: 'retryable', evidence: 'inventory', nextAttemptAt: 0 });
      }
      function snapshot() { expire(); return [...records.values()].sort((a, b) => b.updatedAt - a.updatedAt).map(record => ({ ...record })); }
      return Object.freeze({ begin, settle, reopen, snapshot, get storageFailed() { return storageFailed || !known; } });
    }

    // Twitch's words for its own faults: the claim was not decided.
    const twitchDown = /^(?:internal )?(?:service|server) (?:error|timeout|unavailable)\b/i;
    function claimResponse(row) {
      if (Array.isArray(row?.errors) && row.errors.length) {
        // Twitch answers a refused claim with errors in the row, not a failed request: an integrity refusal must reach
        // the integrity fallback (Twitch's own claim control) instead of reading as unconfirmed.
        if (row.errors.some(item => /integrity/i.test(text(item?.message) + ' ' + text(item?.extensions?.code)))) return { outcome: 'blocked', evidence: 'integrity' };
        if (row.errors.every(item => twitchDown.test(text(item?.message)))) return { outcome: 'retryable', evidence: 'network' };
        return { outcome: 'unconfirmed', evidence: 'unknown' };
      }
      const status = row?.data?.claimDropRewards?.status;
      if (status === 'ELIGIBLE_FOR_ALL') return { outcome: 'confirmed', evidence: 'claim-result' };
      if (status === 'DROP_INSTANCE_ALREADY_CLAIMED') return { outcome: 'already-claimed', evidence: 'claim-result' };
      return { outcome: 'unconfirmed', evidence: 'unknown' };
    }
    function claimFailure(error) {
      const message = text(error?.message || error);
      if (/integrity/i.test(message)) return { outcome: 'blocked', evidence: 'integrity' };
      if (/\b(?:401|403)\b|unauthorized|forbidden|permission/i.test(message)) return { outcome: 'blocked', evidence: 'permission' };
      if (/\b(?:429|500|502|503|504)\b|network error|failed to fetch|timed?\s*out/i.test(message) || twitchDown.test(message)) return { outcome: 'retryable', evidence: 'network' };
      return { outcome: 'unconfirmed', evidence: 'unknown' };
    }

    function requirement(drop) {
      if (drop?.self?.isClaimed === true) return 0;
      const total = number(drop?.requiredMinutesWatched ?? drop?.requiredMinutes);
      const current = number(drop?.self?.currentMinutesWatched ?? drop?.currentMinutes);
      return total !== null && total > 0 && current !== null && current >= 0 ? Math.max(0, total - current) : null;
    }
    function planPrerequisites(drop, drops = [], timingModel = 'unknown') {
      const byId = new Map(drops.filter(item => item?.id).map(item => [String(item.id), item]));
      const visiting = new Set(); const visited = new Set(); const dependencies = [];
      let issue = ''; let blocked = false;
      function walk(node, depth) {
        const key = text(node?.id);
        if (depth > 64 || visiting.has(key)) { issue = 'cyclic-prerequisite'; return; }
        if (visited.has(key)) return;
        visiting.add(key);
        for (const dependency of node?.preconditionDrops || []) {
          const child = byId.get(text(dependency?.id));
          if (!child) { issue ||= 'missing-prerequisite'; blocked = true; continue; }
          walk(child, depth + 1);
          const claimed = child.self?.isClaimed === true;
          const remaining = requirement(child);
          const explicitCompleted = dependency?.requirement === 'completed' || dependency?.requiresClaim === false;
          const satisfied = claimed || (explicitCompleted && remaining === 0);
          if (!satisfied) blocked = true;
          if (!dependencies.some(item => item.id === text(child.id))) dependencies.push({
            id: text(child.id), remainingMinutes: remaining,
            claimed, satisfied,
            requirement: explicitCompleted ? 'completed' : dependency?.requirement === 'claimed' || dependency?.requiresClaim === true ? 'claimed' : 'not-verified',
          });
        }
        visiting.delete(key); visited.add(key);
      }
      walk(drop, 0);
      const ownRemaining = requirement(drop);
      const outstanding = dependencies.filter(item => !item.satisfied);
      const known = ownRemaining !== null && outstanding.every(item => item.remainingMinutes !== null);
      let totalRemaining = null;
      if (!outstanding.length && !issue) totalRemaining = ownRemaining;
      else if (known && !issue && timingModel === 'sequential') totalRemaining = ownRemaining + outstanding.reduce((sum, item) => sum + item.remainingMinutes, 0);
      else if (known && !issue && timingModel === 'parallel') totalRemaining = Math.max(ownRemaining, ...outstanding.map(item => item.remainingMinutes));
      return {
        ready: !issue && (!blocked || drop?.self?.hasPreconditionsMet === true),
        reason: issue || (blocked && drop?.self?.hasPreconditionsMet !== true ? 'prerequisite-required' : ''),
        ownRemainingMinutes: ownRemaining, totalRemainingMinutes: totalRemaining,
        timingModel: ['sequential', 'parallel'].includes(timingModel) ? timingModel : outstanding.length ? 'unknown' : 'single-reward',
        dependencies,
      };
    }

    function deadlineAssessment(campaign, drop, plan, now = Date.now(), bufferMinutes = 2) {
      const endMs = Date.parse(drop?.endAt || campaign?.endAt || '');
      const deadlineMs = Number.isFinite(endMs) ? endMs : null;
      const minutesUntilDeadline = deadlineMs === null ? null : Math.max(0, Math.floor((deadlineMs - now) / 60000));
      const rawRemaining = plan?.totalRemainingMinutes;
      const remaining = typeof rawRemaining === 'number' || (typeof rawRemaining === 'string' && rawRemaining.trim() !== '')
        ? number(rawRemaining) : null;
      const requiredMinutes = remaining !== null && remaining >= 0 ? remaining : null;
      const safeBufferMinutes = Math.max(0, Number(bufferMinutes) || 0);
      const finishable = minutesUntilDeadline === null || requiredMinutes === null ? null : requiredMinutes + safeBufferMinutes <= minutesUntilDeadline;
      const marginMinutes = minutesUntilDeadline === null || requiredMinutes === null ? null : minutesUntilDeadline - requiredMinutes - safeBufferMinutes;
      const urgency = finishable === false ? 'unfinishable' : marginMinutes === null ? 'unknown' : marginMinutes <= 15 ? 'tight' : marginMinutes <= 60 ? 'soon' : 'comfortable';
      return { deadlineMs, minutesUntilDeadline, requiredMinutes, bufferMinutes: safeBufferMinutes, finishable, marginMinutes, urgency };
    }

    function campaignSequence(campaign, now = Date.now(), bufferMinutes = 2) {
      const drops = campaign?.timeBasedDrops || campaign?.drops || [];
      let known = true, inProgress = false, pendingClaims = 0, watchRewards = 0;
      let estimateReason = '', outstanding = [];
      const fail = reason => { known = false; estimateReason ||= reason; };
      const declaredModel = text(campaign?.timingModel).toLowerCase();
      for (const drop of drops) {
        if (drop?.self?.isClaimed === true) continue;
        const paid = Number(drop?.requiredSubs ?? drop?.requiredSubscriptions ?? drop?.requiredSubscriptionCount ?? drop?.subscriptionRequirement?.requiredSubs ?? 0) > 0;
        if (paid) continue;
        watchRewards += 1;
        const total = number(drop?.requiredMinutesWatched ?? drop?.requiredMinutes);
        if (total === null || total <= 0) { fail('unknown-reward-duration'); continue; }
        const current = number(drop?.self?.currentMinutesWatched ?? drop?.currentMinutes);
        if (current === null || current < 0) { fail('unknown-reward-progress'); continue; }
        if (current >= total) { pendingClaims += 1; continue; }
        if (current > 0) inProgress = true;
        const plan = planPrerequisites(drop, drops, declaredModel);
        if (plan.totalRemainingMinutes === null) fail(plan.reason || 'prerequisite-timing-unverified');
        const start = Date.parse(drop.startAt || campaign?.startAt || '');
        const end = Date.parse(drop.endAt || campaign?.endAt || '');
        if (Number.isFinite(start) && start > now) fail('reward-window-not-open');
        outstanding.push({ remaining: Math.max(0, total - current), start, end });
      }
      // Twitch campaign watch-time milestones accrue simultaneously. Never add
      // their overlapping bars, or transfer one reward's credit to another ID.
      // https://dev.twitch.tv/docs/drops/campaign-guide/#time-based-drops
      const windowKey = item => `${Number.isFinite(item.start) ? item.start : ''}:${Number.isFinite(item.end) ? item.end : ''}`;
      if (new Set(outstanding.map(windowKey)).size > 1) fail('different-reward-windows');
      const timingModel = !known ? 'unknown' : outstanding.length <= 1 ? 'single-reward' : declaredModel === 'sequential' ? 'sequential' : 'parallel';
      const remainingMinutes = !watchRewards || !known ? null : timingModel === 'sequential'
        ? outstanding.reduce((sum, item) => sum + item.remaining, 0)
        : Math.max(0, ...outstanding.map(item => item.remaining));
      const rewardEnd = outstanding.find(item => Number.isFinite(item.end))?.end;
      const endAt = Number.isFinite(rewardEnd) ? new Date(rewardEnd).toISOString() : campaign?.endAt;
      const deadline = deadlineAssessment({ ...campaign, endAt }, null, { totalRemainingMinutes: remainingMinutes }, now, bufferMinutes);
      return { watchRewards, remainingMinutes, pendingClaims, inProgress, timingModel, estimateReason, ...deadline };
    }

    function rankCampaignCandidates(candidates, { priorityOf = () => 0, now = Date.now(), activeGame = '', bufferMinutes = 2 } = {}) {
      const active = text(activeGame).toLowerCase();
      return [...(candidates || [])].map(item => {
        const rawDeadline = number(item?.endMs);
        const parsedDeadline = Date.parse(item?.campaignEndAt || item?.dropEndAt || item?.endAt || '');
        const deadlineMs = rawDeadline !== null ? rawDeadline : (Number.isFinite(parsedDeadline) ? parsedDeadline : null);
        const remaining = number(item?.sequenceRemainingMinutes ?? item?.remainingMinutes);
        const minutesUntilDeadline = deadlineMs === null ? null : Math.max(0, Math.floor((deadlineMs - now) / 60000));
        const safeBuffer = Math.max(0, Number(bufferMinutes) || 0);
        const finishable = minutesUntilDeadline === null || remaining === null ? null : remaining + safeBuffer <= minutesUntilDeadline;
        const marginMinutes = minutesUntilDeadline === null || remaining === null ? null : minutesUntilDeadline - remaining - safeBuffer;
        return {
          ...item,
          sequencePriority: Number(priorityOf(item?.game)) || 0,
          sequenceFinishable: finishable,
          sequenceMarginMinutes: marginMinutes,
          sequenceMinutesUntilDeadline: minutesUntilDeadline,
          sequenceInProgress: Boolean(Number(item?.currentMinutes) > 0 || item?.sequenceInProgress),
          sequenceActiveGame: Boolean(active && text(item?.game).toLowerCase() === active),
        };
      }).sort((a, b) => {
        const feasibility = value => value === false ? 1 : 0;
        const feasibleDelta = feasibility(a.sequenceFinishable) - feasibility(b.sequenceFinishable);
        if (feasibleDelta) return feasibleDelta;
        if (b.sequencePriority !== a.sequencePriority) return b.sequencePriority - a.sequencePriority;
        if (a.sequenceActiveGame !== b.sequenceActiveGame) return a.sequenceActiveGame ? -1 : 1;
        const endA = Number.isFinite(Number(a.endMs)) ? Number(a.endMs) : Number.MAX_SAFE_INTEGER;
        const endB = Number.isFinite(Number(b.endMs)) ? Number(b.endMs) : Number.MAX_SAFE_INTEGER;
        if (endA !== endB) return endA - endB;
        const marginA = Number.isFinite(a.sequenceMarginMinutes) ? a.sequenceMarginMinutes : Number.MAX_SAFE_INTEGER;
        const marginB = Number.isFinite(b.sequenceMarginMinutes) ? b.sequenceMarginMinutes : Number.MAX_SAFE_INTEGER;
        if (marginA !== marginB) return marginA - marginB;
        if (a.sequenceInProgress !== b.sequenceInProgress) return a.sequenceInProgress ? -1 : 1;
        const remA = number(a.sequenceRemainingMinutes ?? a.remainingMinutes);
        const remB = number(b.sequenceRemainingMinutes ?? b.remainingMinutes);
        if (remA !== null && remB !== null && remA !== remB) return remA - remB;
        return text(a.game).localeCompare(text(b.game));
      });
    }
    function eligibility(campaign, drop, context = {}) {
      const now = context.now ?? Date.now();
      let accountLink = false;
      const result = (code, label, detail, extra = {}) => ({ code, label, detail, ...extra, ...(accountLink ? { accountLink: true } : {}) });
      if (!campaign || !drop) return result('unknown', 'Eligibility not verified', 'Campaign or reward details are unavailable.');
      const timestamps = [campaign.startAt, campaign.endAt, drop.startAt || campaign.startAt, drop.endAt || campaign.endAt].map(value => Date.parse(value));
      if (timestamps.some(value => !Number.isFinite(value))) return result('unknown-window', 'Eligibility not verified', 'The campaign or reward time window is not verified.');
      const start = Math.max(timestamps[0], timestamps[2]); const end = Math.min(timestamps[1], timestamps[3]);
      if (end <= start) return result('unknown-window', 'Eligibility not verified', 'The campaign and reward time windows do not overlap.');
      if (now < start) return result('not-started', 'Campaign not started', 'This reward is not available to earn yet.');
      if (now >= end) return result('expired', 'Campaign ended', 'This reward is no longer available to earn.');
      if (campaign.self?.isAccountConnected === false || campaign.isAccountConnected === false) {
        // An unlinked account still earns watch time. It only blocks once every
        // eligible reward is earned, because then nothing here can be claimed.
        accountLink = true;
        const paid = item => Number(item?.requiredSubs ?? item?.requiredSubscriptions ?? item?.requiredSubscriptionCount ?? item?.subscriptionRequirement?.requiredSubs ?? 0) > 0;
        const watch = (campaign.timeBasedDrops || campaign.drops || [drop]).filter(item => Number(item?.requiredMinutesWatched || 0) > 0 && !paid(item));
        if (watch.length && watch.every(item => item?.self?.isClaimed || Number(item?.self?.currentMinutesWatched || 0) >= Number(item.requiredMinutesWatched))) {
          return result('account-link', 'Account link required', 'Every eligible reward is earned. Link the game account to claim them.');
        }
      }
      if (campaign.self?.isEligible === false || drop.self?.isEligible === false) return result('participation', 'Campaign not eligible', 'Twitch reports that this account is not eligible.');
      if (Number(drop.requiredSubs ?? drop.requiredSubscriptions ?? drop.requiredSubscriptionCount ?? drop.subscriptionRequirement?.requiredSubs ?? 0) > 0) return result('paid-requirement', 'Paid reward excluded', 'Dropper only assists with free watch rewards.');
      const plan = planPrerequisites(drop, campaign.timeBasedDrops || campaign.drops || []);
      const deadline = deadlineAssessment(campaign, drop, plan, now);
      const campaignPlan = campaignSequence(campaign, now);
      if (!plan.ready) return result(plan.reason, 'Previous reward required', plan.reason === 'prerequisite-required' ? 'Complete or claim the prerequisite shown for this reward.' : 'The prerequisite chain is incomplete or invalid.', { plan, deadline, campaignPlan });
      const game = text(campaign.game?.displayName || campaign.game?.name || campaign.game).toLowerCase();
      if (context.game && game && text(context.game).toLowerCase() !== game) return result('wrong-game', 'Stream not eligible', 'This stream is in a different game category.', { plan, deadline, campaignPlan });
      const allowedLogins = (context.allowedChannels || []).map(x => text(x).toLowerCase()).filter(Boolean);
      const channelLogin = text(context.channel).toLowerCase();
      const channelMismatch = Boolean(allowedLogins.length && channelLogin && !allowedLogins.includes(channelLogin));
      if (channelMismatch && context.verified !== true && context.verificationPending === true) {
        return result('verification-pending', 'Verification pending', 'Dropper is waiting for Twitch campaign evidence or credited progress for this Drops-tagged stream.', { plan, deadline, campaignPlan });
      }
      if (channelMismatch && context.verified !== true) return result('wrong-channel', 'Stream not eligible', "This stream does not meet the selected campaign's channel requirements.", { plan, deadline, campaignPlan });
      if (context.verified !== true) return result('unknown', 'Eligibility not verified', 'Dropper does not yet have enough information to verify this stream.', { plan, deadline, campaignPlan });
      if (deadline.finishable === false) return result('deadline-risk', 'Deadline risk', 'The verified watch requirement is longer than the remaining campaign window.', { plan, deadline, campaignPlan, deadlineMs: end, estimateMinutes: plan.totalRemainingMinutes });
      return result('eligible', 'Eligible stream', deadline.urgency === 'tight' ? 'This stream is eligible, but the reward deadline is close.' : 'Twitch campaign or credited-progress evidence verifies this stream.', { plan, deadline, campaignPlan, deadlineMs: end, estimateMinutes: plan.totalRemainingMinutes });
    }

    function selectorHealth(entry, now = Date.now(), staleAfterMs = 15 * 60 * 1000) {
      if (!entry?.applicable) return { status: 'not-applicable', ageMs: null, matchedAgeMs: null };
      const checkedAt = number(entry.checkedAt);
      const matchedAt = number(entry.lastMatchedAt);
      const ageMs = checkedAt === null ? null : Math.max(0, now - checkedAt);
      const matchedAgeMs = matchedAt === null ? null : Math.max(0, now - matchedAt);
      if (entry.state === 'detection-failed') return { status: 'degraded', ageMs, matchedAgeMs };
      if (entry.state === 'attempted') return { status: 'action-pending', ageMs, matchedAgeMs };
      if (entry.state === 'matched') return { status: 'observed', ageMs, matchedAgeMs: 0 };
      if (matchedAgeMs !== null && matchedAgeMs > Math.max(0, staleAfterMs)) return { status: 'stale-observation', ageMs, matchedAgeMs };
      if (matchedAgeMs !== null) return { status: 'observed-recently', ageMs, matchedAgeMs };
      // No historical match is not evidence of a broken selector when there is
      // simply nothing claimable on the current page.
      return { status: 'monitoring', ageMs, matchedAgeMs: null };
    }

    function recoveryDiagnosis(health, { delayedMs = 5 * 60 * 1000, stalledMs = 6 * 60 * 1000 } = {}) {
      if (!health?.login) return { code: 'no-stream', recoverable: false };
      if (health.pauseReason === 'viewer') return { code: 'viewer-paused', recoverable: false };
      if (health.live === false) return { code: 'offline', recoverable: true };
      if (health.gameMatches === false) return { code: 'wrong-game', recoverable: true };
      if (health.playback === 'error') return { code: 'playback-error', recoverable: true };
      if (health.playback === 'paused' && health.pauseReason !== 'viewer' && (health.visibilityState === 'hidden' || health.pictureInPicture === true)) {
        return { code: 'credit-delayed-background', recoverable: false };
      }
      if ((health.playback === 'paused' || health.playback === 'ended') && health.pauseReason !== 'viewer') {
        return { code: 'playback-stopped', recoverable: true };
      }
      if (health.inVerificationGrace) return { code: 'verification-grace', recoverable: false };
      if (health.campaignVerified === false) return { code: 'eligibility-unverified', recoverable: false };
      const progressAgeMs = Math.max(0, Number(health.progressAgeMs || 0));
      const delayedThresholdMs = Math.max(0, delayedMs);
      const stalledThresholdMs = Math.max(0, stalledMs);
      if (health.backgrounded === true && progressAgeMs >= delayedThresholdMs) {
        return { code: 'credit-delayed-background', recoverable: false };
      }
      if (Number(health.foregroundGraceRemainingMs || 0) > 0 && progressAgeMs >= delayedThresholdMs) {
        return { code: 'foreground-revalidation-grace', recoverable: false };
      }
      if (progressAgeMs >= stalledThresholdMs) return { code: 'credit-stalled', recoverable: true };
      if (health.playback === 'buffering' && progressAgeMs >= delayedThresholdMs) return { code: 'buffering', recoverable: false };
      if (progressAgeMs >= delayedThresholdMs) return { code: 'credit-delayed', recoverable: false };
      return { code: 'healthy', recoverable: false };
    }

    function createLease({ now = Date.now, id = () => `${Date.now()}-${Math.random()}`, read = () => null, write = () => {}, remove = () => {}, ttlMs = 8000, settle = () => Promise.resolve() } = {}) {
      async function run(key, task) {
        const owner = text(id());
        const startedAt = now();
        let current = null;
        try { current = read(key); } catch (_) {}
        if (current && Number(current.expiresAt || 0) > startedAt && current.owner !== owner) return false;
        const token = `${owner}:${startedAt}:${Math.random().toString(36).slice(2)}`;
        const lease = { owner, token, expiresAt: startedAt + Math.max(1000, Number(ttlMs) || 8000) };
        try { write(key, lease); } catch (_) { return false; }
        try { await settle(); } catch (_) {}
        let held = null;
        try { held = read(key); } catch (_) {}
        if (!held || held.token !== token || Number(held.expiresAt || 0) <= now()) return false;
        try { return await task(); }
        finally {
          try {
            const latest = read(key);
            if (latest?.token === token) remove(key);
          } catch (_) {}
        }
      }
      return Object.freeze({ run });
    }
    function inventoryClaimCandidates(campaigns, { limit = 3, excludeRewardId = '' } = {}) {
      const excluded = text(excludeRewardId);
      const candidates = [];
      for (const campaign of campaigns || []) {
        const campaignId = text(campaign?.id);
        const campaignKey = campaignId || text(campaign?.campaignKey);
        const game = text(campaign?.game?.displayName || campaign?.game?.name || campaign?.game);
        const endAt = text(campaign?.endAt);
        const parsedEnd = endAt ? Date.parse(endAt) : NaN;
        const endMs = Number.isFinite(parsedEnd) ? parsedEnd : Number.MAX_SAFE_INTEGER;
        const drops = campaign?.timeBasedDrops || campaign?.drops || [];
        drops.forEach((drop, dropOrder) => {
          const self = drop?.self || {};
          const rewardId = text(drop?.id);
          if (excluded && rewardId && rewardId === excluded) return;
          if (self.isClaimed === true || drop?.isClaimed === true) return;
          const requiredSubs = Number(drop?.requiredSubs ?? drop?.requiredSubscriptions ?? drop?.requiredSubscriptionCount ?? drop?.subscriptionRequirement?.requiredSubs ?? 0) || 0;
          if (requiredSubs > 0) return;
          const required = number(drop?.requiredMinutesWatched ?? drop?.requiredMinutes);
          const current = number(self.currentMinutesWatched ?? drop?.currentMinutes);
          const instanceID = text(self.dropInstanceID || drop?.dropInstanceID);
          if (!instanceID || required === null || required <= 0 || current === null || current < required) return;
          candidates.push({
            id: rewardId,
            dropInstanceID: instanceID,
            isClaimed: false,
            name: text(drop?.name || drop?.benefitEdges?.[0]?.benefit?.name || 'Completed Drop'),
            game,
            campaignId,
            campaignKey,
            campaign: text(campaign?.name || game),
            campaignStartAt: text(campaign?.startAt),
            campaignEndAt: endAt,
            dropStartAt: text(drop?.startAt),
            dropEndAt: text(drop?.endAt),
            endMs,
            currentMinutes: current,
            requiredMinutes: required,
            remainingMinutes: 0,
            percent: 100,
            inventorySweep: true,
            // Twitch accepts a claim for an unlinked game account without granting the reward.
            linkRequired: campaign?.self?.isAccountConnected === false || campaign?.isAccountConnected === false,
            dropOrder,
          });
        });
      }
      candidates.sort((a, b) => {
        if (a.endMs !== b.endMs) return a.endMs - b.endMs;
        if (a.campaignKey !== b.campaignKey) return a.campaignKey.localeCompare(b.campaignKey);
        return a.dropOrder - b.dropOrder;
      });
      // Infinity: every candidate (the inventory sweep sorts them all before cutting its own lists).
      if (limit === Infinity) return candidates;
      const max = Math.max(0, Math.min(10, Number(limit) || 0));
      return max ? candidates.slice(0, max) : [];
    }
    function claimPresentation(record) {
      const outcome = record?.outcome;
      const evidence = record?.evidence;
      if (outcome === 'confirmed') return 'Reward claimed';
      if (outcome === 'already-claimed') return 'Already claimed';
      if (outcome === 'retryable') return 'Claim retry pending';
      if (outcome === 'blocked') return 'Claim needs attention';
      if (outcome === 'pending') return 'Claim sent · Waiting for Twitch';
      if (outcome === 'discarded') return 'Claim context changed';
      if (outcome === 'unconfirmed' && evidence === 'timeout') return 'Claim sent · Confirmation unavailable';
      return 'Claim not confirmed';
    }

    return Object.freeze({ createIntent, createClaims, claimResponse, claimFailure, planPrerequisites, deadlineAssessment, campaignSequence, rankCampaignCandidates, eligibility, selectorHealth, recoveryDiagnosis, createLease, inventoryClaimCandidates, claimPresentation });
  })();
  // END DROPPER ACTIVE VIEWING

// The campaign model: Twitch's dashboard and inventory merged into one list, one rule for whether a campaign or
  // reward is open, the ignored games and the priority order. No network and no page access; twitch.js fetches,
  // the controller decides when.
  const CAMPAIGN_CATALOG_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  const CAMPAIGN_MEMORY_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
  const OPEN_STATUSES = new Set(['ACTIVE', 'TEST', 'OPEN']);
  const EXCLUDED_CATEGORY_SLUGS = new Set(['first-partners-collection']);
  const EXCLUDED_CAMPAIGN_NAMES = new Set(['first partners collection']);

  const campaignDrops = campaign => campaign?.timeBasedDrops || campaign?.drops || [];
  const listOf = value => Array.isArray(value) ? value : [];
  // The IDs of all items a Drop or a reward group gives.
  const itemIds = giver => [...new Set([...listOf(giver?.benefitEdges).map(edge => edge?.benefit?.id), ...listOf(giver?.rewards).map(reward => reward?.id)].map(cleanText).filter(Boolean))];
  const campaignGame = item => !item || typeof item !== 'object' ? '' : typeof item.game === 'string' ? cleanText(item.game) : cleanText(item.game?.displayName || item.game?.name || '');
  const isPageCampaignKey = key => /^page:/i.test(cleanText(key));

  function campaignKey(campaign) {
    return String(campaign?.id || `${campaign?.game?.displayName || campaign?.game?.name || ''}|${campaign?.name || ''}`).toLowerCase();
  }

  function requiresSubscription(drop) {
    if (!drop) return false;
    return (Number(drop.requiredSubs ?? drop.requiredSubscriptions ?? drop.requiredSubscriptionCount ?? drop.subscriptionRequirement?.requiredSubs ?? 0) || 0) > 0;
  }
  const watchDrops = campaign => campaignDrops(campaign).filter(drop => !requiresSubscription(drop) && Number(drop?.requiredMinutesWatched || 0) > 0);
  const dropDone = drop => Boolean(drop?.self?.isClaimed) || Number(drop?.self?.currentMinutesWatched || 0) >= Number(drop?.requiredMinutesWatched || 0);
  function watchDropsComplete(campaign) {
    if (campaign?.nativeRewardsPending) return false;
    const drops = watchDrops(campaign);
    return Boolean(drops.length && drops.every(dropDone));
  }

  function campaignIsExcluded(item) {
    if (!item) return false;
    const campaignName = typeof item.campaign === 'string' ? item.campaign : item.name || '';
    const slug = cleanText(item.gameSlug || item.game?.slug || '').toLowerCase();
    return EXCLUDED_CATEGORY_SLUGS.has(slug) || EXCLUDED_CAMPAIGN_NAMES.has(normalizeGameName(campaignGame(item))) || EXCLUDED_CAMPAIGN_NAMES.has(normalizeGameName(campaignName));
  }

  const timeWindow = item => ({ startMs: parseTime(item?.startAt || item?.campaignStartAt), endMs: parseTime(item?.endAt || item?.campaignEndAt), startAt: item?.startAt || item?.campaignStartAt || '', endAt: item?.endAt || item?.campaignEndAt || '' });

  // The one open rule (3.x had two). `listed`: shown in the menu and counted. `open`: may be routed to, which also
  // needs known campaign dates. Twitch returns some campaigns without dates; they are listed, never routed. A
  // page-scraped row (id `page:…`) without a verified window is neither. A reward can have its own narrower dates.
  function campaignState(campaign, { reward = null, now = Date.now(), ignored = false, completed = false } = {}) {
    const own = timeWindow(campaign);
    const status = cleanText(campaign?.status).toUpperCase();
    const datesKnown = Boolean(own.startMs && own.endMs && own.endMs > own.startMs);
    let reason = 'open';
    if (campaign?.self?.isEligible === false || reward?.self?.isEligible === false) reason = 'participation-not-eligible';
    else if (campaignIsExcluded(campaign) || campaignIsExcluded(reward)) reason = 'excluded';
    else if (status && !OPEN_STATUSES.has(status)) reason = 'status-closed';
    else if (isPageCampaignKey(campaign?.id) && !datesKnown) reason = 'page-dates-unverified';
    else if (own.startMs && own.endMs && own.endMs <= own.startMs) reason = 'dates-invalid';
    else if (own.startMs && own.startMs > now) reason = 'not-started';
    else if (own.endMs && own.endMs <= now) reason = 'expired';
    else if (reward && timeWindow(reward).startMs > now) reason = 'reward-not-started';
    else if (reward && timeWindow(reward).endMs && timeWindow(reward).endMs <= now) reason = 'reward-ended';
    const listed = reason === 'open';
    if (listed && ignored) reason = 'ignored-game';
    else if (listed && completed) reason = 'completed';
    else if (listed && !datesKnown) reason = 'campaign-dates-unknown';
    return { open: reason === 'open', listed, reason, datesKnown, status: status || null, ...own };
  }

  // Finds campaign-shaped objects anywhere in a GQL payload (dashboard, inventory, details).
  function extractCampaigns(payload) {
    const found = [], seen = new Set();
    const visit = (value, depth) => {
      if (!value || depth > 12) return;
      if (Array.isArray(value)) { value.forEach(item => visit(item, depth + 1)); return; }
      if (typeof value !== 'object' || seen.has(value)) return;
      seen.add(value);
      const drops = value.timeBasedDrops || value.drops;
      if (Array.isArray(drops) && drops.length && (value.id || value.name) && value.game) found.push(value);
      Object.values(value).forEach(item => visit(item, depth + 1));
    };
    visit(payload, 0);
    return found;
  }

  // Later lists win field by field; rewards merge by ID, their `self` progress merged too. An enabled allow-list
  // without channels is incomplete, so it does not replace a known channel list, nor does an empty list of event rewards.
  function mergeCampaigns(...lists) {
    const merged = new Map();
    for (const campaign of lists.flat()) {
      const key = String(campaign?.id || campaignKey(campaign) || '').toLowerCase();
      if (!key) continue;
      const prior = merged.get(key);
      if (!prior) { merged.set(key, campaign); continue; }
      const drops = new Map(campaignDrops(prior).map(drop => [String(drop?.id || drop?.name || ''), drop]));
      for (const drop of campaignDrops(campaign)) {
        const id = String(drop?.id || drop?.name || '');
        drops.set(id, { ...(drops.get(id) || {}), ...drop, self: { ...(drops.get(id)?.self || {}), ...(drop?.self || {}) } });
      }
      merged.set(key, {
        ...prior, ...campaign,
        allow: campaign?.allow?.isEnabled === false || campaign?.allow?.channels?.length ? campaign.allow : prior.allow || campaign.allow,
        ...(prior.eventBasedDrops?.length && !campaign.eventBasedDrops?.length ? { eventBasedDrops: prior.eventBasedDrops } : {}),
        status: campaign?.status || prior?.status || '',
        game: { ...(prior?.game || {}), ...(campaign?.game || {}) },
        timeBasedDrops: [...drops.values()],
      });
    }
    return [...merged.values()];
  }

  // The stored catalog keeps only the fields 4.0 uses (same shape 3.x cached).
  function compactCampaigns(campaigns) {
    const bool = (value, name) => typeof value === 'boolean' ? { [name]: value } : {};
    const itemEdges = edges => (edges || []).filter(edge => edge?.benefit?.id).map(edge => ({ benefit: { id: edge.benefit.id } }));
    return (campaigns || []).slice(0, 250).map(campaign => ({
      id: campaign?.id || '', name: campaign?.name || '', status: campaign?.status || '', startAt: campaign?.startAt || '', endAt: campaign?.endAt || '',
      game: { id: campaign?.game?.id || '', name: campaign?.game?.name || '', displayName: campaign?.game?.displayName || '', slug: campaign?.game?.slug || '' },
      ...bool(campaign?.isAccountConnected, 'isAccountConnected'),
      self: { ...bool(campaign?.self?.isAccountConnected, 'isAccountConnected'), ...bool(campaign?.self?.isEligible, 'isEligible') },
      allow: {
        isEnabled: campaign?.allow?.isEnabled !== false,
        channels: (campaign?.allow?.channels || []).slice(0, 250).map(channel => ({ id: channel?.id || '', name: channel?.name || channel?.login || '', login: channel?.login || channel?.name || '', displayName: channel?.displayName || '' })),
      },
      ...(campaign?.eventBasedDrops?.length ? { eventBasedDrops: campaign.eventBasedDrops.map(drop => ({ id: drop?.id || '', benefitEdges: itemEdges(drop?.benefitEdges) })) } : {}),
      timeBasedDrops: campaignDrops(campaign).slice(0, 100).map(drop => ({
        id: drop?.id || '', name: drop?.name || drop?.benefitEdges?.[0]?.benefit?.name || '', startAt: drop?.startAt || '', endAt: drop?.endAt || '',
        requiredMinutesWatched: Number(drop?.requiredMinutesWatched || 0),
        requiredSubs: Number(drop?.requiredSubs ?? drop?.requiredSubscriptions ?? drop?.requiredSubscriptionCount ?? drop?.subscriptionRequirement?.requiredSubs ?? 0) || 0,
        preconditionDrops: (drop?.preconditionDrops || []).map(item => ({
          id: item?.id || '',
          ...(['claimed', 'completed'].includes(item?.requirement) ? { requirement: item.requirement } : {}),
          ...bool(item?.requiresClaim, 'requiresClaim'),
        })),
        // Twitch's list of earned rewards names the items by ID (drops.js, earnedRewards), so every item's ID is kept.
        benefitEdges: [{ benefit: { ...(drop?.benefitEdges?.[0]?.benefit?.id ? { id: drop.benefitEdges[0].benefit.id } : {}), name: drop?.benefitEdges?.[0]?.benefit?.name || drop?.name || '', imageAssetURL: drop?.benefitEdges?.[0]?.benefit?.imageAssetURL || '' } },
          ...itemEdges(drop?.benefitEdges?.slice(1))],
        self: {
          isClaimed: Boolean(drop?.self?.isClaimed),
          ...bool(drop?.self?.hasPreconditionsMet, 'hasPreconditionsMet'),
          ...bool(drop?.self?.isEligible, 'isEligible'),
          currentMinutesWatched: drop?.self?.currentMinutesWatched == null ? null : Number(drop.self.currentMinutesWatched),
          dropInstanceID: drop?.self?.dropInstanceID || '',
        },
      })),
    }));
  }

  const CAMPAIGN_RETIRE_MIN_LISTED = 12;

  function createCampaigns({ store, now = Date.now, log = () => {} } = {}) {
    // Catalog: the merged list, cached per tab for a week like 3.x.
    function catalog() {
      const saved = store.session.get('campaignCatalog', null);
      const at = Number(saved?.at || 0);
      return at && now() - at <= CAMPAIGN_CATALOG_TTL_MS && Array.isArray(saved?.campaigns) ? saved.campaigns : [];
    }
    function saveCatalog(campaigns) {
      const compact = compactCampaigns(campaigns);
      store.session.set('campaignCatalog', { at: now(), campaigns: compact });
      return compact;
    }

    // Memory: which campaigns were seen and completed, kept for 90 days after they end.
    // By a clock that is ahead a campaign under way looks over and is marked so. Such a mark lies ahead of the right
    // clock for as long as the campaign runs, and does not count; what is really done is marked again.
    const doneAt = (record, at = now()) => (isAhead(record?.completedAt, at) ? 0 : record?.completedAt || 0);
    function isCompleted(campaignOrKey, memory = store.campaignMemory()) {
      const key = typeof campaignOrKey === 'string' ? campaignOrKey : campaignKey(campaignOrKey);
      if (!key) return false;
      if (!isPageCampaignKey(key)) return Boolean(doneAt(memory.campaigns?.[key]));
      // A page row has no stable ID; a completed campaign for its game counts.
      const game = cleanText(typeof campaignOrKey === 'object' ? campaignGame(campaignOrKey) : '').toLowerCase();
      return Boolean(game && Object.values(memory.campaigns || {}).some(record => doneAt(record) && cleanText(record.game).toLowerCase() === game));
    }
    function remember(campaigns, source = 'unknown') {
      const at = now();
      const memory = store.campaignMemory();
      const records = { ...(memory.campaigns || {}) };
      let changed = false;
      for (const [key, record] of Object.entries(records)) {
        const endMs = parseTime(record?.endAt);
        if (endMs && at - endMs > CAMPAIGN_MEMORY_RETENTION_MS) { delete records[key]; changed = true; }
      }
      for (const campaign of campaigns || []) {
        const key = campaignKey(campaign);
        if (!key) continue;
        const prior = records[key] || {}, page = isPageCampaignKey(key), drops = watchDrops(campaign);
        const completeNow = !page && watchDropsComplete(campaign);
        const completedAt = page ? 0 : (doneAt(prior, at) || (completeNow ? at : 0));
        const next = {
          id: campaign?.id || prior.id || '', name: campaign?.name || prior.name || '', game: campaignGame(campaign) || prior.game || '',
          startAt: campaign?.startAt || prior.startAt || '', endAt: campaign?.endAt || prior.endAt || '',
          status: completedAt ? 'completed' : campaignState(campaign, { now: at }).listed ? 'open' : cleanText(campaign?.status).toLowerCase() || 'seen',
          completedAt, seenAt: at, rewards: Math.max(campaignDrops(campaign).length, Number(prior.rewards) || 0), watchDrops: drops.length, completedWatchDrops: drops.filter(dropDone).length, source,
        };
        if (JSON.stringify(prior) !== JSON.stringify(next)) { records[key] = next; changed = true; }
        if (completeNow && !doneAt(prior, at)) log('campaign-complete', `Remembered completed campaign ${next.name || next.game}`, { campaignKey: key });
      }
      if (changed) store.setCampaignMemory({ updatedAt: at, campaigns: records });
      return records;
    }
    // Twitch counts on a campaign that was remembered as done: it is not, so its record goes.
    function forget(list) {
      const memory = store.campaignMemory(), wrong = list.filter(campaign => isCompleted(campaign, memory)).map(campaignKey);
      if (wrong.length) store.setCampaignMemory({ updatedAt: now(), campaigns: Object.fromEntries(Object.entries(memory.campaigns).filter(([key]) => !wrong.includes(key))) });
    }
    // A full dashboard list (12 or more, as in 3.x) closes remembered open campaigns it no longer lists, except
    // inventory campaigns, the selected one and page rows. Records are marked closed, never deleted.
    function retireUnlisted(listed, { keep = [], source = 'viewer-drops-dashboard' } = {}) {
      if (!Array.isArray(listed) || listed.length < CAMPAIGN_RETIRE_MIN_LISTED) return 0;
      const known = new Set([...listed, ...keep].map(item => (typeof item === 'string' ? cleanText(item).toLowerCase() : campaignKey(item))).filter(Boolean));
      const at = now(), memory = store.campaignMemory(), records = { ...(memory.campaigns || {}) }, retired = [];
      for (const [key, record] of Object.entries(records)) {
        if (!record || record.completedAt || known.has(key) || isPageCampaignKey(key)) continue;
        if (['expired', 'completed', 'closed'].includes(cleanText(record.status).toLowerCase())) continue;
        records[key] = { ...record, status: 'closed', closedAt: at, source };
        retired.push(record.name || key);
      }
      if (!retired.length) return 0;
      store.setCampaignMemory({ updatedAt: at, campaigns: records });
      log('campaign-memory', `Closed ${retired.length} remembered campaign${retired.length === 1 ? '' : 's'} Twitch no longer lists`, { source, listed: listed.length, campaigns: retired.slice(0, 8) });
      return retired.length;
    }
    function markCompleted(key, details = {}) {
      const id = cleanText(key);
      // Page rows only complete by ending; other paths have no stable ID to mark.
      if (!id || (isPageCampaignKey(id) && cleanText(details.source).toLowerCase() !== 'campaign-ended')) return false;
      const memory = store.campaignMemory();
      const prior = memory.campaigns?.[id] || {};
      const at = now();
      if (doneAt(prior, at)) return true;
      store.setCampaignMemory({ updatedAt: at, campaigns: { ...memory.campaigns, [id]: {
        ...prior, id: details.id || prior.id || '', name: details.name || prior.name || '', game: details.game || prior.game || '',
        startAt: details.startAt || prior.startAt || '', endAt: details.endAt || prior.endAt || '',
        status: cleanText(details.status).toLowerCase() || 'completed', completedAt: at, seenAt: at, source: details.source || 'inventory-audit',
      } } });
      return true;
    }

    // The state of a campaign (and optionally one of its rewards) with this account's ignored games and memory.
    const state = (campaign, reward = null, at = now()) => campaignState(campaign, { reward, now: at, ignored: store.isIgnored(campaignGame(campaign) || campaignGame(reward), undefined, at), completed: isCompleted(campaign) });

    // Open games for the menu: one row per game, grouped across its campaigns, ignored ones included and marked.
    function openGames(campaigns, at = now()) {
      const byGame = new Map();
      for (const campaign of campaigns || []) {
        const current = campaignState(campaign, { now: at });
        const game = campaignGame(campaign), key = normalizeGameName(game);
        // A campaign whose watch-time Drops are all earned has nothing left to watch for.
        if (!current.listed || !current.datesKnown || !key || watchDropsComplete(campaign)) continue;
        const row = byGame.get(key) || { key, game, campaignKeys: new Set(), campaignNames: new Set(), earliestEndMs: current.endMs, latestEndMs: current.endMs, latestEndAt: current.endAt };
        row.campaignKeys.add(campaignKey(campaign) || `${key}:${current.endMs}`);
        const name = cleanText(campaign?.name);
        if (name && normalizeGameName(name) !== key) row.campaignNames.add(name);
        row.earliestEndMs = Math.min(row.earliestEndMs, current.endMs);
        if (current.endMs >= row.latestEndMs) { row.latestEndMs = current.endMs; row.latestEndAt = current.endAt || row.latestEndAt; }
        byGame.set(key, row);
      }
      const ignored = store.ignoredGames(undefined, at).games;
      return [...byGame.values()].map(row => ({
        key: row.key, game: row.game, campaignCount: row.campaignKeys.size, campaignNames: [...row.campaignNames],
        earliestEndMs: row.earliestEndMs, latestEndMs: row.latestEndMs, latestEndAt: row.latestEndAt,
        ignored: Number(ignored[row.key]?.expiresAt || 0) > at,
      })).sort((a, b) => a.game.localeCompare(b.game));
    }

    // Ignoring a game lasts until its last open campaign ends; a refresh may extend that, never shorten it.
    const ignoreGame = (game, latestEndMs, ignored = true) => store.setIgnoredGame(game, latestEndMs, ignored);
    function extendIgnoredGames(rows, at = now()) {
      const ignored = store.ignoredGames(undefined, at).games;
      let changed = false;
      for (const row of rows || []) {
        const record = ignored[row.key];
        if (record && Number(row.latestEndMs || 0) > Number(record.expiresAt || 0)) changed = store.setIgnoredGame(row.game || record.game, row.latestEndMs, true, undefined, at) || changed;
      }
      return changed;
    }

    // Priorities: the ranked order first (score 1000 - index), then 3.x's older per-game -1/0/1 for games not in it.
    // The account is resolved once per ranking pass, not per game (3.x read the cookie at most twice).
    function priorityScorer() {
      const account = store.login(), order = store.priorityOrder(account);
      return game => {
        const index = order.indexOf(normalizeGameName(game));
        return index >= 0 ? 1000 - index : store.priority(game, account).value;
      };
    }
    function priorityRank(game) {
      const index = store.priorityOrder().indexOf(normalizeGameName(game));
      if (index >= 0) return { rank: index + 1, score: 1000 - index, explicit: true, source: 'ranked' };
      const legacy = store.priority(game);
      return { rank: null, score: legacy.value, explicit: legacy.explicit, source: legacy.explicit ? 'legacy' : 'default' };
    }
    // Adds open games missing from the order at its end, higher older priorities first.
    function reconcileOrder(rows) {
      const keyed = new Map((rows || []).map(row => [normalizeGameName(row.game), row]).filter(([key]) => key));
      const existing = store.priorityOrder();
      const missing = [...keyed.keys()].filter(key => !existing.includes(key))
        .sort((left, right) => store.priority(keyed.get(right).game).value - store.priority(keyed.get(left).game).value);
      const next = orderWith(existing, missing, key => keyed.has(key));
      return JSON.stringify(next) === JSON.stringify(existing) ? existing : store.setPriorityOrder(next);
    }
    // Moves a game to a 1-based position among the open games; closed games keep their saved slots.
    function moveGame(game, position, rows) {
      if (!Number.isInteger(position)) return false;
      const order = reconcileOrder(rows);
      const visible = [...new Set((rows || []).map(row => normalizeGameName(row.game)).filter(key => key && order.includes(key)))]
        .sort((left, right) => order.indexOf(left) - order.indexOf(right));
      const key = normalizeGameName(game), from = visible.indexOf(key), to = position - 1;
      if (from < 0 || to < 0 || to >= visible.length || to === from) return false;
      const visibleKeys = new Set(visible);
      visible.splice(from, 1);
      visible.splice(to, 0, key);
      let index = 0;
      store.setPriorityOrder(order.map(entry => visibleKeys.has(entry) ? visible[index++] : entry));
      return true;
    }

    // What stands before a reward: its prerequisite rewards in the same campaign (shared rules in active-viewing.js).
    const prerequisites = (reward, campaign) => DropperActiveViewing.planPrerequisites(reward, campaignDrops(campaign));

    return Object.freeze({ prerequisites, catalog, saveCatalog, remember, forget, retireUnlisted, markCompleted, isCompleted, state, openGames, ignoreGame, extendIgnoredGames, priorityScorer, priorityRank, reconcileOrder, moveGame });
  }

// Twitch's All campaigns page, read as 3.8.3 read it: while the viewer has it open, its open rows join the
  // campaign pool (they are not saved). 3.x's scroll-and-import flow only ran from its retired handoff code, so it
  // is not carried over.
  const CAMPAIGNS_PAGE_URL = 'https://www.twitch.tv/drops/campaigns';
  const PAGE_CAMPAIGN_IMPORT_MIN = 12;
  const CAMPAIGN_PAGE_DISPLAY = Object.freeze({ ACCORDION: 'accordion', TEXT_BLOCK: 'text-block', EMPTY: 'empty', LOADING: 'loading', TIMEOUT: 'timeout', GQL_AUTH: 'gql-auth', GQL_INVENTORY: 'gql-inventory', UNKNOWN: 'unknown' });

  function createCampaignsPage({ log = () => {} } = {}) {
    // 3.x's names, so the carried-over code reads as it did.
    const logActivity = log;
    const isCampaigns = () => location.href.split('?')[0] === CAMPAIGNS_PAGE_URL;
    let lastCampaignPageScanSignature = '';
    let lastCampaignPageDisplay = { mode: CAMPAIGN_PAGE_DISPLAY.UNKNOWN };

    function scrapeCampaignsFromPage() {
      if (!isCampaigns()) return [];
      const campaigns = [];
      const seen = new Set();
      const main = campaignsPageMainRoot();
      const display = detectCampaignsPageDisplay(main);

      const pushCampaign = (game, dateText = "") => {
        const title = cleanText(game);
        if (!title || campaignIsExcluded({ game: title, campaign: title, gameSlug: "" })) return;
        if (/^(inventory|all campaigns|open drop campaigns|open reward campaigns|closed drop campaigns|closed reward campaigns|social media badge|drops?|campaign)$/i.test(title)) return;
        const key = campaignTitleKey(title);
        if (!key || seen.has(key)) return;
        const { startAt, endAt } = parseCampaignDateRange(dateText);
        const startMs = Date.parse(startAt || "") || 0;
        const endMs = Date.parse(endAt || "") || 0;
        // Page-derived campaigns are routing hints, so unknown or malformed
        // windows must never be promoted to ACTIVE.
        if (!startMs || !endMs || endMs <= startMs || endMs <= Date.now()) return;
        seen.add(key);
        campaigns.push({
          id: `page:${key}`,
          name: title,
          status: "ACTIVE",
          startAt,
          endAt,
          game: {
            id: "",
            displayName: title,
            name: title,
            slug: "",
          },
          // The All Campaigns page proves membership and dates, not the actual
          // reward duration. Keep this as a shell until Twitch supplies Drop details.
          timeBasedDrops: [],
        });
      };

      const readGameFromCampaignRoot = (root, dateText = "") => {
        if (!root) return "";
        const image = root.querySelector?.("img.tw-image, img[alt]");
        let game = cleanText(image?.getAttribute("alt") || "");
        if (!game || /drops?|campaign|image|logo/i.test(game)) {
          const lines = cleanText(root.textContent || "")
            .split(/\n+/)
            .map((line) => cleanText(line))
            .filter(Boolean);
          game = lines.find((line) => (
            line.length > 1 &&
            line.length < 80 &&
            line !== dateText &&
            !/\b(?:AM|PM)\b/i.test(line) &&
            !/^\w+,\s+\w+\s+\d/i.test(line) &&
            !/^(inventory|all campaigns|open drop campaigns|open reward campaigns|social media badge)$/i.test(line)
          )) || "";
        }
        return game;
      };

      const readDateFromRoot = (root) => {
        if (!root) return "";
        for (const node of root.querySelectorAll?.("div, span, p") || []) {
          const text = cleanText(node.textContent);
          if (node.children.length === 0 && /\w+,\s+\w+\s+\d/.test(text) && /[-–]/.test(text)) {
            return text;
          }
        }
        const headingText = cleanText(root.textContent || "");
        const range = headingText.match(/\w+,\s+\w+\s+\d[\s\S]{0,40}[-–][\s\S]{0,40}\d:\d{2}\s*(?:AM|PM)/i);
        return cleanText(range?.[0] || "");
      };

      // Accordion display: Twitch lists each open campaign as an expandable heading row.
      if (
        display.mode === CAMPAIGN_PAGE_DISPLAY.ACCORDION ||
        display.mode === CAMPAIGN_PAGE_DISPLAY.UNKNOWN ||
        display.accordionHeaders > 0
      ) {
        for (const { heading, button } of openCampaignAccordionButtons(main)) {
          const dateText = readDateFromRoot(button) || readDateFromRoot(heading);
          const game = readGameFromCampaignRoot(button, dateText) || readGameFromCampaignRoot(heading, dateText);
          pushCampaign(game, dateText);
        }
      }

      // Date-leaf / text-row display: campaign windows appear without accordion buttons.
      if (
        campaigns.length < PAGE_CAMPAIGN_IMPORT_MIN &&
        (
          display.mode === CAMPAIGN_PAGE_DISPLAY.TEXT_BLOCK ||
          display.mode === CAMPAIGN_PAGE_DISPLAY.UNKNOWN ||
          display.dateLeaves > 0
        )
      ) {
        for (const dateNode of campaignDateLeafNodes(main)) {
          const dateText = cleanText(dateNode.textContent);
          let root = dateNode.parentElement;
          for (let depth = 0; depth < 6 && root; depth += 1) {
            const game = readGameFromCampaignRoot(root, dateText);
            if (game) {
              pushCampaign(game, dateText);
              break;
            }
            root = root.parentElement;
          }
        }
      }

      // Plain Open Drop Campaigns text block: game / publisher / date range triples.
      if (
        campaigns.length < PAGE_CAMPAIGN_IMPORT_MIN &&
        display.mode !== CAMPAIGN_PAGE_DISPLAY.EMPTY
      ) {
        const pageText = main.innerText || "";
        const openIdx = pageText.search(/Open (?:Drop|Reward) Campaigns/i);
        if (openIdx >= 0) {
          let section = pageText.slice(openIdx);
          const closedIdx = section.search(/\nClosed\s+(?:Drop|Reward)\s+Campaigns/i);
          if (closedIdx >= 0) section = section.slice(0, closedIdx);
          if (!/There are no Drops campaigns available currently/i.test(section)) {
            const blockRe = /^([^\n]{2,80})\n([^\n]{2,80})\n((?:[A-Za-z]{3},\s+[A-Za-z]{3}\s+\d{1,2},?\s+\d{1,2}:\d{2}\s*(?:AM|PM))\s*[-–]\s*(?:[A-Za-z]{3},\s+[A-Za-z]{3}\s+\d{1,2},?\s+\d{1,2}:\d{2}\s*(?:AM|PM))[^\n]*)$/gm;
            let match;
            while ((match = blockRe.exec(section))) {
              const game = cleanText(match[1]);
              const publisher = cleanText(match[2]);
              const dateText = cleanText(match[3]);
              if (/^(open (?:drop|reward) campaigns|some drops campaigns|to include drops|learn more|rewards are limited)/i.test(game)) continue;
              if (/\b(?:AM|PM)\b/i.test(game) || /\b(?:AM|PM)\b/i.test(publisher)) continue;
              pushCampaign(game, dateText);
            }
          }
        }
      }

      if (campaigns.length) {
        const signature = `${display.mode}:${campaigns.length}:${campaigns.slice(0, 8).map((item) => item.game?.displayName || item.name).join("|")}`;
        if (signature !== lastCampaignPageScanSignature) {
          lastCampaignPageScanSignature = signature;
          logActivity("campaign-page-scan", `Read ${campaigns.length} open campaigns from All campaigns (${display.mode})`, {
            display: display.mode,
            accordionHeaders: display.accordionHeaders,
            dateLeaves: display.dateLeaves,
            games: campaigns.slice(0, 8).map((item) => item.game?.displayName || item.name),
          });
        }
      } else if (display.mode === CAMPAIGN_PAGE_DISPLAY.EMPTY) {
        const signature = `empty:${display.hasEmptyMessage ? 1 : 0}`;
        if (signature !== lastCampaignPageScanSignature) {
          lastCampaignPageScanSignature = signature;
          logActivity("campaign-page-scan", "All campaigns page reports no open Drop campaigns in this view", {
            display: display.mode,
          });
        }
      }
      return campaigns;
    }

    function campaignsPageMainRoot() {
      return (
        document.querySelector("main.twilight-main .drops-root__content") ||
        document.querySelector("main.twilight-main") ||
        document.querySelector("main") ||
        document
      );
    }

    function findCampaignsSectionMarker(main, section) {
      const pattern = section === "open"
        ? /^open\s+(?:drop|reward)\s+campaigns$/i
        : /^closed\s+(?:drop|reward)\s+campaigns$/i;
      return [...main.querySelectorAll('h1, h2, h3, h4, h5, [role="heading"], div, span, p')].find((el) => (
        pattern.test(cleanText(el.textContent || ""))
      )) || null;
    }

    function findCampaignsOpenMarker(main = campaignsPageMainRoot()) {
      return findCampaignsSectionMarker(main, "open");
    }

    function findCampaignsClosedMarker(main = campaignsPageMainRoot()) {
      return findCampaignsSectionMarker(main, "closed");
    }

    function nodeIsWithinOpenCampaignSection(node, main = campaignsPageMainRoot()) {
      if (!node) return false;
      const openMarker = findCampaignsOpenMarker(main);
      if (!openMarker) return false;
      const afterOpen = Boolean(openMarker.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (!afterOpen) return false;
      const closedMarker = findCampaignsClosedMarker(main);
      if (!closedMarker) {
        // If Twitch says a Closed section exists but its boundary cannot be
        // located, fail closed rather than treating the rest of the page as open.
        const pageText = cleanText(main.innerText || main.textContent || "");
        return !/closed\s+(?:drop|reward)\s+campaigns/i.test(pageText);
      }
      return Boolean(node.compareDocumentPosition(closedMarker) & Node.DOCUMENT_POSITION_FOLLOWING);
    }

    function openCampaignAccordionHeadings(main = campaignsPageMainRoot()) {
      return [...main.querySelectorAll(
        '.accordion-header[role="heading"][aria-level="3"], .accordion-header[role="heading"], [role="heading"][aria-level="3"]',
      )].filter((heading) => {
        if (!main.contains(heading)) return false;
        if (!heading.querySelector("button[aria-expanded]")) return false;
        return nodeIsWithinOpenCampaignSection(heading, main);
      });
    }

    function openCampaignAccordionButtons(main = campaignsPageMainRoot()) {
      return openCampaignAccordionHeadings(main).map((heading) => {
        const button = heading.querySelector(":scope > button[aria-expanded]") || heading.querySelector("button[aria-expanded]");
        return button ? { heading, button } : null;
      }).filter(Boolean);
    }

    function campaignDateLeafNodes(main = campaignsPageMainRoot()) {
      return [...main.querySelectorAll("div, span, p")].filter((node) => {
        if (!node || node.children.length > 0) return false;
        if (!nodeIsWithinOpenCampaignSection(node, main)) return false;
        const text = cleanText(node.textContent);
        return /\w+,\s+\w+\s+\d/.test(text) && /[-–]/.test(text) && /\b(?:AM|PM)\b/i.test(text);
      });
    }

    function parseCampaignDateRange(text) {
      const match = cleanText(text).match(
        /([A-Za-z]{3},\s+[A-Za-z]{3}\s+\d{1,2},?\s+\d{1,2}:\d{2}\s*(?:AM|PM))\s*[-–]\s*([A-Za-z]{3},\s+[A-Za-z]{3}\s+\d{1,2},?\s+\d{1,2}:\d{2}\s*(?:AM|PM))/i,
      );
      if (!match) return { startAt: "", endAt: "" };
      const now = Date.now();
      const year = new Date(now).getFullYear();
      const candidates = [];
      for (const startYear of [year - 1, year, year + 1]) {
        const startMs = Date.parse(`${match[1]} ${startYear}`);
        let endMs = Date.parse(`${match[2]} ${startYear}`);
        if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) continue;
        // Twitch omits the year; ranges that cross New Year need the end bumped forward.
        if (endMs < startMs) endMs = Date.parse(`${match[2]} ${startYear + 1}`);
        if (!Number.isFinite(endMs) || endMs <= startMs) continue;
        candidates.push({ startMs, endMs });
      }
      if (!candidates.length) return { startAt: "", endAt: "" };
      // Prefer the range containing now. Otherwise choose the nearest upcoming
      // range, then the most recently ended range. Section membership remains
      // authoritative; this only resolves Twitch's omitted year safely.
      const containing = candidates
        .filter((item) => item.startMs <= now && item.endMs > now)
        .sort((a, b) => a.endMs - b.endMs)[0];
      const upcoming = candidates
        .filter((item) => item.startMs > now)
        .sort((a, b) => a.startMs - b.startMs)[0];
      const recent = candidates
        .filter((item) => item.endMs <= now)
        .sort((a, b) => b.endMs - a.endMs)[0];
      const selected = containing || upcoming || recent;
      return {
        startAt: selected ? new Date(selected.startMs).toISOString() : "",
        endAt: selected ? new Date(selected.endMs).toISOString() : "",
      };
    }

    function campaignTitleKey(value) {
      return cleanText(value).toLowerCase();
    }

    function detectCampaignsPageDisplay(main = campaignsPageMainRoot()) {
      const pageText = main.innerText || "";
      const hasOpenDropSection = /Open Drop campaigns/i.test(pageText);
      const hasOpenRewardSection = /Open reward campaigns/i.test(pageText);
      const hasClosedSection = /Closed\s+(?:Drop|Reward)\s+Campaigns/i.test(pageText);
      const hasEmptyMessage = /There are no Drops campaigns available currently/i.test(pageText);
      const accordionHeaders = openCampaignAccordionHeadings(main).length;
      const dateLeaves = campaignDateLeafNodes(main).length;
      let mode = CAMPAIGN_PAGE_DISPLAY.UNKNOWN;
      if (accordionHeaders > 0) {
        mode = CAMPAIGN_PAGE_DISPLAY.ACCORDION;
      } else if (dateLeaves > 0 || (hasOpenDropSection && !hasEmptyMessage && /[A-Za-z]{3},\s+[A-Za-z]{3}\s+\d/.test(pageText))) {
        mode = CAMPAIGN_PAGE_DISPLAY.TEXT_BLOCK;
      } else if (hasEmptyMessage && accordionHeaders === 0 && dateLeaves === 0) {
        mode = CAMPAIGN_PAGE_DISPLAY.EMPTY;
      } else if (!hasOpenDropSection && !hasOpenRewardSection && !hasClosedSection && !hasEmptyMessage) {
        mode = CAMPAIGN_PAGE_DISPLAY.LOADING;
      }
      lastCampaignPageDisplay = {
        mode,
        accordionHeaders,
        dateLeaves,
        hasEmptyMessage,
        hasOpenDropSection,
        hasOpenRewardSection,
        hasClosedSection,
        at: Date.now(),
      };
      return lastCampaignPageDisplay;
    }

    return Object.freeze({ rows: scrapeCampaignsFromPage, display: detectCampaignsPageDisplay, open: isCampaigns });
  }

// Pure choice of the next reward and stream: no storage, no network, no page. The controller passes in the
  // campaign list, the open rule (campaigns.state), the ranking inputs and the visible streams. Nothing here
  // marks a campaign complete; the caller remembers campaigns through campaigns.remember.
  const WINNABLE_BUFFER_MS = 3 * 60 * 1000;
  const SHELL_MIN_WINDOW_MS = 15 * 60 * 1000;
  // Opening the channel of a quest that counts on one channel only, and coming back.
  const QUEST_DETOUR_MS = 5 * 60 * 1000;
  const FAR_FUTURE = Number.MAX_SAFE_INTEGER;
  const CAMPAIGN_STRATEGIES = ['priority', 'deadline', 'completion', 'shortest'];
  const CATEGORY_SLUG_ALIASES = Object.freeze({
    'rainbow six siege': 'tom-clancys-rainbow-six-siege',
    'overwatch': 'overwatch-2',
    'the blood of dawnwalker': 'dawnwalker',
    'delta force': 'delta-force-hawk-ops',
  });

  const plannerDrops = campaign => campaign?.timeBasedDrops || campaign?.drops || [];
  const plannerGame = campaign => cleanText(campaign?.game?.displayName || campaign?.game?.name || '');
  const knownNumber = value => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);

  function gameSlug(value) {
    return cleanText(value).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/&/g, 'and').replace(/['’ʼ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }
  // Same game, allowing Twitch's category aliases (Delta Force is "delta-force-hawk-ops").
  function gameNamesMatch(a, b) {
    const left = normalizeGameName(a), right = normalizeGameName(b);
    if (!left || !right) return false;
    if (left === right) return true;
    const leftAlias = CATEGORY_SLUG_ALIASES[left], rightAlias = CATEGORY_SLUG_ALIASES[right];
    return Boolean((leftAlias && gameSlug(leftAlias) === gameSlug(b)) || (rightAlias && gameSlug(rightAlias) === gameSlug(a)));
  }

  function progressPercent(current, required) {
    const now = knownNumber(current), total = Number(required);
    if (now === null || !Number.isFinite(total) || total <= 0) return null;
    return now >= total ? 100 : Math.max(0, Math.min(99, Math.round((now / total) * 100)));
  }
  // Watch time done (a claim is separate). A campaign shell without reward details is never complete.
  function rewardComplete(item) {
    if (!item || item.needsDropDetails) return false;
    if (item.isClaimed) return true;
    const current = Number(item.currentMinutes), required = Number(item.requiredMinutes);
    if (item.currentMinutes != null && Number.isFinite(current) && Number.isFinite(required) && required > 0) return current >= required;
    return Number(item.percent || 0) >= 100;
  }
  // Can the remaining watch time finish before the end, with a 3-minute buffer? Unknown ends fit; a reward with
  // unknown progress needs at least 15 usable minutes.
  function fitsWindow(item, now) {
    if (!item) return false;
    const endMs = Number(item.endMs || parseTime(item.campaignEndAt || item.dropEndAt || item.endAt) || 0);
    if (!Number.isFinite(endMs) || endMs <= 0 || endMs >= FAR_FUTURE / 2) return true;
    const usableMs = endMs - now - WINNABLE_BUFFER_MS;
    if (usableMs <= 0) return false;
    const remaining = knownNumber(item.remainingMinutes);
    if (item.needsDropDetails || remaining === null || remaining >= FAR_FUTURE / 2) return usableMs >= SHELL_MIN_WINDOW_MS;
    return remaining <= 0 || remaining * 60 * 1000 <= usableMs;
  }

  // The reward still finishes once such a quest is done. A row of the menu's list is a whole campaign, with its own time.
  const minutesLeft = item => knownNumber(item?.remainingMinutes ?? item?.sequenceRemainingMinutes);
  const fitsAfter = (item, quest, now) => fitsWindow({ ...item, remainingMinutes: minutesLeft(item) }, now + (minutesLeft(quest) || 0) * 60 * 1000 + QUEST_DETOUR_MS);

  // Twitch names the reward image differently by operation (3.x dropBenefitImage).
  const rewardImageOf = drop => cleanText(drop?.rewardImage || drop?.imageAssetURL || drop?.imageURL || drop?.imageUrl || drop?.benefitEdges?.[0]?.benefit?.imageAssetURL || '');

  // A reward as a routing target. The end is the earlier of the campaign's and the reward's own.
  function rewardTarget(campaign, drop = null) {
    const game = plannerGame(campaign);
    const ends = [parseTime(campaign?.endAt), parseTime(drop?.endAt)].filter(Boolean);
    const target = {
      game, gameSlug: campaign?.game?.slug || '', gameId: campaign?.game?.id || '',
      campaignId: campaign?.id || '', campaignKey: campaignKey(campaign), campaign: cleanText(campaign?.name) || game,
      campaignStartAt: campaign?.startAt || '', campaignEndAt: campaign?.endAt || drop?.endAt || '',
      endMs: ends.length ? Math.min(...ends) : FAR_FUTURE,
      // The one channel this counts on that is live now (drops.js, rewardRows).
      ...(campaign?.onlyOn ? { onlyOn: campaign.onlyOn } : {}),
      // Its minutes come in Twitch's list of reward campaigns, not in the inventory (drops.js, minutesReadAt).
      ...(campaign?.rewardCampaign ? { rewardCampaign: true } : {}),
    };
    if (!drop) return { ...target, id: '', dropInstanceID: '', name: target.campaign || 'Drop', rewardImage: '', dropStartAt: '', dropEndAt: '', percent: null, currentMinutes: null, requiredMinutes: null, remainingMinutes: null, needsDropDetails: true };
    const required = Number(drop.requiredMinutesWatched || 0);
    const current = knownNumber(drop.self?.currentMinutesWatched);
    return {
      ...target, id: drop.id || '', dropInstanceID: drop.self?.dropInstanceID || '', isClaimed: Boolean(drop.self?.isClaimed),
      name: drop.name || drop.benefitEdges?.[0]?.benefit?.name || 'Drop',
      rewardImage: rewardImageOf(drop),
      dropStartAt: drop.startAt || '', dropEndAt: drop.endAt || '',
      percent: progressPercent(current, required), currentMinutes: current, requiredMinutes: required,
      remainingMinutes: current === null ? null : Math.max(0, required - current), needsDropDetails: false,
    };
  }

  // Watch rewards that can be earned now: unclaimed, free, open by the campaign's and their own dates, not done,
  // prerequisites met.
  function earnableRewards(campaign, { state, now }) {
    const drops = plannerDrops(campaign);
    return drops.filter(drop => {
      if (drop?.self?.isClaimed || requiresSubscription(drop)) return false;
      const required = Number(drop?.requiredMinutesWatched || 0);
      const current = knownNumber(drop?.self?.currentMinutesWatched);
      if (required <= 0 || !state(campaign, drop, now).open) return false;
      if (current !== null && current >= required) return false;
      return DropperActiveViewing.planPrerequisites(drop, drops).ready;
    }).map(drop => rewardTarget(campaign, drop));
  }

  function strategyOf(value) {
    const strategy = cleanText(value).toLowerCase();
    return CAMPAIGN_STRATEGIES.includes(strategy) ? strategy : 'priority';
  }
  // Campaign Order: the shared ranking (priority, then the active game, deadline, margin, progress), re-sorted
  // for the other strategies. Rewards that cannot finish always go last. Outside My Priority, a reward that counts on
  // one channel only goes first: it can be earned while that channel is live, the others also later. Only one already
  // begun that would no longer finish afterwards goes before it.
  function rankRewards(candidates, { strategy = 'priority', priorityOf = () => 0, now, activeGame = '' } = {}) {
    const base = DropperActiveViewing.rankCampaignCandidates(candidates, { priorityOf, now, activeGame });
    const chosen = strategyOf(strategy);
    if (chosen === 'priority') return base;
    const original = new Map(base.map((item, index) => [item, index]));
    const remaining = item => { const value = Number(item?.sequenceRemainingMinutes ?? item?.remainingMinutes); return Number.isFinite(value) ? value : FAR_FUTURE; };
    const deadline = item => { const value = Number(item?.endMs); return Number.isFinite(value) ? value : FAR_FUTURE; };
    const completion = item => { const value = Number(item?.percent); return Number.isFinite(value) && item?.percent != null ? Math.max(0, Math.min(100, value)) : item?.sequenceInProgress ? 0.5 : 0; };
    const unfinishable = item => item?.sequenceFinishable === false ? 1 : 0;
    const order = (a, b) => {
      if (chosen === 'deadline') { const delta = deadline(a) - deadline(b); if (delta) return delta; }
      if (chosen === 'completion') { const delta = completion(b) - completion(a) || remaining(a) - remaining(b); if (delta) return delta; }
      if (chosen === 'shortest') { const delta = remaining(a) - remaining(b); if (delta) return delta; }
      if (b.sequencePriority !== a.sequencePriority) return b.sequencePriority - a.sequencePriority;
      return (original.get(a) || 0) - (original.get(b) || 0);
    };
    const quest = base.filter(item => item?.onlyOn && !unfinishable(item)).sort(order)[0];
    const turn = item => !quest ? 0 : item.onlyOn ? 1 : item.sequenceInProgress && !fitsAfter(item, quest, now) ? 0 : 2;
    return [...base].sort((a, b) => unfinishable(a) - unfinishable(b) || turn(a) - turn(b) || order(a, b));
  }

  const sameTarget = (pick, target) => Boolean(pick && target && (
    (cleanText(pick.campaignKey || pick.campaignId) && cleanText(pick.campaignKey || pick.campaignId).toLowerCase() === cleanText(target.campaignKey || target.campaignId).toLowerCase())
    || (pick.id && target.id && String(pick.id) === String(target.id))));

  // Choose a game before consulting stream availability. A failed search only delays that game's next attempt.
  function preferredGameCandidates(items, order, gameOf) {
    if (!order.length || !items.length) return items;
    const available = new Set(items.map(item => normalizeGameName(gameOf(item))));
    const first = order.find(game => available.has(game));
    return first ? items.filter(item => normalizeGameName(gameOf(item)) === first) : items;
  }

  function pickReward(campaigns, { state, now, rank = items => items, current = null, preferCurrent = true, excludedKeys = [], deferredKeys = [], detailsMissed = () => false, order = [] } = {}) {
    const excluded = new Set(excludedKeys.map(key => cleanText(key).toLowerCase()).filter(Boolean));
    const deferred = new Set(deferredKeys.map(key => cleanText(key).toLowerCase()));
    const candidates = [];
    for (const campaign of campaigns || []) {
      const key = campaignKey(campaign);
      if (excluded.has(key) || !plannerGame(campaign) || !state(campaign, null, now).open || watchDropsComplete(campaign)) continue;
      if (campaignIsExcluded(campaign)) { excluded.add(key); continue; }
      let rewards = earnableRewards(campaign, { state, now });
      if (!rewards.length && (!plannerDrops(campaign).length || campaign.nativeRewardsPending)) rewards = [rewardTarget(campaign)];
      const possible = rewards.filter(item => item.needsDropDetails || fitsWindow(item, now));
      if (rewards.length && !possible.length) excluded.add(key);
      candidates.push(...possible);
    }
    const viable = candidates.filter(item => fitsWindow(item, now));
    const group = preferredGameCandidates(viable.length ? viable : candidates, order, item => item.game);
    const ordered = group.length > 0 && order.includes(normalizeGameName(group[0].game));
    const ready = rank(group.filter(item => !deferred.has(item.campaignKey) && !(item.needsDropDetails && detailsMissed(item.campaignKey))));
    const keep = preferCurrent && current && !current.needsDropDetails && !rewardComplete(current) && fitsWindow(current, now);
    const next = (keep && ready.find(item => sameTarget(item, current))) || ready[0] || null;
    return { next, blocked: !next && ordered ? rank(group)[0] : null, excluded: [...excluded] };
  }

  // After a reward reaches full watch time: the next reward in the same campaign, if one can finish. The finished
  // reward counts as watched for prerequisites without being marked claimed.
  function nextInCampaign(campaigns, finished, { state, now }) {
    const wantedGame = cleanText(finished?.game).toLowerCase();
    const wantedKey = cleanText(finished?.campaignKey || finished?.campaignId).toLowerCase();
    if (!wantedGame) return null;
    const options = [];
    for (const campaign of campaigns || []) {
      if ((wantedKey && campaignKey(campaign) !== wantedKey) || plannerGame(campaign).toLowerCase() !== wantedGame) continue;
      if (!state(campaign, null, now).open) continue;
      const drops = plannerDrops(campaign).map(drop => {
        const required = Number(drop?.requiredMinutesWatched) || 0, current = Number(drop?.self?.currentMinutesWatched) || 0;
        const justFinished = finished.id ? drop?.id === finished.id : cleanText(drop?.name).toLowerCase() === cleanText(finished.name).toLowerCase() && current >= required;
        return justFinished ? { ...drop, self: { ...(drop.self || {}), isClaimed: Boolean(drop.self?.isClaimed), currentMinutesWatched: Math.max(current, required) } } : drop;
      });
      options.push(...earnableRewards({ ...campaign, timeBasedDrops: drops }, { state, now }));
    }
    const earning = options.filter(item => !rewardComplete(item));
    const winnable = earning.filter(item => fitsWindow(item, now));
    const pool = winnable.length ? winnable : earning;
    const left = item => Number.isFinite(item.remainingMinutes) ? item.remainingMinutes : Infinity;
    pool.sort((a, b) => (b.currentMinutes > 0) - (a.currentMinutes > 0) || (left(a) === left(b) ? 0 : left(a) - left(b)));
    const next = pool[0] || null;
    return next && fitsWindow(next, now) ? next : null;
  }

  // The selected reward as it is now in the campaign list (fresh progress), or null when it is gone.
  function findReward(campaigns, target) {
    const key = cleanText(target?.campaignKey || target?.campaignId).toLowerCase();
    if (!key) return null;
    for (const campaign of campaigns || []) {
      if (campaignKey(campaign) !== key && cleanText(campaign?.id).toLowerCase() !== key) continue;
      if (!target.id) return { ...rewardTarget(campaign), campaignObject: campaign };
      const drop = plannerDrops(campaign).find(item => String(item?.id || '') === String(target.id));
      return drop ? { ...rewardTarget(campaign, drop), campaignObject: campaign, drop } : null;
    }
    // The same campaign under another key shape (a row first seen without its id): the selected reward in a
    // campaign of the same game keeps the lock (3.x preserveLockedCampaignIdentity).
    if (target.id && target.game) {
      for (const campaign of campaigns || []) {
        if (!gameNamesMatch(plannerGame(campaign), target.game)) continue;
        const drop = plannerDrops(campaign).find(item => String(item?.id || '') === String(target.id));
        if (drop) return { ...rewardTarget(campaign, drop), campaignObject: campaign, drop };
      }
    }
    return null;
  }

  // The open campaigns in Campaign Order, one entry per campaign (the menu's queue). Page rows without an end
  // date are left out: they would never expire.
  function campaignQueue(campaigns, { state, now, rank = items => items }) {
    const byKey = new Map();
    for (const campaign of campaigns || []) {
      const key = campaignKey(campaign), game = plannerGame(campaign);
      if (!key || !game || !state(campaign, null, now).open || watchDropsComplete(campaign)) continue;
      const endMs = parseTime(campaign?.endAt);
      if (/^page:/i.test(key) && !endMs) continue;
      const prior = byKey.get(key);
      if (prior && prior.endMs <= (endMs || FAR_FUTURE)) continue;
      const sequence = DropperActiveViewing.campaignSequence(campaign, now);
      byKey.set(key, {
        key, id: campaign?.id || '', name: cleanText(campaign?.name) || game, game, startAt: campaign?.startAt || '', endAt: campaign?.endAt || '',
        endMs: endMs || FAR_FUTURE, campaign, sequenceRemainingMinutes: sequence.remainingMinutes, sequenceFinishable: sequence.finishable,
        sequenceMarginMinutes: sequence.marginMinutes, sequenceInProgress: sequence.inProgress, pendingClaims: sequence.pendingClaims, watchRewards: sequence.watchRewards,
        ...(campaign.onlyOn ? { onlyOn: campaign.onlyOn } : {}),
      });
    }
    return rank([...byKey.values()]);
  }

  // The channels a campaign is limited to (empty when it is not limited).
  function allowedChannels(campaign) {
    const allow = campaign?.allow;
    if (!allow || allow.isEnabled === false || !Array.isArray(allow.channels)) return [];
    const seen = new Set();
    return allow.channels.map(channel => ({ id: cleanText(channel?.id), login: cleanText(channel?.login || channel?.name).toLowerCase(), displayName: cleanText(channel?.displayName || channel?.name || channel?.login) }))
      .filter(channel => channel.login && !seen.has(channel.login) && seen.add(channel.login));
  }

  // How strong a stream candidate's evidence is (0 best): live and allowed by the campaign, live and Drops-tagged,
  // live in the game, then campaign hints and fresh cache.
  function streamEvidence(candidate) {
    const live = candidate?.availability === 'live' || candidate?.visibleInCategory === true;
    const hint = candidate?.availability === 'campaign-hint' || candidate?.source === 'campaign-hint';
    const freshCached = candidate?.freshCached === true;
    const acl = candidate?.allowListMatch === true || candidate?.aclMatched === true || candidate?.campaignAclMatched === true;
    const drops = candidate?.dropsTagged === true;
    const [rank, label] = live && acl ? [0, 'live-campaign-allowed'] : live && drops ? [1, 'live-drops-tagged'] : live ? [2, 'live-same-game']
      : hint && acl ? [3, 'campaign-hint-allowed'] : hint && drops ? [4, 'campaign-hint'] : freshCached && acl ? [5, 'fresh-cache-allowed']
        : freshCached && drops ? [6, 'fresh-cache-drops'] : [7, 'stale-cache'];
    return { rank, label, live, acl, drops, hint, freshCached };
  }

  function shuffled(items, random) {
    const list = [...items];
    for (let index = list.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(random() * (index + 1));
      [list[index], list[swap]] = [list[swap], list[index]];
    }
    return list;
  }

  // Orders the streams visible in the game's category. Excluded channels are dropped. Drops-tagged streams come
  // first, each group shuffled (3.x's default "Any Eligible"), then a stable sort by evidence. When the campaign is
  // limited to channels, only those are routable; temporarily skipped (failed) channels are not routable.
  function classifyStreams(streams, { excluded = [], skipped = [], allowed = [], now, random = Math.random } = {}) {
    const excludedSet = new Set(excluded.map(login => cleanText(login).toLowerCase()));
    const skippedSet = new Set(skipped.map(login => cleanText(login).toLowerCase()).filter(Boolean));
    const allowedSet = new Set(allowed.map(channel => cleanText(channel?.login ?? channel).toLowerCase()).filter(Boolean));
    const limited = allowedSet.size > 0;
    const usable = (streams || []).filter(item => !excludedSet.has(cleanText(item?.login || item?.broadcasterLogin).toLowerCase()));
    const ordered = [...shuffled(usable.filter(item => item.dropsTagged), random), ...shuffled(usable.filter(item => !item.dropsTagged), random)];
    const visible = ordered.map(item => {
      const login = cleanText(item.login).toLowerCase();
      const allowListMatch = Boolean(login && allowedSet.has(login));
      const temporarilySkipped = Boolean(login && skippedSet.has(login));
      const campaignCompatible = !limited || allowListMatch;
      const reason = temporarilySkipped ? 'temporary-skip' : allowListMatch ? 'campaign-allow-list-match' : limited ? 'campaign-allow-list-mismatch' : item.dropsTagged === true ? 'drops-tagged' : 'same-game-probationary';
      return { ...item, login, seenAt: Number(item.seenAt || now), visibleInCategory: true, allowListMatch, dropsTagged: item.dropsTagged === true, temporarilySkipped, campaignCompatible, routable: !temporarilySkipped && campaignCompatible, reason };
    }).map((item, index) => ({ item, index, evidence: streamEvidence(item) }))
      .sort((a, b) => a.evidence.rank - b.evidence.rank || a.index - b.index)
      .map(({ item, evidence }) => ({ ...item, evidenceRank: evidence.rank, evidenceLabel: evidence.label }));
    return { limited, visible, compatible: visible.filter(item => item.campaignCompatible), routable: visible.filter(item => item.routable) };
  }

// The only state machine: idle → select → find-stream → open-stream → verify → earning, plus waiting and paused.
  // It alone navigates, through its own guard. Claims run beside it and never block it (3.x's claim state had done
  // nothing since 3.1.11). Inputs are injected: the campaign list, the page reader, the clock and navigation.
  // The built-in rule replaces 3.x's six backup-stream settings: when the stream stops earning (offline, another
  // category, credit stalled) Dropper moves on.
  const CONTROLLER_VERSION = 1;
  const CONTROLLER_STATES = Object.freeze({ IDLE: 'idle', SELECT: 'select', FIND: 'find-stream', OPEN: 'open-stream', VERIFY: 'verify', EARNING: 'earning', WAITING: 'waiting', PAUSED: 'paused' });
  const CONTROLLER_TIMING = Object.freeze({
    navigation: 30 * 1000, verify: 90 * 1000, firstCredit: 6 * 60 * 1000, waitRetry: 30 * 1000, noCampaignRetry: 60 * 1000,
    offlineGrace: 60 * 1000, categoryGrace: 15 * 1000, settle: 15 * 1000, finalPoll: 15 * 1000, stallRecheck: 30 * 1000,
    healthyDelayed: 5 * 60 * 1000, healthyStalled: 6 * 60 * 1000, unhealthyDelayed: 90 * 1000, unhealthyStalled: 2 * 60 * 1000, uncounted: 10 * 60 * 1000, asleep: 3 * 60 * 1000, unread: 5 * 60 * 1000,
    firstWatchGrace: 90 * 1000, sessionFresh: 90 * 1000, staleSession: 6 * 60 * 60 * 1000,
    creditAttemptTtl: 30 * 60 * 1000, creditDefer: 15 * 60 * 1000, discoveryDefer: 5 * 60 * 1000, discoveryLimit: 2 * 60 * 1000,
    inFlight: 20 * 1000, guardWindow: 60 * 1000, guardLimit: 6, guardCooldown: 90 * 1000, recoveryWindow: 5 * 60 * 1000,
    unanswered: 45 * 1000, unansweredAgain: 2 * 60 * 1000, round: 30 * 60 * 1000,
  });
  const HOLD_TEXT = Object.freeze({
    'site-paused': 'Paused on this site', 'protected-channel': 'Protected channel', 'stream-locked': 'Staying on this stream',
    'viewer-paused': 'Playback paused', 'manual-stream': 'Your stream is selected', 'switching-off': 'Automatic stream switching is off',
    'recovery-paused': 'Recovery paused · Resume from System', 'browsing-tab': 'Automatic switching is off in this tab', 'earning-now': 'Current stream is earning',
    'inventory-page': 'Inventory open · Earning resumes in a minute',
  });
  const TRUSTED_TWITCH = /^https:\/\/(?:www\.)?twitch\.tv\//i;

  function controllerDefaults(state = CONTROLLER_STATES.IDLE, at = 0) {
    return {
      version: CONTROLLER_VERSION, state, enteredAt: at, updatedAt: at, deadlineAt: 0, target: null, stream: '', slug: '',
      failed: [], excluded: [], deferred: {}, creditAttempts: {}, discoveryStartedAt: 0, evidence: null,
      baseline: { minutes: null, percent: null }, firstCreditWindow: false, earningStartedAt: 0, verification: null,
      mismatchSince: 0, offlineSince: 0, waitReason: '', waitingFor: '', reason: '', recovery: { stage: 0, startedAt: 0, lastCheckAt: 0 },
      flight: null, guard: { events: [], blockedUntil: 0 }, finalPollFor: '', reloadedAt: 0, putOffAt: 0, failedBefore: 0, freshPage: false,
    };
  }

  function createController({
    store, campaigns, data, page, intent, settings = () => store.settings(), navigate, requestPoll = () => {}, inCharge = () => true,
    sitePaused = () => false, switchingTab = () => true, manualLock = () => null, held = () => false, pageHold = () => '', slugFor = target => target?.gameSlug || '', now = Date.now, random = Math.random, log = () => {},
  } = {}) {
    let status = '';
    // The last earning-health diagnosis, for the card label (not saved).
    let diagnosis = '';
    // tick() calls so far, and the one that last read a player with `unstarted` rechecks as unloaded (not saved).
    let ticks = 0, unstartedSeen = -1;
    // The time of the last one, when the earning reward's minutes were last read, and when either came again after the
    // computer or the page had slept or the connection was lost (not saved).
    let tickedAt = 0, minutesAt = 0, backSince = 0;
    // When a player that was not loaded at the first look of this earning did load: 0 if it was, null until it does (not saved).
    let loadedAt = 0, loadedFor = 0;
    const lower = value => cleanText(value).toLowerCase();
    const setStatus = text => { status = cleanText(text); };
    const login = () => lower(page.login());
    const stateOf = (campaign, reward, at) => campaigns.state(campaign, reward, at);
    const pool = () => data.campaigns() || [];
    const rank = at => items => rankRewards(items, { strategy: settings().campaignStrategy, priorityOf: campaigns.priorityScorer(), now: at, activeGame: read().target?.game || '' });
    const keyOf = target => lower(target?.campaignKey || target?.campaignId);
    const active = (map, at) => Object.fromEntries(Object.entries(map || {}).filter(([, until]) => Number(until) > at));

    // State lives in this tab's session storage, like 3.x's routing session (a new key; 3.x's is left alone).
    function read() {
      const raw = store.session.get('controller', null);
      if (!raw || raw.version !== CONTROLLER_VERSION || !Object.values(CONTROLLER_STATES).includes(raw.state)) return controllerDefaults(CONTROLLER_STATES.IDLE, now());
      if (raw.updatedAt && now() - Number(raw.updatedAt) > CONTROLLER_TIMING.staleSession) { store.session.remove('controller'); return controllerDefaults(CONTROLLER_STATES.IDLE, now()); }
      return { ...controllerDefaults(raw.state, now()), ...raw };
    }
    function write(next) {
      const value = { ...next, version: CONTROLLER_VERSION, updatedAt: now() };
      store.session.set('controller', value);
      return value;
    }
    // Five minutes of earning end a round of the search (putOff): whoever's time is up may come back.
    const roundOver = (session, at) => session.state === CONTROLLER_STATES.EARNING && at - Number(session.earningStartedAt || at) >= CONTROLLER_TIMING.discoveryDefer;
    function go(state, patch = {}, reason = '') {
      const previous = read(), at = now(), changed = previous.state !== state;
      const holdsWait = state === CONTROLLER_STATES.WAITING || state === CONTROLLER_STATES.PAUSED;
      const next = write({
        ...previous, ...patch, state,
        enteredAt: changed ? at : previous.enteredAt || at,
        deadlineAt: 'deadlineAt' in patch ? Number(patch.deadlineAt || 0) : changed ? 0 : previous.deadlineAt,
        // The search for another stream starts when the one being earned on is left, not when the campaign was chosen.
        discoveryStartedAt: 'discoveryStartedAt' in patch ? patch.discoveryStartedAt : changed && previous.state === CONTROLLER_STATES.EARNING ? 0 : previous.discoveryStartedAt,
        // Streams set aside before this search: the one it was earned on, and any that failed before that one.
        failedBefore: 'discoveryStartedAt' in patch ? (patch.failed || previous.failed).length : previous.failedBefore,
        putOffAt: 'putOffAt' in patch ? patch.putOffAt : changed && roundOver(previous, at) ? 0 : previous.putOffAt,
        // The first-credit extension belongs to one verification of one stream.
        firstCreditWindow: 'firstCreditWindow' in patch ? Boolean(patch.firstCreditWindow) : Boolean(!changed && previous.firstCreditWindow && lower(previous.stream) === lower(patch.stream ?? previous.stream)),
        waitReason: 'waitReason' in patch ? cleanText(patch.waitReason) : holdsWait ? previous.waitReason : '',
        reason: reason || previous.reason,
      });
      if (changed || reason) log('routing-controller', reason || `${previous.state} → ${state}`, { from: previous.state, to: state, game: next.target?.game || null, stream: next.stream || null });
      return next;
    }
    const failedWith = (session, channel) => [...new Set([...(session.failed || []), lower(channel)].filter(Boolean))];
    const baselineOf = target => ({ minutes: target?.currentMinutes ?? null, percent: target?.percent ?? null });
    function adopt(target) {
      store.session.remove('creditedProgressAt');
      const { campaignObject, drop, ...plain } = target || {};
      return plain;
    }

    // The selected reward with fresh progress. A later actual minute (not a first observation) stamps credit.
    function refreshTarget(session) {
      if (!session.target) return session;
      let fresh = findReward(pool(), session.target);
      if (session.target.needsDropDetails && fresh?.campaignObject) {
        fresh = earnableRewards(fresh.campaignObject, { state: stateOf, now: now() })[0] || fresh;
      }
      if (!fresh) return session;
      const { campaignObject, drop, ...plain } = fresh;
      // A poll that omits the artwork does not erase the known image of the same reward.
      if (session.target.id === plain.id && !plain.rewardImage && session.target.rewardImage) plain.rewardImage = session.target.rewardImage;
      // A lower reading for the same reward (session 21, then inventory 20) keeps the higher credit (3.x applyDrop).
      if (session.target.id === plain.id && Number(session.target.currentMinutes) > Number(plain.currentMinutes)) plain.currentMinutes = session.target.currentMinutes;
      const before = Number(session.target.currentMinutes), after = Number(plain.currentMinutes);
      const credited = session.target.id === plain.id && session.target.currentMinutes != null && plain.currentMinutes != null && after > before;
      if (credited) store.session.set('creditedProgressAt', now());
      // New credit for the earning reward confirms the stream again; the original verification time stays (3.x).
      const proof = session.verification;
      const verification = credited && session.state === CONTROLLER_STATES.EARNING && proof && proof.dropId === plain.id ? { ...proof, progressConfirmed: true, progressConfirmedAt: now() } : proof;
      const changed = verification !== proof || JSON.stringify({ ...session.target, ...plain }) !== JSON.stringify(session.target);
      return changed ? write({ ...session, verification, target: { ...session.target, ...plain } }) : session;
    }
    const targetCampaign = target => findReward(pool(), { campaignKey: target?.campaignKey || target?.campaignId })?.campaignObject || null;
    // The target's campaign as the open rule sees it: the listed campaign, or one rebuilt from the stored target.
    const campaignFor = target => targetCampaign(target) || { id: target?.campaignId || target?.campaignKey || '', name: target?.campaign || '', game: { displayName: target?.game || '', slug: target?.gameSlug || '' }, startAt: target?.campaignStartAt || '', endAt: target?.campaignEndAt || '' };

    // Channels the target campaign is limited to. A new page can list a campaign before its details arrive, so
    // the last known list for this campaign (and only this campaign) is kept.
    function targetAllowList(target) {
      const key = keyOf(target);
      if (!key) return [];
      const campaign = targetCampaign(target);
      if (campaign && campaign.allow && Array.isArray(campaign.allow.channels) && (campaign.allow.channels.length || campaign.allow.isEnabled === false)) {
        const channels = allowedChannels(campaign);
        store.session.set('campaignRestrictions', { campaignKey: key, channels });
        return channels;
      }
      const known = store.session.get('campaignRestrictions', null);
      return lower(known?.campaignKey) === key && Array.isArray(known.channels) ? known.channels : [];
    }

    // What holds automatic switching, in 3.x's order. A stream-order change also respects "switch only when not
    // earning". Returns '' when switching may go ahead.
    function holdReason(reason = '') {
      if (sitePaused()) return 'site-paused';
      if (!switchingTab()) return 'browsing-tab';
      // The viewer's own look at Twitch's inventory page, for a minute; the inventory visit's own way back is not held.
      if (!/^claim-detour/.test(reason)) { const page = pageHold(); if (page) return page; }
      const channel = login();
      if (channel && (settings().protectedChannels || []).map(lower).includes(channel)) return 'protected-channel';
      if (reason === 'campaign-order-changed' && settings().switchPolicy === 'stopped-earning' && earningConfirmed()) return 'earning-now';
      if (manualLock()) return 'stream-locked';
      if (intent && !intent.navigationAllowed(false)) {
        const viewing = intent.snapshot();
        // Only the viewer's own pause holds routing; a paused reading nobody asked for does not.
        if (viewing.paused && viewing.pauseReason === 'viewer') return 'viewer-paused';
        if (!viewing.paused || viewing.manualStream !== false) return 'manual-stream';
      }
      return '';
    }
    function earningConfirmed(at = now()) {
      const session = read(), proof = session.verification;
      return Boolean(session.target?.id && proof?.progressConfirmed && proof.dropId === session.target.id && lower(proof.channel) === login()
        && lower(proof.campaignKey) === keyOf(session.target) && at >= proof.at && at - Math.max(proof.at, Number(proof.progressConfirmedAt) || 0) < CONTROLLER_TIMING.healthyDelayed);
    }

    // Recovery pause (kept key, so System's Resume carries over): three recovery moves in five minutes, the
    // fourth suspends. A move counts as recovery when its reason says so or a stream has already failed; the category page
    // on the way to the next stream does not.
    function recoveryState(at = now()) {
      const value = store.session.get('recoveryLoop', { events: [], suspended: false });
      const all = (Array.isArray(value?.events) ? value.events : []).filter(time => Number.isFinite(time));
      // The stop is a five-minute wait, not a dead end: it lifts by itself. A record from before 4.1.14 has no stop
      // time, so its last move stands in.
      const stopped = Boolean(value?.suspended), stoppedAt = Number(value?.suspendedAt) || Math.max(0, ...all);
      const recent = time => time > at - CONTROLLER_TIMING.recoveryWindow && !isAhead(time, at);
      const suspended = stopped && recent(stoppedAt);
      return { events: all.filter(recent).slice(-3), suspended, lifted: stopped && !suspended };
    }
    function recoveryAllows(reason, session, at) {
      if (/manual|update-install|claim-detour|page-without-data/i.test(reason)) return true;
      const loop = recoveryState(at);
      if (loop.suspended) return false;
      if (!/recover|retry|fallback|restart|stall/i.test(reason) && (reason === 'routing-find-category' || !(session.failed || []).length)) return true;
      if (loop.events.length >= 3) {
        store.session.set('recoveryLoop', { events: loop.events, suspended: true, suspendedAt: at });
        log('recovery-paused', 'Recovery paused after three navigations within five minutes');
        return false;
      }
      store.session.set('recoveryLoop', { events: [...loop.events, at], suspended: false });
      return true;
    }
    function resumeRecovery() {
      if (sitePaused() || intent?.snapshot().paused) return false;
      store.session.set('recoveryLoop', { events: [], suspended: false });
      log('recovery-resumed', 'Recovery resumed from System');
      return true;
    }

    // The navigation guard: one move in flight at a time (20 s), at most six moves a minute (then 90 s off), and a
    // fresh stream page settles for 15 s first.
    function inFlight(session, at) {
      const flight = session.flight;
      if (!flight?.target) return false;
      if (page.locationKey() === flight.target || Number(flight.expiresAt) <= at) { write({ ...session, flight: null }); return false; }
      return true;
    }
    function move(url, reason, { manual = false, reload = false } = {}) {
      let session = read();
      const at = now();
      if (!url || !TRUSTED_TWITCH.test(url) || (!reload && !session.freshPage && page.locationKey() === locationKeyOf(url))) return false;
      // A paused site (Enable Dropper off, or the suite's site pause) holds manual moves too.
      if (sitePaused()) return false;
      if (!manual && (!inCharge() || holdReason(reason))) return false;
      if (inFlight(session, at)) return false;
      const events = (session.guard?.events || []).filter(time => time > at - CONTROLLER_TIMING.guardWindow);
      if (Number(session.guard?.blockedUntil || 0) > at) { setStatus(`Auto-switch paused · Reload loop protection ${Math.ceil((session.guard.blockedUntil - at) / 1000)}s`); return false; }
      if (!manual && page.login() && at - page.startedAt < CONTROLLER_TIMING.settle) return false;
      if (events.length + 1 > CONTROLLER_TIMING.guardLimit) {
        write({ ...session, guard: { events: [...events, at], blockedUntil: at + CONTROLLER_TIMING.guardCooldown } });
        log('navigation-guard', 'Automatic routing paused to stop a reload loop', { reason });
        setStatus('Auto-switch paused · Reload loop protection');
        return false;
      }
      if (!recoveryAllows(reason, session, at)) {
        go(CONTROLLER_STATES.PAUSED, { stream: '', waitReason: 'recovery-paused', deadlineAt: 0 }, 'Recovery paused after repeated stream changes');
        setStatus(HOLD_TEXT['recovery-paused']);
        return false;
      }
      session = read();
      write({ ...session, freshPage: false, guard: { events: [...events, at], blockedUntil: 0 }, flight: { target: locationKeyOf(url), reason, expiresAt: at + CONTROLLER_TIMING.inFlight } });
      log('navigation', 'Automatic Twitch navigation', { reason, to: url });
      navigate(url, reason, session.freshPage === true);
      return true;
    }

    // Twitch answered nothing its page asked for: the page stays gray and never asks again (live, 2026-12-25: nine minutes,
    // every load). It says nothing about the category or the stream, so it is loaded again and the search starts over.
    function loadUnansweredAgain(at) {
      const session = read(), stream = lower(session.stream);
      if (!session.target || !page.unanswered?.()) return false;
      if (stream ? stream !== login() || page.health?.()?.playing : !page.category() || page.category() !== slugFor(session.target) || page.streams().length) return false;
      if (Math.abs(at - page.startedAt) < CONTROLLER_TIMING.unanswered || Math.abs(at - Number(session.reloadedAt || 0)) < CONTROLLER_TIMING.unansweredAgain) return false;
      if (!move(page.locationKey(), 'page-without-data', { reload: true })) return false;
      write({ ...read(), reloadedAt: at, ...(stream ? {} : { discoveryStartedAt: at }) });
      return true;
    }

    // A visit to Twitch's inventory for its Claim button (claims.inventoryDetour): only from a stream this tab is
    // earning on, and through move(), so the viewer's holds, the stream lock, protected channels and the reload guard
    // all apply. On the way back the stream is verified again, with the timers it had before the visit cleared.
    function visit(url, reason = 'claim-detour') {
      const session = read();
      if (!settings().findNextStream || session.state !== CONTROLLER_STATES.EARNING || !session.stream || lower(session.stream) !== login()) return false;
      return move(url, reason);
    }
    // The way back from the inventory page: through move() as well, so turning switching off, the viewer's hold, or
    // Dropper S standing down for another device (a pause) keeps the tab where it is.
    function returnFromVisit(url) {
      if (!settings().findNextStream) return false;
      return move(url, 'claim-detour-return');
    }
    const onItsStream = session => [CONTROLLER_STATES.EARNING, CONTROLLER_STATES.VERIFY].includes(session.state) && Boolean(session.stream) && lower(session.stream) === login();
    // Verifies the open stream again, for the same reward or for another one of its campaign. The proof so far does not carry
    // over: Twitch's session match and credit are taken afresh.
    function verifyAgain(session, target, at, reason) {
      const evidence = { ...(session.evidence || {}), gqlSessionDropMatched: false, gqlSessionCampaignMatched: false, gqlSessionMatched: false, gqlSessionIdentityLevel: '',
        campaignVerified: false, creditedProgressVerified: false, verifiedAt: 0 };
      go(CONTROLLER_STATES.VERIFY, {
        target, baseline: baselineOf(target), deadlineAt: at + CONTROLLER_TIMING.verify, verification: null, flight: null, evidence, finalPollFor: '',
        offlineSince: 0, mismatchSince: 0, recovery: { stage: 0, startedAt: 0, lastCheckAt: 0 },
      }, reason);
      return true;
    }
    function afterVisit() {
      const session = read();
      return onItsStream(session) && verifyAgain(session, session.target, now(), "Back from Twitch's inventory · rechecking the stream");
    }

    function bootstrap(reason) {
      const session = read(), target = session.target, at = now();
      if (!settings().findNextStream) return go(CONTROLLER_STATES.PAUSED, { waitReason: 'switching-off' }, 'Automatic stream routing disabled');
      if (!target || target.isClaimed || !stateOf(campaignFor(target), null, at).open) return go(CONTROLLER_STATES.SELECT, {}, reason);
      if (rewardComplete(target)) return advance(target, reason);
      if (Number(session.deferred?.[keyOf(target)]) > at) return select(at);
      return verifyCurrentChannel(target, at, reason) || go(CONTROLLER_STATES.FIND, { stream: '', failed: [], evidence: null, discoveryStartedAt: at }, reason);
    }
    // The channels a search would open for a reward: not excluded by the viewer, the quest's own, on the campaign's channel list.
    function admits(target, channel) {
      if ((settings().excludedChannels || []).map(lower).includes(channel) || (target.onlyOn && lower(target.onlyOn) !== channel)) return false;
      const allowed = targetAllowList(target);
      return !allowed.length || allowed.some(item => lower(item?.login ?? item) === channel);
    }
    // On start, a live channel already showing the saved target's game is verified where it is, unless the viewer
    // excluded it or the campaign is limited to other channels (the filters category discovery applies). Twitch names no
    // reward campaigns for a channel, so one of those waits for the first credit as it does on a stream Dropper opened.
    function verifyCurrentChannel(target, at, reason, proof = {}) {
      const channel = login(), info = channel ? page.stream() : null;
      if (!channel || !info?.live || !info.game || !gameNamesMatch(target.game, info.game) || !admits(target, channel)) return null;
      return go(CONTROLLER_STATES.VERIFY, {
        stream: channel, evidence: { source: 'current-channel', gqlCampaignSupported: Boolean(target.onlyOn || campaignFor(target).rewardCampaign), dropsTagged: Boolean(info.dropsEnabled), game: info.game, seenAt: at, ...proof },
        baseline: baselineOf(target), deadlineAt: at + CONTROLLER_TIMING.verify, mismatchSince: 0, offlineSince: 0,
      }, `${reason} · verifying current same-game channel`);
    }
    // The next reward of a campaign: verified on the stream this tab is on when a search could pick that one too, and a stream is
    // searched otherwise. Searching after every reward lost twenty minutes when Twitch's pages did not load just then (live,
    // 2026-12-28). A stream Twitch calls offline, or whose player never loaded or has stopped, earns nothing and is not kept.
    function onward(next, at, reason) {
      const session = read(), health = page.health?.() || {};
      const staying = onItsStream(session) && !(session.evidence?.gqlOfflineCount > 0) && health.loaded !== false && !['error', 'ended'].includes(health.playback);
      const { target } = go(CONTROLLER_STATES.FIND, { target: adopt(next), stream: '', failed: [], evidence: null, waitReason: '', deadlineAt: 0, discoveryStartedAt: at, finalPollFor: '' }, reason);
      const listed = targetAllowList(target).length > 0;
      if (!staying || !verifyCurrentChannel(target, at, reason, { source: 'kept-stream', campaignAclMatched: listed, campaignAllowListPresent: listed, campaignAllowListMatch: listed })) return false;
      // As on a page just loaded: what Twitch said about the channel before proves nothing for this reward, and it is asked at once.
      data.forgetChannel();
      requestPoll('routing-stream-arrival', true);
      return true;
    }

    // A reward whose stream is open is left only when it cannot finish at a minute a minute from Twitch's last count (three
    // minutes back at most). What fitsWindow keeps back is for opening a stream and for that count, which runs a minute or two
    // behind; asked for a second time here, it ended every reward chosen with less than about five minutes to spare.
    function stillInTime(session, target, at) {
      if (!onItsStream(session)) return false;
      const endMs = Number(target.endMs), remaining = target.remainingMinutes;
      if (!(endMs > 0) || !Number.isFinite(remaining)) return false;
      const counted = Math.max(Number(store.session.get('creditedProgressAt', 0)) || 0, Number(session.earningStartedAt || session.enteredAt) || 0, at - WINNABLE_BUFFER_MS);
      return Math.min(counted, at) + remaining * 60 * 1000 <= endMs;
    }

    // A campaign can hold a shorter reward that still finishes, and what has been watched counts for that one as well. It takes the
    // place of the one that cannot; the campaign is left only when nothing in it can finish.
    function takeShorter(session, target, at) {
      const next = pickReward(pool().filter(item => campaignKey(item) === keyOf(target)), { state: stateOf, now: at, rank: rank(at), preferCurrent: false }).next;
      if (!next || next.needsDropDetails || !fitsWindow(next, at)) return false;
      const reason = `${target.name} can no longer finish · earning ${next.name} in the same campaign`;
      if (onItsStream(session)) return verifyAgain(session, adopt(next), at, reason);
      go(session.state, { target: adopt(next), baseline: baselineOf(next) }, reason);
      return true;
    }

    // The selected reward is evicted when it is claimed, closed, completed, excluded or can no longer finish
    // while another reward can. A deferred target goes back to selection.
    function reconcile(at) {
      let session = read();
      const target = session.target;
      if (!target) return false;
      if (target.isClaimed) {
        const next = onItsStream(session) && nextInCampaign(pool(), target, { state: stateOf, now: at });
        if (next && onward(next, at, 'Twitch confirms the selected reward was already claimed')) return true;
        go(CONTROLLER_STATES.SELECT, { target: null, stream: '', evidence: null, waitReason: '' }, 'Twitch confirms the selected reward was already claimed · selecting next reward');
        return true;
      }
      if (rewardComplete(target)) return false;
      const key = keyOf(target);
      const fresh = findReward(pool(), target);
      // The campaign is still listed with its rewards but the selected one is gone (a repeatable reward first seen
      // before its progress loaded, now listed per repeat): choose again instead of watching a reward that no longer exists.
      const listed = !fresh && target.id ? targetCampaign(target) : null;
      if ((listed?.timeBasedDrops || listed?.drops || []).length) {
        log('routing-target-replaced', 'The selected reward is no longer listed in its campaign', { campaignKey: key, dropId: target.id });
        go(CONTROLLER_STATES.SELECT, { target: null, stream: '', evidence: null, waitReason: '', flight: null }, `Twitch progress changed ${target.campaign || target.game} · selecting next reward`);
        return true;
      }
      const current = stateOf(fresh?.campaignObject || campaignFor(target), fresh?.drop || null, at);
      let reason = '';
      if (!current.open) reason = `Campaign ${target.campaign || target.game} is not routable · ${current.reason}`;
      else if (campaignIsExcluded(target)) reason = `Campaign ${target.campaign || target.game} is excluded`;
      else if (!fitsWindow(target, at) && !stillInTime(session, target, at)) {
        if (takeShorter(session, target, at)) return true;
        const replacement = pickReward(pool(), { state: stateOf, now: at, rank: rank(at), excludedKeys: [key], preferCurrent: false }).next;
        if (replacement && fitsWindow(replacement, at)) reason = `Campaign ${target.campaign || target.game} can no longer finish before its deadline`;
      }
      if (!reason && settings().campaignStrategy === 'priority' && !(settings().switchPolicy === 'stopped-earning' && earningConfirmed()) && store.priorityOrder().length) {
        const order = store.priorityOrder(), currentRank = order.indexOf(normalizeGameName(target.game));
        if (currentRank !== 0) {
          const decision = pickNext(session, at, false), preferred = decision.next || decision.blocked;
          const preferredRank = preferred ? order.indexOf(normalizeGameName(preferred.game)) : -1;
          if (preferredRank >= 0 && (currentRank < 0 || preferredRank < currentRank)) {
            go(CONTROLLER_STATES.SELECT, { target: null, stream: '', failed: [], evidence: null, verification: null, waitReason: '', flight: null },
              `Campaign order selects ${preferred.game} ahead of ${target.game}`);
            select(at);
            return true;
          }
        }
      }
      // A reward that counts on one channel only can be earned only while that channel is live, so it goes ahead of one that
      // still finishes afterwards, also with Keep an Earning Stream: nothing being earned is lost by it (user, 2026-12-26).
      // My Priority goes by its own order, above.
      if (!reason && settings().campaignStrategy !== 'priority' && !target.onlyOn && pool().some(item => item.onlyOn)) {
        // Picked as select() below will pick, or the two would send each other back and forth.
        const first = pickNext(session, at, false, roundOver(session, at) ? active(session.deferred, at) : round(session, at)).next;
        if (first?.onlyOn && fitsAfter(target, first, at)) {
          go(CONTROLLER_STATES.SELECT, { target: null, stream: '', failed: [], evidence: null, verification: null, waitReason: '', flight: null }, `${first.campaign} counts only on ${first.onlyOn}, live now · ${target.campaign || target.game} can wait`);
          select(at);
          return true;
        }
      }
      if (!reason) {
        if (Number(session.deferred?.[key]) > at && !(session.state === CONTROLLER_STATES.WAITING && ['reward-credit-unconfirmed', 'priority-unavailable'].includes(session.waitReason))) { select(at); return true; }
        return false;
      }
      log('routing-target-evicted', reason, { campaignKey: key, state: session.state });
      go(CONTROLLER_STATES.SELECT, { target: null, slug: '', stream: '', failed: [], excluded: [...new Set([...(session.excluded || []), key])], evidence: null, waitReason: '', flight: null }, reason);
      setStatus('Previous campaign ended · Selecting next eligible campaign');
      return true;
    }

    function pickNext(session, at, preferCurrent = true, deferred = active(session.deferred, at)) {
      const order = settings().campaignStrategy === 'priority' ? store.priorityOrder() : [];
      return pickReward(pool(), { state: stateOf, now: at, rank: rank(at), order, current: session.target, preferCurrent, excludedKeys: session.excluded || [], deferredKeys: Object.keys(deferred), detailsMissed: key => Boolean(data.detailsMissed?.(key) && !data.channelDiscovery?.(key)) });
    }

    // Campaigns put off since the search began. While no stream counts, each waits until every other one had its turn, however long
    // those take; its own time alone brought the first ones back after two or three and the rest were never reached (live, 2026-12-25).
    const round = (session, at) => at - Number(session.putOffAt || 0) < CONTROLLER_TIMING.round ? session.deferred || {} : active(session.deferred, at);
    // Puts the selected campaign off and picks another one. When all had their turn, those whose time is up start over.
    function putOff(session, at, until) {
      let deferred = { ...round(session, at), [keyOf(session.target)]: until };
      let pick = pickNext(session, at, false, deferred);
      if (!pick.next) { deferred = active(deferred, at); pick = pickNext(session, at, false, deferred); }
      return { ...pick, deferred };
    }

    function pickOfRound(session, at) {
      const pick = pickNext(session, at, true, round(session, at));
      return pick.next ? pick : pickNext(session, at);
    }

    function select(at = now()) {
      const session = read(), target = session.target, key = keyOf(target);
      const retryAt = Number(session.deferred?.[key]) || 0;
      if (target && !target.isClaimed && rewardComplete(target)) return advance(target, 'Completed Drop already has full watch credit');
      const { next, blocked, excluded } = pickOfRound(session, at);
      if (blocked) {
        const deadline = Number(session.deferred?.[keyOf(blocked)]) || at + CONTROLLER_TIMING.waitRetry;
        return go(CONTROLLER_STATES.WAITING, { target: blocked, excluded, waitReason: 'priority-unavailable', deadlineAt: deadline, stream: '', flight: null },
          `Waiting for ${blocked.game} · retrying the priority campaign`);
      }
      const sameReward = next?.id && next.id === target?.id && keyOf(next) === key;
      // A partial poll can omit a previously verified campaign. Retain its saved target while that campaign is still open.
      const order = settings().campaignStrategy === 'priority' ? store.priorityOrder() : [];
      const savedRank = target ? order.indexOf(normalizeGameName(target.game)) : -1;
      const nextRank = next ? order.indexOf(normalizeGameName(next.game)) : -1;
      const missingPreferred = target && !findReward(pool(), target) && (!next || (savedRank >= 0 && (nextRank < 0 || savedRank < nextRank)));
      if (target && !target.isClaimed && !campaignIsExcluded(target) && retryAt <= at && stateOf(campaignFor(target), null, at).open && fitsWindow(target, at)
        && (sameReward || missingPreferred)) {
        return go(CONTROLLER_STATES.FIND, { stream: '', failed: [], deadlineAt: 0, discoveryStartedAt: at }, 'Continuing active unfinished campaign');
      }
      if (!next) {
        if (target && !target.isClaimed && retryAt > at) {
          const creditCooldown = Number(session.creditAttempts?.[key]?.count) >= 3;
          return go(CONTROLLER_STATES.WAITING, { stream: login() || session.stream, waitReason: creditCooldown ? 'reward-credit-unconfirmed' : 'no-eligible-campaign', deadlineAt: retryAt }, 'Campaign deferred · keeping current stream open until cooldown ends');
        }
        requestPoll('routing-no-campaign');
        return go(CONTROLLER_STATES.WAITING, { target: null, stream: '', excluded, waitReason: 'no-eligible-campaign', deadlineAt: at + CONTROLLER_TIMING.noCampaignRetry }, 'No eligible watch-time campaign available');
      }
      if ((next.needsDropDetails || !(Number(next.requiredMinutes) > 0)) && !data.channelDiscovery?.(keyOf(next))) {
        requestPoll('routing-campaign-details');
        return go(CONTROLLER_STATES.WAITING, { excluded, waitingFor: next.campaignKey, waitReason: 'campaign-details', deadlineAt: at + CONTROLLER_TIMING.waitRetry }, `Waiting for Drop details for ${next.campaign || next.game}`);
      }
      return go(CONTROLLER_STATES.FIND, { target: adopt(next), discoveryStartedAt: at, failed: [], excluded, stream: '', evidence: null, waitReason: '', waitingFor: '', deadlineAt: 0 }, `Selected ${next.campaign || next.game}`);
    }

    // Full watch time: the next reward in the same campaign if one can finish, otherwise a new selection.
    function advance(finished, reason) {
      const at = now();
      // Not the reward campaigns: what is listed of one can be a part of it. drops.js remembers those that are done.
      campaigns.remember(pool().filter(item => !item.rewardCampaign), 'watch-progress-complete');
      const next = nextInCampaign(pool(), finished, { state: stateOf, now: at });
      requestPoll(next ? 'drop-earned-next-drop' : 'drop-earned-next-campaign');
      if (next) {
        onward(next, at, `${finished.name || 'Drop'} earned · continuing ${finished.campaign || finished.game || 'campaign'}`);
        setStatus(`${finished.name || 'Drop'} Earned · Next Drop: ${next.name || 'Drop'}`);
        return true;
      }
      // A finished reward campaign can leave Twitch's progress list before the list of earned rewards has it. Until both have
      // been read again it would look new, so it is put off.
      const deferred = finished.onlyOn || campaignFor(finished).rewardCampaign ? { ...read().deferred, [keyOf(finished)]: at + CONTROLLER_TIMING.discoveryDefer } : read().deferred;
      go(CONTROLLER_STATES.SELECT, { target: null, deferred, completed: { game: finished.game, name: finished.name, id: finished.id, campaignKey: finished.campaignKey }, stream: '', failed: [], evidence: null, waitReason: '', deadlineAt: 0 }, `${finished.name || 'Drop'} earned · selecting next eligible campaign`);
      setStatus(`${finished.name || 'Drop'} Earned · Selecting next campaign`);
      return true;
    }

    function findStream(at, { manual = false } = {}) {
      let session = read();
      const target = session.target;
      if (!target || target.isClaimed || rewardComplete(target)) return bootstrap('Active Drop changed while finding a stream');
      if (!session.discoveryStartedAt) session = write({ ...session, discoveryStartedAt: at, failedBefore: session.failed.length });
      if (target.onlyOn) return openOnlyChannel(session, target, at, manual);
      const slug = slugFor(target);
      if (!target.game || !slug) {
        requestPoll('routing-category-missing');
        return go(CONTROLLER_STATES.WAITING, { waitReason: 'category-unresolved', deadlineAt: at + CONTROLLER_TIMING.waitRetry }, 'Waiting for a verified Twitch category route');
      }
      if (page.category() !== slug) {
        // A category page that never opens is no better than one without streams.
        if (session.slug === slug && !session.failed.includes(login()) && !manual && deferUnavailable(session, at)) return true;
        const url = `https://www.twitch.tv/directory/category/${encodeURIComponent(slug)}`;
        go(CONTROLLER_STATES.FIND, { slug, deadlineAt: at + CONTROLLER_TIMING.navigation }, `Opening ${target.game} category`);
        move(url, manual ? 'manual-stream-skip' : 'routing-find-category', { manual });
        return true;
      }
      const allowed = targetAllowList(target);
      const streams = classifyStreams(page.streams(), { excluded: settings().excludedChannels || [], skipped: session.failed, allowed, now: at, random });
      const candidate = streams.routable[0];
      // Streams that do not count for this campaign are no better than none. Up to three that should count are tried first (with the
      // Drops tag, on its channel list, or Twitch named the campaign on the last one): one failure says little about the next.
      const proven = Number(session.creditAttempts?.[keyOf(target)]?.expiresAt) > at;
      const promising = (candidate?.dropsTagged || candidate?.allowListMatch || proven) && session.failed.length - session.failedBefore < 3;
      if (candidate && session.failed.length && !promising && !manual && deferUnavailable(session, at)) return true;
      if (!candidate) {
        if (session.failed.length && streams.compatible.length) {
          log('stream-rotation-reset', 'All visible eligible streamers were tried; clearing temporary rotation', { tried: session.failed });
          setStatus(`All visible ${target.game} Streams checked · Retrying shortly`);
          return go(CONTROLLER_STATES.WAITING, { slug, stream: '', failed: [], failedBefore: 0, evidence: null, waitReason: 'stream-cycle-reset', deadlineAt: at + CONTROLLER_TIMING.waitRetry }, `Cleared temporary streamer rotation after trying ${session.failed.length} stream${session.failed.length === 1 ? '' : 's'}`);
        }
        if (allowed.length) page.revealDirectoryCards?.();
        setStatus(allowed.length ? `Waiting for a live ${target.campaign || target.game} Stream` : `Waiting on ${target.game} Category for an eligible stream`);
        return go(CONTROLLER_STATES.WAITING, { slug, stream: '', evidence: null, waitReason: allowed.length ? 'no-live-allowed-channel' : 'no-category-stream', deadlineAt: at + CONTROLLER_TIMING.waitRetry },
          allowed.length ? `No live allow-listed ${target.campaign || target.game} stream visible yet` : `No usable ${target.game} stream visible yet`);
      }
      const acl = candidate.allowListMatch, tagged = candidate.dropsTagged;
      go(CONTROLLER_STATES.OPEN, {
        slug, stream: candidate.login, baseline: baselineOf(target), deadlineAt: at + CONTROLLER_TIMING.navigation,
        evidence: { source: acl ? 'campaign-acl' : 'category', gqlCampaignSupported: Boolean(campaignFor(target)?.rewardCampaign), dropsTagged: tagged, campaignAclMatched: acl, campaignAllowListPresent: allowed.length > 0, campaignAllowListMatch: acl, evidenceRank: candidate.evidenceRank, evidenceLabel: candidate.evidenceLabel, game: target.game, seenAt: at },
      }, acl ? `Opening campaign-allowed stream ${candidate.login}` : tagged ? `Opening Drops-tagged stream ${candidate.login} for campaign verification` : `Opening category stream ${candidate.login} for Drop verification`);
      setStatus(acl ? `Opening ${candidate.login} For ${target.campaign || target.game}` : tagged ? `Opening ${candidate.login} · Verifying ${target.game} Campaign` : `Opening ${candidate.login} · Verifying Drops eligibility`);
      move(candidate.href, manual ? 'manual-stream-skip' : acl ? 'routing-open-campaign-acl-stream' : tagged ? 'routing-open-drops-verification-stream' : 'routing-open-probationary-stream', { manual });
      return true;
    }

    // A reward that counts on one channel only: Twitch said that channel streams the game now, so it is opened without a
    // look at the category. If it has failed, the campaign is put off like one without a stream, and for longer when Twitch
    // counted nothing there: no other channel can do better.
    function openOnlyChannel(session, target, at, manual) {
      const channel = lower(target.onlyOn), wanted = target.campaign || target.game;
      // move() leaves a stream page alone while it settles.
      if (!manual && login() && login() !== channel && at - page.startedAt < CONTROLLER_TIMING.settle) return false;
      if (session.failed.includes(channel)) {
        const uncredited = Number(session.creditAttempts?.[keyOf(target)]?.expiresAt) > at;
        const { excluded, deferred } = putOff(session, at, at + (uncredited ? CONTROLLER_TIMING.creditDefer : CONTROLLER_TIMING.discoveryDefer));
        return go(CONTROLLER_STATES.SELECT, { target: null, deferred, putOffAt: at, discoveryStartedAt: 0, excluded, failed: [], stream: '', evidence: null, waitReason: '', deadlineAt: 0 }, `Temporarily deferred ${wanted} · ${channel} did not count`);
      }
      go(CONTROLLER_STATES.OPEN, {
        slug: slugFor(target), stream: channel, baseline: baselineOf(target), deadlineAt: at + CONTROLLER_TIMING.navigation,
        evidence: { source: 'campaign-acl', gqlCampaignSupported: true, dropsTagged: false, campaignAclMatched: true, campaignAllowListPresent: true, campaignAllowListMatch: true, seenAt: at },
      }, `Opening campaign-allowed stream ${channel}`);
      setStatus(`Opening ${channel} For ${wanted}`);
      move(`https://www.twitch.tv/${channel}`, manual ? 'manual-stream-skip' : 'routing-open-campaign-acl-stream', { manual });
      return true;
    }

    function openStream(at) {
      const session = read(), channel = login(), target = lower(session.stream);
      if (channel && channel === target) {
        requestPoll('routing-stream-arrival', true);
        return go(CONTROLLER_STATES.VERIFY, { deadlineAt: at + CONTROLLER_TIMING.verify, mismatchSince: 0, offlineSince: 0, finalPollFor: '' }, `Arrived at ${channel} · verifying stream`);
      }
      if (session.deadlineAt && at >= session.deadlineAt) {
        return go(CONTROLLER_STATES.FIND, { failed: failedWith(session, target), stream: '', evidence: null, deadlineAt: 0 }, `Could not reach ${target || 'target stream'} · returning to category`);
      }
      setStatus(`Opening ${session.stream || 'Drops stream'}…`);
      return false;
    }

    // Fresh limits revoke stale allow-list proof; missing limits leave it alone.
    function syncAllowList(session, channel) {
      const evidence = session.evidence;
      if (!evidence || !session.target) return session;
      const allowed = targetAllowList(session.target).map(item => item.login);
      const present = allowed.length > 0, match = Boolean(present && channel && allowed.includes(channel));
      const rejected = Boolean(channel) && evidence.campaignAclMatched === true && present && !match;
      if (evidence.campaignAllowListPresent === present && evidence.campaignAllowListMatch === match && !rejected) return session;
      return write({ ...session, evidence: { ...evidence, campaignAllowListPresent: present, campaignAllowListMatch: match, ...(rejected ? { campaignAclMatched: false } : {}) } });
    }

    // After three uncredited first-credit windows for one campaign (within 30 minutes), it is deferred for 15.
    function creditDeadline(session, channel, at) {
      const key = keyOf(session.target);
      if (!key) return false;
      const attempts = Object.fromEntries(Object.entries(session.creditAttempts || {}).filter(([, entry]) => entry && Number(entry.expiresAt) > at).slice(-19));
      const count = Math.min(3, (Number(attempts[key]?.count) || 0) + 1);
      attempts[key] = { count, expiresAt: at + CONTROLLER_TIMING.creditAttemptTtl };
      session = write({ ...session, creditAttempts: attempts });
      if (count < 3) return false;
      const retryAt = at + CONTROLLER_TIMING.creditDefer;
      attempts[key].expiresAt = retryAt;
      const { next, excluded, deferred } = putOff(session, at, retryAt);
      const patch = { creditAttempts: attempts, deferred, putOffAt: at, discoveryStartedAt: 0, mismatchSince: 0, recovery: { stage: 0, startedAt: 0, lastCheckAt: 0 } };
      if (next) return go(CONTROLLER_STATES.SELECT, { ...patch, excluded, stream: '', evidence: null, waitReason: '', deadlineAt: 0 }, 'Reward credit unconfirmed after three stream attempts · deferring campaign for 15 minutes');
      return go(CONTROLLER_STATES.WAITING, { ...patch, waitReason: 'reward-credit-unconfirmed', deadlineAt: retryAt }, `Reward credit unconfirmed · keeping ${channel || session.stream || 'current stream'} open for a 15-minute cooldown`);
    }

    function verify(at) {
      let session = read();
      const channel = login(), target = lower(session.stream), info = page.stream(), targetReward = session.target;
      session = syncAllowList(session, channel || target);
      const streamLive = gqlOfflineConfirmed(session, at) ? false : info.live;
      const gameMatches = Boolean(info.game && targetReward?.game && gameNamesMatch(targetReward.game, info.game));
      if (channel && target && channel !== target) {
        if (at - page.startedAt >= CONTROLLER_TIMING.settle || (session.deadlineAt && at >= session.deadlineAt)) {
          return go(CONTROLLER_STATES.FIND, { failed: failedWith(session, target), stream: '', evidence: null, mismatchSince: 0, offlineSince: 0, deadlineAt: 0 }, 'Verification route changed before target stream stabilized');
        }
        return false;
      }
      // A kept stream is left as soon as a search would no longer pick it, until it has earned for this reward.
      if (channel && session.evidence?.source === 'kept-stream' && !session.evidence.verifiedChannel && !admits(targetReward, channel)) {
        return go(CONTROLLER_STATES.FIND, { failed: failedWith(session, channel), stream: '', evidence: null, mismatchSince: 0, offlineSince: 0, deadlineAt: 0 }, `Rejected ${channel} · it no longer counts for ${targetReward.campaign || targetReward.game}`);
      }
      if (at - page.startedAt < CONTROLLER_TIMING.settle) { setStatus(`Loading ${target || channel || targetReward?.game} Before verification…`); return false; }
      if (!channel || streamLive === false) {
        const since = session.offlineSince || at;
        if (!session.offlineSince) session = write({ ...session, offlineSince: since });
        if (at - since >= CONTROLLER_TIMING.offlineGrace || (session.deadlineAt && at >= session.deadlineAt)) {
          return go(CONTROLLER_STATES.FIND, { failed: failedWith(session, target || channel), stream: '', evidence: null, mismatchSince: 0, offlineSince: 0, deadlineAt: 0 },
            at - since >= CONTROLLER_TIMING.offlineGrace ? `Rejected ${target || channel || 'stream'} · stream went offline` : `Verification deadline expired for ${target || channel || 'stream'}`);
        }
        setStatus(`Waiting for ${target || channel || targetReward?.game} Stream to recover`);
        return false;
      }
      if (session.offlineSince) session = write({ ...session, offlineSince: 0 });
      if (info.game && !gameMatches) {
        const since = session.mismatchSince || at;
        if (!session.mismatchSince) session = write({ ...session, mismatchSince: since });
        if (at - since >= CONTROLLER_TIMING.categoryGrace) return go(CONTROLLER_STATES.FIND, { failed: failedWith(session, target || channel), stream: '', evidence: null, mismatchSince: 0, offlineSince: 0, deadlineAt: 0 }, `Rejected ${target || channel || 'stream'} · category is ${info.game}`);
        setStatus(`Verifying ${targetReward?.game} · Twitch still shows ${info.game}`);
        return false;
      }
      if (session.mismatchSince) session = write({ ...session, mismatchSince: 0 });
      // The first known observation can be historical progress: it becomes the baseline, never proof.
      const minutes = targetReward?.currentMinutes ?? null, percent = targetReward?.percent ?? null;
      const identity = Boolean(channel && channel === target);
      if (identity && ((session.baseline.minutes == null && minutes != null) || (session.baseline.percent == null && percent != null))) {
        session = write({ ...session, baseline: { minutes: session.baseline.minutes ?? minutes, percent: session.baseline.percent ?? percent } });
      }
      const progressProof = identity && ((session.baseline.minutes != null && minutes != null && Number(minutes) > Number(session.baseline.minutes))
        || (session.baseline.percent != null && percent != null && Number(percent) > Number(session.baseline.percent)));
      const evidence = session.evidence || {};
      const campaignProof = Boolean(evidence.campaignAclMatched || evidence.gqlCampaignSupported);
      const sessionProof = Boolean(evidence.gqlSessionDropMatched && evidence.gqlSessionIdentityLevel === 'exact-drop');
      if (streamLive && gameMatches && (sessionProof || progressProof)) {
        const key = keyOf(targetReward);
        const without = map => Object.fromEntries(Object.entries(map || {}).filter(([entry]) => entry !== key));
        return go(CONTROLLER_STATES.EARNING, {
          earningStartedAt: at, deadlineAt: 0, mismatchSince: 0, offlineSince: 0, baseline: baselineOf(targetReward), recovery: { stage: 0, startedAt: 0, lastCheckAt: 0 },
          evidence: { ...evidence, campaignVerified: campaignProof || sessionProof, verifiedChannel: channel || target, creditedProgressVerified: progressProof, verifiedAt: at },
          verification: { at, method: progressProof ? 'credited-progress' : 'session-drop-match', channel: channel || target, dropId: targetReward?.id || '', campaignKey: key, progressConfirmed: progressProof, sessionMatched: sessionProof, campaignSupported: campaignProof || sessionProof },
          creditAttempts: without(session.creditAttempts), deferred: without(session.deferred), freshPage: false,
        }, `Verified earning on ${channel || target} for ${targetReward?.campaign || targetReward?.game}`);
      }
      // Campaign support proves eligibility, not earning: an eligible live stream waits for Twitch's first credit.
      if (campaignProof && streamLive && gameMatches && session.deadlineAt && !session.firstCreditWindow) {
        session = write({ ...session, firstCreditWindow: true, deadlineAt: Math.max(session.deadlineAt, (session.enteredAt || at) + CONTROLLER_TIMING.firstCredit) });
      }
      const remaining = session.deadlineAt ? Math.max(0, session.deadlineAt - at) : 0;
      if (session.deadlineAt && remaining > 0 && remaining <= CONTROLLER_TIMING.finalPoll && session.finalPollFor !== (target || channel)) {
        write({ ...session, finalPollFor: target || channel });
        requestPoll('routing-final-verification', true);
        setStatus(`Verifying ${target || channel || targetReward?.game} · Final Twitch check`);
        return false;
      }
      if (session.deadlineAt && at >= session.deadlineAt) {
        if (campaignProof && streamLive && gameMatches) {
          if (creditDeadline(session, target || channel, at)) return true;
          session = read();
        }
        return go(CONTROLLER_STATES.FIND, { failed: failedWith(session, target || channel), stream: '', evidence: null, mismatchSince: 0, offlineSince: 0, deadlineAt: 0 }, `Verification deadline expired for ${target || channel || 'stream'}`);
      }
      setStatus(campaignProof && streamLive && gameMatches ? `Eligible ${target || channel || 'Drops stream'} · ${creditLabel(session, at)}`
        : (evidence.dropsTagged || info.dropsEnabled) ? `Verifying ${target || channel || 'Drops stream'} · Waiting for campaign proof` : `Verifying ${target || channel || 'Drops stream'} For ${targetReward?.game}`);
      return false;
    }
    function creditLabel(session, at) {
      const poll = data.session?.() || null;
      const fresh = poll && lower(poll.channel) === lower(session.stream) && poll.at <= at && at - poll.at <= CONTROLLER_TIMING.sessionFresh;
      if (!fresh) return 'Waiting for reward session';
      return { unidentified: 'Reward session unidentified', inactive: 'No active reward session', absent: 'Reward session missing', 'shape-changed': 'Reward session format unrecognized' }[poll.responseStatus]
        || (['error', 'unavailable', 'partial-response'].includes(poll.responseStatus) ? 'Reward session check unavailable' : poll.identityLevel === 'exact-drop' ? 'Waiting for Twitch credit' : 'Reward session does not match selected Drop');
    }

    // Earning: the built-in move-on rule. Offline for a minute, another category for 15 seconds, or no new
    // credit for 6 minutes (2 when the stream looks unhealthy) followed by two 30-second Twitch rechecks. With the
    // window not in front, or no category on the page, it is 10 minutes and the reward's minutes have to be read again.
    function earning(at) {
      let session = read();
      const target = session.target;
      if (!target || target.isClaimed) return go(CONTROLLER_STATES.SELECT, {}, 'Current Drop claimed or cleared');
      if (rewardComplete(target)) return advance(target, 'Earning reached 100%');
      const channel = login(), targetStream = lower(session.stream), info = page.stream();
      if (channel && targetStream && channel !== targetStream) {
        return go(CONTROLLER_STATES.FIND, { failed: failedWith(session, targetStream), stream: '', evidence: null, verification: null, mismatchSince: 0, offlineSince: 0, deadlineAt: 0 }, `${targetStream} redirected to ${channel} · finding next eligible stream`);
      }
      session = syncAllowList(session, channel);
      const allowed = targetAllowList(target).map(item => item.login);
      const verified = Boolean(session.evidence?.verifiedChannel && channel === lower(session.evidence.verifiedChannel) && session.evidence.campaignVerified === true);
      if (allowed.length && channel && !allowed.includes(channel) && !verified) {
        return go(CONTROLLER_STATES.FIND, { failed: failedWith(session, channel), stream: '', evidence: null, verification: null, deadlineAt: 0 }, `Verified session invalidated · ${channel} is not verified for ${target.campaign || target.game}`);
      }
      const health = page.health?.() || {};
      // An unloaded player cannot earn, so a background window buys it no patience: Twitch's credit decides as it
      // does in front (Desktop Vivaldi, 2026-12-23: held 41 minutes at 1/30 in a hidden window).
      const notStarted = health.loaded === false, earningSince = session.earningStartedAt || session.enteredAt || 0;
      if (loadedFor !== earningSince) { loadedFor = earningSince; loadedAt = notStarted ? null : 0; } else if (loadedAt === null && !notStarted) loadedAt = at;
      const resetRecovery = { stage: 0, startedAt: 0, lastCheckAt: 0 };
      // An unloaded player's own rechecks (`unstarted`, below) stand only while every tick since has read it unloaded.
      // A loaded reading ends them, also on a tick the graces below cut short, and so does a tick that never got
      // here (a hold, another tab in charge, a page load): a stream that starts playing gets its own, from the first.
      if (session.recovery?.unstarted) {
        if (notStarted && unstartedSeen === ticks - 1) unstartedSeen = ticks;
        else session = write({ ...session, recovery: resetRecovery });
      }
      const streamLive = gqlOfflineConfirmed(session, at) ? false : info.live;
      if (!channel || streamLive === false) {
        const since = session.offlineSince || at;
        if (!session.offlineSince) session = write({ ...session, offlineSince: since });
        if (at - since >= CONTROLLER_TIMING.offlineGrace) return go(CONTROLLER_STATES.FIND, { failed: failedWith(session, session.stream || channel), stream: '', evidence: null, verification: null, offlineSince: 0, deadlineAt: 0 }, 'Verified stream went offline');
        setStatus(`Waiting for ${session.stream || target.game} Stream to recover`);
        return false;
      }
      if (session.offlineSince) session = write({ ...session, offlineSince: 0 });
      const gameMatches = Boolean(info.game && gameNamesMatch(target.game, info.game));
      if (info.game && !gameMatches) {
        const since = session.mismatchSince || at;
        if (!session.mismatchSince) session = write({ ...session, mismatchSince: since });
        if (at - since >= CONTROLLER_TIMING.categoryGrace) return go(CONTROLLER_STATES.FIND, { failed: failedWith(session, channel), stream: '', mismatchSince: 0, deadlineAt: 0 }, `${channel} changed category from ${target.game} to ${info.game}`);
        setStatus(`Category changed to ${info.game} · Confirming before switching`);
        return false;
      }
      if (session.mismatchSince) session = write({ ...session, mismatchSince: 0 });

      const creditedAt = Number(store.session.get('creditedProgressAt', 0)) || 0;
      const creditedRecently = Boolean(creditedAt && Number(target.currentMinutes || 0) > 0 && at - creditedAt <= CONTROLLER_TIMING.unhealthyDelayed);
      // The start help failed and the window has shown the stream for the settle time, still unloaded and uncredited:
      // Twitch leaves it so (same day: 106 seconds), so the two rechecks below start now and not after the stall time.
      const shownUnstarted = notStarted && Number(health.unstartedShownMs) >= CONTROLLER_TIMING.settle && !creditedRecently;
      // A paused reading nobody asked for is not a sign of a broken stream (iPad: credited throughout), so it gets
      // the same patient credit limits as a playing one.
      const readsPaused = health.playback === 'paused' && health.pauseReason !== 'viewer';
      const healthy = Boolean((info.live && (health.playing || readsPaused) && gameMatches) || creditedRecently);
      const anchor = Math.max(session.earningStartedAt || session.enteredAt || 0, creditedAt);
      const reading = {
        // A paused reading alone never ends a verified stream: Twitch's credit decides (the stall checks below).
        login: channel, live: true, gameMatches, playback: health.playback === 'paused' && health.pauseReason !== 'viewer' ? 'unknown' : health.playback || 'unknown', pauseReason: health.pauseReason || '',
        visibilityState: health.visibilityState, pictureInPicture: health.pictureInPicture, backgrounded: health.backgrounded,
        foregroundGraceRemainingMs: health.foregroundGraceRemainingMs, campaignVerified: true,
        inVerificationGrace: at - (session.earningStartedAt || session.enteredAt || at) < CONTROLLER_TIMING.firstWatchGrace,
        progressAgeMs: anchor ? at - anchor : 0,
      };
      const limits = healthy ? { delayedMs: CONTROLLER_TIMING.healthyDelayed, stalledMs: CONTROLLER_TIMING.healthyStalled } : { delayedMs: CONTROLLER_TIMING.unhealthyDelayed, stalledMs: CONTROLLER_TIMING.unhealthyStalled };
      // `plain` is the reading every stream got in 4.3.6. An unloaded player gets its own: no background patience;
      // and a page that shows no category is not on another game, nor is a failed or ended player left at once
      // there as it is beside its category. Twitch's credit decides in both.
      const plain = DropperActiveViewing.recoveryDiagnosis(reading, limits);
      const unknownGame = gameMatches ? {} : { gameMatches: undefined, playback: ['error', 'ended'].includes(reading.playback) ? 'unknown' : reading.playback };
      const diagnosis = notStarted ? DropperActiveViewing.recoveryDiagnosis({ ...reading, backgrounded: false, ...unknownGame }, limits) : plain;
      // A stream is held while its window is not the one in front, its page shows no category or its player has not loaded,
      // but not for good: Twitch counts one that plays there as well (Desktop Vivaldi, 2026-12-26: held 46 minutes at 280 of
      // 300). The ten minutes start over with a page load, after a sleep or an outage, and when its player loads late: Twitch
      // needs a minute or two from there.
      const readAt = Number(data.minutesReadAt?.(target)) || 0;
      if (readAt > minutesAt) { if (readAt - (minutesAt || Number(page.startedAt) || 0) > CONTROLLER_TIMING.unread) backSince = at; minutesAt = readAt; }
      const uncounted = anchor > 0 && at - Math.max(anchor, Number(page.startedAt) || 0, backSince, loadedAt) >= CONTROLLER_TIMING.uncounted;
      // A stream that has not started in a hidden window cannot earn; say so instead of "Earning" or blaming Twitch's credit.
      const unstartedText = notStarted && health.backgrounded ? `Stream has not started in the hidden window · Holding ${channel}` : '';
      diagnosisCode(shownUnstarted || uncounted ? 'credit-stalled' : unstartedText && ['healthy', 'verification-grace'].includes(diagnosis.code) ? 'credit-delayed-background' : diagnosis.code);
      // Whose rechecks run on this tick. A stream stalled on 4.3.6's clock gets 4.3.6's, two by the clock, so no
      // stream is left later than 4.3.6 left it. One that 4.3.6 would keep gets rechecks that wait for Twitch: an unloaded
      // player its own (`unstarted`), and after the ten minutes any stream those on the reward's minutes alone (`kept`).
      // Rechecks of one kind end where another applies: the stream starts on those from the first. Only `kept` ones stay
      // when the window comes to the front, or switching windows would start them over each time.
      const kept = uncounted && plain.code !== 'credit-stalled', own = notStarted && plain.code !== 'credit-stalled' && !kept;
      const otherKind = (kept && !session.recovery?.kept) || (notStarted && Boolean(session.recovery?.unstarted) !== own);
      if (session.recovery?.stage && (otherKind || (diagnosis.code !== 'credit-stalled' && !shownUnstarted && !uncounted))) session = write({ ...session, recovery: resetRecovery });
      if (diagnosis.code === 'playback-stopped' || diagnosis.code === 'playback-error') {
        return go(CONTROLLER_STATES.FIND, { failed: failedWith(session, channel), stream: '', recovery: resetRecovery, deadlineAt: 0 }, `Playback stopped on ${channel}`);
      }
      const holding = { 'credit-delayed-background': `Twitch credit delayed in background · Holding ${channel}`, 'foreground-revalidation-grace': 'Browser active again · Rechecking Twitch credit', 'credit-delayed': `Twitch credit delayed · Holding ${channel}`, buffering: `Playback buffering · Holding ${channel}` }[diagnosis.code];
      if (holding && !shownUnstarted && !uncounted) { setStatus(unstartedText || holding); return false; }
      const stallMs = healthy ? CONTROLLER_TIMING.healthyStalled : CONTROLLER_TIMING.unhealthyStalled;
      if (shownUnstarted || uncounted || (diagnosis.code === 'credit-stalled' && anchor && at - anchor >= stallMs)) {
        const stage = Number(session.recovery?.stage || 0);
        if (!stage) {
          requestPoll('stall-recovery-recheck', true);
          write({ ...session, recovery: { stage: 1, startedAt: at, lastCheckAt: at, ...(kept ? { kept } : own ? { unstarted: true } : {}) } });
          // What the player and the page said then: the report shows why Twitch may have stopped counting.
          log('credit-stalled', `Twitch has counted nothing on ${channel} for ${Math.round((at - anchor) / 60000)} min`, {
            playback: health.playback, playing: Boolean(health.playing), readyState: health.readyState ?? null, visibility: health.visibilityState || '', inFront: !health.backgrounded, category: info.game || '', ...page.data?.(),
          });
          if (own) unstartedSeen = ticks;
          setStatus('Credit stalled · Rechecking Twitch before switching');
          return false;
        }
        // An unloaded player's own rechecks end a stream 4.3.6 kept, on Twitch's word, so each has to come back
        // readable: one that was paused or failed is no recheck. Twitch saying there is no reward session is an
        // answer. Any other reply counts only beside a count of the reward's minutes read since it was asked for.
        // Those after the ten minutes have come back once the list with the reward's minutes was read again.
        const answered = since => {
          if (session.recovery.kept) return readAt > since;
          if (!session.recovery.unstarted) return true;
          const poll = data.session?.() || null;
          if (!poll || lower(poll.channel) !== channel || !(Number(poll.at) > since)) return false;
          return ['absent', 'inactive'].includes(poll.responseStatus) || (['ok', 'unidentified', 'shape-changed'].includes(poll.responseStatus) && Number(data.progressReadAt?.(target)) > since);
        };
        if (stage === 1 && at - Number(session.recovery.startedAt || at) >= CONTROLLER_TIMING.stallRecheck && answered(Number(session.recovery.startedAt) || at)) {
          requestPoll('stall-recovery-final-check', true);
          write({ ...session, recovery: { ...session.recovery, stage: 2, lastCheckAt: at } });
          setStatus('Credit still stalled · Final Twitch check');
          return false;
        }
        if (stage < 2 || at - Number(session.recovery.lastCheckAt || at) < CONTROLLER_TIMING.stallRecheck || !answered(Number(session.recovery.lastCheckAt) || at)) return false;
        // A page that played without being counted is not kept for the next stream: loading it again is what helped.
        return go(CONTROLLER_STATES.FIND, { failed: failedWith(session, channel), stream: '', recovery: resetRecovery, deadlineAt: 0, freshPage: !notStarted }, `No credited progress from ${channel} after two Twitch rechecks`);
      }
      setStatus(unstartedText || (target.currentMinutes == null ? `Earning ${target.name || 'Drop'} on ${channel}` : `Earning ${target.name || 'Drop'} · ${target.currentMinutes}/${target.requiredMinutes} min`));
      return false;
    }

    // A campaign that finds no usable stream in two minutes of discovery (none listed, or none that counts) yields for
    // five, when another exists. A page without any data says nothing about it (loadUnansweredAgain).
    function deferUnavailable(session, at) {
      const startedAt = Number(session.discoveryStartedAt || 0);
      if (!keyOf(session.target) || !startedAt || at - startedAt < CONTROLLER_TIMING.discoveryLimit || page.unanswered?.()) return false;
      const { next, excluded, deferred } = putOff(session, at, at + CONTROLLER_TIMING.discoveryDefer);
      if (!next) return false;
      setStatus('No compatible stream found · Trying another campaign');
      return go(CONTROLLER_STATES.SELECT, { deferred, putOffAt: at, discoveryStartedAt: 0, excluded, stream: '', evidence: null, waitReason: '', deadlineAt: 0 }, `Temporarily deferred ${session.target.campaign || session.target.game} after stream discovery; selecting another campaign`);
    }

    function waiting(at) {
      let session = read();
      const target = session.target;
      // Restore a 4.1.9 tab parked on the target directory with an old discovery cooldown.
      const key = keyOf(target);
      if (session.waitReason === 'priority-unavailable' && session.deferred?.[key] && !(session.creditAttempts?.[key]?.count >= 3)
        && page.category() && page.category() === slugFor(target)) {
        const deferred = { ...session.deferred };
        delete deferred[key];
        go(CONTROLLER_STATES.FIND, { deferred, discoveryStartedAt: at, waitReason: '', deadlineAt: 0 }, 'Resuming priority directory search');
        return findStream(at);
      }
      if (session.waitReason === 'priority-unavailable') setStatus(`Waiting for ${target?.game || 'priority game'} · retrying this campaign`);
      if (session.waitReason === 'reward-credit-unconfirmed') {
        const minutes = target?.currentMinutes ?? null, percent = target?.percent ?? null;
        if ((session.baseline.minutes == null && minutes != null) || (session.baseline.percent == null && percent != null)) {
          session = write({ ...session, baseline: { minutes: session.baseline.minutes ?? minutes, percent: session.baseline.percent ?? percent } });
        }
        const advanced = (session.baseline.minutes != null && minutes != null && Number(minutes) > Number(session.baseline.minutes))
          || (session.baseline.percent != null && percent != null && Number(percent) > Number(session.baseline.percent));
        if (advanced || session.evidence?.gqlSessionDropMatched === true) return verify(at);
        if (at < Number(session.deadlineAt || 0)) { setStatus('Reward credit unconfirmed · Keeping current stream open during cooldown'); return false; }
        return go(CONTROLLER_STATES.SELECT, { waitReason: '', deadlineAt: 0, stream: '', evidence: null }, 'Reward-credit cooldown ended · checking campaigns again');
      }
      if (['no-category-stream', 'no-live-allowed-channel'].includes(session.waitReason)) {
        const slug = slugFor(target);
        if (slug && page.category() === slug) {
          const allowed = targetAllowList(target);
          const streams = classifyStreams(page.streams(), { excluded: settings().excludedChannels || [], skipped: session.failed, allowed, now: at, random });
          if (streams.routable.length) {
            go(CONTROLLER_STATES.FIND, { waitReason: '', deadlineAt: 0 }, `Twitch rendered ${streams.routable.length} usable ${target?.game || 'category'} stream candidate${streams.routable.length === 1 ? '' : 's'}`);
            return findStream(at);
          }
          if (allowed.length) page.revealDirectoryCards?.();
        }
        setStatus(session.waitReason === 'no-live-allowed-channel' ? `Waiting for a live campaign-compatible ${target?.game || 'Target'} Stream` : `Waiting for ${target?.game || 'Target'} Category streams to render`);
      } else if (session.waitReason === 'stream-cycle-reset') setStatus(`All visible ${target?.game || 'Target'} Streams checked · Retry pending`);
      if (!session.deadlineAt || at < session.deadlineAt) return false;
      const searching = ['no-category-stream', 'no-live-allowed-channel', 'stream-cycle-reset', 'category-unresolved'].includes(session.waitReason);
      const deferred = searching && deferUnavailable(session, at);
      if (deferred) return deferred;
      if (searching) return go(CONTROLLER_STATES.FIND, { waitReason: '', deadlineAt: 0 }, 'Retrying stream discovery');
      requestPoll('routing-wait-retry');
      return go(CONTROLLER_STATES.SELECT, { waitReason: '', deadlineAt: 0 }, 'Retrying campaign selection');
    }

    // One step. Only the tab in charge acts; others observe.
    function tick(reason = 'heartbeat') {
      const at = now();
      ticks += 1;
      if (tickedAt && at - tickedAt > CONTROLLER_TIMING.asleep) backSince = at;
      tickedAt = at;
      const loop = recoveryState(at);
      if (loop.suspended) { setStatus(HOLD_TEXT['recovery-paused']); return false; }
      if (!inCharge()) return false;
      // A visit to Twitch's inventory for its Claim button (claims.inventoryDetour) holds routing until it ends. And nothing is chosen
      // while the lists can't be read.
      if (held() || !store.known()) return false;
      if (loop.lifted) { store.session.set('recoveryLoop', { events: [], suspended: false }); log('recovery-resumed', 'Recovery resumed after the five-minute wait'); }
      let session = read();
      if (!settings().findNextStream) {
        if (session.state !== CONTROLLER_STATES.PAUSED || session.waitReason !== 'switching-off') go(CONTROLLER_STATES.PAUSED, { waitReason: 'switching-off', deadlineAt: 0 }, 'Automatic stream routing disabled');
        setStatus(HOLD_TEXT['switching-off']);
        return false;
      }
      const hold = holdReason(reason);
      if (hold) {
        const viewing = intent?.snapshot() || {};
        // Playback stopped by the browser in a hidden tab is not the viewer's pause: hold without a transition.
        if (viewing.paused && viewing.pauseReason !== 'viewer' && page.hidden?.()) return false;
        if (session.state !== CONTROLLER_STATES.PAUSED || session.waitReason !== hold || session.evidence || session.stream) {
          go(CONTROLLER_STATES.PAUSED, { waitReason: hold, stream: '', evidence: null, deadlineAt: 0, mismatchSince: 0, offlineSince: 0 }, HOLD_TEXT[hold]);
        }
        setStatus(HOLD_TEXT[hold]);
        return false;
      }
      session = refreshTarget(session);
      if (reconcile(at)) return true;
      if (loadUnansweredAgain(at)) return true;
      session = read();
      if (session.stream && session.stream === login() && page.playbackNeedsInput?.()) {
        if (session.waitReason !== 'player-blocked') go(CONTROLLER_STATES.WAITING, { waitReason: 'player-blocked', deadlineAt: 0 }, 'Waiting for playback on the selected stream');
        setStatus('Tap Play on the Twitch player');
        return false;
      }
      if (session.waitReason === 'player-blocked') {
        if (session.stream !== login() || !session.target) return bootstrap('Playback context changed');
        return go(CONTROLLER_STATES.VERIFY, { deadlineAt: at + CONTROLLER_TIMING.verify, verification: null }, 'Rechecking the stream after the playback interruption');
      }
      if ([CONTROLLER_STATES.VERIFY, CONTROLLER_STATES.EARNING].includes(session.state) && session.stream === login() && page.playbackRecovering?.()) {
        setStatus('Waiting for Twitch playback to resume');
        return false;
      }
      if ([CONTROLLER_STATES.IDLE, CONTROLLER_STATES.PAUSED].includes(session.state)) session = bootstrap(reason);
      if (inFlight(session, at)) return true;
      switch (session.state) {
        case CONTROLLER_STATES.SELECT: return select(at);
        case CONTROLLER_STATES.FIND: return findStream(at);
        case CONTROLLER_STATES.OPEN: return openStream(at);
        case CONTROLLER_STATES.VERIFY: return verify(at);
        case CONTROLLER_STATES.EARNING: return earning(at);
        case CONTROLLER_STATES.WAITING: return waiting(at);
        default: return false;
      }
    }

    // Twitch evidence for the stream being verified or earned, from a poll: campaigns this channel supports and
    // the current reward session. Campaign support records eligibility only; the exact reward proves earning.
    function observe({ channel, available = null, session: rewardSession = null, live, liveAt = now() } = {}) {
      const session = read(), target = session.target, stream = lower(session.stream), channelLogin = lower(channel), at = now();
      if (!target || !channelLogin || channelLogin !== stream || !stateOf(campaignFor(target), null, at).open) return false;
      const priorSampleAt = Number(session.evidence?.gqlStreamLiveAt) || 0;
      const sampleAge = at - liveAt;
      const newSample = live !== undefined && liveAt > priorSampleAt && sampleAge >= 0 && sampleAge <= CONTROLLER_TIMING.sessionFresh;
      const priorCount = liveAt - priorSampleAt <= CONTROLLER_TIMING.sessionFresh ? Number(session.evidence?.gqlOfflineCount) || 0 : 0;
      const offlineCount = live === false ? priorCount + 1 : 0;
      const livePatch = newSample ? {
        gqlStreamLive: live === false && offlineCount < 2 ? null : live,
        gqlOfflineCount: offlineCount,
        gqlStreamLiveAt: liveAt,
      } : {};
      const liveUpdated = newSample;
      const sessionGame = !rewardSession || !target.game || gameNamesMatch(target.game, rewardSession.game || '');
      const campaignMatch = Boolean(rewardSession && sessionGame && keyOf(target) && lower(rewardSession.campaignKey || rewardSession.campaignId) === keyOf(target));
      const dropMatch = Boolean(rewardSession && sessionGame && target.id && cleanText(rewardSession.id) === cleanText(target.id));
      if (session.state === CONTROLLER_STATES.EARNING) {
        if ((!campaignMatch || !dropMatch) && !liveUpdated) return false;
        write({ ...session, evidence: { ...(session.evidence || {}), ...livePatch, ...(campaignMatch && dropMatch ? { gqlCampaignSupported: true, gqlSessionMatched: true, gqlSessionCampaignMatched: true, gqlSessionDropMatched: true, gqlSessionIdentityLevel: 'exact-drop', gqlEvidenceAt: at } : {}) } });
        return true;
      }
      if (session.state !== CONTROLLER_STATES.VERIFY) return false;
      const supported = Array.isArray(available) && available.length ? available.some(item => stateOf(item, null, at).open && (campaignKey(item) === keyOf(target) || lower(item?.id) === keyOf(target))) : null;
      if (supported !== true && !campaignMatch && !dropMatch) {
        if (!liveUpdated) return false;
        write({ ...syncAllowList(session, channelLogin), evidence: { ...(read().evidence || {}), ...livePatch } });
        return true;
      }
      const level = dropMatch ? 'exact-drop' : campaignMatch ? (target.id && rewardSession?.id ? 'campaign-only-different-drop' : 'campaign-fallback') : 'none';
      write({ ...syncAllowList(session, channelLogin), evidence: { ...(read().evidence || {}), ...livePatch, gqlCampaignSupported: Boolean(session.evidence?.gqlCampaignSupported || supported === true), gqlSessionMatched: campaignMatch || dropMatch, gqlSessionCampaignMatched: campaignMatch, gqlSessionDropMatched: dropMatch, gqlSessionIdentityLevel: level, gqlEvidenceAt: at } });
      log('stream-verification-evidence', dropMatch ? 'Twitch matched the selected Drop session' : campaignMatch ? 'Twitch matched the target campaign session' : 'Twitch confirmed target campaign support', { channel: channelLogin });
      return true;
    }

    // Skip streamer: the current stream joins the temporary rotation and discovery runs now (a viewer action).
    function skipStream() {
      if (sitePaused()) return false;
      const session = read();
      if (!session.target) return false;
      go(CONTROLLER_STATES.FIND, { failed: failedWith(session, login() || session.stream), stream: '', evidence: null, waitReason: '', deadlineAt: 0, discoveryStartedAt: now() }, 'Skip streamer');
      return findStream(now(), { manual: true });
    }
    function clearSkipped(resume = false) {
      const session = read(), cleared = [...(session.failed || [])];
      const waitingOnStreams = session.state === CONTROLLER_STATES.WAITING && ['no-category-stream', 'no-live-allowed-channel', 'stream-cycle-reset'].includes(session.waitReason);
      if (resume && waitingOnStreams) { go(CONTROLLER_STATES.FIND, { failed: [], waitReason: '', deadlineAt: 0 }, 'Skipped streamer rotation cleared manually'); tick('manual-clear'); }
      else if (cleared.length) write({ ...session, failed: [] });
      log('stream-skip-clear', 'Cleared temporary skipped streamer rotation', { cleared });
      return cleared.length;
    }

    // Campaign Order changed: leave for the new top reward straight away, within the usual limits.
    function reorder(reason = 'campaign-order-changed') {
      const none = (why = '') => ({ switched: false, why });
      if (!settings().findNextStream) return none('Automatic switching is off');
      if (!inCharge()) return none('Another tab is routing');
      const session = read(), at = now();
      if (![CONTROLLER_STATES.SELECT, CONTROLLER_STATES.FIND, CONTROLLER_STATES.OPEN, CONTROLLER_STATES.VERIFY, CONTROLLER_STATES.EARNING, CONTROLLER_STATES.WAITING].includes(session.state) || !session.target || session.target.isClaimed) return none();
      const hold = holdReason(reason);
      if (hold) return none(HOLD_TEXT[hold]);
      const decision = pickNext(session, at, false);
      const top = decision.next || decision.blocked, excluded = decision.excluded;
      if (!top) return none();
      if (keyOf(top) === keyOf(session.target) || (top.id && top.id === session.target.id)) return { switched: false, why: '', alreadyTop: true, game: top.game };
      const leaving = session.target.game || 'Campaign';
      go(CONTROLLER_STATES.SELECT, { target: null, stream: '', evidence: null, excluded, deadlineAt: 0 }, `Campaign order changed · moving from ${leaving} to ${top.game}`);
      tick(reason);
      return { switched: true, why: '', game: top.game, from: leaving };
    }

    function nextGame() {
      const decision = pickOfRound(read(), now());
      return (decision.next || decision.blocked)?.game || '';
    }

    function diagnosisCode(code) { diagnosis = cleanText(code); }
    const snapshot = () => { const session = read(); return { ...session, status, diagnosis: session.state === CONTROLLER_STATES.EARNING ? diagnosis : '', recoveryLoop: recoveryState() }; };
    return Object.freeze({ tick, observe, nextGame, skipStream, clearSkipped, reorder, resumeRecovery, earningConfirmed, visit, returnFromVisit, afterVisit, snapshot, status: () => status });
  }

  function gqlOfflineConfirmed(session, at) {
    const evidence = session?.evidence;
    const age = at - Number(evidence?.gqlStreamLiveAt);
    return evidence?.gqlStreamLive === false && Number(evidence.gqlOfflineCount) >= 2 &&
      Number(evidence.gqlStreamLiveAt) > 0 && age >= 0 && age <= CONTROLLER_TIMING.sessionFresh;
  }

  function locationKeyOf(url) {
    try { const parsed = new URL(url); return `${parsed.origin}${parsed.pathname}${parsed.search}`; } catch (_) { return ''; }
  }

// Twitch page reading and the viewer's own playback: the only module that touches Twitch's DOM. The selectors,
  // text matchers and playback rules are 3.x's, carried over unchanged inside createPage (they were tuned against
  // live Twitch); only their inputs are injected. Removed in 4.0: picture-in-picture when away.
  const STREAMING_TOGETHER_LABEL = /^stream(?:ing)?\s+together\b/i;
  const PROMO_STARTUP_SCAN_DELAY_MS = 8 * 1000;
  const PROMO_SCAN_INTERVAL_MS = 15 * 1000;
  const MUTE_PENDING_MS = 45 * 1000;
  const FOREGROUND_REVALIDATION_GRACE_MS = 30 * 1000;
  const VIEWING_NAVIGATION_KEY = 'dropper-viewing-navigation-v1';
  const VIEWING_SELECTION_KEY = 'dropper-viewing-selection-v1';
  const MUTE_PENDING_KEY = 'dropper-mute-pending-v1';
  const RAID_DOM_SELECTOR = '[data-a-target*="raid" i], [data-test-selector*="raid" i], [class*="raid-banner" i], [class*="raid-indicator" i]';
  const OFFLINE_ROOT_SELECTOR = '.channel-root--offline, .channel-root__player--offline, .channel-root__info--offline';
  const LIVE_ROOT_SELECTOR = '.channel-root--live, .channel-root__player--live, .channel-root__info--live';
  const STATUS_INDICATOR_SELECTOR = '.tw-channel-status-text-indicator, [class*="ChannelStatusTextIndicator"], [data-a-target="channel-status-text-indicator"], [data-test-selector="stream-status-indicator"]';

  function createPage({ store, session = sessionStorage, gm = null, pageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window, settings: readSettings, intent, wantedGame = () => '', isAutomationTab = () => true, sitePaused = () => false, onChange = () => {}, log = () => {}, startedAt = Date.now() } = {}) {
    // 3.x's names, so the carried-over code reads as it did.
    const viewingIntent = intent;
    const logActivity = log;
    const PAGE_STARTED_AT = startedAt;
    let currentSettings = readSettings();
    const settings = new Proxy({}, { get: (_, name) => currentSettings[name] });
    const storageAccountLogin = () => store.login();
    const readSession = (key, fallback) => { try { const raw = session.getItem(store.scoped(key)); return raw == null ? fallback : JSON.parse(raw); } catch (_) { return fallback; } };
    const writeSession = (key, value) => { try { session.setItem(store.scoped(key), JSON.stringify(value)); } catch (_) {} };
    const removeSession = key => { try { session.removeItem(store.scoped(key)); } catch (_) {} };
    const GM_getValue = gm ? (key, fallback) => gm.get(key, fallback) : undefined;
    const GM_setValue = gm ? (key, value) => gm.set(key, value) : undefined;
    const refreshViewingControls = () => onChange('viewing');
    const queueClaimScan = () => onChange('claims');
    const setStatus = text => onChange('status', text);
    let viewingAccount = '';
    let viewingVideo = null;
    let blockedVideo = null;
    let videoMountedDuringPause = false;
    let viewingListenersInstalled = false;
    let recentPlaybackControl = { action: '', at: 0 };
    let activeChannelStatus = { channel: '', offlineOrRaid: false };
    let viewerRaidFrom = '';
    const playerPresentationRecovery = { attempted: false, viewerInteracted: false, lastResult: '' };
    let screenWakeLock = null;
    let wakeLockPending = false;
    let suppressedSubscriptionPromoCount = 0;
    let lastPromoScanAt = 0;
    let browserBackgroundSince = 0;
    let browserForegroundRestoredAt = 0;
    let categorySlugCache = {};

    function resetViewingAccount(account) {
      viewingAccount = account;
      viewingVideo = null;
      videoMountedDuringPause = false;
      recentPlaybackControl = { action: '', at: 0 };
      activeChannelStatus = { channel: '', offlineOrRaid: false };
      viewerRaidFrom = '';
    }

    function watchingLogin() {
      const parts = location.pathname.split("/").filter(Boolean);
      if (!parts.length || RESERVED.has(parts[0].toLowerCase())) return "";
      return parts[0].toLowerCase();
    }

    function isTrustedTwitchUrl(url) {
      try {
        const parsed = new URL(url, location.href);
        const host = parsed.hostname.toLowerCase();
        return parsed.protocol === "https:" && (host === "twitch.tv" || host === "www.twitch.tv" || host === "player.twitch.tv" || host === "embed.twitch.tv" || host.endsWith(".twitch.tv"));
      } catch (_) {
        return false;
      }
    }

    function twitchChannelHref(url) {
      if (!isTrustedTwitchUrl(url)) return "";
      try {
        const parsed = new URL(url, location.href);
        const parts = parsed.pathname.split("/").filter(Boolean);
        if (parts.length !== 1) return "";
        const login = parts[0].toLowerCase();
        if (!login || RESERVED.has(login)) return "";
        return parsed.href;
      } catch (_) {
        return "";
      }
    }

    function streamLoginFromUrl(url) {
      const href = twitchChannelHref(url);
      if (!href) return "";
      try {
        return new URL(href).pathname.split("/").filter(Boolean)[0]?.toLowerCase() || "";
      } catch (_) {
        return "";
      }
    }

    function currentDirectorySlug() {
      const match = location.pathname.match(/^\/directory\/category\/([^/?#]+)/i);
      return match ? decodeURIComponent(match[1]).toLowerCase() : "";
    }

    function isDirectoryCategoryPage() {
      return location.pathname.toLowerCase().startsWith("/directory/category/");
    }

    function streamViewerCount(value) {
      if (value === null || value === undefined || value === "") return null;
      const parsed = Number(value);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
    }

    function normalizedGameSlug(value) {
      return cleanText(value)
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/&/g, "and")
        .replace(/['’ʼ]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    }

    function categorySlugFromUrl(url) {
      try {
        const parsed = new URL(url, location.href);
        const host = parsed.hostname.toLowerCase();
        if (
          parsed.protocol !== "https:" ||
          !(host === "twitch.tv" || host === "www.twitch.tv" || host.endsWith(".twitch.tv"))
        ) return "";
        const match = parsed.pathname.match(/^\/directory\/category\/([^/?#]+)/i);
        return match ? decodeURIComponent(match[1]).toLowerCase() : "";
      } catch (_) {
        return "";
      }
    }

    function loadCategorySlugCache() {
      try {
        const parsed = store.kept.get('categorySlugs', {});
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
        let changed = false;
        for (const [game, slug] of Object.entries(parsed)) {
          if (EXCLUDED_CAMPAIGN_NAMES.has(normalizeGameName(game)) || EXCLUDED_CATEGORY_SLUGS.has(normalizedGameSlug(slug))) {
            delete parsed[game];
            changed = true;
          }
        }
        if (changed) store.kept.set('categorySlugs', parsed);
        return parsed;
      } catch (_) {
        return {};
      }
    }

    const saveCategorySlugCache = () => store.kept.set('categorySlugs', categorySlugCache);

    function expectedCategorySlugCandidates(gameName) {
      const gameKey = normalizeGameName(gameName);
      const candidates = new Set();
      const fallback = normalizedGameSlug(gameName);
      const alias = normalizedGameSlug(CATEGORY_SLUG_ALIASES[gameKey] || "");
      if (fallback) candidates.add(fallback);
      if (alias) candidates.add(alias);
      return candidates;
    }

    function categorySlugCoversGame(gameName, slug) {
      const normalized = normalizedGameSlug(slug);
      return Boolean(normalized && expectedCategorySlugCandidates(gameName).has(normalized));
    }

    function suppliedCategorySlugMatchesGame(gameName, slugOrUrl) {
      const slug = categorySlugFromUrl(slugOrUrl) || normalizedGameSlug(slugOrUrl);
      if (!slug) return false;
      if (categorySlugCoversGame(gameName, slug)) return true;
      const learned = categorySlugCache[normalizeGameName(gameName)];
      return Boolean(learned && learned === slug);
    }

    function campaignGameSlugFallback(dropOrGame) {
      if (!dropOrGame || typeof dropOrGame !== "object") return "";
      const gameId = cleanText(dropOrGame.gameId || dropOrGame.game?.id || "");
      const gameName = cleanText(
        typeof dropOrGame.game === "string"
          ? dropOrGame.game
          : dropOrGame.game?.displayName || dropOrGame.game?.name || ""
      );
      if (!gameId || !gameName || EXCLUDED_CAMPAIGN_NAMES.has(normalizeGameName(gameName))) return "";
      const slug = normalizedGameSlug(gameName);
      return slug && !EXCLUDED_CATEGORY_SLUGS.has(slug) ? slug : "";
    }

    function rememberCategorySlug(gameName, slugOrUrl, source = "observed") {
      const gameKey = normalizeGameName(gameName);
      const slug = categorySlugFromUrl(slugOrUrl) || normalizedGameSlug(slugOrUrl);
      if (!gameKey || !slug) return "";
      if (EXCLUDED_CAMPAIGN_NAMES.has(gameKey) || EXCLUDED_CATEGORY_SLUGS.has(slug)) {
        if (categorySlugCache[gameKey]) {
          delete categorySlugCache[gameKey];
          saveCategorySlugCache();
        }
        logActivity("category-route-rejected", "Rejected excluded Twitch category", { game: gameName, slug, source });
        return "";
      }

      const trustedObservedSource = ["twitch-link", "active-stream", "canonical-alias", "twitch-gql"].includes(source);
      if (!trustedObservedSource && !suppliedCategorySlugMatchesGame(gameName, slug)) {
        logActivity("category-route-rejected", "Rejected mismatched category slug", {
          game: gameName,
          slug,
          source,
        });
        return "";
      }

      const existing = cleanText(categorySlugCache[gameKey] || "");
      if (
        existing &&
        source === "twitch-campaign-game-id" &&
        (existing === slug || existing.startsWith(`${slug}-`))
      ) {
        return existing;
      }

      if (categorySlugCache[gameKey] !== slug) {
        categorySlugCache[gameKey] = slug;
        saveCategorySlugCache();
        logActivity("category-route", `Learned category slug for ${gameName}`, {
          game: gameName,
          slug,
          source,
        });
      }
      return slug;
    }

    function findObservedCategorySlug(gameName) {
      const wanted = normalizeGameName(gameName);
      if (!wanted) return "";

      const links = [
        document.querySelector('[data-a-target="stream-game-link"]'),
        ...document.querySelectorAll('a[href*="/directory/category/"]'),
      ].filter(Boolean);

      for (const link of links) {
        const text = cleanText(
          link.textContent ||
          link.getAttribute?.("aria-label") ||
          link.getAttribute?.("title") ||
          "",
        );
        if (!text || !gameNamesMatch(gameName, text)) continue;

        const slug = categorySlugFromUrl(link.href);
        if (slug) return rememberCategorySlug(gameName, slug, "twitch-link");
      }
      return "";
    }

    function resolveCategorySlug(dropOrGame) {
      const gameName = typeof dropOrGame === "string"
        ? cleanText(dropOrGame)
        : cleanText(dropOrGame?.game || "");

      if (!gameName) return "";

      const gameKey = normalizeGameName(gameName);
      if (EXCLUDED_CAMPAIGN_NAMES.has(gameKey)) return "";

      // Known Twitch routes must win over shortened campaign slugs and cached
      // name-derived routes, otherwise the same invalid directory repeats.
      const alias = cleanText(CATEGORY_SLUG_ALIASES[gameKey] || "");
      if (alias) {
        rememberCategorySlug(gameName, alias, "canonical-alias");
        return normalizedGameSlug(alias);
      }

      // A campaign-supplied category takes precedence over links on the current
      // stream, which may belong to a different edition of the same game.
      const supplied = typeof dropOrGame === "object"
        ? cleanText(dropOrGame?.gameSlug || "")
        : "";
      if (supplied && suppliedCategorySlugMatchesGame(gameName, supplied)) {
        const resolved = normalizedGameSlug(supplied);
        if (resolved) rememberCategorySlug(gameName, resolved, "twitch-gql");
        return resolved;
      }

      const cached = normalizedGameSlug(categorySlugCache[gameKey] || "");
      if (cached && !EXCLUDED_CATEGORY_SLUGS.has(cached)) return cached;

      const observed = findObservedCategorySlug(gameName);
      if (observed) return observed;

      if (supplied) {
        logActivity("category-route-rejected", "Ignored stale supplied category slug", {
          game: gameName,
          suppliedSlug: supplied,
        });
      }

      const gameIdFallback = campaignGameSlugFallback(dropOrGame);
      if (gameIdFallback) {
        rememberCategorySlug(gameName, gameIdFallback, "twitch-campaign-game-id");
        logActivity("category-route", "Derived category slug from Twitch campaign game ID", {
          game: gameName,
          gameId: dropOrGame?.gameId || dropOrGame?.game?.id || null,
          slug: gameIdFallback,
        });
        return gameIdFallback;
      }

      // Games whose Twitch slug is the name itself (Minecraft) should not wait
      // for a directory link. Keep alias-backed names like Delta Force on the
      // canonical slug instead of inventing a shorter route.
      const derived = normalizedGameSlug(gameName);
      if (derived && !alias && !EXCLUDED_CATEGORY_SLUGS.has(derived) && categorySlugCoversGame(gameName, derived)) {
        rememberCategorySlug(gameName, derived, "normalized-name");
        return derived;
      }

      logActivity("category-route-rejected", "No verified Twitch category slug available", { game: gameName });
      return "";
    }
    function normalizeDropsMarkerText(value) {
      const text = cleanText(value);
      if (!text) return "";
      try {
        return text
          .normalize("NFKD")
          .replace(/\p{M}+/gu, "")
          .toLowerCase()
          .replace(/[^\p{L}\p{N}]+/gu, " ")
          .trim();
      } catch (_) {
        return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      }
    }

    function textLooksLikeDropsMarker(value) {
      const normalized = normalizeDropsMarkerText(value);
      if (!normalized || normalized.length > 48) return false;
      // "Drops" is Twitch's product name in localized UI. The status word after it
      // may be translated, so accept one or two short words after Drop/Drops.
      return /^drops?(?:\s+[\p{L}\p{N}-]+){0,2}$/u.test(normalized);
    }

    function elementLooksLikeDropsMarker(node) {
      if (!node || node.nodeType !== 1) return false;
      const attrs = [
        node.getAttribute?.("data-a-target"),
        node.getAttribute?.("data-test-selector"),
        node.getAttribute?.("aria-label"),
        node.getAttribute?.("href"),
      ].filter(Boolean).join(" ");
      if (/drop/i.test(attrs)) return true;

      const text = cleanText(node.textContent);
      if (!textLooksLikeDropsMarker(text)) return false;

      const tagName = String(node.tagName || "").toLowerCase();
      if (tagName === "a" || tagName === "button") return true;
      if (node.getAttribute?.("role") === "button" || node.getAttribute?.("role") === "link") return true;

      const markerAncestor = node.closest?.(
        'a[href*="/tags/" i], a[href*="/directory/all/tags/" i], [data-a-target*="tag" i], [data-test-selector*="tag" i], [aria-label*="tag" i]',
      );
      if (markerAncestor) return true;

      // Twitch sometimes renders tags as simple leaf spans/divs with no stable tag
      // attribute. Only allow the short, standalone label itself, never card/title text.
      return !node.children?.length && text.length <= 48;
    }

    function streamHasDropsEnabledTag(root = null) {
      const scope = root || document.querySelector("#live-channel-stream-information");
      if (!scope) return false;
      if (scope.querySelector?.(
        '[data-a-target*="drop" i], [data-test-selector*="drop" i], [aria-label*="drop" i], a[href*="/tags/" i][href*="drop" i], a[href*="/directory/all/tags/" i][href*="drop" i]',
      )) return true;
      for (const node of scope.querySelectorAll?.("a, span, p, div, button, [role='button'], [role='link']") || []) {
        if (elementLooksLikeDropsMarker(node)) return true;
      }
      return false;
    }

    function readStreamInfo() {
      const root = document.querySelector("#live-channel-stream-information");
      const login = watchingLogin();
      if (!root || !login) {
        return {
          channelName: login || "",
          title: "",
          game: "",
          gameSlug: "",
          gameCategoryUrl: "",
          viewers: "",
          uptime: "",
          dropsEnabled: false,
          live: false,
        };
      }
      const channelName = cleanText(root.querySelector("h1.tw-title, h1")?.textContent) || login;
      const title = cleanText(document.querySelector('[data-a-target="stream-title"]')?.textContent);
      // A Streaming Together session can show the collaboration label and every
      // participant's category. The label is not a game, and the stream belongs
      // to the target game when any shown category matches it.
      const gameLinks = [...new Set([
        ...document.querySelectorAll('[data-a-target="stream-game-link"]'),
        ...root.querySelectorAll('a[href*="/directory/category/"], a[href*="/directory/game/"]'),
      ])]
        .map((link) => ({ name: cleanText(link.textContent), href: link.href || "" }))
        .filter((link) => link.name && !STREAMING_TOGETHER_LABEL.test(link.name));
      const wanted = cleanText(wantedGame());
      const gameLink = (wanted && gameLinks.find((link) => gameNamesMatch(wanted, link.name))) || gameLinks[0] || null;
      const game = gameLink?.name || "";
      const games = [...new Set(gameLinks.map((link) => link.name))];
      const gameCategoryUrl = gameLink?.href || "";
      const gameSlug = categorySlugFromUrl(gameCategoryUrl);
      if (game && gameSlug) rememberCategorySlug(game, gameSlug, "active-stream");
      const viewers = cleanText(document.querySelector('[data-a-target="animated-channel-viewers-count"]')?.textContent);
      const uptime = cleanText(document.querySelector('.live-time span[aria-hidden="true"]')?.textContent);
      const dropsEnabled = streamHasDropsEnabledTag(root);
      const offlineRoot = Boolean(document.querySelector(OFFLINE_ROOT_SELECTOR) && !document.querySelector(LIVE_ROOT_SELECTOR));
      const indicators = [...root.querySelectorAll(STATUS_INDICATOR_SELECTOR)];
      const statusText = indicators.map(node => cleanText(node.textContent));
      const indicatorOffline = statusText.some(text => /^(?:offline|rerun|vod|last live)\b/i.test(text));
      const liveRoot = Boolean(document.querySelector(LIVE_ROOT_SELECTOR) || (viewers && uptime));
      const live = offlineRoot || indicatorOffline ? false
        : liveRoot || statusText.some(text => /^live$/i.test(text)) ? true
          : indicators.length ? null : false;
      activeChannelStatus = { channel: login, offlineOrRaid: offlineRoot || indicatorOffline || Boolean(streamVideoElement()?.ended || document.querySelector(RAID_DOM_SELECTOR)) };
      return { channelName, title, game, games, gameSlug, gameCategoryUrl, viewers, uptime, dropsEnabled, live };
    }

    function closestDirectoryStreamCard(link) {
      if (!link) return null;

      const direct = link.closest(
        'article, [role="listitem"], li, [data-a-target*="preview-card"], [data-test-selector*="preview-card"], [class*="preview-card"]',
      );
      if (direct && streamHasDropsEnabledTag(direct)) return direct;

      let node = link.parentElement;
      let best = direct || node;
      for (let depth = 0; node && depth < 9; depth += 1, node = node.parentElement) {
        if (node.matches?.('main, [role="main"]')) break;

        const channelLinks = node.querySelectorAll?.(
          'a[data-a-target="preview-card-channel-link"][href], a[data-test-selector*="channel-link"][href]',
        ) || [];
        if (channelLinks.length !== 1) continue;

        const hasCategory = Boolean(node.querySelector?.(
          'a[href*="/directory/category/"], a[href*="/directory/game/"]',
        ));
        const text = cleanText(node.textContent || "");
        const hasLiveSignal = Boolean(
          node.querySelector?.('[data-a-target*="live"], [data-test-selector*="live"], [aria-label*="Live" i]') ||
          /\bLIVE\b/i.test(text) ||
          /[\d,.]+\s*(?:viewers?|watching)\b/i.test(text)
        );
        const hasDropsSignal = streamHasDropsEnabledTag(node);

        if (hasCategory || hasLiveSignal || hasDropsSignal) best = node;
        if (hasDropsSignal && hasLiveSignal) return node;
      }
      return best || link.parentElement;
    }

    function streamCandidateIsPromoted(card, link = null) {
      const promotedSelector = [
        '.side-nav-card__link--promoted-followed',
        '[data-a-target*="promoted" i]',
        '[data-a-target*="sponsored" i]',
        '[data-a-target*="advertisement" i]',
        '[data-test-selector*="promoted" i]',
        '[data-test-selector*="sponsored" i]',
        '[data-test-selector*="advertisement" i]',
        '[class*="promoted" i]',
        '[class*="sponsored" i]',
        '[class*="advertisement" i]',
      ].join(",");

      if (link?.matches?.(promotedSelector) || link?.closest?.(promotedSelector)) return true;
      if (card?.matches?.(promotedSelector) || card?.querySelector?.(promotedSelector)) return true;

      const badgeNodes = card?.querySelectorAll?.(
        '[aria-label], [title], [data-a-target], [data-test-selector], span, p, div'
      ) || [];
      for (const node of badgeNodes) {
        if (node.children?.length) continue;
        const label = cleanText(
          node.getAttribute?.("aria-label") ||
          node.getAttribute?.("title") ||
          node.textContent ||
          ""
        );
        if (/^(?:sponsored|promoted|advertisement|ad)$/i.test(label)) return true;
      }
      return false;
    }

    const directoryLinks = 'a[data-a-target="preview-card-channel-link"], a[data-test-selector*="channel-link"], a[data-a-target="preview-card-title-link"], a[data-a-target="preview-card-image-link"]';
    let lastDirectoryTail = '', lastDirectoryScroll = 0;
    function revealDirectoryCards() {
      if (document.hidden || !isDirectoryCategoryPage()) return;
      const root = document.querySelector('main, [role="main"]');
      const links = root?.querySelectorAll(directoryLinks);
      const tail = links?.[links.length - 1];
      if (!tail || !twitchChannelHref(tail.href) || !tail.getClientRects().length) return;
      const id = location.pathname + ':' + tail.href;
      if (id === lastDirectoryTail || Date.now() - lastDirectoryScroll < 5000) return;
      lastDirectoryTail = id;
      lastDirectoryScroll = Date.now();
      tail.scrollIntoView({ block: 'end', behavior: 'instant' });
    }

    function collectDirectoryStreamCandidates(gameName, gameSlug = "", excludedStreams = []) {
      const wantedGame = normalizeGameName(gameName);
      const wantedSlug = resolveCategorySlug({ game: gameName, gameSlug });
      const pageSlug = currentDirectorySlug();
      const pageIsTargetCategory = Boolean(
        isDirectoryCategoryPage() &&
        wantedSlug &&
        (pageSlug === wantedSlug || pageSlug.includes(wantedSlug) || wantedSlug.includes(pageSlug))
      );
      const excluded = new Set(
        (excludedStreams || []).map((login) => cleanText(login).toLowerCase()).filter(Boolean),
      );
      const candidates = [];
      const seen = new Set();
      const scanAt = Date.now();

      const links = document.querySelectorAll(directoryLinks);

      for (const link of links) {
        const href = twitchChannelHref(link.href);
        if (!href) continue;
        const login = streamLoginFromUrl(href);
        if (!login || excluded.has(login) || seen.has(login)) continue;
        const card = closestDirectoryStreamCard(link);

        if (streamCandidateIsPromoted(card, link)) {
          logActivity("stream-candidate-rejected", "Ignored promoted or sponsored Twitch placement", {
            stream: login,
            game: gameName || null,
            source: "category",
          });
          continue;
        }

        const text = cleanText(card?.textContent);
        const normalizedText = normalizeGameName(text);
        const hasDropsTag = streamHasDropsEnabledTag(card);

        const gameMatches =
          pageIsTargetCategory ||
          !wantedGame ||
          !normalizedText ||
          normalizedText.includes(wantedGame);

        if (!gameMatches) continue;
        seen.add(login);
        const viewerMatch = text.match(/([\d,.]+)\s*(?:viewers?|watching)/i);
        const viewers = viewerMatch ? streamViewerCount(viewerMatch[1].replace(/,/g, "")) : null;
        candidates.push({
          login,
          href,
          label: login,
          viewers,
          dropsTagged: hasDropsTag,
          game: gameName,
          gameSlug: wantedSlug,
          seenAt: scanAt,
          visibleInCategory: true,
        });
      }

      // Ordering is the planner's (classifyStreams).
      return candidates;
    }
    function browserAttentionSnapshot(now = Date.now()) {
      const visibilityState = document.visibilityState || (document.hidden ? 'hidden' : 'visible');
      let documentFocused = !document.hidden;
      try {
        if (typeof document.hasFocus === 'function') documentFocused = document.hasFocus();
      } catch (_) {}
      const backgrounded = Boolean(document.hidden || !documentFocused);

      if (backgrounded) {
        if (!browserBackgroundSince) browserBackgroundSince = now;
      } else if (browserBackgroundSince) {
        browserBackgroundSince = 0;
        browserForegroundRestoredAt = now;
      }

      const foregroundGraceRemainingMs = !backgrounded && browserForegroundRestoredAt
        ? Math.max(0, FOREGROUND_REVALIDATION_GRACE_MS - (now - browserForegroundRestoredAt))
        : 0;

      return {
        visibilityState,
        documentFocused,
        backgrounded,
        backgroundSince: browserBackgroundSince,
        foregroundRestoredAt: browserForegroundRestoredAt,
        foregroundGraceRemainingMs,
      };
    }
    function muteOpenedStreamsEnabled() {
      currentSettings = readSettings(); // a stale tab sees the saved opt-out
      if (!settings.muteRestarted) writeSession(MUTE_PENDING_KEY, null);
      return Boolean(settings.muteRestarted);
    }

    function requestMuteAfterNavigation(reason = "automatic-routing") {
      if (!muteOpenedStreamsEnabled()) return;
      writeSession(MUTE_PENDING_KEY, {
        at: Date.now(),
        reason: String(reason || ""),
        expiresAt: Date.now() + MUTE_PENDING_MS,
      });
    }

    function mutePendingSnapshot(now = Date.now()) {
      const pending = readSession(MUTE_PENDING_KEY, null);
      if (!pending) return null;
      if (Number(pending.expiresAt || 0) <= now || isAhead(pending.at, now)) {
        writeSession(MUTE_PENDING_KEY, null);
        return null;
      }
      return pending;
    }

    function twitchMuteControl() {
      return document.querySelector(
        '[data-a-target="player-mute-unmute-button"], button[aria-label^="Mute"], button[aria-label^="Unmute"]',
      );
    }

    function streamVideoElement() {
      return document.querySelector("video");
    }

    function playerPresentationSnapshot() {
      const video = streamVideoElement();
      const root = video?.closest('[data-a-player-state="mini"]');
      const bounds = video?.getBoundingClientRect();
      return { mode: document.fullscreenElement ? 'fullscreen' : document.pictureInPictureElement ? 'browser-pip' : root ? 'twitch-mini' : video ? 'channel' : 'missing',
        width: Math.round(bounds?.width || 0), height: Math.round(bounds?.height || 0),
        expandControl: Boolean(root?.querySelector('button[aria-label="Expand Player"]')),
        recovery: {...playerPresentationRecovery} };
    }

    function restoreChannelPlayer(explicit = false) {
      const login = watchingLogin();
      if (!login || location.pathname.toLowerCase().replace(/\/$/, '') !== '/' + login.toLowerCase()) return false;
      if (document.fullscreenElement || document.pictureInPictureElement) return false;
      if (!explicit && (!settings.restoreChannelPlayer || playerPresentationRecovery.attempted || playerPresentationRecovery.viewerInteracted || Date.now() - PAGE_STARTED_AT > 30000 || document.hidden || viewingIntent.snapshot().paused)) return false;
      const mini = streamVideoElement()?.closest('[data-a-player-state="mini"]');
      if (!mini) return false;
      // Observed in Twitch's public player UI: this control restores the anchored player.
      // It is deliberately scoped to the mini-player, not a generic expand/fullscreen button.
      const expand = mini.querySelector('button[aria-label="Expand Player"]');
      if (!expand || expand.disabled || !expand.getClientRects().length) {playerPresentationRecovery.lastResult='expand-control-unavailable';return false;}
      playerPresentationRecovery.attempted = true;
      try { expand.click(); playerPresentationRecovery.lastResult='expand-requested';
        logActivity('playback','Requested normal channel player',{reason:explicit?'user-restore-channel-player':'mini-player-on-arrival'});return true;
      } catch (_) {playerPresentationRecovery.lastResult='expand-failed';return false;}
    }

    function streamVideoIsPlaying(video = streamVideoElement()) {
      return Boolean(video && !video.paused && !video.ended && video.readyState > 1);
    }

    function playbackNeedsInput() {
      return Boolean(blockedVideo && blockedVideo === streamVideoElement() && blockedVideo.paused && !blockedVideo.ended && !blockedVideo.error);
    }

    function playbackRecovering() {
      const video = streamVideoElement(), attempt = viewingIntent.snapshot();
      // Allow the intent's 30-second retry interval plus one heartbeat before rotating streams.
      return Boolean(video?.paused && !video.ended && !video.error && attempt.lastRecoveryAt && Date.now() - attempt.lastRecoveryAt < 35000);
    }

    function ensureStreamPlaying(explicit = false) {
      if (sitePaused()) return;
      if (!watchingLogin()) return false;
      syncViewingContext();
      const video = streamVideoElement();
      if (!video?.paused || video.ended || video.error || video.readyState < 1 || (!explicit && playbackNeedsInput())) return false;
      // Gates remain Twitch/user decisions. A paused or unknown player is never
      // interpreted as authorization to start playback or open another stream.
      if (!viewingIntent.takeRecovery(explicit)) return false;
      if (explicit) {
        videoMountedDuringPause = false;
        recentPlaybackControl = { action: 'resume', at: Date.now() };
      }
      const attempt = viewingIntent.snapshot();
      const rejected = error => {
        const current = viewingIntent.snapshot();
        if (video !== streamVideoElement() || attempt.generation !== current.generation || attempt.lastRecoveryAt !== current.lastRecoveryAt ||
          current.pauseReason === 'viewer' || !video.paused || video.ended || video.error) return;
        const reason = ['AbortError', 'NotAllowedError', 'NotSupportedError'].includes(error?.name) ? error.name : 'player-rejected';
        const needsInput = reason === 'NotAllowedError' || reason === 'NotSupportedError' || current.recoveryAttempts >= 3;
        // Only a refusal of the viewer's own Resume asks for a tap; an automatic nudge that is refused is just logged.
        if (needsInput && explicit) blockedVideo = video;
        logActivity('playback', needsInput ? 'Player needs attention' : 'Playback request interrupted', { reason, attempt: current.recoveryAttempts });
        refreshViewingControls();
      };
      try {
        const playing = video.play();
        logActivity('playback', 'Requested playback resume', { reason: explicit ? 'user-resume' : 'authorized-recovery' });
        if (playing && typeof playing.then === 'function') playing.then(() => { if (!explicit) logActivity('playback', 'Player accepted the play request'); }, rejected);
        return true;
      } catch (error) {
        rejected(error);
        return false;
      }
    }

    // Twitch starts its own player. Dropper asks a player it manages to play at most once, and only after it has
    // sat loaded and paused for 20 seconds: a request during loading was refused on iPad and then treated as a
    // pause (2026-11-19). A refusal changes nothing; the Resume button still asks at once.
    const PAUSED_NUDGE_AFTER_MS = 20 * 1000;
    let nudgeVideo = null, nudgePausedSince = 0;
    const nudgedVideos = new WeakSet();
    function nudgeSettledPausedPlayer(now = Date.now()) {
      const video = watchingLogin() ? streamVideoElement() : null;
      const settled = Boolean(video && video.paused && !video.ended && !video.error && video.readyState >= 2);
      if (!settled || video !== nudgeVideo) { nudgeVideo = settled ? video : null; nudgePausedSince = settled ? now : 0; return false; }
      if (now - nudgePausedSince < PAUSED_NUDGE_AFTER_MS || nudgedVideos.has(video)) return false;
      nudgedVideos.add(video);
      return ensureStreamPlaying();
    }

    // Twitch unloads a muted player when its tab goes to the background, and watch credit stops with it (seen live
    // in Desktop Vivaldi, 2026-11-20; an unmuted player keeps playing). On desktop Chromium a stream Dropper opened
    // is therefore silenced instead of muted: Twitch's own volume at its lowest step and unmuted, the video element
    // at zero. Other browsers keep the mute, because unmuting without a tap can pause their player.
    const SILENCED_TWITCH_VOLUME = '0.01';
    let silenced = false;
    function silencesInsteadOfMuting() {
      const agent = navigator.userAgentData;
      return Boolean(agent && !agent.mobile && agent.brands?.some(item => /Chromium/i.test(item.brand)));
    }
    const twitchVolumeSlider = () => document.querySelector('[data-a-target="player-volume-slider"]');
    function silenceStream(video) {
      const slider = twitchVolumeSlider(), button = twitchMuteControl();
      if (!video || !slider || !button) return false;
      try {
        if (slider.value !== SILENCED_TWITCH_VOLUME) {
          Object.getOwnPropertyDescriptor(Object.getPrototypeOf(slider), 'value').set.call(slider, SILENCED_TWITCH_VOLUME);
          slider.dispatchEvent(new Event('input', { bubbles: true }));
          slider.dispatchEvent(new Event('change', { bubbles: true }));
        }
        // Twitch labels the control for the action it will take: "Unmute" means currently muted.
        if (/^unmute/i.test(cleanText(button.getAttribute('aria-label') || button.textContent || ''))) button.click();
        video.volume = 0;
      } catch (_) { return false; }
      return true;
    }
    // Twitch sets its own volume on the element again when the player changes; the viewer moving Twitch's volume
    // or muting takes the player back.
    function keepSilenced() {
      if (!silenced) return;
      const video = streamVideoElement();
      if (!video) return;
      if (video.muted || twitchVolumeSlider()?.value !== SILENCED_TWITCH_VOLUME) { silenced = false; writeSession(MUTE_PENDING_KEY, null); return; }
      if (video.volume !== 0) { try { video.volume = 0; } catch (_) { /* ignore */ } }
    }

    function ensureStreamMuted() {
      if (sitePaused()) return;
      keepSilenced();
      if (!muteOpenedStreamsEnabled()) return false;
      const pending = mutePendingSnapshot();
      if (!pending) return false;
      if (!watchingLogin()) return false;

      const video = document.querySelector("video");
      if (silencesInsteadOfMuting() && silenceStream(video)) {
        if (!silenced) logActivity('playback', 'Silenced a Dropper-opened stream', { reason: 'mute-opened-streams-enabled' });
        silenced = true;
        // Keep the pending window briefly so Twitch's own start-up volume can be answered.
        if (Date.now() - Number(pending.at || 0) > 12000) writeSession(MUTE_PENDING_KEY, null);
        return true;
      }
      let changed = false;
      if (video && !video.muted) {
        try {
          video.muted = true;
          changed = true;
        } catch (_) { /* ignore */ }
      }

      const button = twitchMuteControl();
      const label = cleanText(button?.getAttribute("aria-label") || button?.textContent || "").toLowerCase();
      // Twitch labels the control for the action it will take: "Mute" means currently unmuted.
      if (button && /^mute\b/.test(label)) {
        try {
          button.click();
          changed = true;
        } catch (_) { /* ignore */ }
      }

      if (video?.muted) {
        // Keep the pending window briefly so Twitch's autoplay unmute can be re-applied.
        if (Date.now() - Number(pending.at || 0) > 12000) writeSession(MUTE_PENDING_KEY, null);
      }
      if (changed) logActivity('playback', 'Muted a Dropper-opened stream', { reason: 'mute-opened-streams-enabled' });
      return changed;
    }

    async function syncScreenWakeLock() {
      const shouldHold = Boolean(!sitePaused() && settings.keepTabActive && !document.hidden && watchingLogin() && streamVideoIsPlaying() && !viewingIntent.snapshot().paused);
      if (!shouldHold) {
        const lock = screenWakeLock; screenWakeLock = null;
        try { await lock?.release(); } catch (_) {}
        return;
      }
      if (screenWakeLock || wakeLockPending || !navigator.wakeLock?.request) return;
      wakeLockPending = true;
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (!sitePaused() && settings.keepTabActive && !document.hidden && streamVideoIsPlaying() && !viewingIntent.snapshot().paused) {
          screenWakeLock = lock;
          lock.addEventListener('release', () => { if (screenWakeLock === lock) screenWakeLock = null; }, { once: true });
        } else await lock.release();
      } catch (_) { /* Unsupported or denied wake locks never affect playback. */ }
      finally { wakeLockPending = false; }
    }
    function viewingArrival(login, now) {
      if (!login) return '';
      const selected = readSession(VIEWING_SELECTION_KEY, null);
      if (selected?.channel === login && selected.until > now) return 'viewer-link';
      const requested = readSession(VIEWING_NAVIGATION_KEY, null);
      if (requested?.channel === login && requested.until > now) return 'dropper-navigation';
      if (!isAutomationTab()) return '';
      const saved = store.session.get('viewingIntent', null);
      if (saved && (saved.account !== storageAccountLogin() || (saved.channel === login && saved.paused && saved.pauseReason !== 'unknown'))) return '';
      if (saved?.channel === login && saved.manualStream && saved.arrivalSource !== 'unclassified-arrival') return '';
      const route = store.session.get('controller', null);
      const reloaded = performance.getEntriesByType('navigation')[0]?.type === 'reload';
      if (settings.findNextStream && reloaded && saved?.channel === login && saved.arrivalSource === 'unclassified-arrival') return 'restored-switching-tab';
      if (settings.findNextStream && ['open-stream', 'verify', 'earning', 'waiting'].includes(route?.state)) {
        if (route.stream === login) return 'dropper-navigation';
        const current = typeof viewingIntent !== 'undefined' ? viewingIntent.snapshot() : null;
        const inPageFromRoute = Boolean(
          current?.channel &&
          current.channel !== login &&
          current.account === storageAccountLogin() &&
          current.manualStream === false &&
          (!current.paused || current.pauseReason !== 'viewer') &&
          String(route?.stream || '').trim().toLowerCase() === current.channel
        );
        const twitchRaidOrOffline = inPageFromRoute && (
          new URL(location.href).searchParams.get('referrer')?.toLowerCase() === 'raid' ||
          (activeChannelStatus.channel === current.channel && activeChannelStatus.offlineOrRaid) ||
          gqlOfflineConfirmed(route, now)
        );
        if (twitchRaidOrOffline && viewerRaidFrom !== current.channel) return 'dropper-navigation';
      }
      return settings.resumeSessionOnRestart && saved?.channel === login && saved.manualStream === false ? 'dropper-navigation' : '';
    }

    // Every change of the playback hold is logged with what caused it, so a diagnostic shows why Dropper says Paused.
    // What the player reads, logged when it changes (at most every 5 seconds), so a report shows the readings
    // themselves and not only what Dropper made of them.
    let readingLoggedAt = 0;
    function noteReadingChange(before, source) {
      const after = viewingIntent.snapshot();
      if (before?.playback === after.playback || ![before?.playback, after.playback].includes('paused') || Date.now() - readingLoggedAt < 5000) return;
      readingLoggedAt = Date.now();
      const video = streamVideoElement();
      logActivity('playback', after.playback === 'paused' ? 'Player reads paused' : `Player reads ${after.playback}`, { source, was: before?.playback || '', readyState: video?.readyState ?? null, muted: video ? Boolean(video.muted) : null, hidden: Boolean(document.hidden), manualStream: Boolean(after.manualStream) });
    }
    function notePauseChange(before, source) {
      noteReadingChange(before, source);
      const after = viewingIntent.snapshot();
      if (Boolean(before?.paused) === Boolean(after.paused)) return;
      logActivity('playback', after.paused ? 'Playback marked paused' : 'Playback hold cleared', { source, reason: after.pauseReason || before?.pauseReason || '', remounted: videoMountedDuringPause });
    }

    function syncViewingContext() {
      const before = viewingIntent.snapshot();
      const account = storageAccountLogin();
      if (viewingAccount !== account) resetViewingAccount(account);
      const login = watchingLogin() || '';
      const arrivalSource = viewingArrival(login, Date.now());
      const automaticArrival = arrivalSource === 'dropper-navigation' || arrivalSource === 'restored-switching-tab';
      const changed = viewingIntent.context(account, login, automaticArrival, arrivalSource);
      if (changed) {
        viewingVideo = null;
        recentPlaybackControl = { action: '', at: 0 };
        viewerRaidFrom = '';
      }
      const video = login ? streamVideoElement() : null;
      if (video !== viewingVideo) {
        blockedVideo = null;
        viewingVideo = video;
        videoMountedDuringPause = viewingIntent.snapshot().paused;
      }
      if (!video) viewingIntent.observe('unknown');
      else if (video.ended) viewingIntent.observe('ended');
      else if (video.error) viewingIntent.observe('error');
      else if (video.paused) {
        // A paused reading is the viewer's hold only on a stream they opened themselves. On a stream Dropper
        // manages it is an observation: loading, an ad changeover or the browser, never a reason to hold or leave
        // (iPad, 2026-11-19: Twitch credited minutes throughout). A hold nobody asked for is dropped.
        const held = viewingIntent.snapshot();
        if (held.manualStream) viewingIntent.pause(false);
        else {
          if (held.paused && held.pauseReason !== 'viewer') viewingIntent.resume();
          viewingIntent.observe('paused');
        }
      } else {
        blockedVideo = null;
        const held = viewingIntent.snapshot();
        const explicitResume = recentPlaybackControl.action === 'resume' && Date.now() - recentPlaybackControl.at < 1500;
        if (held.paused && held.pauseReason === 'viewer' && !explicitResume) {
          // The viewer's own pause stays recorded, but Dropper never pauses the player itself: a player Twitch
          // restarts keeps playing.
          viewingIntent.observe(video.readyState > 1 ? 'playing' : 'buffering');
        } else if (held.paused && video.readyState > 1) {
          // A pause nobody asked for (a stall, an ad changeover) ends when the same player is seen playing, even if
          // the browser sent no playing event (iPad Safari, 2026-11-19).
          viewingIntent.resume({ explicit: explicitResume });
        } else viewingIntent.observe(video.readyState > 1 ? 'playing' : 'buffering');
      }
      notePauseChange(before, 'player-check');
      return viewingIntent.snapshot();
    }

    function noteRequestedViewingNavigation(target) {
      const channel = streamLoginFromUrl(target) || '';
      removeSession(VIEWING_SELECTION_KEY);
      if (channel) writeSession(VIEWING_NAVIGATION_KEY, { channel, until: Date.now() + 30000 });
      else removeSession(VIEWING_NAVIGATION_KEY);
    }

    function recordViewerChannelSelection(event) {
      if (!event.isTrusted || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      if (event.composedPath?.().some(node => node?.id === HOST_ID)) return;
      const control = event.target?.closest?.('button, [role="button"], a[href]');
      if (control && (control.closest(RAID_DOM_SELECTOR) ||
          /\braid\b/i.test(`${control.getAttribute('aria-label') || ''} ${control.textContent || ''}`))) {
        viewerRaidFrom = watchingLogin();
      }
      const anchor = event.target?.closest?.('a[href]');
      if (!anchor || anchor.hasAttribute('download') || (anchor.target && anchor.target !== '_self')) return;
      if (!isTrustedTwitchUrl(anchor.href)) return;
      const channel = streamLoginFromUrl(anchor.href);
      if (!channel) return;
      writeSession(VIEWING_SELECTION_KEY, { channel, until: Date.now() + 30000 });
    }

    function installViewingIntent() {
      if (viewingListenersInstalled) return;
      viewingListenersInstalled = true;
      syncViewingContext();
      document.addEventListener('click', recordViewerChannelSelection, true);
      const editable = node => Boolean(node?.closest?.('input,textarea,select,[contenteditable="true"],[role="textbox"]'));
      const control = event => {
        if (!event.isTrusted || !watchingLogin() || editable(event.target)) return;
        const video = streamVideoElement();
        if (!video) return;
        const keyboard = event.type === 'keydown';
        if (keyboard && (event.altKey || event.ctrlKey || event.metaKey || event.repeat || ![' ', 'k', 'K'].includes(event.key))) return;
        if (!keyboard && event.target !== video && !event.target?.closest?.('[data-a-target="player-play-pause-button"],[data-a-target="player-overlay-play-button"]')) return;
        recentPlaybackControl = { action: video.paused ? 'resume' : 'pause', at: Date.now() };
      };
      const media = event => {
        if (!watchingLogin() || event.target !== streamVideoElement()) return;
        syncViewingContext();
        const before = viewingIntent.snapshot();
        const explicit = Date.now() - recentPlaybackControl.at < 1500;
        if (event.type === 'pause' && !event.target.ended && !event.target.error) {
          if (explicit && recentPlaybackControl.action === 'pause') viewingIntent.pause(true);
          else if (viewingIntent.snapshot().manualStream) viewingIntent.pause(false);
          else viewingIntent.observe('paused');
        }
        if (event.type === 'playing') {
          if (viewingIntent.resume({ explicit: explicit && recentPlaybackControl.action === 'resume', remounted: videoMountedDuringPause && before.pauseReason === 'viewer' })) {
            videoMountedDuringPause = false;
            removeSession(VIEWING_NAVIGATION_KEY);
          }
        }
        if (event.type === 'waiting' || event.type === 'stalled') viewingIntent.observe('buffering');
        if (event.type === 'ended') {
          activeChannelStatus = { channel: watchingLogin(), offlineOrRaid: true };
          viewingIntent.observe('ended');
        }
        if (event.type === 'error') viewingIntent.observe('error');
        notePauseChange(before, 'video-' + event.type);
        refreshViewingControls();
        syncScreenWakeLock();
      };
      const preserveLayoutChoice = event => {
        if (!event.isTrusted || event.composedPath().some(node => node?.id === HOST_ID)) return;
        if (event.type === 'keydown' && !['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key)) return;
        playerPresentationRecovery.viewerInteracted = true;
      };
      for (const type of ['pointerdown','wheel','touchmove','keydown']) document.addEventListener(type, preserveLayoutChoice, {capture:true,passive:true});
      // exp-core-allow: records the viewer's own player controls (pause/play), not a menu.
      document.addEventListener('pointerdown', control, true);
      document.addEventListener('keydown', control, true);
      for (const type of ['pause', 'playing', 'waiting', 'stalled', 'ended', 'error']) document.addEventListener(type, media, true);
      for (const type of ['fullscreenchange', 'enterpictureinpicture', 'leavepictureinpicture']) {
        document.addEventListener(type, () => { syncViewingContext(); queueClaimScan(); refreshViewingControls(); }, true);
      }
      window.addEventListener('popstate', event => {
        const channel = watchingLogin();
        if (event.isTrusted && channel && channel !== viewingIntent.snapshot().channel) {
          writeSession(VIEWING_SELECTION_KEY, { channel, until: Date.now() + 30000 });
        }
        syncViewingContext();
        refreshViewingControls();
      });
      document.addEventListener('visibilitychange', syncScreenWakeLock);
      window.addEventListener('pagehide', () => { try { screenWakeLock?.release(); } catch (_) {} screenWakeLock = null; });
    }
    // BEGIN DROPPER CONTENT WARNING MEMORY
    // Site-wide consent contains only known classification IDs in manager storage.
    // A trusted manual confirmation teaches it; page clicks and unknown gates do not.
    const contentWarningMemory = (() => {
      const KEY = 'exp:v3:dropper:content-warning-memory';
      const BUTTON = 'button[data-a-target="content-classification-gate-overlay-start-watching-button"]';
      const ROOT = '[data-a-target="content-classification-gate-overlay"],[data-a-target="player-overlay-content-gate"]';
      const labels = new Map([
        ['mature-rated games', 'mature-rated-games'],
        ['sexual themes', 'sexual-themes'],
        ['drugs, intoxication, or excessive tobacco use', 'drugs-intoxication'],
        ['drugs, alcohol use, or excessive tobacco use', 'drugs-intoxication'],
        ['violent and graphic depictions', 'graphic-violence'],
        ['significant profanity or vulgarity', 'profanity'],
        ['gambling', 'gambling'],
        ['politics and sensitive social issues', 'politics-sensitive-issues'],
      ]);
      const known = new Set(labels.values());
      const normalize = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
      const valid = value => Array.isArray(value) ? [...new Set(value.filter(id => known.has(id)))].slice(0, known.size) : [];
      let installed = false, disposed = false, epoch = 0, state = 'idle';
      let clicked = new WeakMap();
      const attempts = new Map(), timers = new Set();

      function read() {
        if (disposed) return [];
        try { return typeof GM_getValue === 'function' ? valid(GM_getValue(KEY, [])) : []; } catch (_) { return []; }
      }
      function write(ids) {
        if (disposed || typeof GM_getValue !== 'function' || typeof GM_setValue !== 'function') return false;
        try {
          const value = valid(ids); GM_setValue(KEY, value);
          return JSON.stringify(read()) === JSON.stringify(value);
        } catch (_) { return false; }
      }
      function enabled() {
        if (disposed) return false;
        try {
          const current = typeof GM_getValue === 'function' ? GM_getValue('exp:v3:dropper:settings', null) : null;
          if (typeof current?.rememberContentWarnings === 'boolean') return current.rememberContentWarnings;
        } catch (_) { /* local opt-in remains available; missing consent never authorizes a click */ }
        return settings.rememberContentWarnings === true;
      }
      function visible(node) {
        if (!node?.isConnected || node.closest('[hidden],[inert]') || !node.getClientRects().length) return false;
        const css = getComputedStyle(node);
        return css.display !== 'none' && css.visibility === 'visible';
      }
      function prompt(button = document.querySelector(BUTTON)) {
        const root = button?.closest(ROOT);
        if (!root || !button.matches(BUTTON) || button.disabled || !visible(button)) return null;
        // Content labels are acknowledgments, not login, age-verification or access controls.
        if (root.querySelector('input,select,textarea') || /verify your age|age verification|date of birth|sign in to watch/i.test(root.textContent)) return null;
        const items = [...root.querySelectorAll('li')].filter(visible);
        if (!items.length || items.length > known.size) return null;
        const ids = items.map(item => labels.get(normalize(item.textContent)));
        if (ids.some(id => !id)) return null;
        return { root, button, ids: [...new Set(ids)].sort(), route: location.pathname };
      }
      function refresh() { onChange('warnings'); }
      function later(callback, delay) {
        const timer = setTimeout(() => { timers.delete(timer); callback(); }, delay);
        timers.add(timer);
      }
      function manual(event) {
        if (!event.isTrusted || event.defaultPrevented || event.button !== 0 || !enabled() || sitePaused()) return;
        const button = event.target?.closest?.(BUTTON), accepted = prompt(button);
        if (!accepted || !watchingLogin()) return;
        recentPlaybackControl = { action:'resume', at:Date.now() };
        const ticket = epoch;
        function confirm(remaining) {
          if (ticket !== epoch || !enabled() || sitePaused() || event.defaultPrevented || location.pathname !== accepted.route) return;
          if (!visible(accepted.button) && !prompt()) {
            if (write([...read(), ...accepted.ids])) {
              state = 'remembered';
              logActivity('content-warning', 'Remembered accepted Twitch content warnings', {scope:'site-wide', types:accepted.ids.length});
              refresh();
            } else state = 'storage-unavailable';
          } else if (remaining > 0) later(() => confirm(remaining - 1), 200);
          else state = 'confirmation-unavailable';
        }
        later(() => confirm(10), 0);
      }
      function process() {
        if (!enabled() || sitePaused() || !watchingLogin()) return false;
        if (typeof viewingIntent !== 'undefined' && viewingIntent.snapshot().pauseReason === 'viewer') return false;
        const found = prompt(); if (!found) return false;
        const saved = read();
        if (!found.ids.every(id => saved.includes(id))) { state = 'awaiting-acceptance'; return false; }
        const signature = found.route + ':' + found.ids.join(','), now = Date.now();
        const previous = attempts.get(signature);
        if (clicked.get(found.button) === signature || (previous && (now - previous.at < 10000 || previous.count >= 3))) return false;
        clicked.set(found.button, signature);
        attempts.set(signature, {at:now, count:(previous?.count || 0) + 1});
        if (attempts.size > 50) attempts.delete(attempts.keys().next().value);
        try {
          recentPlaybackControl = {action:'resume', at:now};
          found.button.click(); state = 'accepted-remembered';
          logActivity('content-warning', 'Accepted remembered Twitch content warnings', {scope:'site-wide', types:found.ids.length});
          return true;
        } catch (_) { state = 'confirmation-unavailable'; return false; }
      }
      function clear() {
        epoch += 1; for (const timer of timers) clearTimeout(timer); timers.clear();
        clicked = new WeakMap(); attempts.clear();
        const cleared = write([]); state = cleared ? 'forgotten' : 'storage-unavailable'; refresh(); return cleared;
      }
      function install() { if (installed || disposed) return; installed = true; document.addEventListener('click', manual, true); }
      function dispose() { disposed = true; epoch += 1; for (const timer of timers) clearTimeout(timer); timers.clear(); document.removeEventListener('click', manual, true); }
      function snapshot() { return {enabled:enabled(), scope:'site-wide', rememberedTypes:read().length, state}; }
      return Object.freeze({install, process, clear, dispose, snapshot});
    })();
    // END DROPPER CONTENT WARNING MEMORY
    function isSubscriptionPromoText(value) {
      const text = cleanText(value);
      if (!text || text.length > 360) return false;
      return (
        /\bgift\s+(?:a\s+)?sub\b/i.test(text) ||
        /\bsubscribe(?:\s*:|\s+for|\s+to|\s+with|\s+and|\s*$)/i.test(text) ||
        /\bsub(?:scription)?\s+benefits?\b/i.test(text) ||
        /\bsub\s+for\b/i.test(text)
      );
    }

    function subscriptionPromoStyle() {
      let style = document.getElementById("dropper-subscription-promo-style");
      if (!settings.hideTwitchSubscriptionPromos) {
        style?.remove();
        return;
      }
      if (style) return;

      style = document.createElement("style");
      style.id = "dropper-subscription-promo-style";
      style.textContent = `
        button[data-a-target="subscribe-button"],
        [data-a-target="subscribe-button"],
        button[data-a-target="gift-sub-button"],
        [data-a-target="gift-sub-button"],
        button[data-a-target="gift-a-sub-button"],
        [data-a-target="gift-a-sub-button"],
        button[data-test-selector*="subscribe-button" i],
        button[data-test-selector*="gift-sub" i],
        button[aria-label^="Subscribe" i],
        button[aria-label*="Gift a Sub" i],
        [role="button"][aria-label^="Subscribe" i],
        [role="button"][aria-label*="Gift a Sub" i],
        div.community-highlight,
        div.community-highlight-stack__backlog-card,
        div.pinned-chat__highlight-card,
        div.pinned-chat__highlight-card__collapsed,
        div.highlight.highlight__collapsed:has([data-test-selector="header-content"]) {
          display: none !important;
        }
      `;
      (document.head || document.documentElement).appendChild(style);
    }

    function restoreTwitchSubscriptionPromos() {
      document.getElementById("dropper-subscription-promo-style")?.remove();
      document.querySelectorAll('[data-dropper-sub-promo-suppressed="true"]').forEach((node) => {
        const previous = node.getAttribute("data-dropper-prev-display");
        if (previous) node.style.display = previous;
        else node.style.removeProperty("display");
        node.removeAttribute("data-dropper-sub-promo-suppressed");
        node.removeAttribute("data-dropper-prev-display");
        node.removeAttribute("data-dropper-sub-promo-scope");
      });
    }

    function suppressPromoNode(node, scope) {
      if (!(node instanceof Element)) return false;
      if (node.closest('#' + HOST_ID)) return false;
      if (node.getAttribute("data-dropper-sub-promo-suppressed") === "true") return false;

      node.setAttribute("data-dropper-prev-display", node.style.display || "");
      node.setAttribute("data-dropper-sub-promo-suppressed", "true");
      node.setAttribute("data-dropper-sub-promo-scope", scope);
      node.style.setProperty("display", "none", "important");
      suppressedSubscriptionPromoCount += 1;
      return true;
    }

    // The messages, the input and what holds them are no banner. In a low window the whole chat is no higher than one.
    const CHAT_ITSELF = '.chat-room__content,[role="log"],.chat-input';
    function suppressChatSubscriptionPromos() {
      const chat = findTwitchChatColumn();
      if (!chat) return 0;

      const candidates = chat.querySelectorAll([
        "button",
        '[role="button"]',
        'a[href*="/subscriptions"]',
        'a[href*="/subscribe"]',
        '[data-a-target*="subscribe" i]',
        '[data-test-selector*="subscribe" i]',
        '[aria-label*="subscribe" i]',
        '[aria-label*="sub for" i]'
      ].join(","));

      const cards = new Set();
      candidates.forEach((candidate) => {
        let node = candidate instanceof Element ? candidate : null;
        let matched = null;

        for (let depth = 0; node && node !== chat && depth < 7 && !node.matches(CHAT_ITSELF) && !node.querySelector(CHAT_ITSELF); depth += 1, node = node.parentElement) {
          if (node.getAttribute?.("data-dropper-sub-promo-suppressed") === "true") {
            matched = node;
            break;
          }

          const text = cleanText(node.textContent);
          if (!isSubscriptionPromoText(text)) continue;

          const rect = node.getBoundingClientRect();
          const compactCard = rect.width >= 180 && rect.height >= 36 && rect.height <= 190;
          if (compactCard) matched = node;
        }

        if (matched) cards.add(matched);
      });

      let hidden = 0;
      cards.forEach((card) => {
        if (suppressPromoNode(card, "chat")) hidden += 1;
      });
      return hidden;
    }

    function suppressPageSubscriptionPromos() {
      const chat = findTwitchChatColumn();
      const selectors = [
        'button[data-a-target*="subscribe" i]',
        'button[data-a-target*="gift-sub" i]',
        'button[data-a-target*="gift-a-sub" i]',
        'button[data-test-selector*="subscribe" i]',
        'button[data-test-selector*="gift-sub" i]',
        'button[aria-label*="subscribe" i]',
        'button[aria-label*="gift a sub" i]',
        '[role="button"][aria-label*="subscribe" i]',
        '[role="button"][aria-label*="gift a sub" i]',
        'a[href*="/subscriptions"]',
        'a[href*="/subscribe"]'
      ].join(",");

      let hidden = 0;
      document.querySelectorAll(selectors).forEach((candidate) => {
        if (!(candidate instanceof Element)) return;
        if (candidate.closest('#' + HOST_ID)) return;
        if (chat?.contains(candidate)) return;

        const text = cleanText(
          candidate.textContent ||
          candidate.getAttribute("aria-label") ||
          candidate.getAttribute("title") ||
          ""
        );

        const explicitSelector = Boolean(
          candidate.matches?.(
            '[data-a-target="subscribe-button"], [data-a-target="gift-sub-button"], [data-a-target="gift-a-sub-button"]'
          )
        );
        if (!explicitSelector && !isSubscriptionPromoText(text)) return;

        const rect = candidate.getBoundingClientRect();
        if (rect.height > 120 || rect.width > 420) return;

        if (suppressPromoNode(candidate, "page-cta")) hidden += 1;
      });

      return hidden;
    }

    function suppressTwitchHighlightPromos() {
      let hidden = 0;
      const targets = new Set();

      document.querySelectorAll(
        "div.community-highlight, div.community-highlight-stack__backlog-card, div.pinned-chat__highlight-card, div.pinned-chat__highlight-card__collapsed, div.highlight.highlight__collapsed"
      ).forEach((candidate) => {
        if (!(candidate instanceof Element)) return;
        if (candidate.closest('#' + HOST_ID)) return;

        const outerCommunity = candidate.matches("div.community-highlight")
          ? candidate
          : candidate.closest("div.community-highlight");
        const backlogCard = candidate.matches("div.community-highlight-stack__backlog-card")
          ? candidate
          : candidate.closest("div.community-highlight-stack__backlog-card");
        const pinnedCard = candidate.matches("div.pinned-chat__highlight-card, div.pinned-chat__highlight-card__collapsed")
          ? candidate
          : candidate.closest("div.pinned-chat__highlight-card, div.pinned-chat__highlight-card__collapsed");
        const highlight = candidate.matches("div.highlight.highlight__collapsed")
          ? candidate
          : candidate.querySelector?.("div.highlight.highlight__collapsed");

        const target = outerCommunity || backlogCard || pinnedCard || highlight || candidate;
        if (target) targets.add(target);
      });

      targets.forEach((target) => {
        const scope = target.matches?.("div.community-highlight")
          ? "community-highlight"
          : target.matches?.("div.community-highlight-stack__backlog-card")
            ? "community-highlight-backlog"
            : target.matches?.("div.pinned-chat__highlight-card, div.pinned-chat__highlight-card__collapsed")
              ? "pinned-highlight"
              : "highlight";
        if (suppressPromoNode(target, scope)) hidden += 1;
      });

      return hidden;
    }

    function suppressTwitchSubscriptionPromos() {
      if (sitePaused()) return;
      lastPromoScanAt = Date.now();
      if (!settings.hideTwitchSubscriptionPromos) {
        restoreTwitchSubscriptionPromos();
        return 0;
      }

      subscriptionPromoStyle();
      const hidden = suppressChatSubscriptionPromos() + suppressPageSubscriptionPromos() + suppressTwitchHighlightPromos();
      if (hidden) {
        logActivity(
          "twitch-ui",
          "Suppressed " + hidden + " Twitch promo" + (hidden === 1 ? "" : "s"),
          { totalSuppressed: suppressedSubscriptionPromoCount }
        );
      }
      return hidden;
    }

    function findTwitchChatColumn() {
      const selectors = [
        '[data-a-target="right-column"]',
        '[data-test-selector="chat-room-component-layout"]',
        '.right-column',
        '.chat-shell',
      ];
      for (const selector of selectors) {
        const node = document.querySelector(selector);
        if (!node) continue;
        const rect = node.getBoundingClientRect();
        if (rect.width >= 260 && rect.height >= 120) return node;
      }
      return null;
    }

    categorySlugCache = loadCategorySlugCache();

    // The controller's page inputs (see the inputs table in docs/v4-design.md).
    const locationKey = () => `${location.origin}${location.pathname}${location.search}`;
    function health() {
      const attention = browserAttentionSnapshot();
      const viewing = viewingIntent.snapshot();
      // The controller also reads this between heartbeats: a stream seen started here ends its start try too.
      const loaded = streamStarted();
      if (loaded && reveal.unstarted) endStartTry();
      return {
        playing: streamVideoIsPlaying(), playback: viewing.playback || 'unknown', pauseReason: viewing.pauseReason || '',
        visibilityState: attention.visibilityState, pictureInPicture: Boolean(document.pictureInPictureElement),
        backgrounded: attention.backgrounded, foregroundGraceRemainingMs: attention.foregroundGraceRemainingMs,
        loaded, readyState: streamVideoElement()?.readyState ?? null, unstartedShownMs: reveal.unstarted && reveal.login === watchingLogin() ? unstartedShown.ms : 0,
      };
    }
    const streams = () => (isDirectoryCategoryPage() ? collectDirectoryStreamCandidates(wantedGame(), '') : []);
    const category = () => (isDirectoryCategoryPage() ? currentDirectorySlug() : '');
    // Called before Dropper leaves the page: the arrival is Dropper's own, and the new stream may be muted.
    function noteNavigation(url, reason) {
      noteRequestedViewingNavigation(url);
      if (streamLoginFromUrl(url)) requestMuteAfterNavigation(reason);
    }
    // A stream Dropper opens while the window is hidden never starts by itself (Desktop Vivaldi, 2026-11-21, live):
    // Twitch's player waits until the page reads as visible, and in a document that was never shown not even that
    // starts it (readyHiddenMedia below says why). What works: stay in the open document by moving through Twitch's
    // own router, let the page read as visible until the player has loaded, then give the true reading back; the
    // stream keeps playing after that.
    // A move becomes a page load when the page title shows that Twitch did not follow.
    const ROUTE_FOLLOW_MS = 8000, REVEAL_AFTER_MS = 3000, REVEAL_FOR_MS = 30000, REVEAL_WINDOW_MS = 120000;
    // A page loaded while hidden (a reload, or Twitch not following an in-page move) needs the same start help.
    let routedAt = Date.now();
    // What bridge.js's hook had counted when Dropper last moved inside this page (data).
    let countedBefore = { asked: 0, answered: 0 };
    // unstarted: a try was made for the channel `login` and its stream has not loaded since.
    let reveal = { on: false, since: 0, tries: 0, unstarted: false, login: '' };
    // How long the window has now shown such a stream, as of the last heartbeat. Twitch does not start it then
    // either (Desktop Vivaldi, 2026-12-23: shown for 106 seconds); the controller leaves it for a page load.
    let unstartedShown = { since: 0, ms: 0 };
    // The browser's own reading, whatever the page has been told.
    function trulyHidden() {
      try { return Boolean(Object.getOwnPropertyDescriptor(window.Document.prototype, 'hidden').get.call(document)); } catch (_) { return Boolean(document.hidden); }
    }
    // Why a document that was never shown starts nothing: the browser holds every media load back until the page is
    // shown, unless media has already played in that page (Desktop Vivaldi, Chrome 156, 2026-12-23, in tabs opened
    // in the background: a load sat at readyState 0 for 20 seconds; once a silent live track had played in a muted
    // video the next load went through, still hidden. A load already held stays held). So for a stream of its own
    // Dropper plays that track first, in a video kept out of the document: when a hidden page starts on such a
    // stream, before it moves to one inside a hidden page, and on a heartbeat while one has not loaded. Live, same
    // day: without the track a tab opened in the background never started a stream; with it the first one played
    // four seconds after the start help. A stream the viewer opened is left to the browser and Twitch.
    // One try at a time (the start help's own visibility event runs a heartbeat inside the heartbeat that asked).
    let hiddenMedia = { ready: false, tries: 0, pending: false };
    // A play the browser never answers (a held load's play stays pending) would leave no log line, and its video and
    // audio context open: after this long it counts as a try that failed.
    const HIDDEN_MEDIA_ANSWER_MS = 10000;
    const ownStreamNotLoaded = () => Boolean(watchingLogin() && !streamLoaded() && !viewingIntent.snapshot().manualStream);
    function readyHiddenMedia() {
      if (hiddenMedia.ready || hiddenMedia.pending || hiddenMedia.tries >= 3 || !trulyHidden()) return;
      hiddenMedia = { ...hiddenMedia, tries: hiddenMedia.tries + 1, pending: true };
      let context = null, video = null, limit = 0, settled = false;
      const settle = error => {
        if (settled) return;
        settled = true;
        clearTimeout(limit);
        try { video.pause(); video.srcObject = null; } catch (_) {}
        try { Promise.resolve(context.close()).catch(() => {}); } catch (_) {}
        hiddenMedia = { ...hiddenMedia, pending: false, ready: !error };
        try {
          if (error) logActivity('playback', 'Hidden page could not be readied', { why: String(error.name || error).slice(0, 60) });
          else logActivity('playback', 'Hidden page readied so the stream can load');
        } catch (_) {}
      };
      try {
        context = new (window.AudioContext || window.webkitAudioContext)();
        video = document.createElement('video');
        video.muted = true;
        video.srcObject = context.createMediaStreamDestination().stream;
        limit = setTimeout(() => settle('no-answer'), HIDDEN_MEDIA_ANSWER_MS);
        video.play().then(() => settle(null), error => settle(error || 'refused'));
      } catch (error) { settle(error || 'failed'); }
    }
    function runInPage(code) {
      try {
        const script = document.createElement('script');
        script.textContent = code;
        (document.documentElement || document.head || document.body).appendChild(script);
        script.remove();
      } catch (_) {}
    }
    function setReveal(on, why) {
      const mark = on ? 1 : 0;
      const code = on
        ? `try{Object.defineProperty(document,"hidden",{configurable:true,get:function(){return false}});Object.defineProperty(document,"visibilityState",{configurable:true,get:function(){return "visible"}});window.__tdhReveal=1;document.dispatchEvent(new Event("visibilitychange"));}catch(e){}`
        : `try{delete document.hidden;delete document.visibilityState;window.__tdhReveal=0;document.dispatchEvent(new Event("visibilitychange"));}catch(e){}`;
      // Set before the page code runs: its visibilitychange event re-enters the hidden-start check synchronously.
      reveal = { ...reveal, on, since: on ? Date.now() : 0, tries: reveal.tries + (on ? 1 : 0), unstarted: on || reveal.unstarted, login: on ? watchingLogin() : reveal.login };
      runInPage(code);
      try { if (pageWindow.__tdhReveal !== mark && typeof pageWindow.eval === 'function') pageWindow.eval(code); } catch (_) {}
      // With the stream video as it stands: whether Twitch has asked for the stream, and how far it has come.
      const video = streamVideoElement();
      logActivity('playback', on ? 'Page reads visible so the stream can start' : 'Page reading given back', { why, readyState: video ? video.readyState : null, networkState: video ? video.networkState : null, source: Boolean(video && (video.currentSrc || video.srcObject)) });
    }
    function streamLoaded() {
      const video = streamVideoElement();
      return Boolean(video && (video.readyState > 0 || video.currentTime > 0));
    }
    // A second video is normal on a playing page (device reports, 2026-12-23) and which comes first is not known,
    // so a video that plays anywhere on the page counts as the stream having started.
    function streamStarted() {
      return streamLoaded() || [...document.querySelectorAll('video')].some(video => streamVideoIsPlaying(video));
    }
    function endStartTry() {
      reveal = { ...reveal, unstarted: false, login: '' };
      unstartedShown = { since: 0, ms: 0 };
    }
    function helpHiddenStreamStart(now) {
      if (ownStreamNotLoaded()) readyHiddenMedia();
      // The try belongs to the channel it was made for: another channel in the same page starts from nothing.
      if (reveal.unstarted && (streamStarted() || reveal.login !== watchingLogin())) endStartTry();
      const since = reveal.unstarted && !trulyHidden() ? unstartedShown.since || now : 0;
      unstartedShown = { since, ms: since ? now - since : 0 };
      if (reveal.on) {
        const why = !trulyHidden() ? 'shown' : streamVideoIsPlaying() ? 'playing' : now - reveal.since >= REVEAL_FOR_MS ? 'timeout' : '';
        if (why) setReveal(false, why);
        return;
      }
      if (!routedAt || reveal.tries >= 2 || now - routedAt < REVEAL_AFTER_MS || now - routedAt > REVEAL_WINDOW_MS) return;
      if (trulyHidden() && watchingLogin() && !streamLoaded()) setReveal(true, 'stream-not-started');
    }
    function open(url, assign = target => location.assign(target), load = false) {
      let target = null;
      try { target = new URL(url, location.href); } catch (_) {}
      // The page's own address again means loading it again, also in a hidden window, and so does `load`.
      if (load || !trulyHidden() || !target || target.origin !== location.origin || `${target.origin}${target.pathname}${target.search}` === locationKey()) { assign(url); return false; }
      const title = document.title;
      readyHiddenMedia();
      countedBefore = counted();
      try {
        history.pushState({}, '', target.href);
        window.dispatchEvent(new window.PopStateEvent('popstate', { state: history.state }));
      } catch (_) { assign(url); return false; }
      routedAt = Date.now();
      reveal = { ...reveal, tries: 0, unstarted: false, login: '' };
      unstartedShown = { since: 0, ms: 0 };
      logActivity('navigation', 'Moved inside the open page while the window is hidden', { to: target.pathname });
      setTimeout(() => {
        if (sitePaused() || document.title !== title || locationKey() !== `${target.origin}${target.pathname}${target.search}`) return;
        logActivity('navigation', 'Twitch did not follow the move; loading the page', { to: target.pathname });
        assign(url);
      }, ROUTE_FOLLOW_MS);
      return true;
    }
    // At document start: listeners, and for a hidden page that starts on one of Dropper's streams the play that
    // lets it load, ahead of Twitch's player.
    function install() {
      installViewingIntent();
      contentWarningMemory.install();
      try { if (ownStreamNotLoaded()) readyHiddenMedia(); } catch (_) {}
    }
    // Once the document has loaded.
    function boot() {
      for (const type of ['blur', 'focus', 'pageshow']) window.addEventListener(type, () => browserAttentionSnapshot(), { passive: true });
      document.addEventListener('visibilitychange', () => browserAttentionSnapshot());
      if (!sitePaused()) subscriptionPromoStyle();
      setTimeout(() => { if (!sitePaused() && settings.hideTwitchSubscriptionPromos) suppressTwitchSubscriptionPromos(); }, PROMO_STARTUP_SCAN_DELAY_MS);
    }
    // One heartbeat of page work, in 3.x's order.
    function heartbeat(now = Date.now()) {
      currentSettings = readSettings();
      if (sitePaused()) { void syncScreenWakeLock(); return; }
      syncViewingContext();
      restoreChannelPlayer();
      contentWarningMemory.process();
      ensureStreamMuted();
      helpHiddenStreamStart(now);
      nudgeSettledPausedPlayer(now);
      void syncScreenWakeLock();
      if (now - lastPromoScanAt >= PROMO_SCAN_INTERVAL_MS) suppressTwitchSubscriptionPromos();
    }

    // What Twitch's page has asked of Twitch and how much was answered (bridge.js's hook counts), since it loaded or Dropper last
    // moved inside it: what was answered before says nothing about the page shown now.
    function counted() {
      try { return { asked: Number(pageWindow.__tdhAsked) || 0, answered: Number(pageWindow.__tdhAnswered) || 0 }; } catch (_) { return { asked: 0, answered: 0 }; }
    }
    function data() {
      const { asked, answered } = counted();
      return { asked: asked - countedBefore.asked, answered: answered - countedBefore.answered };
    }

    return Object.freeze({
      data, unanswered: () => { const { asked, answered } = data(); return asked > 0 && !answered; },
      login: watchingLogin, path: () => location.pathname, stream: readStreamInfo, category, streams, revealDirectoryCards, health, locationKey, hidden: () => document.hidden,
      // When this page or Dropper's last move inside it began: the settling time counts from there.
      get startedAt() { return Math.max(startedAt, routedAt); },
      slugFor: target => resolveCategorySlug(target), rememberSlug: rememberCategorySlug, channelFromUrl: streamLoginFromUrl, isTrustedUrl: isTrustedTwitchUrl,
      noteNavigation, open, install, boot, heartbeat, sync: syncViewingContext, resume: () => ensureStreamPlaying(true), restorePlayer: () => restoreChannelPlayer(true),
      player: playerPresentationSnapshot, warnings: contentWarningMemory, promos: { suppress: suppressTwitchSubscriptionPromos, restore: restoreTwitchSubscriptionPromos },
      videoPlaying: streamVideoIsPlaying, playbackNeedsInput, playbackRecovering, refreshSettings: () => { currentSettings = readSettings(); },
    });
  }

// One tab in charge. Each Dropper tab writes its own presence entry (so two tabs writing at once never erase each
  // other) and announces itself on a BroadcastChannel. Two gates, as in 3.x: the tab in charge (a tab chosen for
  // switching outranks the rest, then the oldest) runs the controller; only a tab chosen for switching may change
  // streams. The choice lives in window.name, so it survives reloads of that tab only.
  const TAB_PRESENCE_KEY = 'dropper-tab-presence-v1';
  const TAB_STALE_MS = 20 * 1000;
  const TAB_HIDDEN_STALE_MS = 90 * 1000;
  const TAB_PRESENCE_INTERVAL_MS = 4 * 1000;
  const ADOPT_FRESH_WINDOW_MS = 30 * 1000;
  const AUTOMATION_TAB_NAME = 'exp-dropper-automation-tab';
  const AUTOMATION_TAB_SINCE_KEY = 'dropper-automation-tab-since-v1';
  const ADOPT_AFTER_UPDATE_MS = 7 * 24 * 60 * 60 * 1000;

  // The older of two tabs; of two that started in the same moment, the one whose name comes first.
  const before = (one, other) => Number(one.startedAt || 0) - Number(other.startedAt || 0) || (one.id < other.id ? -1 : 1);

  function createTabs({ store, local = localStorage, pageWindow = window, startedAt = Date.now(), id = null, now = Date.now, describe = () => ({}), onChange = () => {}, channelFactory = name => (typeof BroadcastChannel === 'function' ? new BroadcastChannel(name) : null) } = {}) {
    const tabId = id || `t${startedAt.toString(36)}-${globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2, 11)}`;
    let channel = null, channelAccount = '', timer = 0, adoptedFreshUntil = 0, leaving = false;
    const prefix = () => `${store.scoped(TAB_PRESENCE_KEY)}:`;

    const named = () => { try { return String(pageWindow.name || '').split('|').includes(AUTOMATION_TAB_NAME); } catch (_) { return false; } };
    function nameTab() { try { if (!named()) pageWindow.name = pageWindow.name ? `${pageWindow.name}|${AUTOMATION_TAB_NAME}` : AUTOMATION_TAB_NAME; } catch (_) {} }
    // window.name can be cleared under the tab (iPad Safari restoring it, a page script renaming the window), so the
    // choice is also kept in this tab's session storage and the name is put back from it.
    function isSwitchingTab() {
      if (named()) return true;
      let kept = false;
      // A tab opened from the switching tab carries a copy of its session storage, so its copy does not count.
      try { kept = !pageWindow.opener && store.session.get('switchingTab', false) === true; } catch (_) {}
      if (kept) nameTab();
      return kept;
    }
    function chooseForSwitching() {
      adoptedFreshUntil = 0;
      nameTab();
      try { store.session.set('switchingTab', true); } catch (_) {}
    }
    function yieldFresh() {
      if (!adoptedFreshUntil || now() > adoptedFreshUntil) { adoptedFreshUntil = 0; return; }
      adoptedFreshUntil = 0;
      try { pageWindow.name = String(pageWindow.name || '').split('|').filter(part => part && part !== AUTOMATION_TAB_NAME).join('|'); } catch (_) {}
      try { store.session.remove('switchingTab'); } catch (_) {}
      try { if (typeof document !== 'undefined' && typeof location !== 'undefined') publish(); } catch (_) {}
    }

    function entries() {
      const map = {}, start = prefix();
      try {
        for (let index = 0; index < local.length; index += 1) {
          const key = local.key(index);
          if (!key?.startsWith(start)) continue;
          try { const entry = JSON.parse(local.getItem(key) || 'null'); if (entry && typeof entry === 'object' && !Array.isArray(entry)) map[key.slice(start.length)] = entry; } catch (_) {}
        }
      } catch (_) {}
      return map;
    }
    const staleMs = entry => (entry?.hidden ? TAB_HIDDEN_STALE_MS : TAB_STALE_MS);
    const live = (map, at) => Object.fromEntries(Object.entries(map).filter(([, entry]) => entry && at - Number(entry.at || 0) <= staleMs(entry) && !isAhead(entry.at, at)));
    function peers(at = now()) {
      return Object.entries(live(entries(), at)).filter(([key]) => key !== tabId).map(([key, entry]) => ({ id: key, ...entry }))
        .sort(before);
    }

    function openChannel() {
      const account = store.login();
      if (channel && channelAccount === account) return;
      try { channel?.close(); } catch (_) {}
      channel = null;
      try {
        channel = channelFactory(`${TAB_PRESENCE_KEY}:${encodeURIComponent(account || 'signed-out')}`);
        channelAccount = account;
        if (!channel) return;
        channel.onmessage = event => {
          const data = event?.data;
          if (!data || data.id === tabId) return;
          if (data.type === 'bye') { try { local.removeItem(prefix() + data.id); } catch (_) {} }
          if (data.type === 'ping' && !leaving) publish();
          if (data.type === 'presence' && adoptedFreshUntil && now() <= adoptedFreshUntil && data.entry?.automation && before({ ...data.entry, id: data.id }, { startedAt, id: tabId }) < 0) yieldFresh();
          onChange();
        };
        channel.postMessage({ type: 'ping', id: tabId });
      } catch (_) { channel = null; }
    }

    function publish(extra = {}) {
      const at = now();
      openChannel();
      const all = entries(), alive = live(all, at);
      for (const key of Object.keys(all)) if (!(key in alive) && !isOlderTab(all[key], at)) { try { local.removeItem(prefix() + key); } catch (_) {} }
      const entry = { at, startedAt, path: location.pathname || '/', hidden: Boolean(document.hidden), automation: isSwitchingTab(), ...describe(), ...extra };
      // A restored directory can be the only tab left after its switching owner closes or expires.
      if (!entry.automation && entry.waitReason === 'browsing-tab' && !entry.hidden && !pageWindow.opener
        && /^\/(?:$|directory(?:\/|$)|drops(?:\/(?:campaigns|inventory))?\/?$)/.test(entry.path)
        && !Object.keys(alive).some(id => id !== tabId) && store.settings().findNextStream) {
        const intent = store.session.get('viewingIntent', null);
        if (intent && intent.account === store.login() && !intent.channel && !intent.paused && !intent.manualStream
          && !store.session.get('manualStreamLock', null) && !store.session.get('viewingSelection', null)) {
          chooseForSwitching();
          entry.automation = isSwitchingTab();
        }
      }
      try { local.setItem(prefix() + tabId, JSON.stringify(entry)); } catch (_) {}
      try { channel?.postMessage({ type: 'presence', id: tabId, entry }); } catch (_) {}
      return entry;
    }
    function leave() {
      try { local.removeItem(prefix() + tabId); } catch (_) {}
      try { channel?.postMessage({ type: 'bye', id: tabId }); } catch (_) {}
    }

    // A tab chosen for switching outranks every other; among equals the oldest wins.
    function inCharge(at = now()) {
      const others = peers(at);
      if (!others.length) return true;
      const chosen = isSwitchingTab();
      const rivals = others.filter(peer => Boolean(peer.automation) === chosen);
      if (!chosen && rivals.length < others.length) return false;
      if (!rivals.length) return true;
      return before({ startedAt, id: tabId }, rivals[0]) < 0;
    }

    // Before tabs were chosen, any Dropper tab could switch. A fresh single tab with switching on and no saved
    // viewing state is chosen; for a week after updating, a tab loading with routing under way keeps switching.
    // A tab opened from another one carries a copy of its session state, so it is never adopted.
    function adoptAfterUpdate({ routingUnderWay = false, findNextStream = false, resumeSessionOnRestart = false, channel: login = '' } = {}) {
      try {
        if (!routingUnderWay && findNextStream && !pageWindow.opener && !store.session.get('viewingIntent', null) && !store.session.get('viewingSelection', null)
          && !store.session.get('manualStreamLock', null) && !peers().length) { chooseForSwitching(); adoptedFreshUntil = now() + ADOPT_FRESH_WINDOW_MS; openChannel(); return 'fresh'; }
        let since = Number(store.kept.get('tabInChargeSince', 0)) || 0;
        if (!since) { since = now(); store.kept.set('tabInChargeSince', since); }
        const saved = store.session.get('viewingIntent', null);
        const restored = resumeSessionOnRestart && saved && saved.account === store.login() && saved.channel === login && saved.manualStream === false && !saved.paused;
        if (routingUnderWay && !pageWindow.opener && (restored || now() - since < ADOPT_AFTER_UPDATE_MS)) { chooseForSwitching(); return 'adopted'; }
      } catch (_) {}
      return '';
    }

    const onVisibility = () => { if (!document.hidden && leaving) leaving = false; if (!leaving) publish(); };
    const onPageHide = () => { leaving = true; leave(); };
    const onPageShow = event => { if (event?.persisted) { leaving = false; publish(); } };
    function start() {
      leaving = false;
      publish();
      clearInterval(timer);
      timer = setInterval(() => { if (leaving && document.visibilityState === 'visible') leaving = false; if (!leaving) publish(); }, TAB_PRESENCE_INTERVAL_MS);
      window.addEventListener('pagehide', onPageHide);
      window.addEventListener('beforeunload', leave);
      window.addEventListener('pageshow', onPageShow);
      document.addEventListener('visibilitychange', onVisibility);
    }
    function stop() {
      leaving = true;
      clearInterval(timer); timer = 0; leave();
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', leave);
      window.removeEventListener('pageshow', onPageShow);
      document.removeEventListener('visibilitychange', onVisibility);
      try { channel?.close(); } catch (_) {} channel = null;
    }

    return Object.freeze({ id: tabId, start, stop, publish, leave, peers, inCharge, isSwitchingTab, chooseForSwitching, adoptAfterUpdate });
  }

// Claims: one ledger (shared rules in active-viewing.js, records in store.claimStorage) for the GQL claim of a
  // finished reward, the inventory sweep, and Twitch's own claim and bonus buttons. 3.x's claim code is carried
  // over unchanged inside createClaimsRunner; its inputs are injected. A claim never blocks the controller: a
  // confirmed claim marks the reward claimed in the data, and the controller moves on from there. Removed in 4.0:
  // system notifications for claims (the in-menu status stays).
  const CLAIM_SCAN_MIN_INTERVAL_MS = 5000;
  const INVENTORY_CLICK_GAP_MS = 1500;
  const BONUS_CONFIRM_SETTLE_MS = 3000;
  const CLAIM_RETRY_INTERVAL_MS = 30 * 1000;
  const INVENTORY_CLAIM_SWEEP_LIMIT = 3;
  // Every finished reward is sorted (requested, or Twitch's Claim button) before any list is cut, so the ones only the
  // button takes never hide a reward the request can claim. A visit looks for at most this many campaigns, taking
  // turns through the waiting ones from visit to visit.
  const INVENTORY_VISIT_CAMPAIGNS = 50;
  // Twitch's inventory can lag a claim briefly; after this it is taken as the answer.
  const CLAIM_REOPEN_AFTER_MS = 10 * 60 * 1000;
  const TWITCH_DOM_SELECTORS = Object.freeze({
    bonusClaim: 'button[aria-label="Claim Bonus"], .claimable-bonus__icon',
    bonusContainer: '.community-points-summary,[data-test-selector="community-points-summary"],[data-a-target="community-points-summary"]',
    dropClaim: [
      '[data-test-selector="DropsCampaignInProgressRewardPresentation-claim-button"]',
      'button[data-a-target="drops-claim-button"]',
    ].join(','),
    inventoryCard: '.inventory-max-width > div:not(:first-child)',
    rewardPresentation: '[role="progressbar"],[data-test-selector*="RewardPresentation"]',
  });
  const INVENTORY_URL = 'https://www.twitch.tv/drops/inventory';
  // The inventory visit for Twitch's own Claim button: how often, how long the page may take to show, how long it
  // stays at least (the claim step needs a moment) and at most.
  const DETOUR_EVERY_MS = 30 * 60 * 1000;
  // After a visit that pressed nothing (no button there, or a page that never showed its rewards).
  const DETOUR_IDLE_MS = 24 * 60 * 60 * 1000;
  const DETOUR_ARRIVE_MS = 30 * 1000;
  const DETOUR_SETTLE_MS = 15 * 1000;
  const DETOUR_MAX_MS = 3 * 60 * 1000;

  function createClaimsRunner({ store, session = sessionStorage, local = localStorage, twitch, page, intent, tabs, settings: readSettings, target = () => null, inventory: readInventory = () => [], onConfirmed = () => {}, onChange = () => {}, requestPoll = () => {}, sitePaused = () => false, log = () => {} } = {}) {
    // 3.x's names, so the carried-over code reads as it did.
    const logActivity = log;
    const viewingIntent = intent;
    const TAB_ID = tabs.id;
    let currentSettings = readSettings();
    const settings = new Proxy({}, { get: (_, name) => currentSettings[name] });
    const storageAccountLogin = () => store.login();
    const watchingLogin = () => page.login();
    const syncViewingContext = () => page.sync();
    const isAutoRoutingController = () => tabs.inCharge();
    const isInventory = () => page.path() === new URL(INVENTORY_URL).pathname;
    const currentDrop = () => target();
    const dropProgressComplete = rewardComplete;
    const campaignGameName = campaign => cleanText(campaign?.game?.displayName || campaign?.game?.name || '');
    const gql = requests => twitch.request(requests);
    const queueGqlPollSoon = reason => requestPoll(reason);
    const setStatus = text => onChange('status', text);
    const renderClaimHistory = () => onChange('claims');
    const readSession = (key, fallback) => { try { const raw = session.getItem(store.scoped(key)); return raw == null ? fallback : JSON.parse(raw); } catch (_) { return fallback; } };
    const writeSession = (key, value) => { try { session.setItem(store.scoped(key), JSON.stringify(value)); } catch (_) {} };
    const continueAfterConfirmedDropClaim = attempt => onConfirmed(attempt);
    const CLAIM_GROUPS = Object.freeze([
      { id: 'bonus', kind: 'bonus', selector: TWITCH_DOM_SELECTORS.bonusClaim, applies: () => Boolean(watchingLogin()) },
      { id: 'stream-drop', kind: 'drop', selector: TWITCH_DOM_SELECTORS.dropClaim, applies: () => Boolean(watchingLogin()) },
      { id: 'inventory-drop', kind: 'drop', selector: TWITCH_DOM_SELECTORS.dropClaim, applies: () => isInventory() },
    ]);
    let claimHealth = {};
    let claimLedgerInstance = null, claimLedgerAccount = '';
    let claimAnonymousSequence = 0;
    const claimNodeIds = new WeakMap();
    const matchedButtonRewards = new WeakMap();
    const skippedClaimButtons = new WeakSet();
    const confirmedBonusControls = new WeakMap();
    let lastAnonymousAttemptAt = { bonus: 0, drop: 0 };
    let anonymousClaimBackoff = { bonus: { streak: 0, until: 0 }, drop: { streak: 0, until: 0 } };
    let lastDropAt = 0, lastBonusAt = 0, lastClaimAttemptAt = 0, lastInventoryDropClickAt = 0, inventoryClickInFlight = false;
    let lastClaimIntegrityFallback = null;
    const claimWaitLogged = new Set();
    let inventoryClaimSweepState = null, inventoryClaimSweepPromise = null;
    let dropClaimObserver = null, bonusClaimObserver = null, claimScanTimer = null;
    let lastClaimScanAt = 0, claimScanQueuedAt = 0;

    // The shared ledger over this account's stored claim records (store.claimStorage keeps the newest 100).
    function claimLedger() {
      const account = storageAccountLogin();
      if (claimLedgerInstance && claimLedgerAccount === account) return claimLedgerInstance;
      claimLedgerAccount = account;
      const storage = store.claimStorage(account);
      claimLedgerInstance = DropperActiveViewing.createClaims({
        onStorageError: () => setStatus('Claim history unavailable · Automatic claim not confirmed'),
        id: () => globalThis.crypto?.randomUUID?.() || `${TAB_ID}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        read: storage.read, put: storage.put,
      });
      return claimLedgerInstance;
    }
    const fallbackClaimLease = DropperActiveViewing.createLease({
      id: () => TAB_ID,
      ttlMs: 8000,
      read: key => { try { return JSON.parse(local.getItem(key) || 'null'); } catch (_) { return null; } },
      write: (key, value) => { local.setItem(key, JSON.stringify(value)); },
      remove: key => local.removeItem(key),
      // A short settle lets simultaneous tabs observe which write actually won.
      settle: () => new Promise(resolve => setTimeout(resolve, 25)),
    });

    function claimContext() {
      syncViewingContext();
      return { channel: watchingLogin() || '', account: storageAccountLogin(), generation: viewingIntent.snapshot().generation, campaign: String(currentDrop()?.campaignKey || currentDrop()?.campaignId || '') };
    }

    function claimContextIsCurrent(context) {
      if(sitePaused())return false;
      return context.channel === (watchingLogin() || '') && context.account === storageAccountLogin() && context.generation === viewingIntent.snapshot().generation && context.campaign === String(currentDrop()?.campaignKey || currentDrop()?.campaignId || '');
    }

    function claimRecordKey(drop) {
      const identity = String(drop?.id || drop?.dropInstanceID || '');
      return identity ? `drop:${String(drop.campaignId || drop.campaignKey || '').toLowerCase()}:${identity}` : '';
    }

    function claimLeaseStorageKey(key, account) {
      return `dropper-claim-lease-v1:${encodeURIComponent(account || 'signed-out')}:${encodeURIComponent(key)}`;
    }

    async function withClaimLock(key, context, task) {
      if (!claimContextIsCurrent(context)) return false;
      if (navigator.locks?.request) {
        return navigator.locks.request(`dropper-claim:${context.account}:${key}`, { ifAvailable: true }, lock => lock && claimContextIsCurrent(context) ? task() : false);
      }
      if (!isAutoRoutingController()) return false;
      return fallbackClaimLease.run(claimLeaseStorageKey(key, context.account), () => claimContextIsCurrent(context) ? task() : false);
    }

    function applyConfirmedDropClaim(campaigns, attempt) {
      const campaignId = cleanText(attempt?.campaignId).toLowerCase();
      const rewardId = cleanText(attempt?.rewardId);
      if (!campaignId || !rewardId) return campaigns || [];
      return (campaigns || []).map(campaign => {
        const key = cleanText(campaignKey(campaign) || campaign?.id).toLowerCase();
        if (key !== campaignId && cleanText(campaign?.id).toLowerCase() !== campaignId) return campaign;
        const drops = (campaign.timeBasedDrops || campaign.drops || []).map(drop => {
          if (cleanText(drop?.id) !== rewardId) return drop;
          return { ...drop, self: { ...(drop.self || {}), isClaimed: true } };
        });
        return { ...campaign, timeBasedDrops: drops, drops };
      });
    }

    function recordClaimOutcome(ledger, attempt, outcome, evidence) {
      const settled = ledger.settle(attempt.key, attempt.attemptId, outcome, evidence);
      if (!settled) return null;
      const label = DropperActiveViewing.claimPresentation(settled);
      if (outcome === 'confirmed' || outcome === 'already-claimed') {
        if (anonymousClaimBackoff[attempt.kind]) anonymousClaimBackoff[attempt.kind] = { streak: 0, until: 0 };
        if (attempt.kind === 'bonus') lastBonusAt = Date.now();
        else lastDropAt = Date.now();
        if (attempt.kind === 'drop') {
          continueAfterConfirmedDropClaim(attempt);
        }
      }
      logActivity('claim-result', label, { kind: attempt.kind, rewardId: attempt.rewardId || null, outcome, evidence });
      setStatus(label);
      if (outcome === 'confirmed') {
        onChange('toast', label);
      }
      for (const health of Object.values(claimHealth)) {
        if (health.kind === attempt.kind) { health.lastOutcome = outcome; health.lastEvidence = evidence; health.lastResultAt = Date.now(); }
      }
      renderClaimHistory();
      return settled;
    }

    function reconcileClaimHistory(campaigns) {
      const ledger = claimLedger(), { claimedGroups } = nativeRewardClaimEvidence();
      for (const record of ledger.snapshot()) {
        if (record.kind !== 'drop' || !record.rewardId) continue;
        const campaign = (campaigns || []).find(item => String(item.id || '').toLowerCase() === record.campaignId.toLowerCase());
        const drop = (campaign?.timeBasedDrops || campaign?.drops || []).find(item => String(item.id || '') === record.rewardId);
        if (['pending', 'unconfirmed', 'retryable', 'blocked'].includes(record.outcome)) {
          // A claim that went through takes the reward off the inventory; Twitch's list of earned rewards has it then.
          if (drop ? drop.self?.isClaimed === true : claimedGroups.has(`${record.campaignId.toLowerCase()}:${record.rewardId}`)) { recordClaimOutcome(ledger, record, 'confirmed', 'inventory'); continue; }
          if (record.outcome === 'pending' || (record.outcome === 'blocked' && record.evidence !== 'integrity')) continue;
        }
        // A claim that is over for this reward, while Twitch's inventory still lists it as earned and not claimed.
        const earned = drop?.self?.isClaimed === false && Number(drop?.requiredMinutesWatched) > 0 && Number(drop?.self?.currentMinutesWatched) >= Number(drop.requiredMinutesWatched);
        if (earned && Math.abs(Date.now() - Number(record.updatedAt || 0)) >= CLAIM_REOPEN_AFTER_MS && ledger.reopen(record.key)) {
          logActivity('claim-reopened', `Twitch still lists ${record.rewardName || 'a claimed reward'} as not claimed`, { rewardId: record.rewardId, game: record.game || null });
          renderClaimHistory();
        }
      }
    }

    function claimTargetRendered(button) {
      if (!button?.isConnected) return false;
      const ownStyle = getComputedStyle(button);
      if (ownStyle.pointerEvents === 'none') return false;
      try {
        if (typeof button.checkVisibility === 'function') {
          return button.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
        }
      } catch (_) {}
      for (let node = button; node && node !== document.documentElement; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
      }
      return true;
    }

    function isSafeClaimTarget(button, group) {
      if (!button || button.tagName !== 'BUTTON' || !button.isConnected || button.disabled || button.getAttribute('aria-disabled') === 'true' || button.closest('[inert]')) return false;
      const label = cleanText(`${button.getAttribute('aria-label') || ''} ${button.textContent || ''}`);
      if (/\b(?:subscribe|subscription|gift|purchase|buy|redeem|spend)\b/i.test(label)) return false;
      const bonusContainer = button.closest(TWITCH_DOM_SELECTORS.bonusContainer);
      if (group.kind === 'bonus' && !bonusContainer && !button.querySelector('.claimable-bonus__icon')) return false;
      if (claimTargetRendered(button)) return true;
      return Boolean(
        group.kind === 'bonus' &&
        document.fullscreenElement &&
        bonusContainer &&
        button.matches('button[aria-label="Claim Bonus"]') &&
        button.querySelector('.claimable-bonus__icon')
      );
    }

    function claimTargetIdentity(button, group, { peek = false } = {}) {
      if (group.kind === 'bonus') {
        const previous = confirmedBonusControls.get(button);
        const marker = button.querySelector('.claimable-bonus__icon');
        // Twitch may reuse a button for later bonuses. Only a confirmed dismissal
        // followed by a new bonus marker (or a remounted control) starts a new claim.
        if (!peek && previous && (previous.detached || (marker && marker !== previous.marker))) {
          claimNodeIds.delete(button);
          confirmedBonusControls.delete(button);
        }
      }
      if (group.kind === 'drop') {
        const carrier = button.closest('[data-drop-id],[data-drop-instance-id]');
        const rewardId = carrier?.getAttribute('data-drop-id') || '';
        const instanceId = carrier?.getAttribute('data-drop-instance-id') || '';
        for (const campaign of readInventory()) {
          const reward = (campaign.timeBasedDrops || campaign.drops || []).find(item => (rewardId && item.id === rewardId) || (instanceId && item.self?.dropInstanceID === instanceId));
          if (reward && !reward.self?.isClaimed) return {
            id: reward.id, campaignId: String(campaign.id || ''), campaignKey: campaignKey(campaign),
            dropInstanceID: reward.self?.dropInstanceID || '',
            name: reward.name || reward.benefitEdges?.[0]?.benefit?.name || 'Drop',
            game: campaignGameName(campaign),
          };
        }
        if (group.id === 'inventory-drop' || isInventory()) {
          const matched = matchInventoryReward(button);
          if (matched.reward?.id) return {
            id: matched.reward.id,
            campaignId: matched.reward.campaignId || '',
            campaignKey: matched.reward.campaignKey || matched.reward.campaignId || '',
            dropInstanceID: matched.reward.dropInstanceID || '',
            name: matched.reward.name || 'Drop',
            game: matched.reward.game || '',
            textMatched: !matched.fromDomAttr,
            _matchedReward: matched.reward,
          };
        }
        if (!isInventory() && currentDrop()?.id && dropProgressComplete(currentDrop())) return currentDrop();
      }
      if (peek) return { anonymous: claimNodeIds.get(button) || '' };
      if (!claimNodeIds.has(button)) claimNodeIds.set(button, `anonymous:${TAB_ID}:${++claimAnonymousSequence}`);
      return { anonymous: claimNodeIds.get(button) };
    }
    function buttonCanAttempt(button, group) {
      if (skippedClaimButtons.has(button)) return false;
      const identity = claimTargetIdentity(button, group, { peek: true });
      const records = claimLedger().snapshot();
      if ('anonymous' in identity) {
        return !identity.anonymous || !records.some(record => record.key === identity.anonymous && record.outcome !== 'discarded');
      }
      const key = claimRecordKey(identity);
      if (!key) return false;
      const recordKey = group.id === 'inventory-drop' ? `${key}:page` : key;
      if (recordKey !== key && records.some(record => record.key === key && record.outcome === 'pending')) return false;
      const prior = records.find(record => record.key === recordKey && record.outcome !== 'discarded');
      return !prior || (prior.outcome === 'retryable' && prior.attempts < 3 && Date.now() >= prior.nextAttemptAt);
    }

    function bonusControlStillClaimable(button) {
      if (!button?.isConnected) return false;
      const container = button.closest(TWITCH_DOM_SELECTORS.bonusContainer);
      if (!container) return false;
      if (!button.querySelector('.claimable-bonus__icon')) return false;
      return isSafeClaimTarget(button, CLAIM_GROUPS[0]);
    }

    function confirmDismissedBonusControl(button, ledger, attempt, context, marker) {
      setTimeout(() => {
        if (!claimContextIsCurrent(context)) return;
        const current = ledger.snapshot().find(record => record.key === attempt.key && record.attemptId === attempt.attemptId);
        if (!current || current.outcome !== 'pending') return;
        if (bonusControlStillClaimable(button)) return;
        const settled = recordClaimOutcome(ledger, attempt, 'confirmed', 'control-dismissed');
        if (settled?.outcome === 'confirmed') confirmedBonusControls.set(button, { marker, detached: !button.isConnected });
      }, BONUS_CONFIRM_SETTLE_MS);
    }

    function queuePageClaim(button, group) {
      if (!isSafeClaimTarget(button, group)) return false;
      const context = claimContext();
      if (context.account === 'signed-out') return false;
      const identity = claimTargetIdentity(button, group);
      const key = identity.anonymous || claimRecordKey(identity);
      if (!key) return false;
      // Twitch's own button on the inventory page is a separate attempt from the claim request for the same reward
      // (whose record may be finished: that is why the reward waits for this button), under the same reward lock.
      const recordKey = !identity.anonymous && group.id === 'inventory-drop' ? `${key}:page` : key;
      if (identity.anonymous && (Date.now() - lastAnonymousAttemptAt[group.kind] < 1500 || Date.now() < anonymousClaimBackoff[group.kind].until)) return false;
      if (group.id === 'inventory-drop') inventoryClickInFlight = true;
      void withClaimLock(key, context, async () => {
        if (!isSafeClaimTarget(button, group)) return false;
        if (identity.anonymous && (Date.now() - lastAnonymousAttemptAt[group.kind] < 1500 || Date.now() < anonymousClaimBackoff[group.kind].until)) return false;
        const ledger = claimLedger();
        // The claim request for the same reward is still out: its answer comes first. A button that names no reward
        // could be that one, so it waits for any request still out.
        if (recordKey !== key && ledger.snapshot().some(record => record.key === key && record.outcome === 'pending')) return false;
        if ((identity.anonymous || identity.textMatched) && group.kind === 'drop' && ledger.snapshot().some(record => record.kind === 'drop' && record.outcome === 'pending' && record.evidence !== 'page-control')) return false;
        const attempt = ledger.begin({
          key: recordKey, rewardId: identity.id || '', campaignId: identity.campaignId || identity.campaignKey || '',
          rewardName: group.kind === 'bonus' ? 'Bonus chest' : cleanText(identity.name || currentDrop()?.name || 'Drop'),
          game: cleanText(identity.game || currentDrop()?.game || ''), kind: group.kind, evidence: 'page-control'
        }), unavailable = ledger.storageFailed;
        if (!attempt) {
          // Refused for good, unless it was only the history that could not be read or saved.
          if (group.id === 'inventory-drop' && !unavailable && claimContextIsCurrent(context) && !ledger.snapshot().some(record => record.key === recordKey && record.outcome !== 'discarded')) {
            skippedClaimButtons.add(button);
            return 'skipped';
          }
          return false;
        }
        if (group.id === 'inventory-drop' && identity._matchedReward) {
          matchedButtonRewards.set(button, { reward: identity._matchedReward, card: button.closest?.(TWITCH_DOM_SELECTORS.inventoryCard) || null, fromDomAttr: !identity.textMatched });
        }
        if (identity.anonymous) {
          lastAnonymousAttemptAt[group.kind] = Date.now();
          // Twitch redraws a rejected claim button, so each retry looks new. Without a confirmation, every third attempt
          // waits longer: 1, 2, 4, 8 and then 15 minutes.
          const backoff = anonymousClaimBackoff[group.kind];
          backoff.streak += 1;
          if (backoff.streak % 3 === 0) backoff.until = Date.now() + Math.min(15 * 60 * 1000, 60 * 1000 * 2 ** (backoff.streak / 3 - 1));
        }
        try {
          const bonusMarker = group.kind === 'bonus' ? button.querySelector('.claimable-bonus__icon') : null;
          if (group.id === 'inventory-drop') lastInventoryDropClickAt = Date.now();
          button.click();
          if (group.kind === 'bonus') confirmDismissedBonusControl(button, ledger, attempt, context, bonusMarker);
          claimHealth[group.id] = { ...claimHealth[group.id], kind: group.kind, state: 'attempted', lastAttemptAt: Date.now() };
          logActivity('claim-attempt', 'Claim sent', { kind: group.kind, rewardId: identity.id || null, evidence: 'page-control' });
          setStatus('Claim sent · Waiting for Twitch');
          queueGqlPollSoon('claim-confirmation', 1500);
          renderClaimHistory();
          return true;
        } catch (_) {
          if (claimContextIsCurrent(context)) recordClaimOutcome(ledger, attempt, 'unconfirmed', 'page-control');
          return false;
        }
      }).then(outcome => {
        if (group.id === 'inventory-drop') {
          inventoryClickInFlight = false;
          if (outcome === 'skipped') queueClaimScan('inventory-next', true);
          else if (outcome === true && inventoryClaimable()) queueClaimScan('inventory-pace', false, INVENTORY_CLICK_GAP_MS);
        }
      }, () => {
        if (group.id === 'inventory-drop') inventoryClickInFlight = false;
        claimHealth[group.id] = { ...claimHealth[group.id], kind: group.kind, state: 'detection-failed' };
      });
      return true;
    }

    function scanClaimGroups(root = document, kind = '') {
      if (!kind) {
        if (claimScanTimer) { clearTimeout(claimScanTimer); claimScanTimer = null; }
        lastClaimScanAt = Date.now();
        claimScanQueuedAt = 0;
      }
      let queued = 0;
      for (const group of CLAIM_GROUPS) {
        if (kind && kind !== group.kind) continue;
        const applicable = group.applies() && (group.kind === 'bonus' ? settings.claimBonus : settings.claimDrops);
        const checkedAt = Date.now();
        const previous = claimHealth[group.id] || {};
        claimHealth[group.id] = {
          ...previous,
          kind: group.kind,
          applicable,
          state: applicable ? 'no-claimable-reward' : 'not-applicable',
          checkedAt,
          checks: Number(previous.checks || 0) + 1,
          consecutiveNoMatch: applicable ? Number(previous.consecutiveNoMatch || 0) + 1 : 0,
        };
        if (!applicable) continue;
        try {
          const candidates = new Set();
          for (const node of [...(root.matches?.(group.selector) ? [root] : []), ...(root.querySelectorAll?.(group.selector) || [])]) {
            const button = node.closest?.('button');
            if (button && isSafeClaimTarget(button, group)) candidates.add(button);
          }
          if (group.id === 'inventory-drop') {
            for (const card of document.querySelectorAll(TWITCH_DOM_SELECTORS.inventoryCard)) {
              if (!card.querySelector(TWITCH_DOM_SELECTORS.rewardPresentation)) continue;
              for (const button of card.querySelectorAll('button')) if (isDropClaimButton(button) && isSafeClaimTarget(button, group)) candidates.add(button);
            }
          }
          if (candidates.size) {
            claimHealth[group.id].state = 'matched';
            claimHealth[group.id].lastMatchedAt = checkedAt;
            claimHealth[group.id].matchCount = Number(claimHealth[group.id].matchCount || 0) + candidates.size;
            claimHealth[group.id].consecutiveNoMatch = 0;
          }
          let remainingInventory = false, startedInventory = false;
          for (const button of candidates) {
            if (group.id === 'inventory-drop') {
              if (!detourAllows(button) || !buttonCanAttempt(button, group)) continue;
              if (startedInventory || inventoryClickInFlight || Date.now() - lastInventoryDropClickAt < INVENTORY_CLICK_GAP_MS) { remainingInventory = true; continue; }
              if (queuePageClaim(button, group)) { startedInventory = true; queued += 1; }
            } else if (queuePageClaim(button, group)) queued += 1;
          }
          if (remainingInventory) queueClaimScan('inventory-pace', false, INVENTORY_CLICK_GAP_MS);
        } catch (_) { claimHealth[group.id].state = 'detection-failed'; claimHealth[group.id].lastFailureAt = Date.now(); }
      }
      renderClaimHistory();
      return queued;
    }

    function queueClaimScan(reason = 'mutation', immediate = false, delayMs = CLAIM_SCAN_MIN_INTERVAL_MS) {
      if(sitePaused())return;
      if (!settings.claimBonus && !settings.claimDrops) return;
      const now = Date.now();
      const earliest = immediate ? now : Math.max(now, lastClaimScanAt + delayMs);
      if (claimScanTimer && claimScanQueuedAt && claimScanQueuedAt <= earliest) return;
      if (claimScanTimer) clearTimeout(claimScanTimer);
      claimScanQueuedAt = earliest;
      claimScanTimer = setTimeout(() => {
        claimScanTimer = null;
        claimScanQueuedAt = 0;
        scanClaimGroups();
      }, Math.max(0, earliest - now));
    }

    function claimSelectorHealthSnapshot(now = Date.now()) {
      return Object.fromEntries(Object.entries(claimHealth).map(([id, entry]) => [id, {
        ...entry,
        health: DropperActiveViewing.selectorHealth(entry, now),
      }]));
    }

    function claimHealthSummary(now = Date.now()) {
      const records = claimLedger().snapshot();
      if (claimLedger().storageFailed) return 'Claim history unavailable · Check browser storage';
      const confirmed = records.filter(record => record.outcome === 'confirmed' || record.outcome === 'already-claimed').length;
      const pending = records.filter(record => record.outcome === 'pending' || record.outcome === 'retryable').length;
      const attention = records.filter(record => record.outcome === 'blocked' || record.outcome === 'unconfirmed').length;
      const parts = [];
      if (!records.length) parts.push('Claims: none');
      else {
        parts.push(`Claims: ${confirmed} confirmed`);
        if (pending) parts.push(`${pending} pending`);
        if (attention) parts.push(`${attention} needs attention`);
      }

      const labels = {
        'monitoring': 'monitoring',
        'observed': 'control observed',
        'observed-recently': 'control seen recently',
        'stale-observation': 'control not seen recently',
        'action-pending': 'claim pending',
        'degraded': 'detector degraded',
      };
      const health = claimSelectorHealthSnapshot(now);
      for (const [id, entry] of Object.entries(health)) {
        if (!entry?.applicable) continue;
        const label = id === 'bonus' ? 'Bonus' : id === 'inventory-drop' ? 'Inventory' : 'Drop';
        parts.push(`${label}: ${labels[entry.health?.status] || entry.health?.status || 'monitoring'}`);
      }

      const sweep = inventoryClaimSweepState || {};
      if (sweep.reason === 'claimed') parts.push(`Inventory sweep: ${Number(sweep.confirmed || 0)} claimed`);
      else if (sweep.reason === 'none-ready') parts.push('Inventory sweep: none ready');
      else if (sweep.reason === 'page-claim') parts.push(`Inventory sweep: ${sweep.pageClaims.length} wait for Twitch's Claim button`);
      else if (sweep.reason === 'page-spent') parts.push(`Inventory sweep: ${sweep.pageSpent.length} to claim on Twitch's inventory page`);
      else if (sweep.reason === 'inventory-unavailable') parts.push('Inventory sweep: unavailable');
      else if (sweep.reason === 'secondary-tab') parts.push('Inventory sweep: managed by another tab');
      else if (sweep.reason === 'disabled') parts.push('Inventory sweep: disabled');
      return parts.join(' · ');
    }

    function isDropClaimButton(button) {
      const text = cleanText(button.getAttribute("aria-label") || button.textContent || "");
      return /^(?:claim(?: (?:now|drop|reward))?|領取|领取|받기|получить)$/i.test(text);
    }

    async function claimDropViaGql(drop) {
      const instanceID = drop?.dropInstanceID;
      if (!settings.claimDrops || !instanceID || drop?.isClaimed || !dropProgressComplete(drop)) return false;
      const context = claimContext();
      if (context.account === 'signed-out') return false;
      const key = claimRecordKey(drop);
      if (!key) return false;
      // Twitch accepts a claim only with its page's own integrity token; until the page sends one, nothing is
      // sent and no attempt is used.
      if (typeof twitch.hasPageIntegrity === 'function' && !twitch.hasPageIntegrity()) {
        if (!claimWaitLogged.has(key)) { claimWaitLogged.add(key); logActivity('claim-waiting', `${cleanText(drop.name || 'A Drop')} waits for Twitch's page token to claim`, { rewardId: drop.id || null }); }
        return false;
      }
      try {
        return await withClaimLock(key, context, async () => {
          const ledger = claimLedger();
          // An unidentified page attempt must settle before a second path sends
          // a mutation for a possibly identical reward.
          if (ledger.snapshot().some(record => record.kind === 'drop' && !record.rewardId && record.outcome === 'pending')) return false;
          // Twitch's own button was pressed for this reward: the inventory, not a second submission, settles it.
          if (ledger.snapshot().some(record => record.key === `${key}:page` && record.outcome !== 'discarded')) return false;
          const attempt = ledger.begin({
            key, rewardId: drop.id || '', campaignId: drop.campaignId || drop.campaignKey || '',
            rewardName: cleanText(drop.name || drop.benefitEdges?.[0]?.benefit?.name || 'Drop'),
            game: cleanText(drop.game || ''), kind: 'drop'
          });
          if (!attempt) return false;
          logActivity('claim-attempt', 'Claim sent', { rewardId: attempt.rewardId, evidence: 'request' });
          try {
            const result = await gql([{ op: "claimDrop", variables: { input: { dropInstanceID: instanceID } } }]);
            // The answer counts wherever the tab is by now: the controller moves on while Twitch is slow. Not for another account.
            if (context.account !== storageAccountLogin()) { ledger.settle(key, attempt.attemptId, 'discarded', 'context-change'); return false; }
            const outcome = DropperActiveViewing.claimResponse(result[0]);
            recordClaimOutcome(ledger, attempt, outcome.outcome, outcome.evidence);
            // Twitch's reason for a refused claim, for the activity log and diagnostics.
            const twitchErrors = (Array.isArray(result[0]?.errors) ? result[0].errors : []).map(item => cleanText(item?.message)).filter(Boolean).join(' · ').slice(0, 160);
            if (twitchErrors) logActivity('claim-error', 'Twitch refused the claim', { rewardId: attempt.rewardId, error: twitchErrors });
            if (outcome.evidence === 'integrity') {
              lastClaimIntegrityFallback = { at: Date.now(), drop: drop.name || null, game: drop.game || null, alreadyOnInventory: isInventory(), navigatedToInventory: false };
              setStatus('Claim needs attention · Use Twitch claim control');
            }
            queueGqlPollSoon('claim-confirmation', 1500);
            return outcome.outcome === 'confirmed' || outcome.outcome === 'already-claimed';
          } catch (error) {
            if (context.account !== storageAccountLogin()) { ledger.settle(key, attempt.attemptId, 'discarded', 'context-change'); return false; }
            const outcome = DropperActiveViewing.claimFailure(error);
            recordClaimOutcome(ledger, attempt, outcome.outcome, outcome.evidence);
            if (outcome.evidence === 'integrity') {
              lastClaimIntegrityFallback = { at: Date.now(), drop: drop.name || null, game: drop.game || null, alreadyOnInventory: isInventory(), navigatedToInventory: false };
              setStatus('Claim needs attention · Use Twitch claim control');
            }
            return false;
          }
        });
      } catch (_) { return false; }
    }

    async function sweepClaimReadyInventory(campaigns, source = 'inventory') {
      const state = { at: Date.now(), source, candidates: 0, selected: 0, confirmed: 0, linkRequired: [], pageClaims: [], pageSpent: [], reason: '' };
      if (!settings.claimDrops) { state.reason = 'disabled'; inventoryClaimSweepState = state; return 0; }
      if (storageAccountLogin() === 'signed-out') { state.reason = 'signed-out'; inventoryClaimSweepState = state; return 0; }
      if (!isAutoRoutingController()) { state.reason = 'secondary-tab'; inventoryClaimSweepState = state; return 0; }
      const ready = DropperActiveViewing.inventoryClaimCandidates(campaigns, { limit: Infinity, excludeRewardId: currentDrop()?.id || '' });
      // Twitch answers the claim request for a game account it lists as not connected with success and keeps the
      // reward unclaimed, though its own Claim button on the inventory page hands it over (2026-12-02). Those, and
      // finished rewards the request has given up on, wait for that button (inventoryDetour); the rest are requested.
      const records = claimLedger().snapshot();
      const route = drop => {
        const prior = records.find(record => record.key === claimRecordKey(drop));
        // Twitch's button was pressed for it already: the request is not sent besides; after three presses Twitch did
        // not honour, the button is not visited for it either.
        const page = records.find(record => record.key === `${claimRecordKey(drop)}:page` && record.outcome !== 'discarded');
        if (page) return page.attempts >= 3 && page.outcome !== 'pending' && page.outcome !== 'retryable' ? 'spent' : 'done';
        if (!prior) return 'open';
        if (prior.outcome === 'pending') return 'busy';
        if (prior.outcome === 'retryable' && prior.attempts < 3) return Date.now() >= prior.nextAttemptAt ? 'open' : 'busy';
        return 'done';
      };
      const named = drop => ({ id: drop.id, name: drop.name, game: drop.game, campaign: drop.campaign, campaignId: drop.campaignId, campaignKey: drop.campaignKey || '' });
      // Three visits it stayed unclaimed through (whatever its buttons looked like): left for the viewer to claim.
      const visits = visitMemory().visits;
      const page = ready.filter(drop => { const how = route(drop); return drop.linkRequired || how === 'done' || how === 'spent'; });
      const spent = drop => route(drop) === 'spent' || (Number(visits[visitKey(drop)]) || 0) >= DETOUR_VISITS_PER_REWARD;
      state.pageClaims = page.filter(drop => !spent(drop)).map(named);
      state.pageSpent = page.filter(spent).map(named);
      state.linkRequired = ready.filter(drop => drop.linkRequired).map(named);
      const candidates = ready.filter(drop => !drop.linkRequired && route(drop) === 'open').slice(0, INVENTORY_CLAIM_SWEEP_LIMIT);
      state.candidates = candidates.length;
      if (!candidates.length) { state.reason = state.pageClaims.length ? 'page-claim' : state.pageSpent.length ? 'page-spent' : 'none-ready'; inventoryClaimSweepState = state; logInventorySweep(state); return 0; }
      for (const drop of candidates) {
        if (storageAccountLogin() === 'signed-out' || !isAutoRoutingController()) { state.reason = 'context-changed'; break; }
        state.selected += 1;
        const accepted = await claimDropViaGql(drop);
        if (accepted) state.confirmed += 1;
      }
      state.at = Date.now();
      if (!state.reason) state.reason = state.confirmed ? 'claimed' : 'checked';
      inventoryClaimSweepState = state;
      logInventorySweep(state);
      return state.confirmed;
    }

    // Logged when the sweep's outcome changes, not on every inventory poll.
    let lastSweepChecked = '', lastSweepLinks = '[]', lastSweepSpent = '[]';
    function logInventorySweep(state) {
      const checked = JSON.stringify([state.selected, state.confirmed]);
      const links = JSON.stringify(state.pageClaims.map(drop => drop.id || drop.name));
      if (state.selected && checked !== lastSweepChecked) {
        logActivity('inventory-claim-sweep', `Checked ${state.selected} completed inventory reward${state.selected === 1 ? '' : 's'} · ${state.confirmed} claimed`, {
          source: state.source, candidates: state.candidates, selected: state.selected, confirmed: state.confirmed, limit: INVENTORY_CLAIM_SWEEP_LIMIT,
        });
      }
      lastSweepChecked = state.selected ? checked : '';
      if (state.pageClaims.length && links !== lastSweepLinks) {
        const names = state.pageClaims.map(drop => drop.game ? `${drop.name} (${drop.game})` : drop.name).join(', ').slice(0, 240);
        logActivity('inventory-claim-sweep', `Waiting for Twitch's Claim button: ${names}`, { source: state.source, pageClaims: state.pageClaims.length, linkRequired: state.linkRequired.length });
      }
      lastSweepLinks = links;
      const spent = JSON.stringify((state.pageSpent || []).map(drop => drop.id || drop.name));
      if (state.pageSpent?.length && spent !== lastSweepSpent) {
        const names = state.pageSpent.map(drop => drop.game ? `${drop.name} (${drop.game})` : drop.name).join(', ').slice(0, 240);
        logActivity('inventory-claim-sweep', `Claim on Twitch's inventory page: ${names}`, { source: state.source, pageSpent: state.pageSpent.length });
      }
      lastSweepSpent = spent;
    }

    function queueInventoryClaimSweep(campaigns, source = 'inventory') {
      if (inventoryClaimSweepPromise) return inventoryClaimSweepPromise;
      if (!Array.isArray(campaigns)) {
        inventoryClaimSweepState = { at: Date.now(), source, candidates: null, selected: 0, confirmed: 0, reason: 'inventory-unavailable' };
        return Promise.resolve(0);
      }
      const snapshot = campaigns;
      inventoryClaimSweepPromise = Promise.resolve()
        .then(() => sweepClaimReadyInventory(snapshot, source))
        .catch(() => 0)
        .finally(() => { inventoryClaimSweepPromise = null; });
      return inventoryClaimSweepPromise;
    }

    function maybeClaimCurrentDrop(drop) {
      const now = Date.now();
      if (!drop?.dropInstanceID || now - lastDropAt < 1200) return;
      if ((drop.currentMinutes || 0) < (drop.requiredMinutes || Infinity)) return;
      // As in the sweep: for a game account Twitch lists as not connected the request succeeds and claims nothing.
      const campaign = drop.campaignObject;
      if (campaign?.self?.isAccountConnected === false || campaign?.isAccountConnected === false) return;

      const endMs = parseTime(drop.campaignEndAt || drop.dropEndAt);
      if (endMs && endMs <= now) return;
      if (now - lastClaimAttemptAt < CLAIM_RETRY_INTERVAL_MS) return;

      lastClaimAttemptAt = now;
      return claimDropViaGql(drop);
    }

    function syncClaimWatchers() {
      // One observer and one ledger own bonus and Drop page actions.
      if (bonusClaimObserver) { bonusClaimObserver.disconnect(); bonusClaimObserver = null; }
      if (sitePaused() || (!settings.claimBonus && !settings.claimDrops)) {
        dropClaimObserver?.disconnect(); dropClaimObserver = null;
        clearTimeout(claimScanTimer); claimScanTimer = null;
        return;
      }
      if (!dropClaimObserver && document.documentElement) {
        dropClaimObserver = new MutationObserver(() => queueClaimScan('mutation'));
        dropClaimObserver.observe(document.documentElement, { childList: true, subtree: true });
      }
      queueClaimScan('watcher-sync', true);
    }

    function nativeRewardClaimEvidence(inventory = null, campaigns = []) {
      const storageKey = 'dropper-native-earned-rewards-v1';
      const saved = readSession(storageKey, { claims: [], groups: [] });
      const claims = new Set(listOf(saved?.claims));
      const groups = new Map(listOf(saved?.groups).filter(group => Array.isArray(group?.rewardIds)).map(group => [group.key, group]));
      // Which rewards of a campaign give an item, gathered from every reply: `campaign:item` to reward IDs.
      const givers = new Map(listOf(saved?.givers).filter(entry => Array.isArray(entry?.[1])));
      let changed = false;
      for (const edge of Array.isArray(inventory?.earnedDropRewards?.edges) ? inventory.earnedDropRewards.edges : []) {
        const reward = edge?.node;
        const campaignId = cleanText(reward?.campaign?.id).toLowerCase();
        const rewardId = cleanText(reward?.item?.id);
        if (reward?.status !== 'CLAIMED' || !campaignId || !rewardId) continue;
        const key = campaignId + ':' + rewardId;
        if (!claims.has(key)) { claims.add(key); changed = true; }
      }
      for (const campaign of campaigns || []) {
        const campaignId = cleanText(campaign?.id).toLowerCase();
        if (!campaignId) continue;
        for (const giver of [...listOf(campaign.rewardGroups), ...listOf(campaignDrops(campaign)), ...listOf(campaign.eventBasedDrops)]) {
          for (const item of itemIds(giver)) {
            const key = campaignId + ':' + item, known = givers.get(key) || [], id = cleanText(giver.id);
            if (!known.includes(id)) { givers.set(key, [...known, id]); changed = true; }
          }
        }
        for (const group of listOf(campaign.rewardGroups)) {
          const id = cleanText(group?.id);
          if (!id) continue;
          const key = campaignId + ':' + id;
          const rewardIds = (Array.isArray(group.rewards) ? group.rewards : []).map(reward => cleanText(reward?.id));
          const criteria = group.progressCriteria;
          // Only exact, complete identities for explicitly non-repeatable watch
          // groups prove that the corresponding routing target is already done.
          if (criteria?.requirementType !== 'WATCH') {
            if (groups.delete(key)) changed = true;
            continue;
          }
          const claimableOnce = criteria.isRepeatable === false && rewardIds.length > 0 && rewardIds.every(Boolean);
          const record = { key, campaignId, id, rewardIds, claimableOnce, name: cleanText(group.name),
            requiredMinutes: Number(criteria.requirements?.minutesWatched) || 0 };
          if (JSON.stringify(groups.get(key)) !== JSON.stringify(record)) { groups.set(key, record); changed = true; }
        }
      }
      const state = { claims: [...claims].slice(-2000), groups: [...groups.values()].slice(-2000), givers: [...givers].slice(-2000) };
      if (changed) writeSession(storageKey, state);
      const retainedClaims = new Set(state.claims);
      // Twitch's list of earned rewards names the item, not the reward. It proves a reward claimed when all its items were
      // claimed and one of them comes from this reward alone, as far as Twitch's replies have said. (Groups kept from before
      // `givers` count against each other, but prove nothing until a reply names their items again.)
      const alone = (group, id) => {
        const known = givers.get(group.campaignId + ':' + id);
        return known?.length === 1 && known[0] === group.id &&
          !state.groups.some(other => other.campaignId === group.campaignId && other.id !== group.id && other.rewardIds.includes(id));
      };
      const claimedGroups = new Set(state.groups.filter(group => group.claimableOnce && group.rewardIds.length &&
        group.rewardIds.every(id => retainedClaims.has(group.campaignId + ':' + id)) && group.rewardIds.some(id => alone(group, id))).map(group => group.key));
      return { ...state, claimedGroups };
    }

    function overlayNativeClaimedRewards(campaigns) {
      const evidence = nativeRewardClaimEvidence(null, campaigns);
      return (campaigns || []).map(campaign => {
        const campaignId = cleanText(campaign?.id).toLowerCase();
        const drops = (campaign.timeBasedDrops || campaign.drops || []).map(drop =>
          evidence.claimedGroups.has(campaignId + ':' + cleanText(drop.id))
            ? { ...drop, self: { ...drop.self, isClaimed: true } } : drop);
        for (const group of evidence.groups) {
          if (group.campaignId !== campaignId || !evidence.claimedGroups.has(group.key) ||
              drops.some(drop => cleanText(drop.id) === group.id)) continue;
          drops.push({ id: group.id, name: group.name, requiredMinutesWatched: group.requiredMinutes,
            self: { isClaimed: true, currentMinutesWatched: null } });
        }
        // A partial legacy list must not turn one claimed native group into a
        // completed campaign. Missing groups still need an authoritative lookup.
        // A reward campaign's own progress list is that lookup (its later rewards are not listed until they unlock).
        const nativeRewardsPending = !campaign.rewardCampaign && evidence.groups.some(group => group.campaignId === campaignId &&
          !evidence.claimedGroups.has(group.key) && !drops.some(drop => cleanText(drop.id) === group.id));
        return { ...campaign, timeBasedDrops: drops, nativeRewardsPending };
      });
    }

    // Finished rewards only Twitch's own Claim button hands over (pageClaims): the tab in charge, while it earns on a
    // stream Dropper chose, visits the inventory page (the controller makes the move, under its own holds and guards),
    // where the inventory claim step presses the buttons of the waiting campaigns, and goes back to that stream. At
    // most every 30 minutes, or a day after a visit with nothing to press. The controller holds from
    // leaving until the stream is back, then rechecks it.
    const DETOUR_KEY = 'claimDetour';
    const DETOUR_VISITS_PER_REWARD = 3;
    // When the next visit may start and how often each reward had one: the account's, so a new tab does not start
    // over. The tab keeps a copy in case the browser refuses the shared one.
    function visitMemory(now = Date.now()) {
      const [shared, own] = [store.kept.get('claimVisits', null), store.session.get('claimVisits', null)].map(saved => {
        const value = saved && typeof saved === 'object' ? saved : {};
        return { lastAt: Number(value.lastAt) || 0, nextAt: Number(value.nextAt) || 0, offset: Number(value.offset) || 0, visits: value.visits && typeof value.visits === 'object' ? value.visits : {} };
      });
      const last = own.lastAt > shared.lastAt ? own : shared;
      return isAhead(last.lastAt, now) ? { ...last, lastAt: 0, nextAt: 0 } : last;
    }
    function saveVisitMemory(value) { store.kept.set('claimVisits', value); store.session.set('claimVisits', value); }
    // The sweep's waiting rewards, less those another tab's visits used up since.
    function waitingForVisit() {
      const { visits } = visitMemory();
      return (inventoryClaimSweepState?.pageClaims || []).filter(drop => (Number(visits[visitKey(drop)]) || 0) < DETOUR_VISITS_PER_REWARD);
    }
    const visitKey = drop => cleanText(drop?.id || `${drop?.campaignId || drop?.campaign || ''}:${drop?.name || ''}`).toLowerCase();
    const CHANNEL = /^[a-z0-9_]{1,25}$/;
    function detourState() { const saved = store.session.get(DETOUR_KEY, null); return saved && typeof saved === 'object' ? saved : {}; }
    // During a visit only the waiting campaigns' sections of the page count, so another Claim button there cannot
    // spend the visit.
    const normal = value => cleanText(value).replace(/\s+/g, ' ').toLowerCase();
    const leaves = node => [...node.querySelectorAll('*')].filter(leaf => !leaf.children?.length).map(leaf => normal(leaf.textContent)).filter(Boolean);
    // The campaign a section of the inventory page belongs to: a link carrying exactly its ID (a path part or a query
    // value), or an element whose whole text is exactly its name.
    function sectionIs(card, campaign) {
      const id = normal(campaign.campaignId), name = normal(campaign.campaign);
      if (id && [...card.querySelectorAll('a[href]')].some(link => {
        try { const url = new URL(link.getAttribute('href'), 'https://www.twitch.tv'); return url.pathname.split('/').some(part => normal(part) === id) || [...url.searchParams.values()].some(value => normal(value) === id); } catch (_) { return false; }
      })) return true;
      return Boolean(name && leaves(card).includes(name));
    }
    function cachedRewardValid(cached, card, rewardIdAttr, instanceIdAttr, saved) {
      if (!cached?.reward) return false;
      if (card && cached.card && cached.card !== card) return false;
      if (rewardIdAttr && cached.reward.id !== rewardIdAttr) return false;
      if (instanceIdAttr && cached.reward.dropInstanceID && cached.reward.dropInstanceID !== instanceIdAttr) return false;
      if (saved.active) {
        const rewards = Array.isArray(saved.rewards) ? saved.rewards : [];
        return rewards.some(item => item.id === cached.reward.id && cleanText(item.campaignId || item.campaign).toLowerCase() === cleanText(cached.reward.campaignId || cached.reward.campaign).toLowerCase());
      }
      return readInventory().some(campaign => (campaign.timeBasedDrops || campaign.drops || []).some(drop => drop.id === cached.reward.id));
    }
    // During a visit only the buttons of the rewards it came for count: by the reward ID a button carries, or else by
    // the nearest part of its section that names a reward, which must be one of those and not one left to the viewer.
    function matchInventoryReward(button) {
      const saved = detourState();
      const card = button?.closest?.(TWITCH_DOM_SELECTORS.inventoryCard);
      if (!card) return { allowed: false, reward: null };
      const carrier = button.closest?.('[data-drop-id],[data-drop-instance-id]');
      const rewardIdAttr = cleanText(carrier?.getAttribute?.('data-drop-id'));
      const instanceIdAttr = cleanText(carrier?.getAttribute?.('data-drop-instance-id'));
      const cached = matchedButtonRewards.get(button);
      if (cached) {
        if (cachedRewardValid(cached, card, rewardIdAttr, instanceIdAttr, saved)) return { allowed: true, reward: cached.reward, fromDomAttr: cached.fromDomAttr };
        matchedButtonRewards.delete(button);
      }
      const records = claimLedger().snapshot();
      const attempted = item => {
        const base = claimRecordKey(item), k = base ? `${base}:page` : '';
        if (!k) return false;
        const prior = records.find(record => record.key === k && record.outcome !== 'discarded');
        return Boolean(prior && (prior.outcome !== 'retryable' || prior.attempts >= 3 || Date.now() < prior.nextAttemptAt));
      };
      const bound = new Set();
      for (const other of card.querySelectorAll('button')) {
        if (other === button) continue;
        const entry = matchedButtonRewards.get(other)?.reward;
        const k = entry ? claimRecordKey(entry) : '';
        if (k) bound.add(k);
      }
      if (saved.active) {
        const rewards = (Array.isArray(saved.rewards) ? saved.rewards : []).filter(item => sectionIs(card, item));
        if (!rewards.length) return { allowed: false, reward: null };
        if (rewardIdAttr) {
          const matched = rewards.find(item => item.id === rewardIdAttr);
          return matched ? { allowed: true, reward: matched, fromDomAttr: true } : { allowed: false, reward: null };
        }
        const left = new Set((Array.isArray(saved.skip) ? saved.skip : []).filter(item => sectionIs(card, item)).map(item => normal(item.name)).filter(Boolean));
        for (let node = button.parentElement; node; node = node.parentElement) {
          const texts = leaves(node);
          if (texts.some(text => left.has(text))) return { allowed: false, reward: null };
          const matches = rewards.filter(item => { const name = normal(item.name); return name && texts.includes(name); });
          if (matches.length) {
            const pick = matches.find(item => !attempted(item) && !bound.has(claimRecordKey(item))) || matches.find(item => !attempted(item)) || matches[0];
            return { allowed: true, reward: pick, fromDomAttr: false };
          }
          if (node === card) break;
        }
        return { allowed: false, reward: null };
      }
      const candidates = [];
      for (const campaign of readInventory()) {
        if (!sectionIs(card, { campaignId: campaign.id, campaign: campaign.name })) continue;
        const cId = String(campaign.id || ''), cKey = campaignKey(campaign), game = campaignGameName(campaign);
        for (const drop of campaign.timeBasedDrops || campaign.drops || []) {
          if (drop?.self?.isClaimed) continue;
          const entry = { id: drop.id, campaignId: cId, campaignKey: cKey, dropInstanceID: drop.self?.dropInstanceID || '', name: drop.name || drop.benefitEdges?.[0]?.benefit?.name || 'Drop', game };
          if (rewardIdAttr && drop.id === rewardIdAttr) return { allowed: true, reward: entry, fromDomAttr: true };
          if (instanceIdAttr && drop.self?.dropInstanceID === instanceIdAttr) return { allowed: true, reward: entry, fromDomAttr: true };
          const req = Number(drop?.requiredMinutesWatched), cur = drop?.self?.currentMinutesWatched;
          if (req > 0 && cur != null && Number(cur) >= req) candidates.push(entry);
        }
      }
      if (!candidates.length) return { allowed: false, reward: null };
      for (let node = button.parentElement; node; node = node.parentElement) {
        const texts = leaves(node);
        const matches = candidates.filter(item => { const name = normal(item.name); return name && texts.includes(name); });
        if (matches.length) {
          const fresh = matches.filter(item => !attempted(item) && !bound.has(claimRecordKey(item)));
          if (fresh.length === 1) return { allowed: true, reward: fresh[0], fromDomAttr: false };
          if (fresh.length > 1) return { allowed: true, reward: null };
          if (matches.length === 1 || matches.every(item => attempted(item))) return { allowed: true, reward: matches[0], fromDomAttr: false };
          return { allowed: true, reward: null };
        }
        if (node === card) break;
      }
      return { allowed: false, reward: null };
    }
    function detourAllows(button) {
      if (!detourState().active) return true;
      return matchInventoryReward(button).allowed;
    }
    function inventoryClaimable() {
      const group = CLAIM_GROUPS.find(item => item.id === 'inventory-drop');
      for (const card of document.querySelectorAll(TWITCH_DOM_SELECTORS.inventoryCard)) {
        if (!card.querySelector(TWITCH_DOM_SELECTORS.rewardPresentation)) continue;
        for (const button of card.querySelectorAll('button')) if (isDropClaimButton(button) && isSafeClaimTarget(button, group) && detourAllows(button) && buttonCanAttempt(button, group)) return true;
      }
      return false;
    }
    function endDetour(saved, now, why, extra = {}) {
      const memory = visitMemory(now), startedAt = Number(saved.startedAt) || 0;
      const pressed = claimLedger().snapshot().some(record => String(record.key).endsWith(':page') && Number(record.at) >= startedAt);
      if (pressed && memory.lastAt === startedAt) saveVisitMemory({ ...memory, nextAt: startedAt + DETOUR_EVERY_MS });
      store.session.set(DETOUR_KEY, { lastAt: Math.min(Number(saved.lastAt) || now, now), endedAt: now, ...extra });
      logActivity('claim-detour', why === 'back' ? 'Back on the stream after Twitch\'s inventory' : 'Inventory visit ended', { why, stayedMs: saved.arrivedAt ? now - saved.arrivedAt : 0 });
    }
    // What the visit asks of the caller now: 'go' (the controller moves there; detourBegin once it did), 'hold',
    // 'return' (load the stream page), 'arrived' (back on the stream: the controller rechecks it), or nothing.
    function inventoryDetour({ state = '', stream = '' } = {}, now = Date.now()) {
      const saved = detourState();
      if (saved.active) {
        const channel = cleanText(saved.channel).toLowerCase();
        // Begun before the clock was set back: its waits would hold the tab here for as long as the step.
        if (!CHANNEL.test(channel) || isAhead(saved.startedAt, now)) { endDetour(saved, now, 'bad-record'); return { action: '' }; }
        if (saved.phase === 'return') {
          if (watchingLogin() === channel) { endDetour(saved, now, 'back', { returnedAt: now }); return { action: 'arrived' }; }
          if (now - Number(saved.returnAt || 0) > DETOUR_ARRIVE_MS) { endDetour(saved, now, 'not-back'); return { action: '' }; }
          return { action: 'hold' };
        }
        if (sitePaused() || !settings.claimDrops) { endDetour(saved, now, 'claims-off'); return { action: '' }; }
        if (!isInventory()) {
          // The viewer moved on from the inventory page, or Twitch never showed it: nothing to go back for.
          if (saved.arrivedAt || now - Number(saved.startedAt || 0) > DETOUR_ARRIVE_MS) { endDetour(saved, now, saved.arrivedAt ? 'left' : 'not-shown'); return { action: '' }; }
          return { action: 'hold' };
        }
        const arrivedAt = Number(saved.arrivedAt) || now;
        if (!saved.arrivedAt) store.session.set(DETOUR_KEY, { ...saved, arrivedAt });
        const stayed = now - arrivedAt;
        if (stayed >= DETOUR_SETTLE_MS && (!inventoryClaimable() || stayed >= DETOUR_MAX_MS)) {
          // Another tab took charge meanwhile: this one stays where it is.
          if (!isAutoRoutingController()) { endDetour({ ...saved, arrivedAt }, now, 'not-in-charge'); return { action: '' }; }
          store.session.set(DETOUR_KEY, { ...saved, arrivedAt, phase: 'return', returnAt: now });
          logActivity('claim-detour', 'Going back to the stream from Twitch\'s inventory', { why: stayed >= DETOUR_MAX_MS ? 'time-limit' : 'no-button-left', stayedMs: stayed });
          return { action: 'return', url: `https://www.twitch.tv/${channel}` };
        }
        // A still page sends no changes to wake the claim step, so each heartbeat of the visit asks for a look.
        queueClaimScan('inventory-visit');
        return { action: 'hold' };
      }
      const channel = cleanText(stream).toLowerCase();
      if (!settings.claimDrops || sitePaused() || !isAutoRoutingController() || state !== 'earning' || !CHANNEL.test(channel) || watchingLogin() !== channel) return { action: '' };
      if (!waitingForVisit().length || now < visitMemory(now).nextAt || (now - Number(saved.lastAt || 0) < DETOUR_EVERY_MS && !isAhead(saved.lastAt, now))) return { action: '' };
      return { action: 'go', url: INVENTORY_URL, channel };
    }
    function detourBegin(channel, now = Date.now()) {
      const login = cleanText(channel).toLowerCase(), waiting = waitingForVisit();
      if (!CHANNEL.test(login)) return false;
      const seen = new Set(), all = [];
      for (const drop of waiting) {
        const item = { id: cleanText(drop.campaignId), name: cleanText(drop.campaign) };
        const key = (item.id || item.name).toLowerCase();
        if (key && !seen.has(key)) { seen.add(key); all.push(item); }
      }
      const memory = visitMemory(now), offset = all.length > INVENTORY_VISIT_CAMPAIGNS ? memory.offset % all.length : 0;
      const campaigns = [...all.slice(offset), ...all.slice(0, offset)].slice(0, INVENTORY_VISIT_CAMPAIGNS);
      // Each reward of the campaigns this visit looks for counts one visit.
      const visits = { ...memory.visits }, looked = new Set(campaigns.map(item => (item.id || item.name).toLowerCase()));
      for (const drop of waiting) if (looked.has(cleanText(drop.campaignId || drop.campaign).toLowerCase())) {
        const key = visitKey(drop), count = (Number(visits[key]) || 0) + 1;
        delete visits[key]; visits[key] = count; // the newest last, so the cut below drops the oldest
      }
      // Kept even when a reward is missing from one list: Twitch's lists come back incomplete at times.
      // A day's wait until a button is pressed (endDetour).
      saveVisitMemory({ lastAt: now, nextAt: now + DETOUR_IDLE_MS, offset: offset + campaigns.length, visits: Object.fromEntries(Object.entries(visits).slice(-500)) });
      const inVisit = drop => looked.has(cleanText(drop.campaignId || drop.campaign).toLowerCase());
      const reward = drop => ({ id: cleanText(drop.id), name: cleanText(drop.name), game: cleanText(drop.game), campaignId: cleanText(drop.campaignId), campaignKey: cleanText(drop.campaignKey), campaign: cleanText(drop.campaign) });
      const rewards = waiting.filter(inVisit).map(reward), skip = (inventoryClaimSweepState?.pageSpent || []).filter(inVisit).map(reward);
      anonymousClaimBackoff.drop = { streak: 0, until: 0 };
      lastInventoryDropClickAt = 0;
      store.session.set(DETOUR_KEY, { active: true, phase: 'visit', startedAt: now, lastAt: now, channel: login, campaigns, rewards, skip });
      logActivity('claim-detour', `Opening Twitch's inventory to claim ${waiting.length} reward${waiting.length === 1 ? '' : 's'}`, { rewards: waiting.length, from: login });
      return true;
    }
    const detourHolding = () => Boolean(detourState().active);
    // A visit, or the first moments back on the stream: page loads Dropper S must not take as the viewer opening Twitch.
    const detourVisiting = (now = Date.now()) => { const saved = detourState(); const over = Math.max(Number(saved.returnedAt) || 0, Number(saved.endedAt) || 0); return Boolean(saved.active) || (now - over < 20 * 1000 && !isAhead(over, now)); };
    // The controller refused the way back (switching turned off, the viewer's hold, another device's turn): stay here.
    function detourCancel(why = 'return-held', now = Date.now()) { const saved = detourState(); if (saved.active) endDetour(saved, now, why); }

    // A finished reward that is the controller's target, claimed once its watch time is complete. The caller waits
    // for it, so a claim Twitch answers at once is settled before the controller moves on.
    async function heartbeat() {
      currentSettings = readSettings();
      const drop = currentDrop();
      if (settings.claimDrops && drop) return maybeClaimCurrentDrop(drop);
      return false;
    }
    function refreshSettings() { currentSettings = readSettings(); syncClaimWatchers(); }

    return Object.freeze({
      heartbeat, refreshSettings, syncWatchers: syncClaimWatchers, scan: scanClaimGroups, queueScan: queueClaimScan,
      claim: claimDropViaGql, sweep: queueInventoryClaimSweep, reconcile: reconcileClaimHistory,
      ledger: () => claimLedger().snapshot(), summary: claimHealthSummary, health: claimSelectorHealthSnapshot,
      nativeEvidence: nativeRewardClaimEvidence, overlayClaimed: overlayNativeClaimedRewards, integrityFallback: () => lastClaimIntegrityFallback,
      inventoryDetour, detourBegin, detourHolding, detourVisiting, detourCancel,
    });
  }

// The data layer: when to ask Twitch, and what the answers mean. It keeps the inventory, the dashboard catalog,
  // DropCampaignDetails for rewards still missing details, and the reward session on the current channel, and
  // builds the one campaign pool the controller reads. Only twitch.request reaches the network. 3.x's poll path
  // mixed data and routing decisions; here a poll only updates data and hands channel evidence to the controller.
  const POLL_INTERVAL_MS = 60 * 1000;
  const POLL_RECOVERY_INTERVAL_MS = 30 * 1000;
  const POLL_MAX_BACKOFF_MS = 5 * 60 * 1000;
  const POLL_STARTUP_QUIET_MS = 12 * 1000;
  const POLL_MIN_GAP_MS = 15 * 1000;
  const POLL_URGENT_GAP_MS = 5 * 1000;
  const DASHBOARD_STALE_MS = 5 * 60 * 1000;
  const DETAILS_RETRY_MS = 60 * 1000;
  const DETAILS_MISS_TTL_MS = 15 * 60 * 1000;
  const DETAILS_BATCH = 8;

  const dropsOf = campaign => campaign?.timeBasedDrops || campaign?.drops || [];
  const gameOf = campaign => cleanText(campaign?.game?.displayName || campaign?.game?.name || '');
  const knownMinutes = value => value == null || value === '' || !Number.isFinite(Number(value)) || Number(value) < 0 ? null : Number(value);
  // What progressReadAt goes by is held to the inventory's standard (inventoryResponseState): a reply without an
  // error, every row an object with a text ID, and a counter that is a number.
  const errorFree = row => !(Array.isArray(row?.errors) && row.errors.length);
  const rowKey = row => (row && typeof row === 'object' && !Array.isArray(row) && typeof row.id === 'string' ? cleanText(row.id).toLowerCase() : '');
  const countedMinutes = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;

  // The reward Twitch says this channel is crediting (DropCurrentSessionContext), matched to a known campaign.
  function parseSessionDrop(result, campaignList) {
    const session = result?.data?.currentUser?.dropCurrentSession || result?.data?.currentUser?.dropCurrentSessionContext || {};
    if (Object.hasOwn(session, 'currentSession') && session.currentSession === null) return null;
    const node = session.currentSession || session.drop || session;
    const dropNode = node.drop || node.currentDrop || (node.id || node.name ? node : {});
    const dropId = dropNode.id || node.dropID || session.dropID || '';
    const current = knownMinutes(dropNode.self?.currentMinutesWatched ?? dropNode.currentMinutesWatched ?? node.currentMinutesWatched ?? session.currentMinutesWatched);
    if (!dropId && current === null && !dropNode.name) return null;
    let matched = null;
    for (const campaign of campaignList || []) {
      const drop = dropId ? dropsOf(campaign).find(item => item.id === dropId) : null;
      if (drop) { matched = { campaign, drop }; break; }
    }
    const drop = matched?.drop || dropNode;
    const campaign = matched?.campaign;
    if (requiresSubscription(drop)) return null;
    const required = Number(drop.requiredMinutesWatched ?? node.requiredMinutesWatched ?? session.requiredMinutesWatched) || 0;
    const minutes = current ?? knownMinutes(drop.self?.currentMinutesWatched);
    if (!drop.name && !required && !dropId) return null;
    return {
      id: drop.id || dropId || '', isClaimed: Boolean(drop.self?.isClaimed), name: drop.name || drop.benefitEdges?.[0]?.benefit?.name || 'Current drop',
      game: gameOf(campaign) || cleanText(drop.game?.displayName || drop.game?.name || session.game?.displayName || session.game?.name || ''),
      gameSlug: campaign?.game?.slug || '', campaignId: campaign?.id || '', campaignKey: campaign ? campaignKey(campaign) : '', campaign: campaign?.name || '',
      campaignStartAt: campaign?.startAt || '', campaignEndAt: campaign?.endAt || drop.endAt || '', dropStartAt: drop.startAt || '', dropEndAt: drop.endAt || '',
      percent: progressPercent(minutes, required), currentMinutes: minutes, requiredMinutes: required, remainingMinutes: minutes == null ? null : Math.max(0, required - minutes),
      dropInstanceID: drop.self?.dropInstanceID || drop.dropInstanceID || node.dropInstanceID || session.dropInstanceID || '', session: true,
    };
  }

  // Campaigns this channel supports (ChannelDropsCampaigns).
  function parseAvailableCampaigns(result) {
    const channel = result?.data?.channel || result?.data?.user || {};
    const list = result?.data?.channelDropCampaigns || channel.viewerDropCampaigns || channel.dropCampaigns;
    return Array.isArray(list) ? list : [];
  }

  // How a session reward relates to the selected one: the exact reward, the same campaign without a reward ID
  // (campaign fallback), another reward of the same campaign, or unrelated.
  function sessionIdentity(drop, target) {
    const lower = value => cleanText(value).toLowerCase();
    // A repeatable reward is listed once per repeat (`group:2`); Twitch's session names the group itself.
    const base = value => lower(value).replace(/:\d+$/, '');
    const targetKey = lower(target?.campaignKey || target?.campaignId), targetId = base(target?.id);
    const key = lower(drop?.campaignKey || drop?.campaignId), id = base(drop?.id);
    const campaignMatched = Boolean(targetKey && key && targetKey === key);
    const dropMatched = Boolean(targetId && id && targetId === id);
    const exact = Boolean(dropMatched && (!(targetKey && key) || campaignMatched));
    const fallback = Boolean(campaignMatched && !(targetId && id));
    const otherReward = Boolean(campaignMatched && targetId && id && !dropMatched);
    return { level: exact ? 'exact-drop' : fallback ? 'campaign-fallback' : otherReward ? 'campaign-only-different-drop' : 'none', matches: exact || fallback };
  }

  // Inventory minutes are authoritative; a matching session counter may run ahead of them (never past the
  // requirement), and stands in when the inventory has no live row. A catalog shell's 0 never hides the session.
  function reconcileProgress({ sessionMinutes = null, inventoryMinutes = null, required = 0, inventoryLive = false, sessionEligible = true } = {}) {
    const inventoryValid = inventoryMinutes != null && Number.isFinite(Number(inventoryMinutes)) && Number(inventoryMinutes) >= 0;
    const sessionValid = sessionEligible && sessionMinutes != null && Number.isFinite(Number(sessionMinutes)) && Number(sessionMinutes) >= 0;
    let chosen = null, source = 'none';
    if (inventoryValid && (inventoryLive || Number(inventoryMinutes) > 0)) {
      chosen = Number(inventoryMinutes); source = 'inventory-authoritative';
      if (sessionValid && Number(sessionMinutes) > chosen && (!required || Number(sessionMinutes) <= required)) { chosen = Number(sessionMinutes); source = 'session-ahead-of-inventory'; }
    } else if (sessionValid) {
      if (required && Number(sessionMinutes) > required) source = 'session-rejected-implausible';
      else { chosen = Number(sessionMinutes); source = inventoryValid ? 'session-over-catalog-shell' : 'session-fallback'; }
    } else if (inventoryValid) { chosen = Number(inventoryMinutes); source = inventoryLive ? 'inventory-authoritative' : 'catalog-shell'; }
    if (required > 0 && chosen != null) chosen = Math.min(required, Math.max(0, chosen));
    return { minutes: chosen, source };
  }

  // Page-scraped rows (`page:` IDs) give way to a real open campaign for the same game.
  // Reward campaigns. Twitch lists them beside Drops campaigns, some with their game (the Minecraft quests of December
  // 2026). For one without, the first word of the name is the search term ("GTAVI Launch Celebration"), and a category is
  // accepted only when that word is its acronym or part of its name; one that lists many participating categories is left alone.
  const REWARD_PROGRESS_MS = 5 * 60 * 1000;
  const REWARD_SEARCH_RETRY_MS = 6 * 60 * 60 * 1000;
  const rewardWord = campaign => cleanText(campaign?.name).split(/\s+/)[0] || '';
  function rewardGame(campaign) {
    const game = campaign?.game, name = cleanText(game?.displayName || game?.name);
    return name ? { id: String(game.id || ''), name, slug: cleanText(game.slug) } : null;
  }
  // The channels a campaign's text says to watch ("Watch 15 minutes of /philza streaming Minecraft to earn …"): only they
  // count. A name anywhere else in it, such as a chat command or a page to redeem on, is no channel to watch.
  const CHANNEL_NAME = '(?:(?:https?:\\/\\/)?(?:www\\.)?twitch\\.tv)?\\/[a-z0-9_]{3,25}\\/?(?![\\w/-])';
  const CHANNELS_TO_WATCH = new RegExp(`\\b(?:of|on|watch|watching|channels?|streamers?|creators?):?\\s+(${CHANNEL_NAME}(?:[\\s,(]+(?:(?:and|or|&)\\s+)?${CHANNEL_NAME})*)`, 'gi');
  const rewardChannels = campaign => [...new Set([...cleanText(campaign?.summary).matchAll(CHANNELS_TO_WATCH)].flatMap(match => match[1].match(new RegExp(CHANNEL_NAME, 'gi')))
    .map(name => name.replace(/\/$/, '').split('/').pop().toLowerCase()))].filter(login => !RESERVED.has(login)).slice(0, 10);
  function rewardWordMatchesGame(word, game) {
    const flat = value => cleanText(value).normalize('NFKD').toLowerCase().replace(/[^a-z0-9 ]+/g, '').trim();
    const wanted = flat(word).replace(/ /g, ''), words = flat(game).split(/\s+/).filter(Boolean);
    if (wanted.length < 3 || !words.length) return false;
    const acronym = words.map(part => /^(?:[ivx]+|\d+)$/.test(part) ? part : part[0]).join('');
    return wanted === acronym || (wanted.length >= 4 && words.join('').includes(wanted));
  }
  const rewardWatchGroup = group => Number(group?.unlockRequirements?.minuteWatchedGoal) > 0 && !(Number(group?.unlockRequirements?.subsGoal) > 0);
  const rewardCampaignWanted = (campaign, at) => Boolean(campaign?.id && rewardWord(campaign) && (rewardGame(campaign) || !/participating categories/i.test(cleanText(campaign.summary)))
    && (!parseTime(campaign.endsAt) || parseTime(campaign.endsAt) > at) && (campaign.rewardGroups || []).some(rewardWatchGroup));
  // One reward campaign in the shape of a Drops campaign. A reward that repeats (one hour a day, six times) becomes
  // one reward per repeat: the granted ones read claimed, and the next one opens when today's window ends.
  function rewardCampaignRow(campaign, game, groups, at, channels = [], onlyOn = '') {
    const drops = groups.flatMap(group => {
      const self = group.self || {}, repeat = Math.min(60, Math.max(1, Number(group.progressCriteria?.repeatableConfig?.repeatableTimes) || 1));
      const required = Number(group.progressCriteria?.requirements?.minutesWatched ?? group.unlockRequirements?.minuteWatchedGoal) || 0;
      if (!group.id || required <= 0) return [];
      const grants = Math.min(repeat, Math.max(0, Number(self.grantCount) || 0)), windowEnd = parseTime(self.currentWindow?.expiresAt), nextAt = parseTime(self.nextEligibleAt);
      const windowLive = !windowEnd || windowEnd > at;
      const current = windowLive ? Math.min(required, Number(self.currentMinutesWatched) || 0) : 0;
      // Full minutes in a live window after a grant are the finished repeat's; the next one waits for the window to end.
      const waitsUntil = Math.max(nextAt > at ? nextAt : 0, grants > 0 && windowLive && windowEnd && current >= required ? windowEnd : 0);
      const reward = (group.rewards || [])[0] || {};
      const label = cleanText(group.name) || cleanText(reward.name) || cleanText(campaign.name);
      const image = cleanText(reward.thumbnailImage?.image1xURL || reward.bannerImage?.image1xURL || '');
      return Array.from({ length: Math.min(repeat, grants + 1) }, (_, index) => {
        const granted = index < grants;
        return { id: repeat > 1 ? `${group.id}:${index + 1}` : String(group.id), name: repeat > 1 ? `${label} ${index + 1}/${repeat}` : label, requiredMinutesWatched: required,
          startAt: !granted && waitsUntil ? new Date(waitsUntil).toISOString() : campaign.startsAt || '', endAt: campaign.endsAt || '', rewardImage: image,
          self: { currentMinutesWatched: granted ? required : waitsUntil ? 0 : current, isClaimed: granted, dropInstanceID: '' } };
      });
    });
    if (!drops.length) return null;
    return { id: String(campaign.id), name: cleanText(campaign.name), status: 'ACTIVE', startAt: campaign.startsAt || '', endAt: campaign.endsAt || '', rewardCampaign: true,
      ...(channels.length ? { allow: { isEnabled: true, channels: channels.map(login => ({ id: '', login, name: login, displayName: login })) }, onlyOn } : {}),
      game: { id: game.id, displayName: game.name, name: game.name, slug: game.slug }, timeBasedDrops: drops };
  }

  // A repeatable reward listed per repeat (`group:1`, `group:2`) also arrives under its plain group ID from the
  // channel and catalog lists, without progress. The plain copy would look unstarted and be picked again. With
  // Twitch's reward progress loaded, only the watch rewards it lists are earnable now (a campaign's final reward,
  // such as GTA VI's "Ultimate Reward", is listed in its details with a watch goal but unlocks later).
  function collapseRepeats(list, progressGroups = new Map()) {
    const base = id => String(id || '').replace(/:\d+$/, '');
    return (list || []).map(campaign => {
      const drops = campaign?.timeBasedDrops;
      if (!Array.isArray(drops)) return campaign;
      const allowed = progressGroups.get(String(campaign?.id || ''));
      const repeated = new Set(drops.map(drop => String(drop?.id || '').match(/^(.+):\d+$/)?.[1]).filter(Boolean));
      if (!allowed && !repeated.size) return campaign;
      return { ...campaign, timeBasedDrops: drops.filter(drop => !repeated.has(String(drop?.id || '')) && (!allowed || allowed.has(base(drop?.id)))) };
    });
  }

  function suppressPageShells(list, isOpen) {
    const titleKey = value => normalizeGameName(value);
    const real = new Set((list || []).filter(campaign => !/^page:/i.test(campaignKey(campaign)) && isOpen(campaign)).map(campaign => titleKey(gameOf(campaign))).filter(Boolean));
    if (!real.size) return list || [];
    return (list || []).filter(campaign => !/^page:/i.test(campaignKey(campaign)) || !real.has(titleKey(gameOf(campaign))));
  }

  function createDrops({ store, twitch, campaigns, claims = null, campaignsPage = null, page, controller = () => null, cookie = () => '', now = Date.now, log = () => {}, onChange = () => {} } = {}) {
    let inventory = [], rawInventory = [], inventoryHealth = { valid: false, status: 'not-seen', at: 0, lastValidAt: 0 }, inProgressKeys = new Set();
    let haveInventory = false;
    const details = new Map(), detailsMisses = new Map(), detailsAttempts = new Map();
    let sessionNote = null, sessionDrop = null, available = [], arrivals = 0;
    // Rewards Twitch's Inventory lists as earned ('CLAIMED' or 'CLAIMABLE'). A finished campaign leaves the in-progress
    // list and the campaign list carries no progress, so this is the only sign that it is done. In November 2026 each
    // entry named its Drop (`earned`, by Drop ID); in late December it names the campaign and the item instead
    // (`earnedItems`, by campaign: [{ item, status }]), with one entry for every time the item was earned, and holds the
    // newest 159 of them.
    let earned = new Map(), earnedItems = new Map();
    let rewardList = [], rewardListRead = false, rewardProgress = new Map(), rewardProgressAt = 0;
    // For progressReadAt: Twitch's reward progress list as last read and whether it came whole, and when rawInventory
    // was read, set with it so the two cannot part.
    let rewardProgressRows = [], rewardProgressWhole = false, rawInventoryAt = 0;
    const rewardGames = new Map();
    // The channels reward campaigns name: the game each one streams now ('' when it is not live), and when Twitch said so.
    let rewardLive = new Map(), rewardLiveAt = 0;
    let lastPollAt = 0, nextPollAt = now() + POLL_STARTUP_QUIET_MS, pendingReason = 'startup', inFlight = false, errorStreak = 0, lastError = '', dashboardAt = 0, dashboardWithheldAt = 0, dashboardBlockedUntil = 0, dashboardBlockedBare = false;
    const target = () => controller()?.snapshot().target || null;
    const isOpen = (campaign, at = now()) => campaigns.state(campaign, null, at).open;

    function campaignsFromMemory(at) {
      // A reward campaign comes from Twitch's own list or not at all: a record knows neither its channel nor its progress.
      const memory = store.campaignMemory(), rewards = new Set(rewardList.map(campaignKey));
      return Object.entries(memory.campaigns || {}).filter(([key, record]) => record && !rewards.has(key) && !record.completedAt && !['expired', 'completed', 'closed'].includes(cleanText(record.status).toLowerCase())
        && cleanText(record.game) && Math.max(0, Number(record.completedWatchDrops || 0)) < Math.max(1, Number(record.watchDrops || 1))
        // Seen with rewards but none to watch (subscription-only): never a routing shell (it targeted Warrior Jar
        // Alexander, an Elden Ring sub reward, live 2026-11-21 when Twitch withheld the campaign list).
        && !(Number(record.rewards) > 0 && Number(record.watchDrops) === 0))
        .map(([key, record]) => ({ id: record.id || key, name: cleanText(record.name) || cleanText(record.game), status: 'ACTIVE', startAt: record.startAt || '', endAt: record.endAt || '', game: { id: '', displayName: cleanText(record.game), name: cleanText(record.game), slug: '' }, timeBasedDrops: [] }))
        .filter(campaign => !campaignIsExcluded(campaign) && isOpen(campaign, at));
    }

    // What Twitch's lists say, before pool() draws its conclusions. Details are kept merged with this: a reward that
    // only looked claimed until they named another one with the same item is open again then.
    function merged(at) {
      return mergeCampaigns(mergeCampaigns(campaigns.catalog(), [...details.values()], available.filter(row => watchDrops(row).length), rewardRows(at)), inventory, mergeCampaigns(campaignsFromMemory(at), campaignsPage?.rows() || []));
    }
    // The campaign pool: catalog, details, live inventory progress, remembered open campaigns and the open All
    // campaigns page's rows while the viewer has it open, page shells
    // dropped for real campaigns, inventory-claimed rewards marked, and the selected reward's progress
    // reconciled with a matching session counter.
    function pool(at = now()) {
      const routable = suppressPageShells(fillUnstarted(overlayEarned(collapseRepeats(merged(at), progressGroups()))), campaign => isOpen(campaign, at));
      const claimed = claims ? claims.overlayClaimed(routable) : routable;
      return overlaySession(claimed, at);
    }
    function progressGroups() {
      return new Map([...rewardProgress].map(([id, groups]) => [id, new Set(groups.filter(group => cleanText(group?.progressCriteria?.requirementType).toUpperCase() === 'WATCH').map(group => String(group.id)))]));
    }
    // The game a reward campaign counts in: Twitch's own, or the category its name led to.
    const rewardGameOf = campaign => rewardGame(campaign) || (rewardGames.get(campaign.id)?.slug ? rewardGames.get(campaign.id) : null);
    // Without progress from Twitch: the rewards already earned, and the first one that is not.
    function rewardGroupsOf(campaign) {
      const progress = rewardProgress.get(String(campaign.id));
      if (progress) return progress.filter(group => cleanText(group?.progressCriteria?.requirementType).toUpperCase() === 'WATCH');
      const groups = (campaign.rewardGroups || []).filter(rewardWatchGroup), done = earnedRewards({ id: campaign.id, rewardCampaign: true });
      const next = groups.find(group => !done.has(String(group.id)));
      return groups.filter(group => group === next || done.has(String(group.id)));
    }
    const channelKnown = (login, at) => at - Number(rewardLive.get(login)?.at) < 2 * REWARD_PROGRESS_MS;
    // Which of the channels it names streams its game now, leaving out those the viewer excluded.
    function rewardLiveOn(campaign, at) {
      const channels = rewardChannels(campaign);
      if (!channels.length) return '';
      const excluded = (store.settings().excludedChannels || []).map(name => cleanText(name).toLowerCase());
      return channels.find(login => {
        const live = rewardLive.get(login);
        return live?.game && channelKnown(login, at) && !excluded.includes(login) && gameNamesMatch(live.game, rewardGameOf(campaign).name);
      }) || '';
    }
    function rewardRow(campaign, at) {
      const row = rewardCampaignRow(campaign, rewardGameOf(campaign), rewardGroupsOf(campaign), at, rewardChannels(campaign), rewardLiveOn(campaign, at));
      return row && overlayEarned([row])[0];
    }
    function rewardRows(at) {
      // Until Twitch's reward progress and its inventory have answered once, a row would read as unstarted (0 minutes) and be picked.
      if (!rewardProgressAt || !haveInventory) return [];
      // A campaign that names channels counts on those only: until it is done, it is listed while one of them streams its game.
      return rewardList.filter(campaign => rewardCampaignWanted(campaign, at) && rewardGameOf(campaign)).map(campaign => rewardRow(campaign, at))
        .filter(row => row && (row.onlyOn !== '' || watchDropsComplete(row)));
    }
    // Only a list that came whole (no error in the reply, a text ID on every row) says that a campaign is over. Any other adds what is
    // new in it and takes nothing away: after a page load the first one often comes with an error, because Twitch withholds its
    // list of Drops until its page's own token is known.
    function acceptRewardCampaigns(list, sound = true) {
      if (!Array.isArray(list)) return false;
      const rows = list.filter(rowKey), whole = sound && rows.length === list.length;
      rewardList = whole ? rows : [...rewardList, ...rows.filter(row => !rewardList.some(known => rowKey(known) === rowKey(row)))];
      rewardListRead ||= whole;
      return true;
    }
    function acceptRewardProgress(list, at, sound = true) {
      if (!Array.isArray(list)) return false;
      rewardProgress = new Map(list.filter(campaign => campaign?.id && Array.isArray(campaign.rewardGroups)).map(campaign => [String(campaign.id), campaign.rewardGroups]));
      rewardProgressAt = at;
      rewardProgressRows = list;
      rewardProgressWhole = sound && list.every(campaign => rowKey(campaign) && Array.isArray(campaign.rewardGroups));
      return true;
    }
    // When Twitch last gave its own count of one reward's watched minutes, or 0 if its latest list did not. A count is
    // Twitch's number for that reward and nothing else. The list came whole (no error in the reply, a text ID on
    // every row); one row in it, and no more, reads as the reward's campaign, and one row in that as the reward,
    // each under its exact ID; and the counter is a number. A campaign or reward missing from the list is no count:
    // its minutes may be kept where this does not look. A reward campaign's counts come in its own list.
    function progressReadAt(reward) {
      // An ID that will not even turn into text stops the reading: that is no count either.
      try { return countReadAt(reward); } catch (_) { return 0; }
    }
    function countReadAt(reward) {
      const key = cleanText(reward?.campaignKey || reward?.campaignId).toLowerCase(), id = cleanText(reward?.id);
      if (!key || !id) return 0;
      // Loose to find what may be the row, strict to take it: the only row that reads as wanted, under its exact ID.
      const only = (rows, reads, exact) => { const found = rows.filter(reads); return found.length === 1 && exact(found[0]) ? found[0] : null; };
      const isCampaign = row => cleanText(row?.id).toLowerCase() === key;
      const campaignIn = rows => only(rows, isCampaign, row => typeof row.id === 'string' && row.id.toLowerCase() === key);
      const counted = (rows, wanted) => countedMinutes(only(rows, row => cleanText(row?.id) === wanted, row => row.id === wanted)?.self?.currentMinutesWatched);
      if (rewardProgressRows.some(isCampaign) || rewardList.some(isCampaign)) {
        const groups = rewardProgressWhole ? campaignIn(rewardProgressRows)?.rewardGroups : null;
        return groups && counted(groups, id.replace(/:\d+$/, '')) ? rewardProgressAt : 0;
      }
      if (!rawInventory.every(rowKey)) return 0;
      const drops = dropsOf(campaignIn(rawInventory));
      return Array.isArray(drops) && counted(drops, id) ? rawInventoryAt : 0;
    }
    // When the list that holds a reward's watched minutes last came back whole, with the reward in it or not. A quest's
    // are in the list of reward campaigns, and a minute counted there shows only once Twitch has given everything rewardRows
    // needs; after a page load that comes later than the inventory. That none of its channels streams its game is an answer.
    // One that Twitch's whole list no longer has is over (the Minecraft quests run "while supplies last"): it goes by the inventory again.
    function minutesReadAt(reward) {
      const key = cleanText(reward?.campaignKey || reward?.campaignId).toLowerCase(), own = row => typeof row?.id === 'string' && row.id.toLowerCase() === key;
      const quest = rewardList.find(own), at = now();
      if (!quest && (rewardListRead || (!reward?.rewardCampaign && !reward?.onlyOn && !rewardProgressRows.some(own)))) return inventoryHealth.lastValidAt;
      const shown = quest && haveInventory && rewardGameOf(quest) && (rewardLiveOn(quest, at) || rewardChannels(quest).every(login => channelKnown(login, at)));
      return shown && rewardProgressWhole ? rewardProgressAt : 0;
    }
    // Campaign data names the game without its category address, so that is made from the name, which is wrong for about
    // one game in twelve (Blue Protocol: Star Resonance is "star-resonance"). While Dropper looks for a stream, Twitch is
    // asked for the selected game's address, once per page load; the page keeps it from then on.
    const addressesAsked = new Set();
    async function loadAddress() {
      const { state, target: selected } = controller()?.snapshot() || {}, game = cleanText(selected?.game);
      if (!['find-stream', 'open-stream', 'verify', 'waiting'].includes(state) || !game || selected.gameSlug || addressesAsked.has(game)) return;
      addressesAsked.add(game);
      try {
        const [row] = await twitch.request([{ op: 'gameAddress', variables: { name: game } }]);
        const slug = cleanText(row?.data?.game?.slug);
        if (slug) page.rememberSlug?.(game, slug, 'twitch-gql');
      } catch (error) { log('category-route', 'Category address unavailable', { game, message: cleanText(error?.message || error).slice(0, 160) }); }
    }
    // After the main poll and apart from it, so a failure here never costs the Drops data. One category search per
    // poll at most; progress every poll while a reward campaign is the selected one, otherwise every five minutes.
    async function loadRewards(at) {
      const wanted = rewardList.filter(campaign => rewardCampaignWanted(campaign, at));
      if (!wanted.length) return;
      try {
        const unknown = wanted.find(campaign => { const known = rewardGame(campaign) || rewardGames.get(campaign.id); return !known || (known.at && !known.slug && at - known.at >= REWARD_SEARCH_RETRY_MS); });
        if (unknown) {
          const word = rewardWord(unknown);
          const rows = await twitch.request([{ op: 'searchGames', variables: { query: word, requestID: cleanText(globalThis.crypto?.randomUUID?.() || `${at}`) } }]);
          const edges = rows[0]?.data?.searchFor?.games?.edges;
          const game = (Array.isArray(edges) ? edges : []).map(edge => edge?.item).find(item => item?.slug && rewardWordMatchesGame(word, item.displayName || item.name));
          rewardGames.set(unknown.id, game ? { id: String(game.id || ''), name: cleanText(game.displayName || game.name), slug: cleanText(game.slug), at } : { slug: '', at });
          log('reward-campaign', game ? `Reward campaign ${cleanText(unknown.name)} counts in ${cleanText(game.displayName || game.name)}` : `No Twitch category found for reward campaign ${cleanText(unknown.name)}`);
          if (game) page.rememberSlug?.(cleanText(game.displayName || game.name), cleanText(game.slug), 'twitch-gql');
        }
        const listed = wanted.filter(rewardGameOf);
        if (!listed.length) return;
        const selected = cleanText(target()?.campaignKey || target()?.campaignId).toLowerCase();
        const active = wanted.some(campaign => String(campaign.id).toLowerCase() === selected);
        if (!rewardProgressAt || active || at - rewardProgressAt >= REWARD_PROGRESS_MS) {
          const rows = await twitch.request([{ op: 'rewardInventory' }]);
          if (acceptRewardProgress(rows[0]?.data?.currentUser?.inventory?.viewerRewardDropCampaignsInProgress, at, errorFree(rows[0]))) rememberRewards(listed, at);
        }
        await loadRewardChannels(listed, at);
      } catch (error) {
        log('reward-campaign', 'Reward campaign data unavailable', { message: cleanText(error?.message || error).slice(0, 160) });
      }
    }
    // Twitch's list of earned rewards is short, so a reward campaign that is done is remembered while the list still says
    // so. One that Twitch counts on is not done, whatever was remembered.
    function rememberRewards(listed, at) {
      const rows = listed.map(campaign => rewardRow(campaign, at)).filter(Boolean), counted = row => rewardProgress.has(row.id);
      campaigns.forget(rows.filter(row => counted(row) && !watchDropsComplete(row)));
      if (rewardProgressWhole) campaigns.remember(rows.filter(row => !counted(row) && watchDropsComplete(row) && !campaigns.isCompleted(row)), 'reward-campaigns');
    }
    // Whether the channels that open reward campaigns name are live, and in which game: one request every five minutes.
    async function loadRewardChannels(listed, at) {
      if (rewardLiveAt && at - rewardLiveAt < REWARD_PROGRESS_MS) return;
      const open = listed.filter(campaign => rewardChannels(campaign).length && parseTime(campaign.startsAt) <= at && !watchDropsComplete(rewardRow(campaign, at)));
      const logins = [...new Set(open.flatMap(rewardChannels))].slice(0, 20);
      if (!logins.length) return;
      rewardLiveAt = at;
      const rows = await twitch.request(logins.map(channel => ({ op: 'streamInfo', variables: { channel } })));
      const before = new Set(open.filter(campaign => rewardLiveOn(campaign, at)).map(campaign => campaign.id));
      rewardLive = new Map(logins.map((login, index) => {
        const user = rows[index]?.data?.user, game = user?.broadcastSettings?.game || user?.stream?.game;
        // No channel in the reply says nothing about it.
        return [login, { game: user?.stream && cleanText(user.login).toLowerCase() === login ? cleanText(game?.displayName || game?.name) : '', at: user ? at : 0 }];
      }));
      for (const campaign of open) {
        const login = rewardLiveOn(campaign, at);
        if (login && !before.has(campaign.id)) log('reward-campaign', `Reward campaign ${cleanText(campaign.name)} counts on ${login}, live in ${rewardGameOf(campaign).name}`);
      }
    }
    // The dashboard lists each reward's requirement but not the viewer's progress; only campaigns with progress are in
    // the inventory. With a valid inventory, a campaign missing from it has 0 minutes on every unclaimed reward, so its
    // watch time and deadline are known instead of "untimed". A session counter still wins over this 0 (overlaySession).
    function fillUnstarted(list) {
      if (!inventoryHealth.valid) return list;
      const unknown = drop => drop && drop.self?.currentMinutesWatched == null && !drop.self?.isClaimed;
      return list.map(campaign => {
        if (inProgressKeys.has(campaignKey(campaign)) || !dropsOf(campaign).some(unknown)) return campaign;
        return { ...campaign, timeBasedDrops: dropsOf(campaign).map(drop => unknown(drop) ? { ...drop, self: { ...(drop.self || {}), currentMinutesWatched: 0 } } : drop) };
      });
    }
    // The rewards of a campaign that is not in progress which Twitch's earned list covers: Drop ID to status. Twitch names
    // the item and not the reward, so an item counts once the list has an entry for every reward that gives it, those for a
    // subscription or an event included. With fewer entries, or where some reward's items are not known, the rewards stay
    // open: watching for one again is better than never earning it.
    function earnedRewards(campaign) {
      const key = campaignKey(campaign), id = String(campaign?.id), entries = earnedItems.get(key), found = new Map();
      const done = campaign?.rewardCampaign && campaigns.isCompleted(campaign);
      if ((!entries && !done) || inProgressKeys.has(key) || rewardProgress.has(id)) return found;
      const givers = campaign.rewardCampaign ? rewardList.find(item => String(item.id) === id)?.rewardGroups || [] : [...dropsOf(campaign), ...(campaign.eventBasedDrops || [])];
      if (done) return new Map(givers.map(giver => [String(giver?.id), 'CLAIMED']));
      const items = givers.map(itemIds);
      if (!items.every(ids => ids.length)) return found;
      for (const item of new Set(items.flat())) {
        const got = entries.filter(entry => entry.item === item), of = givers.filter((_, index) => items[index].includes(item));
        if (got.length < of.length) continue;
        const status = got.every(entry => entry.status === 'CLAIMED') ? 'CLAIMED' : 'CLAIMABLE';
        for (const giver of of) found.set(String(giver.id), status);
      }
      return found;
    }
    function overlayEarned(list) {
      return list.map(campaign => {
        const drops = dropsOf(campaign), items = earnedRewards(campaign);
        const statusOf = drop => earned.get(String(drop?.id)) || items.get(String(drop?.id));
        if (!drops.some(statusOf)) return campaign;
        return { ...campaign, timeBasedDrops: drops.map(drop => {
          const status = statusOf(drop);
          if (!status) return drop;
          const required = Number(drop.requiredMinutesWatched) || 0;
          return { ...drop, self: { ...(drop.self || {}), currentMinutesWatched: Math.max(required, Number(drop.self?.currentMinutesWatched) || 0), isClaimed: status === 'CLAIMED' || Boolean(drop.self?.isClaimed) } };
        }) };
      });
    }
    function overlaySession(list, at) {
      const selected = target();
      if (!selected?.id || !sessionDrop) return list;
      const identity = sessionIdentity(sessionDrop, selected);
      if (!identity.matches) return list;
      const key = cleanText(selected.campaignKey || selected.campaignId).toLowerCase();
      const live = inventory.some(campaign => campaignKey(campaign) === key && dropsOf(campaign).some(drop => drop.id === selected.id));
      return list.map(campaign => {
        if (campaignKey(campaign) !== key || !isOpen(campaign, at)) return campaign;
        const drops = dropsOf(campaign).map(drop => {
          if (drop.id !== selected.id) return drop;
          const { minutes } = reconcileProgress({ sessionMinutes: sessionDrop.currentMinutes, inventoryMinutes: drop.self?.currentMinutesWatched, required: Number(drop.requiredMinutesWatched || 0), inventoryLive: live });
          return minutes == null ? drop : { ...drop, self: { ...(drop.self || {}), currentMinutesWatched: minutes, dropInstanceID: drop.self?.dropInstanceID || sessionDrop.dropInstanceID || '' } };
        });
        return { ...campaign, timeBasedDrops: drops };
      });
    }

    // Inventory: open campaigns become the live progress source; an ended one is remembered as ended.
    // `named`: the campaigns that arrived together with it.
    function acceptInventory(row, at, named = []) {
      const result = inventoryResponseState(row);
      inventoryHealth = { valid: result.valid, status: result.status, at, lastValidAt: result.valid ? at : inventoryHealth.lastValidAt };
      if (!result.valid) return null;
      const viewerId = cleanText(row?.data?.currentUser?.id);
      if (/^\d{1,32}$/.test(viewerId)) store.session.set('viewerId', viewerId);
      const earnedEdges = row?.data?.currentUser?.inventory?.earnedDropRewards?.edges;
      if (Array.isArray(earnedEdges)) {
        const nodes = earnedEdges.map(edge => ({ drop: cleanText(edge?.node?.group?.id), key: cleanText(edge?.node?.campaign?.id).toLowerCase(), item: cleanText(edge?.node?.item?.id), status: cleanText(edge?.node?.status).toUpperCase() }))
          .filter(node => ['CLAIMED', 'CLAIMABLE'].includes(node.status));
        earned = new Map(nodes.filter(node => node.drop).map(node => [node.drop, node.status]));
        earnedItems = new Map();
        for (const { key, item, status } of nodes) if (key && item) earnedItems.set(key, [...(earnedItems.get(key) || []), { item, status }]);
      }
      // With the rewards other replies named, each reply by itself: an item two of them give proves neither claimed.
      claims?.nativeEvidence(row?.data?.currentUser?.inventory, [...campaigns.catalog(), ...details.values(), ...named, ...result.campaigns]);
      inProgressKeys = new Set(result.campaigns.map(campaignKey).filter(Boolean));
      rawInventory = result.campaigns; rawInventoryAt = at;
      inventory = result.campaigns.filter(campaign => {
        const current = campaigns.state(campaign, null, at);
        if (current.reason === 'expired') campaigns.markCompleted(campaignKey(campaign), { id: campaign?.id, name: campaign?.name, game: gameOf(campaign), startAt: campaign?.startAt, endAt: campaign?.endAt, source: 'campaign-ended', status: 'expired' });
        return current.listed || current.reason === 'completed' || current.reason === 'ignored-game';
      });
      haveInventory = true;
      campaigns.remember(inventory, 'inventory');
      claims?.reconcile(result.campaigns);
      void claims?.sweep(result.campaigns, 'inventory-poll');
      return inventory;
    }

    // The dashboard replaces catalog membership; rows keep known details and live progress, and page rows for
    // games the dashboard omitted stay selectable.
    function acceptDashboard(list, at) {
      if (!Array.isArray(list)) return false;
      dashboardAt = at;
      dashboardBlockedUntil = 0;
      const selected = controller()?.snapshot().target;
      campaigns.retireUnlisted(list, { keep: [...inventory, ...(selected ? [cleanText(selected.campaignKey || selected.campaignId)] : [])] });
      // The saved catalog row first (3.x withKnownCampaignDetails): names, channel lists and credit it already knew.
      const saved = new Map(campaigns.catalog().map(item => [campaignKey(item), item]));
      const rows = list.map(campaign => mergeCampaigns(saved.has(campaignKey(campaign)) ? [saved.get(campaignKey(campaign))] : [], [campaign], details.has(campaignKey(campaign)) ? [details.get(campaignKey(campaign))] : [], inventory.filter(item => campaignKey(item) === campaignKey(campaign)))[0]);
      const games = new Set(rows.map(campaign => normalizeGameName(gameOf(campaign))).filter(Boolean));
      const pageRows = campaigns.catalog().filter(campaign => /^page:/i.test(campaignKey(campaign)) && !games.has(normalizeGameName(gameOf(campaign))));
      campaigns.saveCatalog(mergeCampaigns(rows, pageRows));
      // Twitch's own category slugs are trusted, so a slug that cannot be derived from the name still routes (3.x).
      for (const campaign of rows) if (gameOf(campaign) && campaign?.game?.slug) page.rememberSlug?.(gameOf(campaign), campaign.game.slug, 'twitch-gql');
      campaigns.remember(rows, 'viewer-drops-dashboard');
      return true;
    }

    const errorText = row => (Array.isArray(row?.errors) ? row.errors : []).slice(0, 2).map(item => cleanText(item?.message || item?.extensions?.code)).filter(Boolean).join(' · ').slice(0, 160);
    const channelDiscovery = new Set();
    const integrityDenied = row => /failed integrity check/i.test(errorText(row));
    const detailsMissed = (key, at = now()) => { const missedAt = detailsMisses.get(cleanText(key).toLowerCase()) || 0; return Boolean(missedAt && at - missedAt < DETAILS_MISS_TTL_MS); };

    // DropCampaignDetails for the campaign the controller waits on, or a selected reward still missing its name or
    // watch requirement. Once per minute per campaign; an empty answer is remembered for 15 minutes.
    async function loadDetails(at) {
      const state = controller()?.snapshot() || {};
      const selected = state.target;
      const waiting = state.state === 'waiting' && state.waitReason === 'campaign-details';
      const key = cleanText(waiting ? state.waitingFor : selected?.campaignKey || selected?.campaignId).toLowerCase();
      if (!key || /^page:/i.test(key) || detailsMissed(key, at)) return false;
      const campaign = pool(at).find(item => campaignKey(item) === key);
      // A campaign the controller waits on is never left waiting silently: no lookup means a logged miss, so routing
      // moves on to another campaign for 15 minutes.
      const skip = (why, meta = {}) => {
        if (!waiting) return false;
        detailsMisses.set(key, at);
        log('campaign-details', `No reward details for ${campaign?.name || key}: ${why}`, { campaignKey: key, ...meta });
        return false;
      };
      if (!campaign?.id) return skip('campaign no longer listed');
      if (campaign.rewardCampaign) return skip('Twitch has none for a reward campaign');
      const record = dropsOf(campaign).find(drop => String(drop?.id) === String(selected?.id));
      // Something was earned in this campaign, and not every reward's items are known: the lookup tells which reward it was.
      const unnamed = Boolean(record && earnedItems.has(key) && !inProgressKeys.has(key) && !details.has(key) && !dropsOf(campaign).every(drop => itemIds(drop).length));
      const incomplete = Boolean(!waiting && selected && (!record || unnamed || !cleanText(record.name || record.benefitEdges?.[0]?.benefit?.name) || !(Number(record.requiredMinutesWatched) > 0)));
      // Twitch credits another reward of the same campaign: one lookup to learn its prerequisites (3.x).
      const sibling = Boolean(!waiting && selected && sessionDrop && cleanText(sessionDrop.campaignKey || sessionDrop.campaignId).toLowerCase() === key && String(sessionDrop.id) !== String(selected.id) && !details.has(key));
      if (!waiting && !incomplete && !sibling) return false;
      if (waiting && dropsOf(campaign).length && !watchDrops(campaign).length) { detailsMisses.set(key, at); return false; }
      if (at - (detailsAttempts.get(key) ?? -Infinity) < DETAILS_RETRY_MS) return false;
      const viewerId = cleanText(store.session.get('viewerId', ''));
      if (!/^\d{1,32}$/.test(viewerId)) return skip('Twitch account ID not known yet');
      detailsAttempts.set(key, at);
      const asked = context(), arrival = arrivals;
      let detailed = null, errorCount = 0;
      try {
        const ask = [{ op: 'dropCampaignDetails', variables: { dropID: String(campaign.id), channelLogin: viewerId } }];
        const [row] = await twitch.request(ask);
        if (arrival !== arrivals) return false;
        if (sameContext(asked)) {
          if (integrityDenied(row)) channelDiscovery.add(key);
          else channelDiscovery.delete(key);
        }
        const found = row?.data?.user?.dropCampaign || row?.data?.dropCampaign || null;
        errorCount = Array.isArray(row?.errors) ? row.errors.length : 0;
        if (!found && errorCount) errorCount = errorText(row) || errorCount;
        if (found?.id && String(found.id) === String(campaign.id) && !errorCount) detailed = found;
      } catch (error) { log('campaign-details', 'DropCampaignDetails skipped', { message: cleanText(error?.message || error) }); return false; }
      if (!sameContext(asked)) { log('campaign-details', 'Late reward details ignored', { campaignKey: key }); return false; }
      if (!detailed || !Array.isArray(dropsOf(detailed))) return skip('Twitch sent no details', { errorCount });
      const found = dropsOf(detailed).length > 0;
      if (found) details.set(key, compactCampaigns(mergeCampaigns(merged(at).filter(item => campaignKey(item) === key), [detailed]))[0]);
      if (!found || !watchDrops(detailed).length) detailsMisses.set(key, at);
      log('campaign-details', found ? `Loaded reward details for ${campaign.name || key}` : `No reward details returned for ${campaign.name || key}`, { campaignKey: key });
      return found;
    }

    // The open stream is taken for the next reward as if the tab had just arrived there. What told that the channel counts is
    // dropped or asked for again (Twitch's answers about it, the campaigns' channel lists, the channels of quests), an answer
    // still on its way is not used (`arrivals`), and polls that failed before do not delay the next ones.
    function forgetChannel() {
      sessionNote = null; sessionDrop = null; available = [];
      for (const read of [details, detailsMisses, detailsAttempts, channelDiscovery]) read.clear();
      // The minutes it has stay, the channels it names do not: Twitch's next inventory may fail, and its campaign list not.
      inventory = inventory.map(({ allow, ...campaign }) => campaign);
      dashboardAt = 0; dashboardBlockedUntil = 0; rewardLiveAt = 0; errorStreak = 0; arrivals += 1;
    }
    // The reward session and supported campaigns on the current channel; the controller gets them as evidence.
    async function loadSession(channel, channelId, at, streamLive = null, liveAt = at) {
      const selected = target(), arrival = arrivals;
      const note = { at, channel, responseStatus: null, identityLevel: 'none', dropId: null, campaignKey: null, minutes: null, error: null };
      sessionDrop = null; available = [];
      try {
        const requests = [{ op: 'currentDrop', variables: { channelLogin: channel } }];
        if (channelId) requests.push({ op: 'availableDrops', variables: { channelID: channelId } });
        const asked = context();
        const rows = await twitch.request(requests);
        if (arrival !== arrivals) return;
        if (!sameContext(asked)) { note.responseStatus = 'stale'; sessionNote = note; return; }
        available = channelId ? parseAvailableCampaigns(rows[1]) : [];
        if (available.length) claims?.nativeEvidence(null, available);
        note.responseStatus = sessionResponseState(rows[0]).status;
        sessionDrop = parseSessionDrop(rows[0], mergeCampaigns(pool(at), available));
        if (sessionDrop && selected?.game && sessionDrop.game && !gameNamesMatch(sessionDrop.game, selected.game)) sessionDrop = null;
        note.dropId = sessionDrop?.id || null;
        note.campaignKey = sessionDrop?.campaignKey || null;
        note.minutes = sessionDrop?.currentMinutes ?? null;
        note.identityLevel = sessionDrop && selected ? sessionIdentity(sessionDrop, selected).level : 'none';
      } catch (error) {
        if (arrival !== arrivals) return;
        note.error = cleanText(error?.message || error); note.responseStatus = 'error';
      }
      sessionNote = note;
      controller()?.observe({ channel, available, session: sessionDrop, live: streamLive, liveAt });
    }

    // Twitch gives the campaign list only to its page's own token. A refusal from before that token was known ends with it.
    const pageToken = () => twitch.hasPageIntegrity?.() === true;
    function wantsDashboard(at) {
      if (at < dashboardBlockedUntil && !(dashboardBlockedBare && pageToken())) return false;
      const state = controller()?.snapshot() || {};
      if (/^\/drops\/(?:campaigns|inventory)/.test(page.path())) return true;
      if (state.state === 'select' || (state.state === 'waiting' && ['no-eligible-campaign', 'campaign-details'].includes(state.waitReason))) return true;
      return !campaigns.catalog().length || !dashboardAt || at - dashboardAt > DASHBOARD_STALE_MS;
    }

    // A reply belongs to the account and page it was asked for (3.x pollContextIsCurrent).
    const context = () => ({ account: cleanText(store.login?.() || cookie('login')).toLowerCase(), path: page.path() });
    const sameContext = asked => { const current = context(); return current.account === asked.account && current.path === asked.path; };
    async function poll(reason = 'heartbeat') {
      const at = now(), arrival = arrivals;
      lastPollAt = at;
      if (!cookie('auth-token')) { lastError = 'Not logged in'; onChange('status', 'Waiting for Twitch login…'); return false; }
      const channel = page.login();
      const dashboard = wantsDashboard(at);
      const requests = [{ op: 'inventory' }];
      if (dashboard) requests.push({ op: 'viewerDropsDashboard' });
      if (channel) requests.push({ op: 'streamInfo', variables: { channel } });
      try {
        const asked = context(), bare = !pageToken();
        const rows = await twitch.request(requests, { allowInventoryFailure: true });
        if (arrival !== arrivals || !sameContext(asked)) { log('poll', 'Late Drop state ignored after an account, page or reward change', { reason }); return false; }
        let index = 0;
        acceptInventory(rows[index++], at, listOf(dashboard && rows[index]?.data?.currentUser?.dropCampaigns));
        if (dashboard) {
          const row = rows[index++];
          acceptRewardCampaigns(row?.data?.rewardCampaignsAvailableToUser, errorFree(row));
          if (integrityDenied(row)) { dashboardBlockedUntil = at + DETAILS_MISS_TTL_MS; dashboardBlockedBare = bare; }
          if (!acceptDashboard(row?.data?.currentUser?.dropCampaigns, at) && at - dashboardWithheldAt >= DETAILS_MISS_TTL_MS) {
            dashboardWithheldAt = at;
            log('poll', 'Twitch sent no campaign list', { currentUser: row?.data?.currentUser === null ? 'null' : typeof row?.data?.currentUser, errorCount: Array.isArray(row?.errors) ? row.errors.length : 0, errors: errorText(row) });
          }
        }
        const streamRow = channel ? rows[index++] : null;
        const streamErrors = Array.isArray(streamRow?.errors) && streamRow.errors.length > 0;
        const streamUser = !streamErrors ? streamRow?.data?.user : null;
        const streamLogin = cleanText(streamUser?.login).toLowerCase();
        const streamLive = streamUser && typeof streamUser === 'object' && Object.hasOwn(streamUser, 'stream') &&
          (!streamLogin || streamLogin === cleanText(channel).toLowerCase()) &&
          (streamUser.stream === null || (typeof streamUser.stream === 'object' && !Array.isArray(streamUser.stream)))
          ? Boolean(streamUser.stream) : null;
        const liveAt = now();
        await loadDetails(now());
        await loadRewards(now());
        await loadAddress();
        if (channel) await loadSession(channel, streamUser?.id ? String(streamUser.id) : '', now(), streamLive, liveAt);
        else { sessionNote = null; sessionDrop = null; available = []; }
        lastError = '';
        errorStreak = 0;
        log('poll', `Drop state refreshed (${reason})`);
        onChange('data');
        return true;
      } catch (error) {
        if (arrival !== arrivals) return false;
        if (error?.inventoryRow) acceptInventory(error.inventoryRow, at);
        lastError = cleanText(error?.message || error);
        errorStreak += 1;
        log('poll-error', 'Drop state refresh failed', { message: lastError, reason });
        onChange('status', /Not logged in/.test(lastError) ? 'Waiting for Twitch login…' : `Drops update failed: ${lastError}`);
        return false;
      }
    }

    function interval() {
      if (errorStreak > 0) return Math.min(POLL_INTERVAL_MS * 2 ** Math.min(errorStreak - 1, 3), POLL_MAX_BACKOFF_MS);
      const state = controller()?.snapshot() || {};
      if (!state.target || state.offlineSince || ['select', 'find-stream', 'open-stream', 'verify', 'waiting'].includes(state.state)) return POLL_RECOVERY_INTERVAL_MS;
      const creditedAt = Number(store.session.get('creditedProgressAt', 0)) || 0;
      return creditedAt && now() - creditedAt > 90 * 1000 ? POLL_RECOVERY_INTERVAL_MS : POLL_INTERVAL_MS;
    }

    // Asks for a poll soon; urgent ones may run 5 s after the last instead of 15 s.
    function request(reason = 'heartbeat', urgent = false) {
      pendingReason = reason;
      const due = urgent ? Math.max(now(), lastPollAt + POLL_URGENT_GAP_MS) : now();
      if (!nextPollAt || due < nextPollAt) nextPollAt = due;
    }
    async function heartbeat() {
      const at = now();
      if (inFlight || !nextPollAt || at < nextPollAt) return false;
      if (lastPollAt && at - lastPollAt < POLL_URGENT_GAP_MS) return false;
      const circuit = twitch.snapshot?.()?.network;
      if (circuit?.open) { nextPollAt = Math.max(nextPollAt, circuit.openUntil || 0); onChange('status', `Network pause · ${circuit.reason || 'Protection active'}`); return false; }
      const arrival = arrivals;
      inFlight = true;
      try { return await poll(pendingReason); }
      finally {
        inFlight = false; nextPollAt = now() + interval(); pendingReason = 'heartbeat';
        // The stream was kept for the next reward during this poll: the one asked for then still has to come.
        if (arrival !== arrivals) request('routing-stream-arrival', true);
      }
    }

    // Twitch's own replies seen on the page (bridge.js): the same paths as a poll, without a request of Dropper's.
    function ingest(rows, operations = [], source = 'twitch-page-intercept') {
      if (!Array.isArray(rows) || !rows.length) return false;
      const at = now();
      let inventoryRow = null, dashboard = null, sessionRow = null, channelCampaigns = null, streamLive = null, streamInfoSeen = false, rewards = false;
      const detailed = [];
      rows.forEach((row, index) => {
        if (!row || typeof row !== 'object') return;
        const data = row.data;
        if (operations?.[index]?.name === 'Inventory' || Object.hasOwn(data?.currentUser || {}, 'inventory')) inventoryRow = row;
        if (!data || typeof data !== 'object' || (Array.isArray(row.errors) && row.errors.length)) return;
        const found = data.user?.dropCampaign || data.dropCampaign;
        if (found?.id && Array.isArray(dropsOf(found))) detailed.push(found);
        if (Array.isArray(data.currentUser?.dropCampaigns)) dashboard = data.currentUser.dropCampaigns;
        if (acceptRewardCampaigns(data.rewardCampaignsAvailableToUser, operations?.[index]?.name === GQL_OPS.viewerDropsDashboard.name)) rewards = true;
        if (acceptRewardProgress(data.currentUser?.inventory?.viewerRewardDropCampaignsInProgress, at)) rewards = true;
        if (data.currentUser?.dropCurrentSession || data.currentUser?.dropCurrentSessionContext) sessionRow = row;
        if (operations?.[index]?.name === GQL_OPS.streamInfo.name && data.user && typeof data.user === 'object' && Object.hasOwn(data.user, 'stream')) {
          const userLogin = cleanText(data.user.login).toLowerCase(), activeLogin = cleanText(page.login()).toLowerCase();
          if (userLogin && activeLogin && userLogin === activeLogin &&
              (data.user.stream === null || (typeof data.user.stream === 'object' && !Array.isArray(data.user.stream)))) {
            streamInfoSeen = true;
            streamLive = Boolean(data.user.stream);
          }
        }
        const list = data.channelDropCampaigns || data.channel?.viewerDropCampaigns || data.user?.viewerDropCampaigns || data.channel?.dropCampaigns;
        if (Array.isArray(list)) channelCampaigns = list;
      });
      if (!inventoryRow && !dashboard && !sessionRow && !channelCampaigns && !streamInfoSeen && !detailed.length && !rewards) return false;
      if (inventoryRow) acceptInventory(inventoryRow, at, [...detailed, ...listOf(channelCampaigns), ...listOf(dashboard)]);
      if (dashboard) acceptDashboard(dashboard, at);
      for (const found of detailed) {
        const key = campaignKey(found);
        if (key && dropsOf(found).length) details.set(key, compactCampaigns(mergeCampaigns(merged(at).filter(item => campaignKey(item) === key), [found]))[0]);
      }
      const channel = page.login();
      if (channel && (sessionRow || channelCampaigns || streamInfoSeen)) {
        if (channelCampaigns) { available = parseAvailableCampaigns({ data: { channel: { viewerDropCampaigns: channelCampaigns } } }); claims?.nativeEvidence(null, available); }
        if (sessionRow) {
          const selected = target();
          sessionDrop = parseSessionDrop(sessionRow, mergeCampaigns(pool(at), available));
          if (sessionDrop && selected?.game && sessionDrop.game && !gameNamesMatch(sessionDrop.game, selected.game)) sessionDrop = null;
        }
        controller()?.observe({ channel, available, session: sessionDrop, ...(streamInfoSeen ? { live: streamLive } : {}) });
      }
      log('page-gql', 'Twitch page data seen', { source, inventory: Boolean(inventoryRow), dashboard: Boolean(dashboard), session: Boolean(sessionRow), channel: Boolean(channelCampaigns), details: detailed.length });
      onChange('data');
      return true;
    }

    // A confirmed claim: mark the reward claimed in the live data straight away (the next poll confirms it).
    function markClaimed(attempt) {
      const key = cleanText(attempt?.campaignId).toLowerCase(), id = cleanText(attempt?.rewardId);
      if (!key || !id) return;
      const mark = list => list.map(campaign => (campaignKey(campaign) !== key && cleanText(campaign?.id).toLowerCase() !== key) ? campaign
        : { ...campaign, timeBasedDrops: dropsOf(campaign).map(drop => (cleanText(drop?.id) === id ? { ...drop, self: { ...(drop.self || {}), isClaimed: true } } : drop)) });
      inventory = mark(inventory);
      rawInventory = mark(rawInventory);
      request('claim-confirmation', true);
    }

    return Object.freeze({
      campaigns: pool, inventory: () => inventory, rawInventory: () => rawInventory, progressReadAt, minutesReadAt, session: () => sessionNote, sessionDrop: () => sessionDrop, available: () => available, forgetChannel,
      channelDiscovery: key => channelDiscovery.has(key) && detailsMissed(key), detailsMissed, poll, heartbeat, request, markClaimed, interval, ingest,
      snapshot: () => ({ inventoryHealth, haveInventory, lastPollAt, nextPollAt, errorStreak, lastError, dashboardAt, details: details.size, session: sessionNote, earnedRewards: Math.max(earned.size, [...earnedItems.values()].flat().length),
        viewerId: /^\d{1,32}$/.test(cleanText(store.session.get('viewerId', ''))), twitch: twitch.snapshot?.() || null, pageData: page.data?.() || null }),
    });
  }

// Twitch's own GQL traffic on the page, as 3.8.3 read it: a small hook in the page world (fetch and XHR to
  // gql.twitch.tv) passes Dropper only the Drops fields it uses, behind a per-load secret. From it Dropper learns the
  // page's current query hashes, its integrity token and session headers, and sees inventory, dashboard, details,
  // reward session and channel campaigns without waiting for its own poll. Page events are untrusted: every payload
  // is validated and bounded before use.
  function twitchPageNetworkHook(channel, correlation, supportedNames) {
    if (window.__tdhTwitchNetHooked) return;
    window.__tdhTwitchNetHooked = 1;
    const limit = 1024 * 1024, supported = new Set(supportedNames);
    const endpoint = value => {
      try { const p = new URL(String(value || ''), location.href);
        const pathname = p.pathname.replace(/\/+$/, '') || '/';
        return p.protocol === 'https:' && p.hostname==="gql.twitch.tv" && !p.port && !p.username && !p.password &&
          ['/gql', '/integrity'].includes(pathname) ? pathname : ''; } catch (_) { return ''; }
    };
    // Twitch's page writes `#origin=twilight` behind most of its addresses. Those are counted (tally), their answers are not read:
    // the receiving side refuses such an address.
    const learns = url => !String(url).includes('#');
    const scope = () => {
      const get = key => {
        const value = document.cookie.split(';').map(x => x.trim()).find(x => x.startsWith(key + '='));
        try { return value ? decodeURIComponent(value.slice(key.length + 1)) : ''; } catch (_) { return ''; }
      };
      return {account: (get('login') || get('name') || 'signed-out').toLowerCase(), path: location.pathname};
    };
    const headerNames = new Set(['client-id', 'client-integrity', 'x-device-id', 'device-id', 'client-session-id', 'client-version']);
    const headers = input => {
      const output = {};
      try { new Headers(input || {}).forEach((value, key) => { if (headerNames.has(key)) output[key] = value; }); } catch (_) {}
      return output;
    };
    const operations = body => {
      try {
        if (typeof body !== 'string' || body.length > limit) return null;
        const rows = [].concat(JSON.parse(body));
        if (!rows.length || rows.length > 50) return null;
        return rows.map(row => ({name: row?.operationName || '', hash: row?.extensions?.persistedQuery?.sha256Hash || '', variableKeys: Object.keys(row?.variables || {})}));
      } catch (_) { return null; }
    };
    const pick = (value, keys) => value === null ? null : value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(keys.filter(key => Object.hasOwn(value, key)).map(key => [key, value[key]])) : undefined;
    const emit = (url, capturedHeaders, text, status, requestScope, ops) => {
      try {
        if (typeof text !== 'string' || text.length > limit || status < 200 || status >= 300) return;
        let json = JSON.parse(text), selectedOps = null;
        if (endpoint(url) === '/integrity') json = pick(json, ['token', 'expiration']);
        else {
          const rows = [].concat(json);
          if (!ops || rows.length !== ops.length) return;
          json = []; selectedOps = [];
          ops.forEach((op, index) => {
            if (!supported.has(op.name)) return;
            const row = rows[index], data = pick(row?.data, ['currentUser', 'channelDropCampaigns', 'channel', 'user', 'dropCampaign', 'claimDropRewards']);
            if (data?.currentUser) data.currentUser = pick(data.currentUser, ['id', 'inventory', 'dropCampaigns', 'dropCurrentSession', 'dropCurrentSessionContext']);
            if (data?.channel) data.channel = pick(data.channel, ['viewerDropCampaigns', 'dropCampaigns']);
            if (data?.user) data.user = pick(data.user, ['viewerDropCampaigns', 'dropCampaign', 'id', 'login', 'displayName', 'stream', 'broadcastSettings']);
            if (data?.claimDropRewards) data.claimDropRewards = pick(data.claimDropRewards, ['status']);
            json.push({data, ...(Array.isArray(row?.errors) ? {errors: row.errors.slice(0, 10).map(error => ({message: String(error?.message || 'Twitch request failed').slice(0, 240)}))} : {})});
            selectedOps.push(op);
          });
          if (!json.length) return;
        }
        window.dispatchEvent(new CustomEvent(channel, {detail: {secret: correlation, url, headers: capturedHeaders, json, status, requestScope, operations: selectedOps}}));
      } catch (_) {}
    };
    // How much of what the page asks is answered: a page without any data stays gray (controller.js, loadUnansweredAgain).
    const tally = (name, url) => { if (endpoint(url) === '/gql') window[name] = (window[name] || 0) + 1; };
    const nativeFetch = window.fetch;
    if (typeof nativeFetch === 'function') window.fetch = function(input, init) {
      const url = typeof input === 'string' ? input : input?.url || String(input || '');
      if (!endpoint(url)) return nativeFetch.apply(this, arguments);
      tally('__tdhAsked', url);
      const capturedHeaders = headers(init?.headers || input?.headers), requestScope = scope();
      let body = Promise.resolve(init?.body);
      try { if (init?.body === undefined && typeof input?.clone === 'function') body = input.clone().text(); } catch (_) {}
      body = body.catch(() => undefined);
      return nativeFetch.apply(this, arguments).then(response => {
        if (response.status >= 200 && response.status < 300) tally('__tdhAnswered', url);
        if (learns(url)) try { Promise.all([response.clone().text(), body]).then(([text, requestBody]) => emit(url, capturedHeaders, text, response.status, requestScope, operations(requestBody))).catch(() => {}); } catch (_) {}
        return response;
      });
    };
    const X = window.XMLHttpRequest;
    if (typeof X !== 'function') return;
    const open = X.prototype.open, setHeader = X.prototype.setRequestHeader, send = X.prototype.send;
    X.prototype.open = function(method, url) {
      this.__tdhUrl = String(url || ''); this.__tdhHeaders = {};
      return open.apply(this, arguments);
    };
    X.prototype.setRequestHeader = function(name, value) {
      const key = String(name).toLowerCase();
      if (headerNames.has(key)) (this.__tdhHeaders ||= {})[key] = String(value);
      return setHeader.apply(this, arguments);
    };
    X.prototype.send = function(body) {
      if (endpoint(this.__tdhUrl)) {
        const requestScope = scope(), ops = operations(body), url = this.__tdhUrl, capturedHeaders = {...this.__tdhHeaders};
        tally('__tdhAsked', url);
        this.addEventListener('load', () => {
          if (this.status >= 200 && this.status < 300) tally('__tdhAnswered', url);
          if (learns(url)) try { const text = this.responseType === 'json' ? JSON.stringify(this.response) : this.responseText;
            emit(url, capturedHeaders, text, this.status, requestScope, ops); } catch (_) {}
        }, {once: true});
      }
      return send.apply(this, arguments);
    };
  }

  function createBridge({ store, twitch, drops, page, pageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window, log = () => {} } = {}) {
    // 3.x's names, so the carried-over code reads as it did.
    const storageAccountLogin = () => store.login();
    const syncViewingContext = () => page.sync();
    let twitchNetworkHooksInstalled = false, twitchNetworkHookMode = 'not-installed';
    function handleInterceptedTwitchPayload(url, headers, json, status = 200, operations = null) {
      twitch.captureHeaders(headers);
      if (!json) return;
      if (String(url || '').includes('/integrity')) {
        const expiration = Number(json.expiration);
        twitch.acceptPageIntegrity(json.token, expiration > 1e12 ? expiration : expiration * 1000);
        return;
      }
      if (status >= 200 && status < 300) {
        try { twitch.learnFromPage(operations, Array.isArray(json) ? json : [json]); } catch (_) { /* learning is best effort */ }
      }
      try { drops.ingest(Array.isArray(json) ? json : [json], operations || [], 'twitch-page-intercept'); } catch (_) { /* non-Drops or error payloads */ }
    }

    // Page events are untrusted. The correlation token is not authentication.
    // Bound traversal before copying, and expose only the fields Drops consumes.
    function validateTwitchBridgePayload(detail, correlation) {
      try {
        if (!detail || detail.secret !== correlation) return null;
        const url = new URL(detail.url, location.href);
        const pathname = url.pathname.replace(/\/+$/, '') || '/';
        if (url.protocol !== 'https:' || url.hostname !== 'gql.twitch.tv' || url.port || url.username || url.password ||
            !['/gql', '/integrity'].includes(pathname) || url.hash) return null;
        if (detail.requestScope?.account !== storageAccountLogin() || detail.requestScope?.path !== location.pathname) return null;
        if (!Number.isInteger(detail.status) || detail.status < 200 || detail.status >= 300) return null;
        const seen = new Set();
        let nodes = 0, bytes = 0;
        const bounded = (value, depth = 0) => {
          if (++nodes > 100000 || depth > 32) return false;
          if (value == null || typeof value === 'boolean') return true;
          if (typeof value === 'number') return Number.isFinite(value);
          if (typeof value === 'string') { bytes += value.length * 2; return bytes <= 2 * 1024 * 1024; }
          if (typeof value !== 'object' || seen.has(value)) return false;
          seen.add(value);
          if (Array.isArray(value) && value.length > 10000) return false;
          for (const [key, property] of Object.entries(Object.getOwnPropertyDescriptors(value))) {
            bytes += key.length * 2 + 16;
            if (bytes > 2 * 1024 * 1024 || ['__proto__', 'constructor', 'prototype'].includes(key) ||
                !Object.hasOwn(property, 'value') || !bounded(property.value, depth + 1)) return false;
          }
          return true;
        };
        if (!bounded(detail.json) || !bounded(detail.headers || {}) || !bounded(detail.operations)) return null;
        const headers = {};
        const limits = {'client-id': 64, 'client-integrity': 8192, 'x-device-id': 128, 'device-id': 128, 'client-session-id': 128, 'client-version': 128};
        for (const [key, value] of Object.entries(detail.headers || {})) {
          const name = key.toLowerCase();
          if (!Object.hasOwn(limits, name)) continue;
          if (typeof value !== 'string' || !value.length || value.length > limits[name] || !/^[\x21-\x7e]+$/.test(value)) return null;
          headers[name] = value;
        }
        if (headers['client-id'] && !CLIENT_IDS.includes(headers['client-id'])) return null;
        if (pathname === '/integrity') {
          const token = detail.json?.token, expiration = detail.json?.expiration;
          const expiresAt = expiration > 1e12 ? expiration : expiration * 1000;
          if (typeof token !== 'string' || !/^[\x21-\x7e]{1,8192}$/.test(token) ||
              !Number.isFinite(expiration) || expiresAt <= Date.now() || expiresAt > Date.now() + 24 * 60 * 60 * 1000) return null;
          return {url: url.href, headers, status: detail.status, json: {token, expiration}, operations: null};
        }
        const rows = Array.isArray(detail.json) ? detail.json : [detail.json];
        const operations = detail.operations;
        if (!Array.isArray(operations) || !operations.length || operations.length > 50 || rows.length !== operations.length) return null;
        const supported = new Set(Object.values(GQL_OPS).map(op => op.name));
        const selectedRows = [], selectedOperations = [];
        const pick = (value, keys) => value === null ? null : value && typeof value === 'object' && !Array.isArray(value)
          ? Object.fromEntries(keys.filter(key => Object.hasOwn(value, key)).map(key => [key, value[key]])) : undefined;
        for (let index = 0; index < operations.length; index++) {
          const op = operations[index], row = rows[index];
          if (!op || typeof op.name !== 'string' || op.name.length > 80 || !/^[a-f0-9]{64}$/i.test(op.hash || '') ||
              !Array.isArray(op.variableKeys) || op.variableKeys.length > 20 ||
              op.variableKeys.some(key => typeof key !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(key) || ['__proto__', 'constructor', 'prototype'].includes(key))) return null;
          if (!supported.has(op.name)) continue;
          if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
          if ((!Object.hasOwn(row, 'data') && !(Array.isArray(row.errors) && row.errors.length)) ||
              (Object.hasOwn(row, 'data') && row.data !== null && (typeof row.data !== 'object' || Array.isArray(row.data))) ||
              (Object.hasOwn(row, 'errors') && !Array.isArray(row.errors))) return null;
          const data = pick(row.data, ['currentUser', 'channelDropCampaigns', 'channel', 'user', 'dropCampaign', 'claimDropRewards']);
          if (data?.currentUser) data.currentUser = pick(data.currentUser, ['id', 'inventory', 'dropCampaigns', 'dropCurrentSession', 'dropCurrentSessionContext']);
          if (data?.channel) data.channel = pick(data.channel, ['viewerDropCampaigns', 'dropCampaigns']);
          if (data?.user) data.user = pick(data.user, ['viewerDropCampaigns', 'dropCampaign', 'id', 'login', 'displayName', 'stream', 'broadcastSettings']);
          if (data?.claimDropRewards) data.claimDropRewards = pick(data.claimDropRewards, ['status']);
          selectedRows.push({data, ...(Array.isArray(row.errors) ? {errors: row.errors.slice(0, 10).map(error => ({message: typeof error?.message === 'string' ? error.message.slice(0, 240) : 'Twitch request failed'}))} : {})});
          selectedOperations.push({name: op.name, hash: op.hash.toLowerCase(), variableKeys: [...op.variableKeys]});
        }
        return selectedRows.length ? {url: url.href, headers, status: detail.status, json: selectedRows, operations: selectedOperations} : null;
      } catch (_) { return null; }
    }

    function installTwitchNetworkHooks(uw = pageWindow) {
      if (twitchNetworkHooksInstalled || !uw) return;
      twitchNetworkHooksInstalled = true;

      const channel = "tdh-twitch-gql-intercept-v1";
      const secret = `tdh-${Math.random().toString(36).slice(2, 10)}`;
      const onPayload = (event) => {
        const detail = validateTwitchBridgePayload(event?.detail, secret);
        if (!detail) return;
        syncViewingContext();
        handleInterceptedTwitchPayload(detail.url, detail.headers || {}, detail.json, detail.status, detail.operations);
      };
      try { uw.addEventListener(channel, onPayload, true); } catch (_) { /* ignore */ }
      try { window.addEventListener(channel, onPayload, true); } catch (_) { /* ignore */ }

      // Page-world inject keeps ad-blocker failures off the Dropper.user.js stack.
      const injector = `(${twitchPageNetworkHook.toString()})(${JSON.stringify(channel)},${JSON.stringify(secret)},${JSON.stringify(Object.values(GQL_OPS).map(op => op.name))});`;

      twitchNetworkHookMode = "unavailable";
      try {
        const script = document.createElement("script");
        script.textContent = injector;
        (document.documentElement || document.head || document.body).appendChild(script);
        script.remove();
        if (uw.__tdhTwitchNetHooked) twitchNetworkHookMode = "page-script";
      } catch (_) {
        /* CSP may block injection; Dropper still polls GQL over GM. */
      }
      // Safari often strips inline script tags. Eval/Function on unsafeWindow
      // still installs the page-world hook without wrapping userscript fetch.
      if (twitchNetworkHookMode === "unavailable") {
        try {
          if (typeof uw.eval === "function") uw.eval(injector);
          else if (typeof uw.Function === "function") uw.Function(injector)();
          if (uw.__tdhTwitchNetHooked) twitchNetworkHookMode = "page-eval";
        } catch (_) {
          /* Safari userscripts may still be unable to hook page fetch. */
        }
      }
    }

    return Object.freeze({ install: () => installTwitchNetworkHooks(pageWindow), mode: () => twitchNetworkHookMode });
  }

// What the menu and card show, as plain data built from the module snapshots. No DOM; the UI only paints it.

  // Status text from several modules: one owner, a fixed order. A data-layer problem (login, network pause,
  // failed update) holds until a poll succeeds; a claim notice or page notice lasts a minute; otherwise the
  // controller's own status shows. A menu action's own message (ui) shows for a minute above claims.
  const STATUS_ORDER = ['drops', 'ui', 'claims', 'controller', 'page'];
  const STATUS_TRANSIENT_MS = 60 * 1000;

  function createStatusOwner({ now = Date.now } = {}) {
    const latest = {};
    return Object.freeze({
      set(source, text) { latest[source] = { text: cleanText(text), at: now() }; },
      clear(source) { delete latest[source]; },
      current(controllerText = '') {
        const at = now();
        for (const source of STATUS_ORDER) {
          if (source === 'controller') { if (cleanText(controllerText)) return { source, text: cleanText(controllerText) }; continue; }
          const entry = latest[source];
          if (!entry?.text) continue;
          if (source !== 'drops' && at - entry.at > STATUS_TRANSIENT_MS) continue;
          return { source, text: entry.text };
        }
        return { source: '', text: '' };
      },
    });
  }

  const HEALTHY_DELAYED_MS = 5 * 60 * 1000;

  // The card's state.
  // Holds where the viewer picked the stream; Twitch crediting it still reads as earning (3.x manualEarningVerified).
  const VIEWER_HOLDS = ['manual-stream', 'stream-locked', 'protected-channel'];
  function cardState({ loggedIn, paused, reward, state, verified, diagnosis, background, heldEarning = false }) {
    if (!loggedIn) return ['Login Required', 'warn'];
    if (paused) return ['Paused', 'warn'];
    if (reward?.needsDropDetails) return ['Details Pending', 'warn'];
    if (reward && reward.requiredMinutes > 0 && reward.currentMinutes >= reward.requiredMinutes) return [reward.isClaimed ? 'Claimed' : 'Earned', 'good'];
    if (state === 'verify') return ['Verifying', 'warn'];
    if (state === 'open-stream') return ['Opening', 'warn'];
    if (state === 'find-stream') return ['Finding', 'warn'];
    if (state === 'waiting') return ['Waiting', 'warn'];
    if (heldEarning && reward) return [background ? 'BG Earning' : 'Earning', 'good'];
    if (state === 'earning' && reward) {
      const held = { 'credit-delayed-background': ['BG Delayed', 'warn'], 'foreground-revalidation-grace': ['Rechecking', 'warn'], 'credit-stalled': ['Stalled', 'bad'], 'credit-delayed': ['Delayed', 'warn'], buffering: ['Delayed', 'warn'] }[diagnosis];
      if (held) return held;
      return verified ? [background ? 'BG Earning' : 'Earning', 'good'] : ['Syncing', 'warn'];
    }
    return reward ? ['Waiting', ''] : ['Idle', ''];
  }

  function shortAge(ms) {
    const seconds = Math.max(0, Math.floor(ms / 1000));
    return seconds < 60 ? `${seconds}s` : seconds < 3600 ? `${Math.floor(seconds / 60)}m` : `${Math.floor(seconds / 3600)}h`;
  }

  // Why Twitch is not counting. It takes the place of the channel on the card.
  function notCounting({ controller, game, creditAge = 0 }) {
    if (controller.waitReason === 'player-blocked') return 'Tap Play on Twitch';
    if (controller.diagnosis === 'credit-stalled') return creditAge ? `No credit for ${shortAge(creditAge)}` : 'No new credit';
    if (controller.mismatchSince) return game ? `Wrong category · ${game}` : 'Wrong category';
    if (controller.offlineSince) return 'Stream offline';
    return '';
  }

  // The switching select: off, normal or stopped-earning, or "held" with the reason it is held.
  function switchingPolicy({ settings, locked, manualStream, switchingTab }) {
    const heldLabel = locked ? 'Stream Locked' : !switchingTab ? 'Not Enabled in This Tab' : 'Manual Stream Protected';
    const value = !settings.findNextStream ? 'off' : locked || manualStream || !switchingTab ? 'held' : settings.switchPolicy === 'stopped-earning' ? 'stopped-earning' : 'normal';
    return { value, heldLabel };
  }

  function buildView({ now = Date.now(), loggedIn = false, settings = {}, controller = {}, reward = null, intent = {}, channel = '', game = '', lastPollAt = 0, status = '', switchingTab = false, locked = false, background = false, campaigns = null, deadline = null, unclaimed = [], peers = 0, inCharge = true, eligibility = null, creditedAt = 0, playing = false, site = 'Twitch', cardOverride = null }) {
    const creditAge = creditedAt > 0 ? Math.max(0, now - creditedAt) : 0;
    const heldEarning = controller.state === 'paused' && VIEWER_HOLDS.includes(controller.waitReason) && playing && creditedAt > 0 && creditAge < HEALTHY_DELAYED_MS && Number(reward?.currentMinutes) > 0;
    const [label, tone] = cardOverride || cardState({ loggedIn, paused: Boolean(intent.paused), reward, state: controller.state, verified: Boolean(controller.verification), diagnosis: controller.diagnosis, background: background && settings.backgroundEarning, heldEarning });
    const unknown = !reward || reward.needsDropDetails;
    const percent = unknown || reward.percent == null ? null : Math.max(0, Math.min(100, Math.round(reward.percent)));
    const required = unknown ? '' : reward.requiredMinutes || '';
    const credited = unknown ? '' : reward.currentMinutes ?? (required && '—');
    const known = !unknown && reward.currentMinutes != null && reward.requiredMinutes > 0;
    const age = reward && lastPollAt ? shortAge(now - lastPollAt) : '';
    return {
      card: {
        label, tone, name: reward ? reward.name || 'Current Drop' : `Waiting for ${site}`,
        game: reward?.game || game || '', channel: channel || '', percent, credited, required,
        pauseText: intent.paused || controller.waitReason === 'player-blocked' || !reward ? 'Resume' : 'Pause', pauseDisabled: !reward || !channel || !loggedIn,
        notCounting: reward ? notCounting({ controller, game, creditAge }) : '',
        left: known ? `${Math.max(0, Math.ceil(reward.requiredMinutes - reward.currentMinutes))} min left` : '',
      },
      // What Dropper is doing, in the words of the module that does it, and how old Twitch's numbers are.
      status: [cleanText(status), age && `Checked ${age} ago`].filter(Boolean).join(' · '),
      titleProgress: percent == null ? '' : `${percent}%`,
      policy: switchingPolicy({ settings, locked, manualStream: Boolean(intent.manualStream), switchingTab }),
      reward, controller, state: controller.state || '', loggedIn,
      campaigns: campaigns || campaignRows({ strategy: settings.campaignStrategy }),
      deadline: deadlineLine(deadline), inventory: inventoryRow(reward, percent, site), unclaimed,
      peers, inCharge, accountLink: accountLinkText(eligibility, reward), eligibilityCode: eligibility?.code || '',
    };
  }

  // An unlinked game account still earns watch time; the warning says so.
  function accountLinkText(eligibility, reward) {
    if (!(eligibility?.code === 'account-link' || eligibility?.accountLink === true)) return '';
    const game = cleanText(reward?.game);
    return `${game || 'This campaign'} requires a linked game account to claim rewards. Dropper still earns its watch time.`;
  }

  // ——— Campaigns section ———
  const UNCLAIMED_CLAIM_SOON_MS = 5 * 24 * 60 * 60 * 1000;
  const STRATEGY_LABELS = { priority: 'My Priority', deadline: 'Ending Soonest', completion: 'Closest to Completion', shortest: 'Shortest Remaining' };
  const viewNumber = value => (value !== null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null);
  const viewDrops = campaign => campaign?.timeBasedDrops || campaign?.drops || [];
  const viewGame = campaign => cleanText(campaign?.game?.displayName || campaign?.game?.name || campaign?.gameName || (typeof campaign?.game === 'string' ? campaign.game : ''));
  const viewDropName = drop => cleanText(drop?.name || drop?.benefitEdges?.[0]?.benefit?.name || drop?.benefit?.name || drop?.rewards?.[0]?.name || 'Reward');
  const viewSubs = drop => viewNumber(drop?.requiredSubs ?? drop?.requiredSubscriptions ?? drop?.requiredSubscriptionCount ?? drop?.subscriptionRequirement?.requiredSubs) || 0;
  // "2d 4h", "5h 10m", "12m".
  function viewSpan(minutes) {
    const total = Math.max(0, Math.round(Number(minutes) || 0));
    const two = (big, small, names) => `${big}${names[0]}${small ? ` ${small}${names[1]}` : ''}`;
    return total < 60 ? `${total}m` : total < 1440 ? two(Math.floor(total / 60), total % 60, 'hm') : two(Math.floor(total / 1440), Math.floor((total % 1440) / 60), 'dh');
  }
  function campaignEndLabel(endAt, endMs = 0, now = Date.now()) {
    const ms = Number(endMs) || Date.parse(endAt || '') || 0;
    if (!ms) return 'No end date';
    if (ms <= now) return 'Expired';
    try { return `Ends ${new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`; } catch (_) { return `Ends ${cleanText(endAt)}`; }
  }

  // The line above the list: watch time left, games, first end, how many are at risk or untimed. Counted per game, as on
  // Twitch's All Campaigns page: one row even when a game runs several campaigns at once.
  function campaignPlan(queue, { isIgnored = () => false, now = Date.now() } = {}) {
    let remaining = 0, earliest = 0;
    const games = new Set(), unknownGames = new Set(), riskGames = new Set();
    for (const item of queue || []) {
      if (!item || isIgnored(item.game)) continue;
      const game = cleanText(item.game).toLowerCase() || cleanText(item.key);
      games.add(game);
      const left = viewNumber(item.sequenceRemainingMinutes);
      // A subscription-only campaign has no watch time to know: it is listed, but not untimed.
      if (left === null) { if (item.watchRewards !== 0) unknownGames.add(game); } else remaining += Math.max(0, left);
      if (item.sequenceFinishable === false) riskGames.add(game);
      const endMs = viewNumber(item.endMs);
      if (endMs !== null && endMs > now && endMs < Number.MAX_SAFE_INTEGER / 2 && (!earliest || endMs < earliest)) earliest = endMs;
    }
    const campaigns = games.size, unknown = unknownGames.size, atRisk = riskGames.size;
    if (!campaigns) return null;
    const known = campaigns - unknown, parts = [`${campaigns} game${campaigns === 1 ? '' : 's'}`];
    if (earliest > now) parts.push(`First ends in ${viewSpan((earliest - now) / 60000)}`);
    if (atRisk) parts.push(`${atRisk} at risk`);
    if (unknown && known > 0) parts.push(`${unknown} untimed`);
    return { value: known > 0 ? `~${viewSpan(remaining)}` : 'Unknown', detail: parts.join(' · ') };
  }

  // Unclaimed subscription rewards per game key: { count, maxSubs }.
  function subscriptionRewards(campaigns, keyOf) {
    const result = new Map();
    for (const campaign of campaigns || []) {
      const key = keyOf(viewGame(campaign));
      if (!key) continue;
      for (const drop of viewDrops(campaign)) {
        const subs = viewSubs(drop);
        if (drop?.self?.isClaimed === true || !subs) continue;
        const entry = result.get(key) || { count: 0, maxSubs: 0 };
        entry.count += 1; entry.maxSubs = Math.max(entry.maxSubs, subs);
        result.set(key, entry);
      }
    }
    return result;
  }
  const subscriptionText = entry => (entry?.count ? `${entry.count} subscription reward${entry.count === 1 ? '' : 's'} (up to ${entry.maxSubs} sub${entry.maxSubs === 1 ? '' : 's'})` : '');

  // Open games in the order Dropper picks them (or the ranked order under My priority), with each row's line.
  function campaignRows({ games = [], order = [], strategy = 'priority', pickOrder = [], nextGame = null, watching = '', queue = [], pool = [], now = Date.now(), failed = false }) {
    const key = game => normalizeGameName(game);
    const visible = order.filter(entry => games.some(item => key(item.game) === entry));
    const manual = strategy === 'priority';
    const position = (list, item) => { const index = list.indexOf(key(item.game)); return index < 0 ? Number.MAX_SAFE_INTEGER : index; };
    const sorted = [...games].sort((a, b) => (manual ? 0 : position(pickOrder, a) - position(pickOrder, b)) || position(visible, a) - position(visible, b));
    const watchingKey = key(watching), nextKey = nextGame === null ? pickOrder.find(entry => entry !== watchingKey) || '' : key(nextGame);
    const subs = subscriptionRewards(pool, key);
    const ignoredKeys = new Set(games.filter(item => item.ignored).map(item => key(item.game)));
    // The ignored games are listed on their own, and the ranks count the others.
    const ranked = visible.filter(entry => !ignoredKeys.has(entry));
    const all = sorted.map(item => {
      const gameKey = key(item.game);
      const lead = gameKey && gameKey === watchingKey ? 'Watching · ' : gameKey && gameKey === nextKey && !item.ignored ? 'Next · ' : '';
      const end = campaignEndLabel(item.latestEndAt, item.latestEndMs, now), extra = subscriptionText(subs.get(item.key));
      return {
        game: item.game, key: item.key, ignored: Boolean(item.ignored), latestEndMs: item.latestEndMs, rank: item.ignored ? -1 : ranked.indexOf(gameKey),
        meta: `${lead}${item.campaignCount > 1 ? `${item.campaignCount} campaigns · Latest ${end.replace(/^Ends\b/, 'ends')}` : end}${extra ? ` · ${extra}` : ''}`,
      };
    });
    return {
      rows: all.filter(row => !row.ignored), ignored: all.filter(row => row.ignored), manual, strategy, failed,
      plan: all.length ? campaignPlan(queue, { isIgnored: game => ignoredKeys.has(key(game)), now }) : null,
    };
  }

  // Finished but unclaimed watch rewards, longest since ending first (those close soonest).
  function unclaimedRewards(campaigns, now = Date.now()) {
    const items = [];
    for (const campaign of campaigns || []) {
      const endMs = Date.parse(campaign?.endAt || ''), ended = Number.isFinite(endMs) && endMs > 0 && endMs <= now;
      for (const drop of viewDrops(campaign)) {
        if (drop?.self?.isClaimed === true || viewSubs(drop)) continue;
        const required = viewNumber(drop?.requiredMinutesWatched ?? drop?.requiredMinutes), current = viewNumber(drop?.self?.currentMinutesWatched ?? drop?.currentMinutes);
        if (required === null || required <= 0 || current === null || current < required) continue;
        const item = { name: viewDropName(drop), game: viewGame(campaign), ended, endedAgoMs: ended ? now - endMs : 0, claimSoon: ended && now - endMs >= UNCLAIMED_CLAIM_SOON_MS };
        item.detail = [item.game, ended ? `Campaign ended ${viewSpan(item.endedAgoMs / 60000)} ago` : 'Campaign still running', item.claimSoon && 'Claim soon'].filter(Boolean).join(' · ');
        items.push(item);
      }
    }
    return items.sort((a, b) => b.endedAgoMs - a.endedAgoMs || a.game.localeCompare(b.game));
  }

  // When the campaign of the selected reward ends, and whether there is enough time left for it.
  function deadlineLine(deadline) {
    if (!Number.isFinite(deadline?.minutesUntilDeadline)) return null;
    const minutes = Math.max(0, Math.round(deadline.minutesUntilDeadline)), required = Number.isFinite(deadline.requiredMinutes) ? Math.max(0, Math.round(deadline.requiredMinutes)) : null;
    const late = deadline.finishable === false, needs = required === null ? '' : `${required} min still to watch`;
    return { value: viewSpan(minutes), tone: late ? 'bad' : minutes <= 60 ? 'warn' : '', detail: [needs, late ? 'Not finishable in time' : deadline.urgency === 'tight' && 'Close deadline'].filter(Boolean).join(' · ') };
  }

  // The Drops inventory row for the selected reward.
  function inventoryRow(reward, percent, site = 'Twitch') {
    if (!reward) return { name: 'No active Drop', meta: `Waiting for ${site}`, state: 'Idle' };
    const current = reward.currentMinutes == null || reward.currentMinutes === '' ? null : Number(reward.currentMinutes), required = Number(reward.requiredMinutes) || 0;
    const done = required > 0 && current !== null && current >= required;
    return {
      name: reward.name || 'Current Drop',
      meta: reward.needsDropDetails ? `${site} details pending` : required && Number.isFinite(current) && current >= 0 ? `${current} / ${required} Min` : 'Progress pending',
      state: reward.needsDropDetails ? 'Details Pending' : reward.isClaimed ? 'Claimed' : done ? 'Claim Ready' : percent == null ? 'Progress Pending' : `${percent}%`,
    };
  }

// Where the closed card sits. On a channel page it takes the place of the chat's title bar, and what is in the chat moves
  // down by its height. With the chat hidden it is one line in a row with the site's own button that brings the chat back.
  // Everywhere else Core keeps it on the window's edge. The menu unfolds from it, wherever it is.
  const CARD_LINE = 44;
  // A chat lower than this keeps its room: the card on it is one line. So it is in a window this low, where nothing else fits
  // between the site's top bar and its player's buttons.
  const LOW_CHAT = 330;
  const LOW_WINDOW = 380;
  const BESIDE = 8;
  const NARROWEST_LINE = 240;
  // How long a site may take to slide its chat in or out.
  const CHAT_TURN_MS = 700;

  function createDock({ site, details, menu }) {
    const HELD = ['height', 'min-height', 'max-height', 'visibility', 'overflow', 'flex-shrink'];
    const boxOf = node => node.getBoundingClientRect();
    const seen = node => { const style = getComputedStyle(node); return style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) !== 0; };
    const inWindow = node => { const box = node && boxOf(node), middle = box && (box.left + box.right) / 2; return Boolean(box?.width) && middle > 0 && middle < innerWidth; };
    let held = null, beside = null, turning = 0, label = '', carries = '', siteMenus = [], where = '';

    // The card covers the chat's title bar and the site's button in it, so it carries that button, also while the chat is
    // hidden: the one that brings it back if there is one, else the one that hides it. On the page of an offline channel
    // Twitch moves its chat out of the window, button and all: then there is none.
    function chatButton() {
      const show = [...document.querySelectorAll(site.chatShow)].find(inWindow);
      const hide = inWindow(document.querySelector(site.chatColumn)) && [...document.querySelectorAll(site.chatHide)].find(node => node.getClientRects().length);
      return { node: show || hide || null, label: show ? 'Show Chat' : 'Hide Chat' };
    }
    function pressChatButton() {
      const { node, label: wanted } = chatButton(), kind = button => button?.dataset.aTarget, until = performance.now() + 2000;
      // Hidden in both of Twitch's ways, the chat needs both of its buttons. The second one comes into the window with the
      // chat, on a slow site not at once.
      const second = wanted === 'Show Chat' && [...document.querySelectorAll(site.chatShow)].map(kind).find(name => name !== kind(node));
      node?.click();
      const next = () => {
        const now = chatButton();
        if (second && now.label === wanted && kind(now.node) === second) now.node.click();
        else if (second && performance.now() < until) requestAnimationFrame(next);
        follow();
      };
      requestAnimationFrame(next);
    }
    // The site moves its chat and what is around it for a moment.
    function follow() {
      const already = turning > performance.now(); turning = performance.now() + CHAT_TURN_MS;
      if (!already) requestAnimationFrame(function again() { menu()?.layout(); if (performance.now() < turning) requestAnimationFrame(again); });
    }

    function onChat() {
      const column = document.querySelector(site.chatColumn), content = document.querySelector(site.chatContent), title = document.querySelector(site.chatTitle);
      watch('column', column);
      // The title bar, or where the site has none the strip with the top gifters.
      let slot = title && boxOf(title).height > 0 && boxOf(title).width >= 160 && getComputedStyle(title).display !== 'none' ? title : null;
      if (!slot && site.chatStrip) for (slot = content?.querySelector(site.chatStrip) || null; slot && slot.parentElement !== content;) slot = slot.parentElement;
      if (!slot || label === 'Show Chat' && site.slidesChat) return null;
      const box = boxOf(slot), style = getComputedStyle(content || column);
      // A chat on its way into the window: the card goes to where it will be.
      const comes = site.slidesChat && turning > performance.now() && box.right > innerWidth + 4;
      const left = comes ? innerWidth - box.width : Math.max(0, box.left), right = comes ? innerWidth : Math.min(innerWidth, box.right);
      const shown = comes || style.visibility !== 'hidden' && style.display !== 'none';
      if (right - left < 160 || box.height <= 0 || box.top < 0 || !shown) return null;
      const line = !details() || Math.min(innerHeight, boxOf(column).bottom) - box.top < LOW_CHAT;
      if (box.top + CARD_LINE > innerHeight - BESIDE) return null;
      return { at: 'chat', slot, form: line ? 'line' : 'card', top: box.top, right: innerWidth - right, width: right - left };
    }

    // On the button's right where the menu fits, else on its left (owner, 2026-12-29), clear of what shares the row with it.
    function besideButton(state, width) {
      const { node, label: says } = chatButton();
      if (!node || says !== 'Show Chat') return null;
      beside = node;
      watch('stage', document.querySelector(site.stage));
      const box = boxOf(node), over = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
      if (!over || site.topBar && over.closest(site.topBar)) return null;
      const top = Math.round((box.top + box.bottom - CARD_LINE) / 2), start = box.right + BESIDE, after = innerWidth - BESIDE - start;
      let end = box.left - BESIDE;
      const parts = site.besideChat ? [...document.querySelectorAll(site.besideChat)].filter(seen).map(boxOf).filter(part => part.width && part.top < top + CARD_LINE && part.bottom > top) : [];
      for (const part of parts.sort((a, b) => b.left - a.left)) if (part.left < end + BESIDE && part.right > end - width) end = part.left - BESIDE;
      // The same side open and closed: width is how wide the closed card wants to be.
      const before = end - BESIDE, onRight = after >= width || before < NARROWEST_LINE, room = onRight ? after : before;
      if (room < NARROWEST_LINE) return null;
      return { at: 'button', form: 'line', top: Math.max(0, top), ...(onRight ? { left: start } : { right: innerWidth - end }), ...(state === 'open' ? { room } : { width: Math.min(width, room) }) };
    }

    function spot(state = '', width = 0) {
      const { node, label: now } = chatButton(), button = node ? now : '';
      if (now !== label) { const first = !label; label = now; if (!first) follow(); }
      // The card is drawn again when the button it carries comes, goes or changes: a chat that slides in brings it later.
      if (button !== carries) { carries = button; queueMicrotask(() => menu()?.update()); }
      beside = null;
      const found = onChat() || besideButton(state, width);
      if (held && held.slot !== found?.slot) release();
      where = found?.at || '';
      return found;
    }
    const form = () => spot('', NARROWEST_LINE)?.form || (details() && innerHeight >= LOW_WINDOW ? 'card' : 'line');

    // The chat's title bar stays where it is, hidden and as high as the closed card.
    function placed(state, height) {
      const slot = onChat()?.slot;
      if (!slot) return;
      if (!held) {
        held = { slot, styles: HELD.map(name => [name, slot.style.getPropertyValue(name), slot.style.getPropertyPriority(name)]), attributes: ['inert', 'aria-hidden'].map(name => [name, slot.getAttribute(name)]) };
        // Not inert on Kick, which hides the whole box while everything in it is: the card would flicker. Hidden is enough.
        if (!site.slidesChat) slot.setAttribute('inert', '');
        slot.setAttribute('aria-hidden', 'true');
        sizes.observe(slot);
      }
      const high = Math.ceil(height) + 'px';
      for (const [name, value] of [['height', high], ['min-height', high], ['max-height', high], ['visibility', 'hidden'], ['overflow', 'hidden'], ['flex-shrink', '0']]) {
        if (slot.style.getPropertyValue(name) !== value) slot.style.setProperty(name, value, 'important');
      }
    }
    function release() {
      if (!held) return;
      const { slot, styles, attributes } = held; held = null;
      sizes.unobserve(slot);
      for (const [name, value, priority] of styles) if (value) slot.style.setProperty(name, value, priority); else slot.style.removeProperty(name);
      for (const [name, value] of attributes) if (value === null) slot.removeAttribute(name); else slot.setAttribute(name, value);
    }

    // What the closed card stays clear of on the window's edge.
    const keepClear = () => [...document.querySelectorAll(site.keepClear)].filter(seen).map(boxOf).filter(box => box.width && box.height);

    // Dropper is in the browser's top layer, above everything on the page. While one of the site's own menus is open over the
    // closed card, the card steps back. A menu the site keeps in the page while it is closed does not count; one that is only
    // starting to fade in does.
    function open(node) {
      const fading = ({ playState, effect }) => playState === 'running' && effect?.target?.contains(node) && effect.getComputedTiming().iterations < Infinity;
      return !node.checkVisibility || node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) || document.getAnimations().some(fading);
    }
    function stepBack() {
      const shown = menu(); if (!shown) return;
      siteMenus = shown.menu.isOpen ? [] : [...document.querySelectorAll(site.menus)];
      const mine = boxOf(shown.menu.element), over = box => Math.min(box.right, mine.right) > Math.max(box.left, mine.left) && Math.min(box.bottom, mine.bottom) > Math.max(box.top, mine.top);
      shown.menu.element.toggleAttribute('inert', siteMenus.filter(open).some(node => over(boxOf(node))));
    }

    // The site hides its chat and brings it back without adding or removing anything, and moves its buttons a moment after the
    // window has changed: sizes tell.
    const sizes = new ResizeObserver(() => menu()?.layout()), watched = {};
    function watch(name, node) {
      if (watched[name] === node) return;
      if (watched[name]) sizes.unobserve(watched[name]);
      if (node) sizes.observe(node);
      watched[name] = node;
    }
    const layers = new MutationObserver(stepBack);
    function watchLayers(nodes) {
      const found = nodes.filter(node => node.nodeType === 1).flatMap(node => [...(node.matches(site.menuLayer) ? [node] : []), ...node.querySelectorAll(site.menuLayer)]);
      // A site fills its menu, moves it into place and fades it after its layer was added to the page.
      for (const layer of found) {
        layers.observe(layer, { attributes: true, childList: true, subtree: true });
        for (const type of ['animationend', 'transitionend']) layer.addEventListener(type, stepBack);
      }
      return found.length > 0;
    }
    function start() {
      const targets = [site.chatColumn, site.chatContent, site.chatTitle, site.chatStrip, site.chatHide, site.chatShow].filter(Boolean).join(',');
      watchLayers([document.documentElement]);
      new MutationObserver(records => {
        if (watchLayers(records.flatMap(record => [...record.addedNodes])) || siteMenus.some(node => !node.isConnected)) stepBack();
        if (records.some(record => [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType === 1 && node.id !== HOST_ID && (node === held?.slot || node.contains(held?.slot || null) || node.matches(targets) || node.querySelector(targets))))) menu()?.layout();
      }).observe(document.documentElement, { childList: true, subtree: true });
      addEventListener('pagehide', release);
      addEventListener('pageshow', () => menu()?.layout());
      // Kick's chat button scrolls with the page, and the card goes along, or comes back to it.
      addEventListener('scroll', event => { if (beside && event.target.contains?.(beside)) menu()?.layout(); }, { capture: true, passive: true });
    }

    return Object.freeze({ start, spot, form, at: () => where, placed, keepClear, stepBack, chatButton, pressChatButton, release });
  }

// Dropper's card and menu: what they say and do. Core draws them as one object, dock.js says where the card sits, and
  // what they show comes from one view (view.js).
  const TWITCH_LOGIN_URL = 'https://www.twitch.tv/login';
  const TWITCH_CONNECTIONS_URL = 'https://www.twitch.tv/settings/connections';
  const TWITCH_INVENTORY_URL = 'https://www.twitch.tv/drops/inventory';
  const SKIP_ARM_MS = 3000;
  const MENU_IDLE_MS = 60 * 1000;
  const STATUS_NOTE_MS = 8000;
  // After Install Update the tab reloads by itself once the person is back from the script manager, at most this long after.
  const INSTALL_RETURN_MS = 3000;
  const INSTALL_WAIT_MS = 2 * 60 * 1000;
  const UPDATE_LOOK_MS = 30 * 60 * 1000;
  // The arrow beside the chat hides it and brings it back. "Hide Chat" in the chat settings takes only the messages out
  // and leaves Twitch's own Show Chat button in their place.
  const TWITCH_CHAT_TOGGLE = '[data-a-target="right-column__toggle-collapse-btn"]';
  // What differs between the sites: where their chat, buttons and menus are, and what only Twitch has.
  const TWITCH_SITE = Object.freeze({
    id: 'twitch', name: 'Twitch', loginUrl: TWITCH_LOGIN_URL,
    chatShow: `[data-a-target="show-chat-button"],.right-column--collapsed ${TWITCH_CHAT_TOGGLE}`, chatHide: TWITCH_CHAT_TOGGLE,
    chatColumn: '.stream-chat', chatContent: '.stream-chat .chat-room__content', chatTitle: '.stream-chat .stream-chat-header',
    chatStrip: 'button[aria-label="Previous leaderboard set"],button[aria-label="Expand Top Gifters Leaderboard"],[data-testid="leaderboard-top-three-entry"]',
    // What shares the row with the arrow of a hidden chat: the LIVE badge, and the player's buttons in a low window.
    besideChat: '.top-bar--pointer-enabled,.player-controls button',
    // Its size tells when what is in that row has moved.
    stage: '.video-player',
    keepClear: TWITCH_CHAT_TOGGLE + ',[data-a-target="player-controls"],.player-controls,#live-channel-stream-information,[data-a-target="stream-info-card-component"],.channel-info-content',
    // Twitch's own menus while they are open: the avatar menu, notifications. Tooltips have a layer of their own.
    menuLayer: '.tw-dialog-layer', menus: '.tw-dialog-layer [role="dialog"]>*',
  });

  // The product's icon, whose own drop fills up with the reward.
  function createMark() {
    const TOP = 83, BOTTOM = 139, svg = ExpMenu.drawn(ICON), glint = svg.querySelector('ellipse[cx="93"]');
    const make = (name, attributes) => { const node = document.createElementNS(svg.namespaceURI, name); for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value); return node; };
    const level = make('rect', { x: -20, y: TOP, width: 240, height: 200 }), clip = make('clipPath', { id: 'dropper-level' });
    clip.append(level); svg.prepend(clip);
    [...svg.querySelectorAll('path[d^="M81 120.1A"]')].forEach((path, index) => {
      if (!index) { const empty = path.cloneNode(); empty.removeAttribute('filter'); empty.setAttribute('fill', '#3D116E'); empty.setAttribute('stroke', '#8B35D6'); empty.setAttribute('stroke-width', '1.4'); path.before(empty); }
      const full = make('g', { 'clip-path': 'url(#dropper-level)' });
      path.before(full); full.append(path);
    });
    return { svg, fill(percent) { const share = percent ?? 100; level.setAttribute('y', BOTTOM - (BOTTOM - TOP) * share / 100); if (glint) glint.style.display = share > 45 ? '' : 'none'; } };
  }

  function createUi({ store, keep, sync, controller, drops, claims, page, tabs, intent, campaigns, view, saveSettings: save, log = () => {}, notify = () => {}, manualLock = () => null, poll = () => {}, site = TWITCH_SITE, session = null, local = null } = {}) {
    const mark = createMark(), dock = createDock({ site, details: () => store.settings().dropDetails, menu: () => product });
    let product = null, shown = null, resetting = false, find = '', skip = { login: '', until: 0, timer: 0 }, siteTitle = '', colors = null, leaving = null, checkedAt = Date.now();
    const off = () => store.settings().enabled === false;
    const watching = () => cleanText(page.login()).toLowerCase();
    const visit = url => { try { window.open(url, '_blank', 'noopener,noreferrer'); } catch (_) { location.assign(url); } };
    const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

    // Rows.
    const toggle = (key, label, after) => ({ kind: 'switch', id: key, label, on: store.settings()[key], set(on) { save({ [key]: on }); after?.(on); } });
    const line = (label, rest = {}) => ({ kind: 'line', label, ...rest });
    const more = (id, label, rows, rest = {}) => ({ kind: 'more', id, label, rows, ...rest });
    const button = (label, press, rest = {}) => ({ id: label.toLowerCase().replace(/\W+/g, '-'), label, press, ...rest });
    const gap = { kind: 'gap' };
    // One game or campaign: its place in the order (when the order is the person's own) and whether it is left out.
    const gameRow = ({ id, label, sub, value, bar, rank = -1, count = 0, move, ignored, ignore, until }) => line(label, {
      id, sub, value, bar,
      ...(rank >= 0 && move ? { options: () => Array.from({ length: count }, (_, index) => '#' + (index + 1)), value: '#' + (rank + 1), name: `Priority of ${label}`, disabled: count < 2, set: place => move(Number(place.slice(1))) } : {}),
      buttons: ignore && [button('Ignore', () => ignore(!ignored), { pressed: ignored, name: `Ignore ${label}${until ? ` until ${until}` : ''}` })],
    });
    const matches = name => !find || name.toLowerCase().includes(find.toLowerCase());
    // The open games, and folded below them the ignored ones; a search looks through both.
    function gameList(open, ignored, none) {
      const found = rows => rows.filter(row => matches(row.label)), hits = [...found(open), ...(find ? found(ignored) : [])];
      return [
        ...(hits.length ? hits : [line(find ? 'No Matching Game' : none, { id: 'no-game' })]),
        !find && ignored.length > 0 && more('ignored', 'Ignored', ignored, { value: ignored.length }),
      ];
    }
    const search = () => ({ kind: 'find', id: 'find-game', placeholder: 'Find a Game', value: find, set: text => { find = text.trim(); } });
    const claimRow = record => line(cleanText(record.rewardName || (record.kind === 'bonus' ? 'Bonus Chest' : 'Drop')), {
      sub: [cleanText(record.game), new Date(Number(record.updatedAt || record.at || Date.now())).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })].filter(Boolean).join(' · '),
      value: { confirmed: 'Claimed', 'already-claimed': 'Claimed', pending: 'Pending', retryable: 'Pending', blocked: 'Blocked' }[record.outcome] || 'Not Confirmed',
    });

    // Something the person set off had a result that shows nowhere else.
    function say(text) {
      notify(text);
      if (product?.menu.isOpen && (product.menu.message?.kind || 'note') === 'note') product.menu.say({ kind: 'note', title: 'Dropper', notes: [text], ms: STATUS_NOTE_MS });
    }
    const moved = result => { if (result?.switched) say(`Switching to ${result.game}`); else if (result?.why) say(`The current stream stays · ${result.why}`); };

    // ——— The card ———
    function skipLeft() { return skip.until > Date.now() && skip.login && skip.login === watching() ? Math.ceil((skip.until - Date.now()) / 1000) : 0; }
    function disarmSkip() { clearInterval(skip.timer); skip = { login: '', until: 0, timer: 0 }; }
    // The first press arms it for three seconds, the second skips the streamer.
    function pressSkip() {
      const armed = skipLeft() > 0; disarmSkip();
      if (armed) { controller.skipStream(); return render(); }
      skip = { login: watching(), until: Date.now() + SKIP_ARM_MS, timer: setInterval(() => { if (!skipLeft()) disarmSkip(); product?.update(); }, 250) };
      log('stream-skip-arm', 'Armed streamer skip confirmation', { stream: skip.login });
    }
    function pressPause() {
      page.sync();
      if (intent.snapshot().paused || page.playbackNeedsInput?.()) page.resume(true);
      else { intent.pause(true); const video = document.querySelector('video'); if (video && !video.paused) try { video.pause(); } catch (_) { /* the player refused */ } }
      render();
    }
    function cardButtons(card) {
      const left = skipLeft(), login = watching(), canSkip = Boolean(shown.reward && login && !off());
      return [
        !shown.loggedIn && button('Log In', () => visit(site.loginUrl), { tone: 'main' }),
        shown.loggedIn && site.id === 'twitch' && button(card.pauseText, pressPause, { id: 'pause', disabled: card.pauseDisabled || off() }),
        shown.loggedIn && site.id === 'twitch' && button(left ? `Confirm ${left}s` : 'Skip', pressSkip, { id: 'skip', disabled: !canSkip, tone: left ? 'danger' : null, name: left ? `Confirm Skip ${login}` : canSkip ? `Skip ${login}` : 'Skip' }),
      ];
    }
    function describe(state) {
      const { card } = shown, chat = dock.chatButton(), seeking = ['select', 'find-stream', 'open-stream'].includes(shown.state);
      const channel = card.channel || (seeking ? 'Finding Stream…' : 'No Stream Open');
      mark.fill(card.percent);
      return {
        title: card.name, sub: (card.notCounting ? [card.notCounting] : state === 'line' ? [channel, card.left] : [card.game, channel]).filter(Boolean).join(' · '), percent: card.percent,
        // On the chat's title bar the card covers the site's own button.
        quick: dock.at() === 'chat' && chat.node && { icon: chat.label === 'Show Chat' ? 'chat' : 'unchat', label: chat.label, press: dock.pressChatButton },
        card: { big: card.credited, small: card.required && `/ ${card.required} min`, state: card.label, tone: card.tone, buttons: cardButtons(card) },
        status: status(), system: systemRows,
        ...(site.menu ? site.menu(shown) : twitchMenu()),
      };
    }

    // ——— Campaigns, Settings, Look on Twitch ———
    function twitchMenu() {
      const { campaigns: games } = shown;
      return {
        look: () => [...cardRows(), toggle('keepTabActive', 'Keep Screen Awake'), toggle('hideTwitchSubscriptionPromos', 'Hide Subscribe Promos')],
        drawers: [
          { id: 'campaigns', name: 'Campaigns', icon: 'gift', live: games.rows.length ? `${games.rows.length} Open` : '', rows: campaignRowsOnTwitch },
          { id: 'settings', name: 'Settings', icon: 'sliders', live: off() ? 'Off' : '', rows: settingRows },
        ],
      };
    }
    const cardRows = () => [toggle('dropDetails', 'Drop Details'), toggle('progressInTitle', 'Progress in Tab')];
    function campaignRowsOnTwitch() {
      const { campaigns: games, deadline, inventory, unclaimed } = shown, ends = item => new Date(item.latestEndMs).toLocaleString();
      // For the account the list was drawn for; when somebody else has signed in since, it is only drawn anew.
      const owner = store.login(), own = run => (...given) => { if (store.login() === owner) run(...given); else render(); };
      const row = item => gameRow({
        id: 'game-' + item.key.replace(/\W+/g, '-'), label: item.game, sub: item.meta, rank: games.manual ? item.rank : -1, count: games.rows.length, ignored: item.ignored, until: ends(item),
        move: own(place => { if (campaigns.moveGame(item.game, place, games.rows)) { const result = controller.reorder('campaign-priority-changed'); if (!result.switched) controller.tick('campaign-priority-changed'); moved(result); render(); } }),
        ignore: own(ignored => {
          if (!campaigns.ignoreGame(item.game, item.latestEndMs, ignored)) return;
          log(ignored ? 'campaign-game-ignored' : 'campaign-game-restored', `${item.game} ${ignored ? 'ignored until its latest campaign ends' : 'restored to campaign routing'}`, { game: item.game });
          poll('campaign-ignore-changed', false); controller.tick('campaign-ignore-changed'); render();
        }),
      });
      const records = claims.ledger().filter(record => record.outcome === 'confirmed' || record.outcome === 'already-claimed');
      return [
        search(),
        shown.accountLink && line('Game Account Not Linked', { id: 'account-link', sub: shown.accountLink, buttons: [button('Open Connections', () => visit(TWITCH_CONNECTIONS_URL))] }),
        deadline && line('Campaign Ends In', { id: 'deadline', sub: deadline.detail, value: deadline.value, tone: deadline.tone }),
        { kind: 'pick', id: 'campaign-order', label: 'Campaign Order', options: Object.entries(STRATEGY_LABELS), value: games.strategy, set(campaignStrategy) { save({ campaignStrategy }); moved(controller.reorder('campaign-order-changed')); } },
        games.plan && line('Watch Time Left', { id: 'plan', sub: games.plan.detail, value: games.plan.value }),
        ...gameList(games.rows.map(row), games.ignored.map(row), games.failed ? 'Campaigns Unavailable' : 'No Open Campaigns'),
        gap,
        more('inventory', 'Drops Inventory', [line(inventory.name, { sub: inventory.meta, value: inventory.state }), { kind: 'wide', buttons: [button('Open Inventory', () => visit(TWITCH_INVENTORY_URL))] }], { value: unclaimed.length ? `${unclaimed.length} Unclaimed` : '', tone: 'warn' }),
        more('claims', 'Claim History', () => [
          ...unclaimed.slice(0, 20).map(item => line(item.name, { sub: item.detail, value: 'Unclaimed', tone: item.claimSoon ? 'warn' : null })),
          ...(records.length ? records.slice(0, 12).map(claimRow) : [line('No Claims Yet')]),
        ], { value: records.length || '' }),
      ];
    }
    function settingRows() {
      const now = store.settings(), { policy } = shown, login = watching(), lock = manualLock(), owner = store.login();
      const names = key => ({ owner, value: now[key].join(', '), placeholder: 'name, name', set: text => save({ [key]: [...new Set(text.toLowerCase().split(/[\s,]+/).filter(name => /^[a-z0-9_]{1,25}$/.test(name)))].slice(0, 100) }, owner) });
      return [
        toggle('enabled', 'Enable Dropper'), toggle('claimDrops', 'Claim Completed Drops'), toggle('claimBonus', 'Claim Bonus Chests'),
        // Held: this tab does not switch by itself, for the reason shown.
        { kind: 'pick', id: 'switching', label: 'Switching', value: policy.value, set: applySwitching, options: [['normal', 'Follow Campaign Order'], ['stopped-earning', 'Keep an Earning Stream'], ['off', 'Stay on This Stream'], ...(policy.value === 'held' ? [['held', policy.heldLabel]] : [])] },
        login && { kind: 'switch', id: 'stream-lock', label: 'Stream Lock', on: Boolean(lock), set(on) {
          if (on) store.session.set('manualStreamLock', { login, at: Date.now(), reason: 'viewer-lock' }); else store.session.remove('manualStreamLock');
          log('stream-lock', on ? 'Stay on this stream enabled' : 'Released stay on this stream', { stream: login }); render();
        } },
        toggle('muteRestarted', 'Mute Opened Streams'), gap,
        more('channels', 'Channels', () => [
          { kind: 'field', id: 'protected-channels', label: 'Protected', ...names('protectedChannels') }, { kind: 'field', id: 'excluded-channels', label: 'Never Open', ...names('excludedChannels') },
          line('Skipped Streamers', { buttons: [button('Clear', () => { const cleared = controller.clearSkipped(true); say(cleared ? `${plural(cleared, 'streamer')} may be opened again` : 'No streamers were skipped'); }, { id: 'clear-skipped' })] }),
        ]),
        more('playback', 'Playback', () => [
          toggle('backgroundEarning', 'Background Tracking'), toggle('resumeSessionOnRestart', 'Resume Last Session'), toggle('restoreChannelPlayer', 'Restore Player'),
          line('Channel Player', { buttons: [button('Restore', () => say(page.restorePlayer(true) ? 'Channel player restore requested' : 'No compatible Twitch mini-player found on this channel page'), { id: 'restore-player', disabled: off() })] }),
          toggle('rememberContentWarnings', 'Remember Warnings', () => page.warnings.process()),
          line('Accepted Warnings', { buttons: [button('Forget', () => say(page.warnings.clear() ? 'Accepted content warnings forgotten across Twitch' : 'Could not clear remembered warnings in your userscript manager'), { id: 'forget-warnings' })] }),
        ]),
      ];
    }
    function applySwitching(value) {
      if (!['off', 'normal', 'stopped-earning'].includes(value)) return;
      if (value !== 'off') { tabs.chooseForSwitching?.(); store.session.remove('manualStreamLock'); page.sync(); intent.allowSwitching(); }
      save(value === 'off' ? { findNextStream: false } : { findNextStream: true, switchPolicy: value });
      controller.tick('stream-policy'); render();
    }

    // ——— System ———
    // What to do about it, from the controller's state.
    function recovery() {
      const now = shown.controller, stalled = now.diagnosis === 'credit-stalled';
      const seek = () => { tabs.chooseForSwitching?.(); store.session.remove('manualStreamLock'); page.sync(); intent.allowSwitching(); save({ findNextStream: true }); controller.skipStream(); render(); };
      if (intent.snapshot().paused) return null;
      if (shown.eligibilityCode === 'account-link') return button('Open Connections', () => visit(TWITCH_CONNECTIONS_URL), { id: 'recovery' });
      if (manualLock() && stalled) return button('Release Stream Lock', () => { store.session.remove('manualStreamLock'); render(); }, { id: 'recovery' });
      if (!off() && shown.reward && (now.offlineSince || now.mismatchSince || stalled)) return button('Find Another Stream', seek, { id: 'recovery' });
      if (!off() && shown.reward && !watching()) return button('Find Eligible Stream', seek, { id: 'recovery' });
      return shown.reward && !(now.state === 'earning' && now.verification) ? button('Recheck Twitch', () => poll('manual-recovery-recheck', true), { id: 'recovery' }) : null;
    }
    function status() {
      if (off()) return { value: 'Off', reason: 'Dropper is off. Your settings are kept.' };
      if (site.status) return site.status();
      const now = shown.controller;
      if (intent.snapshot().paused) return { value: 'Paused', tone: 'warn', reason: 'Automatic viewing changes are paused. Pending reward confirmation is preserved.' };
      if (now.recoveryLoop?.suspended) return { value: 'Needs Attention', tone: 'bad', reason: 'Automatic recovery stopped after repeated stream changes or reloads.', buttons: [button('Resume Recovery', () => { controller.resumeRecovery(); render(); }, { id: 'recovery' })] };
      const action = recovery(), buttons = action ? [action] : [];
      if (now.state === 'earning' && controller.earningConfirmed()) return { value: 'Working', tone: 'good', reason: 'Twitch has recently credited reward progress.', buttons };
      if (!shown.reward || !watching()) return { value: 'Waiting', reason: 'Waiting for a selected reward and an eligible Twitch stream.', buttons };
      return { value: 'Waiting', reason: now.state === 'verify' ? 'Checking this stream against the selected campaign.' : 'Waiting for Twitch to credit the next progress update.', buttons };
    }
    function systemRows() {
      const { peers, inCharge } = shown, entries = () => { const kept = store.session.get('activityLog', []); return Array.isArray(kept) ? kept.slice(-12).reverse() : []; };
      return [
        peers > 0 && line('Other Tabs', { id: 'tabs', value: inCharge ? 'This Tab Is in Charge' : 'Another Tab Is in Charge' }),
        more('activity', 'Activity', () => [
          shown.status && line(shown.status, { id: 'now' }), line(claims.summary(), { id: 'claim-health' }),
          ...entries().map(entry => line(entry.message, { id: `${entry.at} ${entry.message}`, value: new Date(entry.at).toLocaleTimeString() })),
        ]),
      ];
    }
    const report = () => ({
      view: view(), controller: controller.snapshot(), drops: drops.snapshot(), claims: { summary: claims.summary(), ledger: claims.ledger().slice(0, 12) },
      tabs: tabs.peers?.() || [], intent: intent.snapshot(), activity: store.session.get('activityLog', []),
    });
    // For a public issue, so the channels are only counted.
    function changedSettings() {
      const now = store.settings();
      return Object.fromEntries(Object.entries(SETTING_DEFAULTS).filter(([name, value]) => JSON.stringify(now[name]) !== JSON.stringify(value)).map(([name]) => [name, Array.isArray(now[name]) ? now[name].length : now[name]]));
    }

    // The tab reloads when the person comes back from installing an update, so that it runs the new version.
    function installing(version) {
      log('update', `Started the install of ${version}`);
      leaving = { until: Date.now() + INSTALL_WAIT_MS, left: document.hidden || !document.hasFocus() };
    }
    function left() { if (leaving) leaving.left = true; }
    function back() {
      if (!leaving?.left || document.hidden) return;
      if (Date.now() > leaving.until) { leaving = null; return; }
      leaving = null; log('update', 'Reloading after the install'); setTimeout(() => location.reload(), INSTALL_RETURN_MS);
    }

    // ——— The page around it ———
    function showTitle() {
      const prefix = /^\[\d{1,3}%\]\s+/, title = cleanText(document.title);
      if (title && !prefix.test(title)) siteTitle = title;
      const progress = store.settings().progressInTitle && !off() ? shown.titleProgress : '';
      if (!progress) { if (prefix.test(title) && siteTitle) document.title = siteTitle; return; }
      const wanted = `[${progress}] ${siteTitle || title.replace(prefix, '') || site.name}`;
      if (document.title !== wanted) document.title = wanted;
    }
    function paint() {
      if (site.id !== 'twitch') return;
      colors ??= ExpSiteColors.createSiteColors({ product: 'dropper', css: twitchColors });
      if (off()) colors.clear(); else colors.apply(store.settings().siteColors);
    }

    function render() {
      shown = view();
      if (!product) return;
      product.update(); dock.stepBack(); showTitle();
    }
    function mount() {
      if (product) return;
      shown = view();
      product = ExpProduct.mount({
        id: 'dropper', name: 'Dropper', version: APP_VERSION, mark: mark.svg, repository: 'ExtraPotions/Dropper', support: 'https://ko-fi.com/expdare', notes: NOTES, loud: LOUD, keep, sync,
        settings: store.settings, change(patch) { save(patch); if (patch.siteColors) paint(); }, siteTheme: site.id === 'twitch',
        describe, closed: dock.form, spot: dock.spot, placed: dock.placed, keepClear: dock.keepClear, idle: () => MENU_IDLE_MS, onState: () => dock.stepBack(),
        report, changed: changedSettings, installing,
        resetting() { resetting = true; store.suspend(); page.warnings.dispose?.(); clearPage(session, local); },
      });
      dock.start(); product.layout(); paint(); showTitle();
      document.addEventListener('keydown', event => {
        const key = event.key?.toLowerCase(), typing = event.composedPath()[0]?.closest?.('input,textarea,select,[contenteditable]');
        if (event.altKey && key === 'g' && !event.repeat) { event.preventDefault(); product.menu.toggle(); }
        else if (key === 'escape' && skipLeft()) { event.preventDefault(); disarmSkip(); product.update(); }
        else if (key === 'r' && product.menu.isOpen && !typing && !event.altKey && !event.ctrlKey && !event.metaKey) poll('keyboard-refresh', true);
      });
      addEventListener('blur', left); addEventListener('focus', back); addEventListener('pageshow', back);
      document.addEventListener('visibilitychange', () => { if (document.hidden) left(); else back(); });
    }

    return Object.freeze({
      mount, render, paint, off, say, gameRow, gameList, search, claimRow, toggle, line, more, button, cardRows,
      open: () => { mount(); product.open(); }, report, resetting: () => resetting, get product() { return product; },
      // The page stays open for days. Core asks GitHub at most every 12 hours, whoever asks for the check.
      heartbeat() { if (Math.abs(Date.now() - checkedAt) > UPDATE_LOOK_MS) { checkedAt = Date.now(); product?.check(); } },
    });
  }

  // Twitch's page in Core's colors. Only neutral surfaces, text, borders and links change; Twitch's purple buttons, live and
  // status colors stay, and its dark overlay container keeps its own values.
  function twitchColors(p, scope) {
    const alpha = (color, percent) => `color-mix(in srgb,${color} ${percent}%,transparent)`;
    const solid = (color, percent) => `color-mix(in srgb,${color} ${percent}%,${p.bg})`;
    const groups = [
      [p.bg, ['background-body', 'background-social-column']],
      [p.panel, ['background-base', 'background-input', 'background-input-focus', 'background-modal']],
      [p.raised, ['background-alt', 'background-alt-2', 'background-float', 'background-chat-alt', 'background-chat-line-mentioning', 'background-ftue-tooltip', 'background-snackbar-info']],
      [p.inset, ['background-chat', 'background-chat-header']],
      [alpha(p.text, p.mode === 'dark' ? 13 : 6), ['background-hover', 'background-interactable-alpha-hover', 'background-interactable-alpha-selected']],
      [alpha(p.line, 30), ['background-button-secondary-default', 'background-placeholder', 'background-selectable', 'background-tag-default', 'background-input-disabled', 'background-segmented-button']],
      [alpha(p.line, 40), ['background-interactable-hover', 'background-button-secondary-hover', 'background-button-text-hover', 'background-selectable-hover', 'background-tag-hover', 'background-button-icon-primary-hover', 'border-base', 'border-tab', 'border-tag', 'border-selectable', 'border-selectable-hover', 'border-spinner', 'border-bottom-sheet-item']],
      [alpha(p.line, 50), ['background-interactable-active', 'background-button-secondary-active', 'background-button-text-active', 'background-tag-active', 'background-segmented-bar', 'background-button-icon-primary-active']],
      [alpha(p.text, 40), ['background-scrollbar']],
      [solid(p.line, 35), ['border-region']],
      [p.line, ['border-input-hover', 'border-segmented-button', 'border-selectable-hover-outer']],
      [p.accent, ['border-input-focus', 'border-tab-active', 'text-link', 'text-link-active', 'text-link-visited', 'text-tab-active', 'text-button-text']],
      [`color-mix(in srgb,${p.accent} 75%,${p.text})`, ['text-link-hover', 'text-link-focus', 'border-tab-hover', 'border-tab-focus']],
      [p.text, ['text-base', 'text-alt', 'text-input', 'text-label', 'text-tab', 'text-tag', 'text-button-secondary', 'text-button-text-hover', 'text-button-disabled', 'text-snackbar-info', 'border-spinner-fill']],
      [p.muted, ['text-alt-2', 'text-hint', 'text-label-optional', 'text-keyboard-prompt', 'border-input', 'border-input-checkbox', 'border-toggle', 'border-quote']],
      [alpha(p.text, 70), ['text-input-placeholder']],
    ];
    const vars = groups.flatMap(([value, names]) => names.map(name => `--color-${name}:${value}!important`)).join(';');
    return `${scope}{color-scheme:${p.mode};${vars};background-color:${p.bg}!important}\n${scope} ::selection{background:${alpha(p.accent, 35)};color:${p.text}}`;
  }

// Dropper on several devices, for each account: the order of the games, the ignored ones, first and last priorities, finished
  // claims and, on Twitch, the two lists of channels are the same everywhere. The other settings stay with their device, and so
  // does a claim that is still under way. And one device earns at a time.
  // A page that has not got all records (records.complete) shares none: it would take the others for removed.
  function createSync({ store, records, keep, log, account, waiting, kick = false, paused, playing, pause, resume, visiting, inCharge, changed }) {
    const FINISHED = new Set(['confirmed', 'already-claimed']), blank = value => !value.list.length;
    let wasPaused = false, toldPauseAt = 0;
    function read(user) {
      const lists = kick ? null : store.channels(user), finished = store.claimRecords(user).map(item => item.record).filter(record => record.key && FINISHED.has(record.outcome));
      return {
        ignored: store.kept.get('ignoredGames', null, user) ? store.ignoredGames(user).games : undefined, order: store.kept.get('priorityOrder', null, user) ? { order: { list: store.priorityOrder(user) } } : undefined,
        priority: Object.fromEntries(Object.entries(store.priorities(user)).map(([game, value]) => [game, { value }])),
        claim: Object.fromEntries(finished.map(record => [record.key, record])),
        channels: lists ? { protected: { list: lists.protectedChannels }, excluded: { list: lists.excludedChannels } } : undefined,
      };
    }
    // Only what is not as it was is written, one record at a time where each has a place of its own.
    function write(user, agreed, differs) {
      const had = read(user), each = (kind, put, remove) => [
        ...Object.keys(had[kind]).filter(id => !Object.hasOwn(agreed[kind], id)).map(remove),
        ...Object.entries(agreed[kind]).filter(([id, value]) => JSON.stringify(value) !== JSON.stringify(had[kind][id])).map(([id, value]) => put(id, value)),
      ].every(saved => saved !== false);
      const next = {
        ignored: () => store.kept.set('ignoredGames', { updatedAt: Date.now(), games: agreed.ignored }, user),
        order: () => store.kept.set('priorityOrder', agreed.order.order?.list || [], user),
        priority: () => each('priority', (game, record) => [-1, 1].includes(record?.value) ? store.setPriority(game, record.value, user) : null, game => store.setPriority(game, 0, user)),
        claim() { const saved = each('claim', (id, record) => store.putClaimRecord(id, record, user), id => store.removeClaimRecord(id, user)); store.pruneClaims(user); return saved; },
        channels: () => store.setChannels({ protectedChannels: agreed.channels.protected?.list, excludedChannels: agreed.channels.excluded?.list }, user),
      };
      const saved = differs.map(kind => next[kind]()); changed(true); return saved.every(Boolean);
    }
    const sync = ExpSync.create({
      id: 'dropper', keep, part: kick ? 'kick' : '', route: kick ? '/kick' : '', read, write, leads: inCharge,
      account: () => records.complete ? account() : '', get waiting() { return records.complete ? waiting : records.closed ? 'Site data is blocked on this page.' : 'For now only on twitch.tv itself.'; },
      kinds: { ignored: { time: value => value.ignoredAt }, order: { fixed: ['order'], blank }, priority: {}, claim: { time: value => value.updatedAt }, ...(kick ? {} : { channels: { fixed: ['protected', 'excluded'], blank } }) },
      rows: () => [{ kind: 'line', id: 'sync-earning', label: 'Earning', value: turn.shown() }],
      // A pause is reported at once, though at most once a minute, so that it can be read at the service.
      looked() {
        turn.look(); const now = Boolean(sync.address) && paused();
        if (now && !wasPaused && Date.now() - toldPauseAt > 60 * 1000) { toldPauseAt = Date.now(); sync.report(true); } wasPaused = now;
      },
    });
    const turn = createTurn({ sync, session: store.session, log, account, enabled: () => store.settings().enabled, paused, playing, pause, resume, visiting, changed });
    return Object.freeze({ sync, turn });
  }

  // The turn to earn. The device that has it says so every 30 seconds; when it has been quiet for two minutes the service gives
  // it to the next one that asks. Using a device takes it: a tap, click or key, or opening the site while it is on screen. A
  // device without it pauses the way Pause on the card does. While the service is not reached every device earns on its own.
  // Where Dropper is switched off it takes no part: it asks for nothing and pauses nothing.
  function createTurn({ sync, session, log, account, enabled, paused, playing, pause, resume, visiting, changed }) {
    const ASK_MS = 30 * 1000, CLAIM_MS = 10 * 1000;
    let timer = 0, busy = false, wanted = false, claimedAt = 0, usedAt = 0, stands = false, holder = null, asked = '';
    const who = () => sync.address && enabled() ? account() : '', elsewhere = () => Boolean(holder) && holder.device !== sync.device();
    // Kept for the tab as well, where that is possible: when its page loads again it still knows that this pause is not the
    // viewer's own.
    const standsDown = () => stands || session.get('standsDown', false) === true;
    // Twitch starts its player again by itself, also one that was paused.
    function standDown() {
      const held = paused(); if (held && !playing()) return;
      if (!held) { if (!standsDown()) log('sync', `Paused · earning on ${holder.label || 'another device'}`); stands = true; session.set('standsDown', true); }
      pause();
    }
    function takeBack() {
      if (!standsDown()) return;
      stands = false; session.remove('standsDown'); if (paused()) resume(); if (enabled()) log('sync', 'Earning on this device');
    }
    async function ask(claim = false) {
      clearTimeout(timer); timer = 0; const user = who();
      if (!user) { holder = null; asked = ''; takeBack(); return; }
      if (busy) { wanted ||= claim; return; }
      busy = true; let answer = null, old = false; if (claim) claimedAt = Date.now();
      // An answer to a page that was asleep meanwhile says nothing about now: everything stays as it is, and it asks again.
      try { answer = await sync.post('/earning', { device: sync.device(), label: sync.label(), account: user, claim }); } catch (error) { old = Boolean(error?.asleep); /* else on its own then */ }
      busy = false; const same = user === who(), again = wanted; wanted = false;
      if (same && !old) { asked = user; holder = answer?.holder || null; if (elsewhere()) standDown(); else takeBack(); changed(false); }
      if (again || !same || old) ask(again); else timer = setTimeout(ask, ASK_MS);
    }
    // Every tap would be a request, so the device that has the turn says so again only after a while.
    function claim() {
      if (document.hidden || !who() || !elsewhere() && Date.now() - claimedAt < CLAIM_MS) return;
      ask(true);
    }
    return Object.freeze({
      // Not before it is known whose turn it is does Dropper act for this account.
      known: () => asked === who(),
      shown: () => !holder ? '—' : elsewhere() ? holder.label || 'Another Device' : 'This Device',
      // With the first look after the page has opened, when somebody has signed in and when Dropper was switched on, the turn is asked
      // for, and taken where the device is in use. A page that Dropper loaded itself, such as a visit to the inventory, is no use.
      look() { if (busy) return; if (asked !== who()) ask(!document.hidden && !visiting() && Date.now() - usedAt < CLAIM_MS); else if (elsewhere()) standDown(); },
      start() {
        if (!visiting()) usedAt = Date.now();
        for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, event => { if (event.isTrusted) { usedAt = Date.now(); claim(); } }, { capture: true, passive: true });
        document.addEventListener('visibilitychange', () => { if (!document.hidden) ask(); });
      },
    });
  }

// Wiring and startup: it builds every module from the real storages, the userscript manager's functions and the page, then
  // runs the heartbeat.
  const HEARTBEAT_MS = 5000;
  const ACTIVITY_LOG_LIMIT = 40;
  const SECRET_META = /token|cookie|auth|password|integrity|secret/i;

  // Every storage key reads the account cookie, so the split cookie string is kept until document.cookie changes.
  let cookieRaw = null, cookieMap = new Map();
  function readCookie(name) {
    try {
      const raw = document.cookie;
      if (raw !== cookieRaw) {
        cookieRaw = raw;
        cookieMap = new Map(raw.split(';').map(part => part.trim()).filter(Boolean).map(part => { const at = part.indexOf('='); return at < 0 ? [part, ''] : [part.slice(0, at), part.slice(at + 1)]; }).reverse());
      }
      const value = cookieMap.get(name);
      return value == null ? '' : decodeURIComponent(value);
    } catch (_) { return ''; }
  }

  // Activity details are kept small and never hold credentials.
  function sanitizeMeta(meta, depth = 0) {
    if (meta == null || typeof meta !== 'object') return typeof meta === 'string' ? cleanText(meta).slice(0, 240) : meta;
    if (depth > 2) return '[…]';
    if (Array.isArray(meta)) return meta.slice(0, 10).map(item => sanitizeMeta(item, depth + 1));
    return Object.fromEntries(Object.entries(meta).slice(0, 20).filter(([key]) => !SECRET_META.test(key)).map(([key, value]) => [key, sanitizeMeta(value, depth + 1)]));
  }

  // What both sites build on: the storages, the store and the activity log.
  function openStore() {
    const keep = ExpKeep.open('dropper'), gm = { get: keep.read, set: keep.set };
    // Page storage can be denied (browser privacy settings); every read then falls back and writes are skipped.
    const pageStorage = read => { try { return read() || null; } catch (_) { return null; } };
    const local = pageStorage(() => localStorage), session = pageStorage(() => sessionStorage), records = createRecords(keep, local, { site: location.hostname, lost: () => ExpSync.forget(keep, 'dropper', isKickHost() ? 'kick' : ''),
      alone(run) {
        // Not when it fell asleep in this second: then it has not heard of anything yet.
        const soon = () => new Promise(done => { const since = Date.now(); setTimeout(() => { try { if (Date.now() - since < 5000) run(); } finally { done(); } }, 1000); });
        if (navigator.locks) navigator.locks.request('dropper-records', { ifAvailable: true }, lock => lock && soon()).catch(() => {}); else void soon();
      } });
    records.move(); clearAfterReset(session, keep);
    const store = createStore({ keep, records, session, cookie: readCookie });
    // The last 40 entries of this tab, shown under System → Activity.
    function log(type, message, meta = null) {
      const entry = { at: Date.now(), type: cleanText(type || 'info').slice(0, 32), message: cleanText(message || '').slice(0, 240), meta: meta ? sanitizeMeta(meta) : null };
      const list = store.session.get('activityLog', []);
      store.session.set('activityLog', [...(Array.isArray(list) ? list : []), entry].slice(-ACTIVITY_LOG_LIMIT));
      return entry;
    }
    return { keep, gm, local, session, records, store, log };
  }

  function createDropper({ pageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window } = {}) {
    const { keep, gm, local, session, records, store, log } = openStore();
    const clock = createClockWatch({ store, log });
    const statusOwner = createStatusOwner();
    let ui = null;
    // Module notices: status text goes to the status owner, a toast to the menu, anything else repaints.
    const changed = source => (kind, text) => {
      if (kind === 'status') statusOwner.set(source, text);
      if (kind === 'data' && source === 'drops') statusOwner.clear('drops');
      if (kind === 'toast') ui?.say(text); else ui?.render();
    };
    const twitch = createTwitch({
      store, cookie: readCookie, log,
      gmRequest: typeof GM_xmlhttpRequest === 'function' ? GM_xmlhttpRequest : null,
      pageFetch: typeof pageWindow.fetch === 'function' ? pageWindow.fetch.bind(pageWindow) : null,
    });
    const campaigns = createCampaigns({ store, log });
    // Another version ran in this tab before: its integrity token, its pause of the requests, its visit to the inventory, its
    // navigation guard and its move in flight do not carry over.
    if (store.session.get('ranVersion', '') !== APP_VERSION) {
      store.session.set('ranVersion', APP_VERSION);
      store.session.remove('clientIntegrity');
      store.session.remove('claimDetour');
      const routing = store.session.get('controller', null);
      if (routing && typeof routing === 'object') store.session.set('controller', { ...routing, flight: null, guard: { events: [], blockedUntil: 0 } });
      const network = store.session.get('networkState', null);
      if (/gql|integrity/i.test(network?.reason || '')) store.session.set('networkState', { requestTimes: [], consecutiveFailures: 0, openUntil: 0, reason: '', lastOpenedAt: 0, softBudgetWarnedAt: 0 });
    }
    // 4.1.10 saved a rejected play() as an unknown viewer pause and removed the routing channel.
    const savedViewing = store.session.get('viewingIntent', null);
    const savedRoute = store.session.get('controller', null);
    if (savedViewing?.paused && savedViewing.pauseReason === 'unknown' && savedViewing.manualStream === false &&
      savedViewing.arrivalSource === 'dropper-navigation' && location.pathname.toLowerCase().replace(/\/$/, '') === '/' + savedViewing.channel &&
      savedRoute?.waitReason === 'viewer-paused' && savedRoute.target && savedRoute.updatedAt > Date.now() - CONTROLLER_TIMING.staleSession) {
      const lastPlayback = store.session.get('activityLog', []).filter(entry => entry.type === 'playback').at(-1);
      if (lastPlayback?.message === 'Playback resume was blocked' && lastPlayback.at >= savedViewing.lastRecoveryAt) {
        store.session.set('viewingIntent', { ...savedViewing, paused: false, pauseReason: '' });
        store.session.set('controller', { ...savedRoute, state: CONTROLLER_STATES.OPEN, stream: savedViewing.channel,
          waitReason: '', verification: null, evidence: null, deadlineAt: Date.now() + CONTROLLER_TIMING.navigation });
        log('playback', 'Cleared the hold left by an earlier rejected playback request');
      }
    }
    const intent = DropperActiveViewing.createIntent({
      load: account => store.session.get('viewingIntent', null, account),
      save: state => store.session.set('viewingIntent', state, state.account),
    });
    let controller = null;
    const sitePaused = () => store.settings().enabled === false;
    const startedAt = Date.now();
    const tabs = createTabs({ store, local, startedAt, describe: () => {
      const route = controller?.snapshot();
      return { version: APP_VERSION, routingState: route?.state || 'idle', waitReason: route?.waitReason || '', pauseReason: intent.snapshot().pauseReason || '' };
    } });
    const page = createPage({
      store, session, gm, pageWindow, intent, log, startedAt, settings: () => store.settings(), onChange: changed('page'),
      wantedGame: () => controller?.snapshot().target?.game || '',
      isAutomationTab: tabs.isSwitchingTab, sitePaused,
    });
    // The viewer's "Stay on This Stream" lock holds only on the stream it was set on.
    function manualLock() {
      const lock = store.session.get('manualStreamLock', null), channel = page.login();
      if (!lock?.login) return null;
      if (channel && lock.login.toLowerCase() === channel) return { ...lock, login: channel };
      if (channel) store.session.remove('manualStreamLock');
      return null;
    }
    // Twitch's inventory page, opened by the viewer in the earning tab: Dropper leaves it alone for a minute after it
    // opens or after the viewer's last click, scroll or key there, then earns again by itself.
    const INVENTORY_HOLD_MS = 60 * 1000;
    let inventorySince = 0, lastInputAt = 0;
    const onInventory = () => location.pathname.replace(/\/$/, '') === '/drops/inventory';
    for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll']) window.addEventListener(type, event => { if (event.isTrusted && onInventory()) lastInputAt = Date.now(); }, { capture: true, passive: true });
    function inventoryHold() {
      if (!onInventory()) { inventorySince = 0; return ''; }
      const now = Date.now();
      if (!inventorySince) inventorySince = now;
      return now - Math.max(inventorySince, lastInputAt) < INVENTORY_HOLD_MS ? 'inventory-page' : '';
    }
    let drops = null;
    const claims = createClaimsRunner({
      store, local, session, twitch, page, intent, tabs, log, settings: () => store.settings(), onChange: changed('claims'),
      // The selected reward with this poll's progress, so a reward that just finished is claimed on the same heartbeat.
      target: () => { const selected = controller?.snapshot().target; return selected ? (findReward(drops?.campaigns() || [], selected) || selected) : null; },
      inventory: () => drops?.rawInventory() || [],
      onConfirmed: attempt => drops?.markClaimed(attempt), requestPoll: (reason, urgent) => drops?.request(reason, urgent),
      sitePaused,
    });
    const campaignsPage = createCampaignsPage({ log });
    drops = createDrops({ store, twitch, campaigns, claims, campaignsPage, page, cookie: readCookie, log, controller: () => controller, onChange: changed('drops') });
    controller = createController({
      store, campaigns, page, intent, log,
      data: { campaigns: () => drops.campaigns(), session: () => drops.session(), progressReadAt: reward => drops.progressReadAt(reward), minutesReadAt: reward => drops.minutesReadAt(reward), detailsMissed: key => drops.detailsMissed(key), channelDiscovery: key => drops.channelDiscovery(key), forgetChannel: () => drops.forgetChannel() },
      requestPoll: (reason, urgent) => drops.request(reason, urgent),
      navigate: (url, reason, load) => { page.noteNavigation(url, reason); page.open(url, undefined, load); },
      slugFor: target => page.slugFor(target),
      inCharge: () => tabs.inCharge(), switchingTab: tabs.isSwitchingTab, manualLock, held: () => claims.detourHolding(), pageHold: inventoryHold,
      sitePaused,
    });
    // Every settings change goes through here, so the modules that cache settings see it at once.
    function saveSettings(patch, account) {
      const before = store.settings();
      const after = store.saveSettings(patch, account);
      page.refreshSettings();
      claims.refreshSettings();
      if (before.hideTwitchSubscriptionPromos !== after.hideTwitchSubscriptionPromos) (after.hideTwitchSubscriptionPromos ? page.promos.suppress : page.promos.restore)();
      if (before.enabled !== after.enabled) followPause();
      ui?.render();
      return after;
    }
    // What the menu and card show now.
    // When the shown reward last gained credited minutes: the controller's record for its target, else seen here.
    let lastCredit = { id: '', minutes: null, at: 0 };
    function creditFor(reward, at) {
      const id = cleanText(reward?.id), minutes = reward?.currentMinutes == null ? null : Number(reward.currentMinutes);
      if (id !== lastCredit.id) lastCredit = { id, minutes, at: 0 };
      else if (minutes != null && lastCredit.minutes != null && minutes > lastCredit.minutes) lastCredit = { id, minutes, at };
      else if (minutes != null && (lastCredit.minutes == null || minutes > lastCredit.minutes)) lastCredit.minutes = minutes;
      const recorded = id && controller.snapshot().target?.id === id ? Number(store.session.get('creditedProgressAt', 0)) || 0 : 0;
      return Math.max(recorded, lastCredit.at);
    }
    function view() {
      const at = Date.now(), snapshot = controller.snapshot(), settings = store.settings(), pool = drops.campaigns();
      // The selected reward; with none selected (switching off), the one Twitch credits on this channel, as in 3.x.
      // A stream the viewer holds shows what Twitch credits there, as with switching off.
      const held = snapshot.state === 'paused' && ['manual-stream', 'stream-locked', 'protected-channel'].includes(snapshot.waitReason);
      const session = !snapshot.target || held ? drops.sessionDrop() : null;
      const found = session ? findReward(pool, session) : snapshot.target ? findReward(pool, snapshot.target) : null;
      const sessionMinutes = session && session.currentMinutes != null ? session.currentMinutes : null;
      // Credited minutes for the selected reward never step back on the card either (the controller keeps the high mark).
      const kept = !session && found && snapshot.target?.id === found.id && Number(snapshot.target.currentMinutes) > Number(found.currentMinutes) ? Number(snapshot.target.currentMinutes) : null;
      const shownMinutes = session && found && sessionMinutes != null ? sessionMinutes : kept;
      const reward = found && shownMinutes != null
        ? { ...found, currentMinutes: shownMinutes, percent: progressPercent(shownMinutes, found.requiredMinutes), remainingMinutes: Math.max(0, found.requiredMinutes - shownMinutes) }
        : found || session || snapshot.target || null;
      const creditedAt = creditFor(reward, at);
      const channel = page.login(), streamGame = page.stream?.()?.game || '';
      const games = campaigns.openGames(pool, at);
      campaigns.extendIgnoredGames(games, at);
      const order = campaigns.reconcileOrder(games);
      const rank = items => rankRewards(items, { strategy: settings.campaignStrategy, priorityOf: campaigns.priorityScorer(), now: at, activeGame: reward?.game || '' });
      const queue = campaignQueue(pool, { state: (campaign, item, when) => campaigns.state(campaign, item, when), now: at, rank });
      const pickOrder = [...new Set(queue.filter(item => !store.isIgnored(item.game, undefined, at)).map(item => normalizeGameName(item.game)))];
      const eligibility = found?.campaignObject && found.drop ? DropperActiveViewing.eligibility(found.campaignObject, found.drop, { now: at }) : null;
      return buildView({
        now: at, loggedIn: Boolean(readCookie('auth-token')), settings, controller: snapshot, reward, intent: intent.snapshot(),
        channel, game: streamGame, lastPollAt: drops.snapshot().lastPollAt, status: statusOwner.current(snapshot.status).text,
        switchingTab: tabs.isSwitchingTab(), locked: Boolean(manualLock()), background: document.hidden,
        campaigns: campaignRows({ games, order, strategy: settings.campaignStrategy, pickOrder, nextGame: controller.nextGame(), watching: channel ? streamGame : '', queue, pool, now: at, failed: Boolean(drops.snapshot().lastError) && !pool.length }),
        deadline: eligibility?.deadline || null, eligibility, peers: tabs.peers().length, inCharge: tabs.inCharge(), unclaimed: unclaimedRewards(claims.overlayClaimed(mergeCampaigns(pool, drops.rawInventory())), at),
        creditedAt, playing: page.videoPlaying(),
      });
    }
    const bridge = createBridge({ store, twitch, drops, page, pageWindow, log });
    let timer = 0;
    // Page work and the controller run every heartbeat; a poll still in flight is skipped by drops itself.
    // Claims, site colors, promos and the page follow a pause or resume at once, also when another tab changed
    // Enable Dropper (the heartbeat notices the stored setting changed).
    let lastPaused = null;
    function followPause() {
      lastPaused = sitePaused();
      claims.refreshSettings();
      if (sitePaused()) page.promos.restore(); else { page.promos.suppress(); heartbeat(); }
      ui?.paint(); ui?.render();
    }
    async function heartbeat() {
      if (clock.setBack(sitePaused())) return;
      records.move();
      if (lastPaused !== null && lastPaused !== sitePaused()) followPause();
      page.heartbeat();
      await drops.heartbeat();
      await claims.heartbeat();
      controller.tick('heartbeat');
      // Twitch's own Claim button for rewards its claim request does not hand over: the controller leaves for the
      // inventory page under its usual holds, and rechecks the stream once the tab is back on it.
      const { state, stream } = controller.snapshot();
      const detour = claims.inventoryDetour({ state, stream });
      if (detour.action === 'go' && controller.visit(detour.url, 'claim-detour')) claims.detourBegin(detour.channel);
      else if (detour.action === 'return' && !controller.returnFromVisit(detour.url)) claims.detourCancel('return-held');
      else if (detour.action === 'arrived') controller.afterVisit();
      ui?.heartbeat();
      ui?.render();
    }
    // What the same person's other devices share, and which of them earns. Page loads that are Dropper's own are not the viewer
    // opening Twitch: a visit to the inventory for its Claim button, or the start over after the clock was set back.
    // Twitch's player page has no channel in its path, so the viewing intent knows of no pause there.
    let stopped = false;
    const { sync, turn } = createSync({
      store, records, keep, log, account: store.login, waiting: 'Log in to Twitch.', paused: () => stopped || Boolean(intent.snapshot().paused), inCharge: tabs.inCharge, visiting: () => claims.detourVisiting() || clock.restarted(),
      playing() { const video = document.querySelector('video'); return Boolean(video && !video.paused); },
      pause() {
        page.sync(); intent.pause(true); const video = document.querySelector('video');
        if (video && !video.paused) { try { video.pause(); } catch (_) { /* the player refused */ } stopped = !intent.snapshot().paused; }
        ui?.render();
      },
      resume() {
        if (!page.resume(true)) intent.resume({ explicit: true });
        // Switched off, Dropper starts no player, except the one it has stopped for the other device.
        if (stopped || sitePaused()) { const video = document.querySelector('video'); if (video?.paused) video.play().catch(() => {}); }
        stopped = false; ui?.render();
      },
      changed(records) { ui?.render(); if (records) controller.tick('sync'); },
    });
    function boot() {
      ui = createUi({
        store, keep, sync, session, local, controller, drops, claims, page, tabs, intent, campaigns, view, saveSettings, log, manualLock,
        notify: text => statusOwner.set('ui', text), poll: (reason, urgent) => drops.request(reason, urgent),
      });
      ui.mount();
      turn.start();
      log('lifecycle', `Dropper ${APP_VERSION} started`);
      page.boot();
      lastPaused = sitePaused();
      claims.syncWatchers();
      tabs.start();
      for (const type of ['focus', 'pageshow']) window.addEventListener(type, heartbeat, { passive: true });
      document.addEventListener('visibilitychange', () => { if (!document.hidden) heartbeat(); });
      heartbeat();
      timer = setInterval(heartbeat, HEARTBEAT_MS);
    }
    // Listeners at document start; the rest once the document has loaded (3.x's order).
    function start() {
      if (timer) return;
      // Before the viewing intent is first saved, as in 3.x: a fresh single tab can be chosen for switching.
      const settings = store.settings(), state = controller.snapshot().state;
      // Twitch's page traffic is hooked at document start, before Twitch's own requests (3.x's order).
      bridge.install();
      tabs.adoptAfterUpdate({ routingUnderWay: !['idle', 'paused'].includes(state), findNextStream: settings.findNextStream, resumeSessionOnRestart: settings.resumeSessionOnRestart, channel: page.login() });
      page.install();
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
      else boot();
    }
    function stop() { clearInterval(timer); timer = 0; tabs.stop(); }
    return Object.freeze({ start, stop, heartbeat, view, saveSettings, log, bridge, get ui() { return ui; }, campaignsPage, store, twitch, campaigns, controller, intent, page, tabs, drops, claims, version: APP_VERSION });
  }

// Kick (kick.com). Dropper's card and menu on Kick: the reward Kick is counting, whether the open stream counts
  // toward it, eligible-stream discovery and inventory-confirmed claims.
  //
  // Only this file talks to Kick: web.kick.com and kick.com/api with the signed-in session (the session_token
  // cookie as a Bearer token, which is what Kick's own pages send). Game choices and claim history use
  // the signed-in viewer's numeric Kick ID; a watched channel is never the viewer identity.
  const KICK_API = 'https://web.kick.com/api/v1';
  const KICK_PROGRESS_MS = 60 * 1000;
  const KICK_CAMPAIGNS_MS = 10 * 60 * 1000;
  const KICK_ELIGIBILITY_MS = 5 * 60 * 1000;
  // A stream ends, restarts or changes category under an open page, so the channel is looked up again this often.
  const KICK_CHANNEL_MS = 60 * 1000;
  // Kick adds credited minutes in steps; new minutes within this window read as earning.
  const KICK_CREDIT_FRESH_MS = 6 * 60 * 1000;
  const KICK_CHANNEL_SEARCH_BATCH = 2;
  const KICK_CLAIM_URL = 'https://kick.com/drops/inventory';
  const KICK_IMAGE_BASE = 'https://ext.cdn.kick.com/';
  // A Kick request that stalls must not freeze the card.
  const KICK_REQUEST_MS = 15 * 1000;
  // First path segments that are Kick's own pages, not channels.
  const KICK_RESERVED = new Set(['', 'drops', 'browse', 'following', 'categories', 'category', 'search', 'events', 'settings', 'dashboard', 'subscriptions', 'video', 'videos', 'clips', 'clip', 'login', 'signup', 'kicks', 'messages', 'notifications', 'support', 'about', 'creator', 'terms-of-service', 'privacy-policy', 'community-guidelines', 'dmca-policy', 'api', 'collectibles']);
  // The title row of Kick's chat: a row in a card of its own since December 2026, the first bar of the chat before.
  const KICK_CHAT_HEADER = '#channel-chatroom :is([data-island="true"]>[data-header="true"],#channel-chatroom>.contents>div:first-child)';
  const KICK_CHAT_HIDE = `${KICK_CHAT_HEADER}>div:first-child>button`;
  const KICK_TOP_BAR = 'header:has(nav[data-header-scroll-nav]),nav:has(input[data-testid="search"])';
  const KICK_SITE = Object.freeze({
    id: 'kick', name: 'Kick', loginUrl: 'https://kick.com/login',
    // Kick slides its chat in and out of the window.
    slidesChat: true,
    chatShow: '#chat-expand-button', chatHide: KICK_CHAT_HIDE,
    // Kick's page, its Chat button included, scrolls away under the top bar.
    topBar: KICK_TOP_BAR,
    keepClear: `${KICK_CHAT_HIDE},#injected-channel-player [data-controls-bar],${KICK_TOP_BAR}`, stage: 'main',
    menuLayer: '[data-radix-popper-content-wrapper]', menus: '[data-radix-popper-content-wrapper]>:is([role="dialog"],[role="menu"],[role="listbox"])',
    chatColumn: '#channel-chatroom', chatContent: '#channel-chatroom', chatTitle: KICK_CHAT_HEADER,
  });

  const isKickHost = (hostname = location.hostname) => /(^|\.)kick\.com$/i.test(String(hostname || ''));
  const kickNumber = value => (Number.isFinite(Number(value)) ? Number(value) : null);
  const kickList = value => (Array.isArray(value) ? value : []);
  // The stream-page eligibility answer was empty in the capture, so its campaign ID is read from any of the likely fields.
  const kickCampaignId = item => cleanText(item?.id || item?.campaign_id || item?.campaign?.id);

  // The channel a Kick address shows, or '' on Kick's own pages.
  function kickChannelSlug(pathname = location.pathname) {
    const first = String(pathname || '').split('/').filter(Boolean)[0] || '';
    const slug = first.toLowerCase();
    return KICK_RESERVED.has(slug) || !/^[a-z0-9_-]{2,40}$/.test(slug) ? '' : slug;
  }

  function kickImage(path) {
    const text = cleanText(path);
    if (!text) return '';
    return /^https:\/\//i.test(text) ? text : KICK_IMAGE_BASE + text.replace(/^\/+/, '');
  }

  // One Kick campaign from the progress list as the reward the card shows: the first reward still short of its
  // minutes, else the first earned one not yet claimed, else the last one. Kick counts minutes per campaign.
  function kickReward(campaign, now = Date.now()) {
    if (!campaign || typeof campaign !== 'object') return null;
    const rewards = kickList(campaign.rewards);
    if (!rewards.length) return null;
    const minutes = Math.max(0, kickNumber(campaign.progress_units) ?? 0);
    const required = reward => Math.max(0, kickNumber(reward?.required_units) ?? 0);
    const pick = rewards.find(reward => !reward?.claimed && required(reward) > minutes)
      || rewards.find(reward => !reward?.claimed)
      || rewards[rewards.length - 1];
    const requiredMinutes = required(pick);
    const currentMinutes = requiredMinutes ? Math.min(minutes, requiredMinutes) : minutes;
    const endMs = Date.parse(campaign.ends_at || '') || 0;
    return {
      id: cleanText(pick.id), name: cleanText(pick.name) || 'Kick Drop', game: cleanText(campaign.category?.name),
      categoryId: kickNumber(campaign.category?.id), campaignId: cleanText(campaign.id), campaignName: cleanText(campaign.name),
      currentMinutes, requiredMinutes, percent: requiredMinutes ? progressPercent(currentMinutes, requiredMinutes) : null,
      remainingMinutes: Math.max(0, requiredMinutes - currentMinutes), rewardImage: kickImage(pick.image_url),
      isClaimed: Boolean(pick.claimed), endAt: cleanText(campaign.ends_at), ended: Boolean(endMs && endMs <= now),
      connectUrl: cleanText(campaign.connect_url), connected: campaign.user_app_connected !== false || !cleanText(campaign.connect_url),
    };
  }

  // Earned rewards Kick has not marked claimed, across every campaign in the progress list.
  function kickUnclaimed(progress) {
    const out = [];
    for (const campaign of kickList(progress)) {
      const minutes = kickNumber(campaign?.progress_units) ?? 0;
      for (const reward of kickList(campaign?.rewards)) {
        const required = kickNumber(reward?.required_units) ?? 0;
        if (!reward?.claimed && required > 0 && minutes >= required) out.push({ name: cleanText(reward.name) || 'Kick Drop', game: cleanText(campaign.category?.name), campaign: cleanText(campaign.name) });
      }
    }
    return out;
  }

  function kickCampaignPool(catalog, progress, now) {
    const rows = new Map();
    for (const campaign of kickList(catalog)) {
      const start = Date.parse(campaign?.starts_at), end = Date.parse(campaign?.ends_at);
      if (campaign?.id && start <= now && end > now && !/expired|cancel|closed/i.test(campaign.status || '') &&
          campaign.rewards?.some(reward => reward.required_units > 0) && campaign.rule?.name === 'Watch to redeem') rows.set(campaign.id, campaign);
    }
    for (const campaign of kickList(progress)) {
      if (campaign?.id) rows.set(campaign.id, { ...rows.get(campaign.id), ...campaign });
    }
    return [...rows.values()];
  }

  // Which reward the card follows: one the open stream counts toward first, then the one closest to done.
  function kickPickCampaign(progress, eligibleIds = null, now = Date.now(), order = []) {
    const open = kickList(progress).filter(campaign => {
      const reward = kickReward(campaign, now);
      return reward && !reward.ended && !(reward.isClaimed && reward.currentMinutes >= reward.requiredMinutes);
    });
    const position = campaign => {
      const index = order.indexOf(normalizeGameName(campaign.category?.name));
      return index < 0 ? Infinity : index;
    };
    const rank = list => [...list].sort((a, b) => position(a) - position(b) || (kickReward(b, now).percent ?? 0) - (kickReward(a, now).percent ?? 0));
    if (eligibleIds?.size) { const counting = rank(open.filter(campaign => eligibleIds.has(cleanText(campaign.id)))); if (counting.length) return counting[0]; }
    return rank(open)[0] || null;
  }

  // Kick's daily watch rewards (the Daily Reward chest, the Sunset Reward Case with GTA VI copies): minutes watched on
  // any stream today toward a case the viewer opens on Kick. Same shape as a Drops reward, marked as a challenge.
  function kickChallengeReward(challenge, now = Date.now()) {
    const condition = challenge?.condition;
    if (!challenge || condition?.type !== 'watch_time_minutes') return null;
    const required = Math.max(0, kickNumber(condition.threshold) ?? 0), minutes = Math.max(0, kickNumber(condition.progress) ?? 0);
    const endMs = Date.parse(challenge.active_period?.ends_at || '') || 0;
    const windowEnd = Date.parse(challenge.window?.ends_at || '');
    if (!required || (endMs && endMs <= now) || windowEnd <= now) return null;
    const id = `challenge:${cleanText(challenge.id)}`, name = cleanText(challenge.name) || 'Daily Reward', currentMinutes = Math.min(minutes, required);
    return {
      id, name, game: 'Any Stream', campaignId: id, campaignName: name, currentMinutes, requiredMinutes: required,
      percent: progressPercent(currentMinutes, required), remainingMinutes: required - currentMinutes, rewardImage: '',
      isClaimed: Boolean(challenge.claimed_at) || /^(claimed|opened|redeemed)$/i.test(cleanText(challenge.status)), endAt: cleanText(challenge.window?.ends_at), ended: false,
      featured: Boolean(challenge.featured), challenge: true, connected: true,
    };
  }
  const kickDone = reward => Boolean(reward && reward.requiredMinutes > 0 && reward.currentMinutes >= reward.requiredMinutes);

  // What the card follows: a Drops campaign this stream counts toward, else a daily case still to earn (any stream
  // counts, the featured one first), else the Drops campaign closest to done, else a case earned but not opened.
  function kickPickTarget(progress, challenges, eligibleIds = null, now = Date.now(), order = []) {
    const campaign = kickPickCampaign(progress, eligibleIds, now, order), drop = kickReward(campaign, now);
    const cases = kickList(challenges).map(item => kickChallengeReward(item, now)).filter(Boolean).sort((a, b) => Number(b.featured) - Number(a.featured));
    if (drop && eligibleIds?.has(drop.campaignId)) return { reward: drop, campaign };
    const toEarn = cases.find(item => !kickDone(item));
    if (toEarn) return { reward: toEarn, campaign: null };
    if (drop) return { reward: drop, campaign };
    const toOpen = cases.find(item => !item.isClaimed);
    return toOpen ? { reward: toOpen, campaign: null } : { reward: null, campaign: null };
  }

  // The card's label for Kick, in the same words Twitch uses where they mean the same thing.
  function kickCardState({ loggedIn, reward, onChannel, live, eligibility, stalled = false, creditedAt = 0, now = Date.now() }) {
    if (!loggedIn) return ['Login Required', 'warn'];
    if (reward && reward.requiredMinutes > 0 && reward.currentMinutes >= reward.requiredMinutes) return [reward.isClaimed ? 'Claimed' : 'Earned', 'good'];
    if (!reward) return ['Idle', ''];
    if (!onChannel) return ['Waiting', ''];
    if (live === false) return ['Waiting', 'warn'];
    if (eligibility === 'no') return ['Not Counting', 'warn'];
    if (stalled) return ['Stalled', 'warn'];
    if (eligibility === 'yes') return creditedAt && now - creditedAt < KICK_CREDIT_FRESH_MS ? ['Earning', 'good'] : ['Syncing', 'warn'];
    return ['Syncing', 'warn'];
  }

  function kickStatusText({ loggedIn, reward, onChannel, live, eligibility, unclaimed }) {
    if (!loggedIn) return 'Sign in to Kick to see your Drops progress.';
    if (unclaimed) return `${unclaimed} earned reward${unclaimed === 1 ? '' : 's'} to claim or open on Kick's Drops page.`;
    if (!reward) return 'No Kick Drops campaign in progress.';
    if (!onChannel) return reward.challenge ? `Watch any live stream for ${reward.campaignName}.` : `Open a stream that counts toward ${reward.campaignName || 'this campaign'}.`;
    if (live === false) return 'This channel is offline.';
    if (eligibility === 'no') return `This stream does not count toward ${reward.campaignName || 'this campaign'}.`;
    if (eligibility === 'yes') return reward.challenge ? `Any live stream counts toward ${reward.campaignName}. Kick decides credit.` : `This stream counts toward ${reward.campaignName || 'this campaign'}. Kick decides credit.`;
    return 'Checking whether this stream counts.';
  }

  // Kick's API through the page's own fetch, as Kick's pages call it.
  function createKickClient({ pageFetch, cookie, log = () => {} }) {
    const token = () => cleanText(cookie('session_token'));
    async function json(url, { auth = true, method = 'GET', body, credentials = 'omit' } = {}) {
      if (typeof pageFetch !== 'function') throw new Error('No fetch on this page');
      const headers = { Accept: 'application/json' };
      if (auth) { const value = token(); if (!value) throw Object.assign(new Error('Not signed in to Kick'), { code: 'login' }); headers.Authorization = `Bearer ${value}`; }
      if (body) headers['Content-Type'] = 'application/json';
      const response = await pageFetch(url, { method, headers, credentials, body: body && JSON.stringify(body), signal: typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(KICK_REQUEST_MS) : undefined });
      if (response.status === 401 || response.status === 403) throw Object.assign(new Error(`Kick refused (${response.status})`), { code: 'login', status: response.status });
      if (!response.ok) throw new Error(`Kick answered ${response.status}`);
      return response.status === 204 ? null : response.json();
    }
    const data = body => {
      if (!Array.isArray(body?.data)) throw new Error('Kick returned an unreadable rewards list');
      return body.data;
    };
    return Object.freeze({
      signedIn: () => Boolean(token()),
      viewer: async () => {
        const response = await json('https://kick.com/api/v1/user', { credentials: 'same-origin' });
        const id = response?.user?.id ?? response?.id;
        return /^[1-9]\d{0,18}$/.test(String(id)) ? 'kick:' + id : '';
      },
      claimDrop: (campaignId, rewardId) => json(KICK_API + '/drops/claim', { method: 'POST', body: { campaign_id: campaignId, reward_id: rewardId } }),
      claimChallenge: id => json(KICK_API + '/gamification/challenges/' + encodeURIComponent(id) + '/claim', { method: 'POST' }),
      progress: async () => data(await json(`${KICK_API}/drops/progress`)),
      campaigns: async () => data(await json(`${KICK_API}/drops/campaigns`)),
      challenges: async () => data(await json(`${KICK_API}/gamification/challenges`)),
      // The campaigns this stream counts toward, as Kick's stream page asks.
      counting: async (channelId, categoryId) => data(await json(`${KICK_API}/drops/campaigns/livestream?channel_id=${encodeURIComponent(channelId)}&category_id=${encodeURIComponent(categoryId)}`)),
      channel: async slug => {
        const body = await json(`https://kick.com/api/v2/channels/${encodeURIComponent(slug)}/info`, { auth: false });
        const stream = body?.livestream || null, category = kickList(stream?.categories)[0] || null;
        return { id: kickNumber(body?.id), slug: cleanText(body?.slug) || slug, live: Boolean(stream?.is_live), categoryId: kickNumber(category?.id), category: cleanText(category?.name) };
      },
      liveInCategory: async categoryId => {
        const body = await json(`${KICK_API}/livestreams?limit=24&sort=viewer_count_desc&category_id=${encodeURIComponent(categoryId)}`);
        return kickList(body?.data?.livestreams).map(item => ({ slug: cleanText(item?.channel?.slug || item?.channel?.user?.username), viewers: kickNumber(item?.viewer_count) || 0 })).filter(item => item.slug);
      },
      log,
    });
  }

  function createKickDropper({ pageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window } = {}) {
    const { keep, local, session, records, store, log } = openStore();
    const off = () => store.settings().enabled === false;
    const clock = createClockWatch({ store, log });
    const kick = createKickClient({ pageFetch: typeof pageWindow.fetch === 'function' ? pageWindow.fetch.bind(pageWindow) : null, cookie: readCookie, log });
    const state = {
      progress: [], challenges: [], campaigns: [], progressAt: 0, campaignsAt: 0, error: '', loginNeeded: false,
      slug: '', channel: null, channelAt: 0, channelFailed: '', counting: null, countingAt: 0, countingFor: '', progressAvailable: false,
      credit: { id: '', minutes: null, at: 0 }, searching: false, notice: '',
    };
    let ui = null, timer = 0, busy = false, owed = false;
    const changed = () => ui?.render();
    let sessionCookie = '', viewer = '', viewerCheckedAt = 0, remoteHold = false, pausedVideo = null;
    const account = () => viewer && readCookie('session_token') === sessionCookie ? viewer : '';
    const order = () => account() ? store.priorityOrder(account()) : [];
    const availableCampaigns = at => campaignPool(at).filter(item => !account() || !store.isIgnored(item.category?.name, account(), at));
    const ledger = () => account() ? store.claimStorage(account()).read() || [] : [];
    const player = () => document.querySelector('#injected-channel-player video, main video');
    // While another device earns, this one's player stays paused.
    function pauseRemotePlayer() {
      const video = player();
      if (remoteHold && video && !video.paused) { pausedVideo = video; video.pause(); }
    }
    const { sync, turn } = createSync({
      store, records, keep, log, kick: true, account, waiting: 'Kick account not recognized yet.', paused: () => remoteHold, playing: () => player()?.paused === false, visiting: () => clock.restarted(),
      pause() { remoteHold = true; document.addEventListener('play', pauseRemotePlayer, true); pauseRemotePlayer(); changed(); },
      resume() {
        remoteHold = false; document.removeEventListener('play', pauseRemotePlayer, true);
        if (pausedVideo?.isConnected && pausedVideo.paused) pausedVideo.play().catch(() => {});
        pausedVideo = null; changed();
      },
      changed(records) { if (records) retrySearchAt = 0; changed(); },
    });

    async function refreshViewer() {
      const cookie = readCookie('session_token') || '';
      const different = cookie !== sessionCookie;
      if (different) {
        sessionCookie = cookie; viewer = ''; viewerCheckedAt = 0;
        state.progress = []; state.campaigns = []; state.challenges = []; state.progressAvailable = false;
        state.counting = null; state.countingFor = ''; resetCredit();
      }
      if (cookie && !viewer && Date.now() - viewerCheckedAt >= KICK_PROGRESS_MS) {
        viewerCheckedAt = Date.now();
        try { const identity = await kick.viewer(); if (cookie === readCookie('session_token')) viewer = identity; } catch { /* Retry the account lookup on the next progress interval. */ }
      }
      return different;
    }

    async function reconcileClaims(dropsFresh, challengesFresh) {
      const owner = account();
      if (!owner) return;
      const items = [];
      if (dropsFresh) for (const campaign of state.progress) {
        if (campaign.rule?.name !== 'Watch to redeem') continue;
        for (const reward of kickList(campaign.rewards)) {
          if (!campaign.id || !reward.id || !(reward.required_units > 0) || (reward.claimed !== true && !(campaign.progress_units >= reward.required_units))) continue;
          items.push({ key: 'drop:' + campaign.id + ':' + reward.id, campaignId: campaign.id, rewardId: reward.id,
            rewardName: reward.name, game: campaign.category?.name, claimed: reward.claimed === true,
            eligible: campaign.user_app_connected !== false || !campaign.connect_url, submit: () => kick.claimDrop(campaign.id, reward.id) });
        }
      }
      if (challengesFresh) for (const challenge of state.challenges) {
        const reward = kickChallengeReward(challenge);
        if (!reward || !kickDone(reward) || !challenge.id || !reward.endAt) continue;
        items.push({ key: 'case:' + challenge.id + ':' + reward.endAt, campaignId: reward.campaignId, rewardId: challenge.id,
          rewardName: reward.name, game: 'Any Stream', claimed: reward.isClaimed, eligible: true, submit: () => kick.claimChallenge(challenge.id) });
      }
      const history = DropperActiveViewing.createClaims(store.claimStorage(owner));
      async function process() {
        for (const item of items) {
          if (account() !== owner) return;
          let record = history.snapshot().find(row => row.key === item.key);
          if (item.claimed) {
            record ||= history.begin(item);
            if (record) history.settle(item.key, record.attemptId, 'confirmed', 'inventory');
          } else if (!off() && turn.known() && !remoteHold && !document.hidden && store.settings().claimDrops && item.eligible) {
            // A request that failed is sent again after ten minutes, three times at most; one Kick accepted is not.
            if (record && Math.abs(Date.now() - record.updatedAt) >= 10 * KICK_PROGRESS_MS) history.reopen(item.key);
            record = history.begin(item);
            if (!record) continue;
            try {
              await item.submit();
              history.settle(item.key, record.attemptId, 'unconfirmed', 'request');
            } catch (error) {
              const denied = error?.code === 'login';
              history.settle(item.key, record.attemptId, denied ? 'blocked' : 'unconfirmed', denied ? 'permission' : 'network');
              log('kick-claim', cleanText(error?.message || error));
            }
            log('kick-claim', 'Checking inventory for ' + item.rewardName);
            state.progressAt = 0;
          }
        }
      }
      if (navigator.locks?.request) await navigator.locks.request('dropper-kick-claims:' + owner, { ifAvailable: true }, lock => lock && process());
      else await process();
    }

    async function refreshProgress(force = false) {
      if (!force && (document.hidden || Date.now() - state.progressAt < KICK_PROGRESS_MS)) return;
      state.progressAt = Date.now();
      const visibility = visibilityGeneration, slug = kickChannelSlug(), cookie = sessionCookie;
      const [drops, daily] = await Promise.allSettled([kick.progress(), kick.challenges()]);
      if (cookie !== (readCookie('session_token') || '')) return;
      state.progressAvailable = drops.status === 'fulfilled';
      state.loginNeeded = [drops, daily].every(result => result.status === 'rejected' && result.reason?.code === 'login');
      state.error = '';
      for (const [field, result] of [['progress', drops], ['challenges', daily]]) {
        if (result.status === 'fulfilled') state[field] = result.value;
        else {
          state.error = cleanText(result.reason?.message || result.reason);
          log('kick-' + field, state.error);
        }
      }
      if (visibility !== visibilityGeneration || document.hidden || slug !== kickChannelSlug() || slug !== state.slug) { resetCredit(); return; }
      noteCredit(drops.status === 'fulfilled', daily.status === 'fulfilled');
      await reconcileClaims(drops.status === 'fulfilled', daily.status === 'fulfilled');
    }
    async function refreshCampaigns(force = false) {
      if (!force && Date.now() - state.campaignsAt < KICK_CAMPAIGNS_MS) return;
      state.campaignsAt = Date.now();
      try { state.campaigns = await kick.campaigns(); } catch (error) { log('kick-campaigns', cleanText(error?.message || error)); }
    }
    // The open channel, then which campaigns Kick says it counts toward. Both are looked up again while the page
    // stays open: a stream that ends and comes back, or moves category, gets a fresh answer within a minute.
    async function refreshChannel(force = false) {
      const slug = kickChannelSlug();
      const routed = store.session.get('kickRoutedChannel', '');
      if (routed && routed !== slug) store.session.remove('kickRoutedChannel');
      if (slug !== state.slug) { state.slug = slug; state.channel = null; state.channelAt = 0; state.channelFailed = ''; state.counting = null; state.countingFor = ''; }
      if (!slug || (!force && document.hidden)) return;
      if (force || Date.now() - state.channelAt >= KICK_CHANNEL_MS) {
        state.channelAt = Date.now();
        try { state.channel = await kick.channel(slug); state.channelFailed = ''; } catch (error) {
          // A Kick page that is not a channel fails every minute; the activity log notes it once.
          if (state.channelFailed !== slug) { state.channelFailed = slug; log('kick-channel', cleanText(error?.message || error), { slug }); }
          state.channel = null; state.counting = null; state.countingFor = '';
          return;
        }
      }
      const channel = state.channel;
      // Offline or between categories: no answer is better than the last stream's.
      if (!channel?.id || !channel.live || !channel.categoryId) { state.counting = null; state.countingFor = ''; return; }
      const key = `${channel.id}:${channel.categoryId}`;
      if (!force && state.countingFor === key && Date.now() - state.countingAt < KICK_ELIGIBILITY_MS) return;
      state.countingFor = key; state.countingAt = Date.now();
      try { state.counting = new Set((await kick.counting(channel.id, channel.categoryId)).map(kickCampaignId).filter(Boolean)); }
      catch (error) { state.counting = null; log('kick-counting', cleanText(error?.message || error), { slug }); }
    }
    const campaignPool = (at = Date.now()) => kickCampaignPool(state.campaigns, state.progress, at);
    const creditKey = reward => reward ? JSON.stringify([state.slug, state.channel?.id, reward.campaignId, reward.id, reward.endAt]) : '';
    let visibilityGeneration = 0, previousPlayer = null;
    function resetCredit() {
      state.credit = { id: '', minutes: null, at: 0, checkedAt: 0, observedMs: 0, playback: 'unknown' };
      previousPlayer = null;
    }
    function noteCredit(dropsUpdated, dailyUpdated) {
      const { reward } = kickPickTarget(availableCampaigns(), state.challenges, state.counting, Date.now(), order());
      const eligible = state.channel?.live && (reward?.challenge || state.counting?.has(reward?.campaignId));
      if (!eligible || !(reward?.challenge ? dailyUpdated : dropsUpdated)) { resetCredit(); return; }

      const at = Date.now(), id = creditKey(reward), minutes = reward.currentMinutes;
      const last = state.credit, gap = at - last.checkedAt;
      const continuous = id === last.id && minutes >= last.minutes && gap >= 0 && gap <= 2 * KICK_PROGRESS_MS;
      const video = document.querySelector('#injected-channel-player video');
      const sample = video && { video, src: video.currentSrc, time: video.currentTime, playing: !video.paused && !video.ended && !video.error && video.readyState >= 2 };
      const comparable = continuous && sample?.playing && previousPlayer?.playing &&
        sample.video === previousPlayer.video && sample.src === previousPlayer.src;
      const elapsed = comparable ? (sample.time - previousPlayer.time) * 1000 : 0;
      const advanced = elapsed > 0 && elapsed <= gap * Math.max(1, video.playbackRate) + 2000;
      const playback = advanced ? 'advancing' : !video ? 'missing' : video.error ? 'error' : video.paused ? 'paused' : 'unconfirmed';
      const gained = continuous && minutes > last.minutes;
      state.credit = {
        id, minutes, previousMinutes: continuous ? last.minutes : null, checkedAt: at, playback,
        at: gained ? at : continuous ? last.at : 0,
        observedMs: advanced && !gained ? (last.observedMs || 0) + Math.min(gap, elapsed) : 0,
      };
      previousPlayer = sample;
    }

    let signedIn = false, retrySearchAt = 0;
    const unavailable = new Map();
    async function heartbeat(force = false) {
      if (clock.setBack(off())) return;
      records.move();
      // A check asked for while another is out (coming back to the tab) is made on the next heartbeat.
      if (busy) { owed ||= force; return; }
      busy = true;
      force ||= owed; owed = false;
      try {
        const accountChanged = await refreshViewer();
        const authenticated = kick.signedIn();
        force ||= accountChanged;
        force ||= authenticated !== signedIn;
        signedIn = authenticated;
        await refreshChannel(force);
        await refreshCampaigns(force);
        await refreshProgress(force);
      } finally { busy = false; }
      ui?.heartbeat();
      changed();
      if (Date.now() >= retrySearchAt && canSearchAutomatically(snapshot())) void openNextStream(true);
    }

    // What the card and menu show now.
    function snapshot() {
      const at = Date.now(), loggedIn = kick.signedIn() && !state.loginNeeded;
      const { campaign, reward } = kickPickTarget(availableCampaigns(at), state.challenges, state.counting, at, order());
      const onChannel = Boolean(state.slug), live = state.channel ? state.channel.live : null;
      // A daily case counts on any live stream; a Drops campaign only where Kick says so.
      const eligibility = !reward || !onChannel ? '' : reward.challenge ? (live ? 'yes' : '') : !state.counting ? '' : state.counting.has(reward.campaignId) ? 'yes' : 'no';
      const creditedAt = reward && state.credit.id === creditKey(reward) ? state.credit.at : 0;
      const unclaimed = [...kickUnclaimed(state.progress), ...kickList(state.challenges).map(item => kickChallengeReward(item, at)).filter(item => kickDone(item) && !item.isClaimed).map(item => ({ name: item.name, game: 'Any Stream', campaign: item.name }))];
      const stalled = eligibility === 'yes' && !kickDone(reward) && state.credit.id === creditKey(reward) && state.credit.observedMs >= KICK_CREDIT_FRESH_MS && at - state.credit.checkedAt <= 2 * KICK_PROGRESS_MS;
      return { at, loggedIn, campaign, reward, onChannel, live, eligibility, creditedAt, stalled, unclaimed };
    }
    function view() {
      const now = snapshot(), settings = store.settings();
      const cardOverride = kickCardState({ ...now, now: now.at });
      const status = remoteHold ? 'Another device is earning on Kick.' : state.notice || (now.stalled ? 'Kick has reported no new watch minutes for six minutes.' : '') || kickStatusText({ ...now, unclaimed: now.unclaimed.length });
      return buildView({
        now: now.at, loggedIn: now.loggedIn, settings, controller: { state: cardOverride[0] === 'Earning' ? 'earning' : 'idle' }, reward: now.reward,
        intent: {}, channel: state.channel?.slug || state.slug, game: state.channel?.category || '', lastPollAt: state.progressAt, status,
        background: document.hidden, site: 'Kick', cardOverride, creditedAt: now.creditedAt,
        deadline: now.reward?.endAt ? { minutesUntilDeadline: (Date.parse(now.reward.endAt) - now.at) / 60000, requiredMinutes: now.reward.remainingMinutes } : null,
      });
    }

    // A directly opened channel belongs to the viewer. Only resume routing on a channel this tab opened.
    function canSearchAutomatically(current) {
      if (off() || !account() || !store.known(account()) || !turn.known() || remoteHold || document.hidden || !current.loggedIn || !state.progressAvailable || !store.settings().findNextStream) return false;
      const path = location.pathname.toLowerCase().replace(/\/+$/, '');
      if (!path || /^\/(browse|following|categories|category)(\/|$)/.test(path)) return true;
      if (path === '/drops' || path === '/drops/campaigns') return !current.unclaimed.length && !state.error;
      if (!state.slug || path !== '/' + state.slug || store.session.get('kickRoutedChannel', '') !== state.slug) return false;
      return current.live === false || (current.live === true && state.counting !== null);
    }

    function streamSearchReward(current) {
      if (!current.loggedIn || !current.reward) return null;
      const available = availableCampaigns(current.at).filter(item => {
        const drop = kickReward(item, current.at);
        return drop && !drop.ended && !drop.isClaimed && !kickDone(drop);
      });
      const ranking = order();
      const preferred = preferredGameCandidates(available, ranking, item => item.category?.name);
      const ready = preferred.filter(item => !(unavailable.get(item.id) > current.at));
      const drop = kickReward(kickPickCampaign(ready.length ? ready : preferred, ranking.length ? null : state.counting, current.at, ranking), current.at);
      if (drop && !kickDone(drop) && (!state.counting?.has(drop.campaignId) || current.stalled)) return drop;
      return null;
    }

    async function openNextStream(automatic = false) {
      const reward = streamSearchReward(snapshot());
      if (!reward || state.searching || remoteHold) return;
      const origin = location.pathname, generation = visibilityGeneration;
      function stillWanted() {
        const current = snapshot();
        return !remoteHold && origin === location.pathname && streamSearchReward(current)?.campaignId === reward.campaignId &&
          (!automatic || (generation === visibilityGeneration && canSearchAutomatically(current)));
      }
      retrySearchAt = Date.now() + KICK_ELIGIBILITY_MS;
      state.searching = true; state.notice = `Looking for a stream that counts toward ${reward.campaignName}…`; changed();
      try {
        const listed = kickList(state.campaigns.find(item => cleanText(item?.id) === reward.campaignId)?.channels).map(item => cleanText(item?.slug || item?.user?.username)).filter(Boolean);
        const candidates = listed.length ? listed : reward.categoryId ? (await kick.liveInCategory(reward.categoryId)).map(item => item.slug) : [];
        const slugs = [...new Set(candidates)].filter(slug => slug !== state.slug && /^[a-z0-9_-]{2,40}$/i.test(slug));
        async function eligibleChannel(slug) {
          const channel = await kick.channel(slug);
          if (!channel.live || !channel.id || !channel.categoryId) return null;
          const campaigns = await kick.counting(channel.id, channel.categoryId);
          return campaigns.some(item => kickCampaignId(item) === reward.campaignId) ? slug : null;
        }
        let lastFailure = null, checked = 0;
        for (let start = 0; start < slugs.length; start += KICK_CHANNEL_SEARCH_BATCH) {
          if (!stillWanted()) return;
          const batch = slugs.slice(start, start + KICK_CHANNEL_SEARCH_BATCH);
          const results = await Promise.allSettled(batch.map(eligibleChannel));
          const eligible = results.find(result => result.status === 'fulfilled' && result.value);
          if (eligible) {
            if (!stillWanted()) return;
            store.session.set('kickRoutedChannel', eligible.value);
            log('kick-next-stream', `Opening ${eligible.value}`, { campaign: reward.campaignName, source: automatic ? 'automatic' : 'button' });
            location.assign(`https://kick.com/${eligible.value}`);
            return;
          }
          for (const result of results) {
            if (result.status === 'fulfilled') checked += 1;
            else {
              lastFailure = result.reason;
              if (lastFailure?.code === 'login') throw lastFailure;
            }
          }
        }
        if (lastFailure && !checked) throw lastFailure;
        if (!stillWanted()) return;
        unavailable.set(reward.campaignId, Date.now() + KICK_ELIGIBILITY_MS);
        const alternative = streamSearchReward(snapshot());
        if (alternative && alternative.campaignId !== reward.campaignId && !(unavailable.get(alternative.campaignId) > Date.now())) retrySearchAt = 0;
        state.notice = `No live stream found that counts toward ${reward.campaignName}. Try again later.`;
      } catch (error) {
        state.notice = cleanText(error?.message || error);
      } finally { state.searching = false; changed(); setTimeout(() => { state.notice = ''; changed(); }, 60 * 1000); }
    }

    // The menu on Kick: its own campaigns and settings, the same rows as on Twitch.
    const menuOnKick = () => ({
      look: () => ui.cardRows(),
      drawers: [
        { id: 'campaigns', name: 'Campaigns', icon: 'gift', rows: campaignRowsOnKick },
        { id: 'settings', name: 'Settings', icon: 'sliders', live: off() ? 'Off' : '', rows: () => [ui.toggle('enabled', 'Enable Dropper'), ui.toggle('claimDrops', 'Claim Completed Drops'), ui.toggle('findNextStream', 'Automatic Stream Switching')] },
      ],
    });
    function campaignRowsOnKick() {
      const now = snapshot(), owner = account(), end = at => campaignEndLabel(at, 0, now.at);
      const cases = kickList(state.challenges).map(item => kickChallengeReward(item, now.at)).filter(Boolean).sort((a, b) => Number(b.featured) - Number(a.featured));
      const running = campaignPool(now.at).map(campaign => ({ campaign, reward: kickReward(campaign, now.at) })).filter(item => item.reward && !item.reward.ended);
      const keyOf = item => normalizeGameName(item.reward.game), known = [...new Set(running.map(keyOf).filter(Boolean))], left = game => Boolean(owner) && store.isIgnored(game, owner);
      // The person's own order first, then the rest. Its places count the games that are not ignored.
      const ranking = () => { const games = order(), all = orderWith(games, known.filter(game => !games.includes(game)), game => known.includes(game)); return { all, ranked: all.filter(game => known.includes(game) && !left(game)) }; };
      const { all, ranked } = ranking();
      const place = item => { const at = all.indexOf(keyOf(item)); return at < 0 ? Infinity : at; };
      const changedOrder = () => { unavailable.clear(); retrySearchAt = 0; changed(); };
      // The order as it is saved now: another tab may have changed it since this list was drawn. Nothing moves when the game has been
      // ignored meanwhile, or somebody else is signed in: then the order that is read is not the one of this list.
      function move(game, to) {
        const { all, ranked } = ranking(), others = ranked.filter(name => name !== game); if (account() !== owner || others.length === ranked.length) return changed(); others.splice(to - 1, 0, game);
        let next = 0; store.setPriorityOrder(all.map(name => ranked.includes(name) ? others[next++] : name), owner); changedOrder();
      }
      const first = new Set();
      const row = ({ campaign, reward }) => {
        const game = normalizeGameName(reward.game), leads = Boolean(owner && game) && !first.has(game); first.add(game);
        const minutes = `${reward.currentMinutes} / ${reward.requiredMinutes} min`, until = Math.max(...running.filter(item => keyOf(item) === game).map(item => Date.parse(item.reward.endAt)).filter(Number.isFinite), 0);
        return ui.gameRow({
          id: 'campaign-' + reward.campaignId, label: [reward.campaignName, reward.game].filter(Boolean).join(' · '),
          // Where the place in the order is, the minutes go below the name.
          sub: [leads && minutes, reward.name, end(campaign.ends_at), reward.connected ? '' : 'Link your game account on Kick'].filter(Boolean).join(' · '),
          value: minutes, bar: reward.requiredMinutes ? reward.currentMinutes / reward.requiredMinutes : null,
          ...(leads ? {
            rank: ranked.indexOf(game), count: ranked.length, move: to => move(game, to), ignored: left(game),
            ignore: ignored => { store.setIgnoredGame(reward.game, until || Number.MAX_SAFE_INTEGER, ignored, owner); changedOrder(); },
          } : {}),
        });
      };
      const sorted = running.sort((a, b) => place(a) - place(b)), open = sorted.filter(item => !left(keyOf(item))).map(row), ignored = sorted.filter(item => left(keyOf(item))).map(row);
      const today = cases.map(reward => ui.line(reward.name, {
        id: reward.campaignId, sub: `Any Stream · Resets ${end(reward.endAt).replace(/^Ends /, '')}`,
        value: reward.isClaimed ? 'Opened' : kickDone(reward) ? 'Ready to Open' : `${reward.currentMinutes} / ${reward.requiredMinutes} min`, bar: reward.isClaimed ? null : reward.percent / 100,
      }));
      const records = ledger();
      return [
        ui.search(),
        now.loggedIn && !owner && ui.line('Waiting for Kick to Identify Your Account', { id: 'account' }),
        now.unclaimed.length > 0 && ui.line('Claim on Kick', { id: 'claim', sub: now.unclaimed.map(item => item.name).join(' · '), value: now.unclaimed.length, buttons: [ui.button('Open', () => window.open(KICK_CLAIM_URL, '_blank', 'noopener'), { id: 'claim-on-kick' })] }),
        streamSearchReward(now) && ui.line('Next Stream', { id: 'next', buttons: [ui.button('Open', () => openNextStream(), { id: 'open-next', disabled: state.searching })] }),
        ...(today.length ? [...today, { kind: 'gap' }] : []),
        ...ui.gameList(open, ignored, state.error && !state.progress.length ? 'Campaigns Unavailable' : 'No Campaigns in Progress'),
        { kind: 'gap' },
        ui.more('claims', 'Claim History', () => records.length ? records.map(ui.claimRow) : [ui.line('No Claims Yet')], { value: records.length || '' }),
      ];
    }
    const site = Object.freeze({
      ...KICK_SITE, menu: menuOnKick,
      status() {
        const now = snapshot(), reason = kickStatusText({ ...now, unclaimed: now.unclaimed.length });
        if (!now.loggedIn) return { value: 'Needs Attention', tone: 'bad', reason: 'Sign in to Kick to see Drops progress.' };
        if (now.eligibility === 'yes' && now.creditedAt && now.at - now.creditedAt < KICK_CREDIT_FRESH_MS) return { value: 'Working', tone: 'good', reason: 'Kick has recently credited reward progress.' };
        if (now.stalled) return { value: 'Needs Attention', tone: 'bad', reason: 'Kick has reported no new watch minutes for six minutes.' };
        return { value: 'Waiting', reason };
      },
    });

    // The menu's Twitch modules, as inert stand-ins: their controls are not on Kick's menu.
    const earningConfirmed = () => { const current = snapshot(); return kickCardState({ ...current, now: current.at })[0] === 'Earning'; };
    const controller = { snapshot: () => ({ state: earningConfirmed() ? 'earning' : 'idle' }), earningConfirmed };
    const drops = { snapshot: () => {
      const { reward, eligibility, live, creditedAt, stalled } = snapshot();
      return { previousMinutes: state.credit.previousMinutes ?? null, playback: state.credit.playback || 'unknown', observedMs: state.credit.observedMs || 0, visible: !document.hidden, campaignId: reward?.campaignId || '', lastPollAt: state.progressAt, lastError: state.error, channel: state.slug, live, eligibility, rewardId: reward?.id || '', minutes: reward?.currentMinutes ?? null, checkedAt: state.credit.checkedAt || null, creditedAt, stalled };
    } };
    const claims = { summary: () => ledger().length + ' claim records', ledger };
    const page = { warnings: {}, login: () => state.slug };
    const tabs = { peers: () => [] };
    const intent = { snapshot: () => ({}) };
    function saveSettings(patch) { const after = store.saveSettings(patch); ui?.render(); return after; }

    function boot() {
      ui = createUi({
        store, keep, sync, session, local, controller, drops, claims, page, tabs, intent, view, saveSettings, log, site,
        notify: text => { state.notice = cleanText(text); setTimeout(() => { if (state.notice === cleanText(text)) { state.notice = ''; changed(); } }, 60 * 1000); },
        poll: () => heartbeat(true),
      });
      ui.mount();
      turn.start();
      log('lifecycle', `Dropper ${APP_VERSION} started on Kick`);
      document.addEventListener('visibilitychange', () => {
        visibilityGeneration += 1;
        resetCredit();
        if (!document.hidden) heartbeat(true);
      });
      heartbeat(true);
      timer = setInterval(() => heartbeat(false), HEARTBEAT_MS);
    }
    function start() {
      if (timer) return;
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
    }
    function stop() { clearInterval(timer); timer = 0; }
    return Object.freeze({ site: 'kick', account, start, stop, heartbeat, view, snapshot, saveSettings, log, store, kick, state, openNextStream, get ui() { return ui; }, version: APP_VERSION });
  }

const dropper = isKickHost() ? createKickDropper() : createDropper();
dropper.start();
})();

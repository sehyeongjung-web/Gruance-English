/* 영문법 뼈대 핀볼 — 팀 대항 공통 부분 (2026-12-08)
 * 학생 화면(pinball-long.html)과 교실 모니터(team-board.html)가 함께 씁니다.
 *  ① 점수판 연결: 파이어베이스(실제 수업) · 한 컴퓨터 미리 해 보기(주소 끝에 ?demo=1)
 *  ② 점수 규칙: 별 점수 · 난이도 배수 · 유형 깃발 · 역전 시간 · 티켓 · 효과
 * ⓒ 정세형 · 그루앙스 기초영문법. 무단 복제 및 배포를 금지합니다. */
(function (W) {
  'use strict';

  /* ── 선생님 파이어베이스 설정값 (2026-12-08) — 공개되어도 되는 값. 지키는 일은 점수판 규칙이 한다 */
  const CONFIG = {
    apiKey: "AIzaSyBaZZiuzNn2By_XGVmkoDbE8WeQay9oGwU",
    authDomain: "gruance-pinball.firebaseapp.com",
    databaseURL: "https://gruance-pinball-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "gruance-pinball",
    storageBucket: "gruance-pinball.firebasestorage.app",
    messagingSenderId: "725140049803",
    appId: "1:725140049803:web:9d2d20fd72e52ac989a98e"
  };

  const SDK_VER = '13.4.0';
  const SDK_BASES = ['https://www.gstatic.com/firebasejs/' + SDK_VER + '/', 'https://cdn.jsdelivr.net/npm/firebase@' + SDK_VER + '/'];
  const TS = { '.sv': 'timestamp' };   // 점수판 시계로 찍는 시각

  const clone = v => (v === undefined || v === null) ? null : JSON.parse(JSON.stringify(v));
  const segs = p => String(p).split('/').filter(Boolean);

  /* ── 한 컴퓨터 미리 해 보기: 같은 브라우저의 탭끼리 주고받음 ── */
  function LocalBackend() {
    const KEY = 'gruance-team-demo';
    const ch = ('BroadcastChannel' in W) ? new BroadcastChannel(KEY) : null;
    const subs = [];
    const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
    const getAt = (db, p) => segs(p).reduce((o, k) => (o && typeof o === 'object') ? o[k] : undefined, db);
    function setAt(db, p, v) {
      const ks = segs(p); let o = db;
      for (let i = 0; i < ks.length - 1; i++) { if (!o[ks[i]] || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; }
      if (v === null || v === undefined) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = v;
    }
    const fix = v => (v && typeof v === 'object')
      ? (v['.sv'] === 'timestamp' ? Date.now() : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x)]))) : v;
    function notify() { const db = read(); subs.slice().forEach(s => s.cb(clone(getAt(db, s.path)))); }
    function write(db) { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} notify(); if (ch) ch.postMessage(1); }
    if (ch) ch.onmessage = notify;
    W.addEventListener('storage', e => { if (e.key === KEY) notify(); });
    const api = {
      kind: 'demo',
      ready: Promise.resolve(),
      now: () => Date.now(),
      watch(path, cb) {
        const s = { path, cb }; subs.push(s);
        setTimeout(() => cb(clone(getAt(read(), path))), 0);
        return () => { const i = subs.indexOf(s); if (i >= 0) subs.splice(i, 1); };
      },
      get: path => Promise.resolve(clone(getAt(read(), path))),
      set(path, v) { const db = read(); setAt(db, path, fix(clone(v))); write(db); return Promise.resolve(); },
      update(path, obj) { const db = read(); Object.entries(obj).forEach(([k, v]) => setAt(db, path + '/' + k, fix(clone(v)))); write(db); return Promise.resolve(); },
      push(path, v) { const key = Date.now().toString(36) + Math.random().toString(36).slice(2, 8); return api.set(path + '/' + key, v).then(() => key); },
      remove: path => api.set(path, null),
      claim(path) { const db = read(); if (getAt(db, path) == null) return Promise.resolve(false); setAt(db, path, null); write(db); return Promise.resolve(true); }
    };
    return api;
  }

  /* ── 실제 수업: 파이어베이스 점수판 ── */
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = src; s.async = false;
      s.onload = res; s.onerror = () => rej(new Error('load ' + src));
      document.head.appendChild(s);
    });
  }
  async function loadSdk() {
    if (W.firebase && W.firebase.database) return;
    let last = null;
    for (const base of SDK_BASES) {
      try {
        if (!W.firebase) await loadScript(base + 'firebase-app-compat.js');
        if (!W.firebase.database) await loadScript(base + 'firebase-database-compat.js');
        return;
      } catch (e) { last = e; }
    }
    throw last || new Error('sdk');
  }
  function FirebaseBackend(cfg) {
    let db = null, offset = 0;
    const ready = loadSdk().then(() => {
      const fb = W.firebase;
      const app = fb.apps && fb.apps.length ? fb.app() : fb.initializeApp(cfg);
      db = app.database();
      db.ref('.info/serverTimeOffset').on('value', s => { offset = s.val() || 0; });
    });
    const ref = p => db.ref(p);
    return {
      kind: 'firebase',
      ready,
      now: () => Date.now() + offset,
      watch(path, cb) { const r = ref(path); const h = s => cb(s.val()); r.on('value', h); return () => r.off('value', h); },
      get: path => ref(path).once('value').then(s => s.val()),
      set: (path, v) => ref(path).set(v),
      update: (path, obj) => ref(path).update(obj),
      push(path, v) { const r = ref(path).push(); return r.set(v).then(() => r.key); },
      remove: path => ref(path).remove(),
      claim: path => ref(path).transaction(cur => (cur === null ? undefined : null)).then(r => !!r.committed)
    };
  }

  let backendOnce = null;
  function backend() {
    if (backendOnce) return backendOnce;
    const q = new URLSearchParams(W.location.search);
    if (q.has('demo')) backendOnce = LocalBackend();
    else if (CONFIG && CONFIG.databaseURL) backendOnce = FirebaseBackend(CONFIG);
    return backendOnce;
  }
  const isDemo = () => new URLSearchParams(W.location.search).has('demo');

  /* ── 점수 규칙 ── 학생 화면과 모니터가 같은 계산을 쓴다 */
  const RULES = {
    BASE: { 3: 30, 2: 20, 1: 10, 0: 0 },
    MULT: { easy: 1, medium: 1.5, hard: 2 },
    DIFF_NAME: { easy: '초급', medium: '중급', hard: '고급' },
    FLAG_BONUS: 15, ALL_FLAGS_BONUS: 40,
    STREAK: 3, TEAM_TICKET_MAX: 5,
    SAB_COOL: 120000, GOLD_EVERY: 120000, GOLD_LEN: 20000, COMEBACK: 120000,
    TYPES: [
      { key: 'PART', name: '분사구문', short: '분사' }, { key: 'ADV', name: '부사절', short: '부사절' },
      { key: 'REL', name: '관계사절', short: '관계' }, { key: 'NOUN', name: '명사절', short: '명사절' },
      { key: 'TO', name: 'to부정사', short: 'to' }, { key: 'LONG', name: '긴 주어', short: '긴주어' }
    ],
    TYPES_BASIC: [
      { key: 'P1', name: '1형식', short: '1형식' }, { key: 'P2', name: '2형식', short: '2형식' }, { key: 'P3', name: '3형식', short: '3형식' },
      { key: 'P4', name: '4형식', short: '4형식' }, { key: 'P5', name: '5형식', short: '5형식' }
    ],
    TEAM_COLORS: ['#38bdf8', '#f472b6', '#facc15', '#34d399', '#a78bfa', '#fb923c'],
    TICKETS: {
      lights: { icon: '🌙', name: '조명 끄기', sab: true, dur: 30000, desc: '상대 팀이 30초 동안 다른 팀 점수와 깃발을 못 봐요.' },
      lock: { icon: '🔒', name: '역할표 잠금', sab: true, dur: 30000, desc: '상대 팀이 30초 동안 힌트 표와 가게를 못 써요.' },
      clock: { icon: '⛓️', name: '시계 묶기', sab: true, dur: 60000, desc: '상대 팀의 난이도 배수가 1분 동안 ×1이 돼요.' },
      double: { icon: '⚡', name: '두 배', dur: 60000, desc: '1분 동안 우리 팀 점수가 두 배가 돼요.' },
      reflect: { icon: '🔁', name: '되받기', passive: true, desc: '가지고만 있으면, 들어오는 방해를 보낸 팀에게 저절로 되돌려요.' },
      hint: { icon: '💡', name: '팀 힌트', desc: '팀원 모두에게 ⏰ 시계 힌트 표를 1장씩 줘요.' }
    }
  };
  // 게임마다 다른 것: 깃발 유형 · 학생 화면 · 티켓 두 장의 뜻(5형식 판에는 힌트 표 · 가게가 없음)
  RULES.GAME = {
    long: { name: '복잡한 문장 편', page: 'pinball-long.html', types: RULES.TYPES },
    basic: { name: '5형식 판', page: 'pinball-basic.html', types: RULES.TYPES_BASIC }
  };
  const TICKETS_BASIC = {
    lock: { icon: '🔒', name: '다시 쏘기 잠금', desc: '상대 팀이 30초 동안 「다시 쏘기」를 못 써요.' },
    hint: { icon: '🛡️', name: '팀 방패', desc: '팀원 모두 다음 실수 1번을 막아 줘요.' }
  };
  const gameOf = meta => (meta && meta.game === 'basic') ? 'basic' : 'long';
  const typesFor = game => RULES.GAME[game === 'basic' ? 'basic' : 'long'].types;
  function tdef(kind, game) {
    const d = RULES.TICKETS[kind];
    if (!d) return null;
    return game === 'basic' && TICKETS_BASIC[kind] ? Object.assign({}, d, TICKETS_BASIC[kind]) : d;
  }
  const typeName = k => ([...RULES.TYPES, ...RULES.TYPES_BASIC].find(t => t.key === k) || {}).name || k;

  function goldWindow(start, endT, now, status) {
    if (status !== 'play' || !start) return null;
    const el = now - start;
    if (el < RULES.GOLD_EVERY) return null;
    const k = Math.floor(el / RULES.GOLD_EVERY), w0 = start + k * RULES.GOLD_EVERY;
    if (now - w0 > RULES.GOLD_LEN || w0 + RULES.GOLD_LEN > endT) return null;
    return { k, from: w0, until: w0 + RULES.GOLD_LEN, x: [0.22, 0.78, 0.36, 0.64][k % 4] };   // 가운데 옷 범퍼와 겹치지 않는 자리
  }

  function compute(room, now) {
    room = room || {};
    const meta = room.meta || {};
    const game = gameOf(meta), types = typesFor(game);
    const nTeams = Math.max(0, Math.min(6, meta.teams || 0));
    const durMs = (meta.dur || 0) * 1000;
    const start = meta.startAt || 0;
    let endT = start ? start + durMs : 0;
    if (start && meta.endAt) endT = Math.min(endT, meta.endAt);
    let status = meta.status || 'lobby';
    const remain = status === 'play' ? Math.max(0, endT - now) : status === 'end' ? 0 : durMs;
    if (status === 'play' && remain <= 0) status = 'end';
    const cbLen = Math.min(RULES.COMEBACK, durMs / 3);
    const comeback = status === 'play' && remain > 0 && remain <= cbLen;

    const teams = [];
    for (let i = 1; i <= nTeams; i++) {
      teams.push({ no: i, name: i + '팀', color: RULES.TEAM_COLORS[(i - 1) % 6], members: [], sum: 0, rounds: 0, perfect: 0,
        mistakes: 0, flags: [], tickets: [], effects: [], cool: 0, avg: 0, bonus: 0, score: 0, rank: 0 });
    }
    const byNo = n => teams[(n | 0) - 1];
    const results = Object.values(room.results || {})
      .filter(r => r && typeof r.t === 'number' && start && r.t >= start - 5000 && r.t <= endT + 3000)
      .sort((a, b) => a.t - b.t);
    const played = {};
    results.forEach(r => { played[r.pid] = 1; });

    // 같은 팀 · 같은 이름은 한 학생(QR을 다시 찍었거나 창을 다시 연 학생) — 한 자리로 합친다.
    // 한 판도 안 하고 나간 학생은 팀원으로 세지 않는다(팀 점수는 팀원 평균이라 빈 자리가 점수를 깎지 않게).
    const groups = {}, repOf = {};
    Object.entries(room.players || {}).forEach(([pid, p]) => {
      const t = p && byNo(p.team); if (!t) return;
      const k = t.no + '|' + nameKey(p.name);
      (groups[k] || (groups[k] = { t, list: [] })).list.push(Object.assign({ pid }, p));
    });
    Object.values(groups).forEach(({ t, list }) => {
      if (list.every(m => m.step === 'OUT' && !played[m.pid])) return;
      const live = list.filter(m => m.step !== 'OUT');
      const rep = (live.length ? live : list).slice().sort((a, b) => (b.seen || 0) - (a.seen || 0))[0];
      list.forEach(m => { repOf[m.pid] = rep.pid; });
      t.members.push(Object.assign({}, rep, { pids: list.map(m => m.pid) }));
    });
    teams.forEach(t => t.members.sort((a, b) => String(a.name).localeCompare(String(b.name), 'ko', { numeric: true })));

    const classMiss = {}, perPid = {};
    results.forEach(r => {
      const t = byNo(r.team); if (!t) return;
      t.sum += r.pts || 0; t.rounds++; if (r.stars === 3) t.perfect++; t.mistakes += r.miss || 0;
      const types = String(r.types || '').split(',').filter(Boolean);
      if (r.stars === 3) types.forEach(k => { if (!t.flags.includes(k)) t.flags.push(k); });
      if (r.miss) types.forEach(k => { classMiss[k] = (classMiss[k] || 0) + r.miss; });
      const who = repOf[r.pid] || r.pid;
      const pp = perPid[who] || (perPid[who] = { rounds: 0, perfect: 0, miss: 0, pts: 0 });
      pp.rounds++; if (r.stars === 3) pp.perfect++; pp.miss += r.miss || 0; pp.pts += r.pts || 0;
    });

    const effects = Object.entries(room.effects || {}).map(([id, e]) => Object.assign({ id }, e)).sort((a, b) => (a.t || 0) - (b.t || 0));
    teams.forEach(t => {
      t.avg = t.sum / Math.max(1, t.members.length);
      t.bonus = t.flags.length * RULES.FLAG_BONUS + (t.flags.length >= types.length ? RULES.ALL_FLAGS_BONUS : 0);
      t.score = Math.round(t.avg + t.bonus);
      const tk = (room.tickets || {})[t.no] || {};
      t.tickets = Object.entries(tk).map(([id, v]) => Object.assign({ id }, v)).sort((a, b) => (a.t || 0) - (b.t || 0));
      t.cool = (room.cool || {})[t.no] || 0;
      t.effects = status === 'play' ? effects.filter(e => e.to === t.no && e.until && e.until > now) : [];
      t.sabbed = t.effects.some(e => RULES.TICKETS[e.kind] && RULES.TICKETS[e.kind].sab);
    });
    const sorted = [...teams].sort((a, b) => b.score - a.score || b.perfect - a.perfect || a.no - b.no);
    sorted.forEach((t, i) => { t.rank = (i > 0 && t.score === sorted[i - 1].score) ? sorted[i - 1].rank : i + 1; });
    const feed = Object.values(room.feed || {}).filter(f => f && f.t).sort((a, b) => b.t - a.t).slice(0, 8);
    return { meta, game, types, status, remain, comeback, cbLen, teams, sorted, feed, classMiss, perPid, effects, results,
      gold: goldWindow(start, endT, now, status), start, endT, now };
  }

  // 한 판의 점수: 별 점수 × 난이도 배수(시계 묶기면 ×1) × 두 배 × 역전 시간
  function points(stars, diff, team, comeback) {
    const has = k => !!(team && team.effects.some(e => e.kind === k));
    let p = (RULES.BASE[stars] || 0) * (has('clock') ? 1 : (RULES.MULT[diff] || 1));
    if (has('double')) p *= 2;
    if (comeback) p *= 2;
    return Math.round(p);
  }

  function randomTicket(sab) {
    const pool = sab ? ['lights', 'lock', 'clock', 'double', 'reflect', 'hint'] : ['double', 'hint'];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // 방해를 쓸 수 있는 상대: 우리보다 점수가 높고, 지금 다른 방해가 걸려 있지 않은 팀
  function sabTargets(view, myNo) {
    const me = view.teams[myNo - 1];
    if (!me) return [];
    return view.teams.filter(t => t.no !== myNo && t.score > me.score && !t.sabbed);
  }
  function sabCoolLeft(view, myNo) {
    const me = view.teams[myNo - 1];
    return me && me.cool ? Math.max(0, me.cool + RULES.SAB_COOL - view.now) : 0;
  }

  // 이름 견주기: 띄어쓰기 · 대소문자 차이는 같은 이름으로 본다
  function nameKey(s) { return String(s == null ? '' : s).normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase(); }
  // 같은 팀에 같은 이름으로 이미 들어온 자리(가장 최근 것): [pid, 자리] 또는 null
  function samePlayer(players, team, name) {
    const k = nameKey(name); let best = null;
    Object.entries(players || {}).forEach(([pid, p]) => {
      if (p && (p.team | 0) === (team | 0) && nameKey(p.name) === k && (!best || (p.seen || 0) > (best[1].seen || 0))) best = [pid, p];
    });
    return best;
  }

  function fmt(ms) { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }

  W.TeamSync = { configured: !!(CONFIG && CONFIG.databaseURL), isDemo, backend, TS, RULES, typeName, gameOf, typesFor, tdef, compute, points,
    randomTicket, sabTargets, sabCoolLeft, goldWindow, fmt, esc, nameKey, samePlayer };
})(window);

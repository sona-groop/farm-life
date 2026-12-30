// SPDX-License-Identifier: AGPL-3.0-or-later
// Farm Life: the heart of the game. Signing in, the fields, the barn, the workshop, the market, the neighbors
// and their story, the fairs, gifts between farms, badges and settings. Everything grows in real time, also while
// the game is closed. The Linux, Windows and Android apps all use this same file, and draw its pages the same way.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
//
// The apps call:
//   FL.newGame(store, platform) -> G          store is the saved JSON (or null)
//   FL.start(G), FL.act(G, act, value, values), FL.key(G, key), FL.tick(G, seconds, busy) -> events
//   FL.pulse(G) -> events                     every few seconds: did something become ready?
//   FL.view(G) -> the page { id, title, lines, items, back, live, scene }      G.pv changes when the page changes
//   FL.leaving(G) -> [{ at, text }] or null   what to notify while the game is closed
// Events: { sound, pan, vol }  { say, who, urgent }  { status }  { track }  { hush }  { quit }  { loop, name, level }  { after }
"use strict";
var FL = (function () {
var VERSION = "1.3.0", NAME = "Farm Life", D = FLD, K = FLK, rng = K.rng, say = K.say, snd = K.snd, MIN = 60000, HOUR = 3600000;
var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], QUAL = ["", "good ", "excellent "], QMULT = [1, 1.5, 2];
function help(t) { return { say: t, who: "help", urgent: true }; }
function low(s) { return /^(I|[A-Z]{2,})\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1); }
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function comma(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
function count(n, one, many) { return comma(n) + " " + (n === 1 ? one : many || one + "s"); }
function coins(n) { return count(n, "coin"); }
function by(l, id) { return l.filter(function (x) { return (x.id || x[0]) === id; })[0]; }
function pad(n) { return (n < 10 ? "0" : "") + n; }
function list(l) { return l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]; }
function sum(l) { return l.reduce(function (a, b) { return a + b; }, 0); }
function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
function hash(s) { var h = 2166136261, i; s = String(s); for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function copy(x) { return JSON.parse(JSON.stringify(x)); }
function now(G) { return G.plat.now ? G.plat.now() : Date.now(); }
function dayOf(t) { var d = new Date(t); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
function today(G) { return dayOf(now(G)); }
function month(G) { return new Date(now(G)).getMonth() + 1; }
function dur(ms) { var m = Math.ceil(ms / MIN), h = Math.floor(m / 60); if (ms <= 0) return "no time"; if (ms < MIN) return "less than a minute"; if (m < 60) return count(m, "minute"); return count(h, "hour") + (m % 60 ? " and " + count(m % 60, "minute") : ""); }

// ---- What things are -------------------------------------------------------------------------------------------------
var ITEM = {}, CROP = {}, ANIMAL = {}, REC = {};
D.CROPS.forEach(function (c) { var p = Math.round(3 + 1.5 * Math.pow(c[4], 0.55)); CROP[c[0]] = { id: c[0], one: c[1], many: c[2], level: c[3], min: c[4], months: c[5], cost: Math.max(2, Math.round(p * 0.6)), xp: Math.round(1 + Math.sqrt(c[4])) }; ITEM[c[0]] = { id: c[0], one: c[1], many: c[2], price: p, kind: "crop" }; });
D.THINGS.forEach(function (t) { ITEM[t[0]] = { id: t[0], one: t[1], many: t[2], price: t[3], kind: t[4] }; });
D.RECIPES.forEach(function (r) { REC[r[0]] = { id: r[0], one: r[1], many: r[2], level: r[3], min: r[4], needs: r[6], sound: r[7], xp: Math.round(3 + r[5] / 14) }; ITEM[r[0]] = { id: r[0], one: r[1], many: r[2], price: r[5], kind: "made" }; });
D.ANIMALS.forEach(function (a) { ANIMAL[a[0]] = { id: a[0], one: a[1], many: a[2], baby: a[3], level: a[4], price: a[5], min: a[6], gives: a[7], sound: a[8], eats: a[9], coats: a[10] }; });
function things(n, id, q) { var x = ITEM[id]; return comma(n) + " " + (QUAL[q || 0] || "") + (n === 1 ? x.one : x.many); }
function wants(w) { return list(Object.keys(w).map(function (id) { return things(w[id], id); })); }

// ---- Players and settings ----------------------------------------------------------------------------------------------
var LEVELS = { easy: "Relaxed: a lot of time to answer", normal: "Normal", hard: "Fast" };
var PACES = { real: "Real time: from two minutes for radishes to a whole day for moonflowers", quick: "Quick: everything is ready about seven times faster" };
// Who the player is on the farm. Words such as {she} and {her} in farm.js follow it.
var WHO = { girl: "A girl or a woman", boy: "A boy or a man", other: "Neither, just a farmer" };
var WORDS = { girl: { she: "she", her: "her", herself: "herself", granddaughter: "granddaughter" }, boy: { she: "he", her: "his", herself: "himself", granddaughter: "grandson" }, other: { she: "they", her: "their", herself: "themselves", granddaughter: "grandchild" } };
function me(P, t) { return t.replace(/\{(\w+)\}/g, function (all, w) { return WORDS[P.me][w.toLowerCase()] ? (w.charAt(0) < "a" ? cap : String)(WORDS[P.me][w.toLowerCase()]) : all; }); }
function clean(t, n) { return String(t || "").replace(/[\u0000-\u001f{}<>]/g, "").replace(/\s+/g, " ").trim().slice(0, n || 30).trim(); }
function farmName(P) { return P.farm || "Your farm"; }
function place(P) { return P.farm ? P.farm + ", the farm of " + P.name : "the farm of " + P.name; }
var PETS = { dog: { id: "dog", name: "Scout", one: "farm dog" }, cat: { id: "cat", name: "Whiskers", one: "barn cat" } };
function petName(P, k) { return P.pets[k] || PETS[k].name; }
var DEFAULTS = { stay: false, pace: "real", level: "easy", noRush: false, south: false, tell: true, notify: true, speech: true, speakMenus: null, voicesOn: true, voiceKind: "piper", voices: {}, phoneVoices: {}, voiceRate: 1, rate: 1,
  sounds: true, volume: 85, ambience: true, ambVolume: 40, music: true, pictures: true, large: false, contrast: false };
function fillSettings(s) {
  s = s && typeof s === "object" ? s : {};
  for (var k in DEFAULTS) if (!(k in s) || (DEFAULTS[k] !== null && typeof s[k] !== typeof DEFAULTS[k])) s[k] = copy(DEFAULTS[k]);
  if (!LEVELS[s.level]) s.level = "easy"; if (!PACES[s.pace]) s.pace = "real"; if (["piper", "reader", "system"].indexOf(s.voiceKind) < 0) s.voiceKind = "piper";
  D.ROLES.forEach(function (r) { if (!s.voices[r.id]) s.voices[r.id] = r.voice; }); return s;
}
var START = 20000, DEVELOPER = 200000000;   // coins: what every farm gets, and what Carol's and Josh's farms get
function newPlayer(name, pin) {
  var id = "p" + Date.now().toString(36) + Math.floor(rng() * 1e6).toString(36);
  return { id: id, name: name, farm: "", me: "other", pets: {}, pin: pin ? hash(id + pin) : 0, coins: START, gave: 1, earned: 0, xp: 0, level: 1, plots: [], last: "", fillAll: true, bag: {}, compost: 2, feed: 0, animals: [], nest: null, jobs: [], batch: 1, sellBy: 5, orders: [], nextOrder: 0,
    up: {}, folk: {}, town: {}, node: null, bell: "", day: null, days: 0, fair: null, ribbons: {}, badges: {}, grown: {}, coats: {}, cnt: {}, known: {}, tips: {}, codes: {}, bunnyDay: "", made: Date.now() };
}
var OKPLOT = function (x) { return x && CROP[x.c] && x.end > 0; };
function fixPlayer(p) {
  p = p && typeof p === "object" ? p : {}; var d = newPlayer(p.name || "Farmer", ""), k; if (!("gave" in p) && typeof p.coins === "number") { p.coins += START; p.gave = 0; }   // a farm from before 1.2.0 gets the coins once
  for (k in d) if (!(k in p) || (d[k] !== null && (typeof p[k] !== typeof d[k] || Array.isArray(p[k]) !== Array.isArray(d[k])))) p[k] = d[k];
  p.name = clean(p.name) || "Farmer"; p.farm = clean(p.farm); if (!WHO[p.me]) p.me = "other"; for (k in p.pets) if (!PETS[k] || !(p.pets[k] = clean(p.pets[k], 20))) delete p.pets[k];
  p.plots = p.plots.map(function (x) { return OKPLOT(x) ? x : null; }); p.animals = p.animals.filter(function (a) { return a && ANIMAL[a.k] && a.name; }); p.jobs = p.jobs.filter(function (j) { return j && REC[j.r]; });
  p.orders = p.orders.filter(function (o) { return o && o.want && by(D.FOLK, o.who) && Object.keys(o.want).every(function (i) { return ITEM[i]; }); });
  for (k in p.bag) if (!ITEM[k.split(":")[0]] || !(p.bag[k] > 0)) delete p.bag[k];
  if (p.node && !(p.node.opts && p.node.text)) p.node = null; if (p.day && !(p.day.chores && p.day.sold)) p.day = null; if (p.nest && !ANIMAL[p.nest.k]) p.nest = null; if (p.level < 1) p.level = 1; return p;
}
function newGame(store, plat) {
  store = store && typeof store === "object" ? store : {}; store.settings = fillSettings(store.settings); store.players = store.players && typeof store.players === "object" ? store.players : {};
  for (var id in store.players) { store.players[id] = fixPlayer(store.players[id]); store.players[id].id = id; }
  if (!store.players[store.last]) store.last = store.players[store.current] ? store.current : null;
  plat = plat || {}; if (store.settings.speakMenus === null) store.settings.speakMenus = !!plat.speakMenus;
  return { store: store, S: store.settings, plat: plat, P: null, page: { id: "signin" }, pv: 1, live: null, dirty: false, sent: {}, news: [], seen: {} };
}
function dirty(G) { G.dirty = true; }
function rank(P) { var r = ""; D.RANKS.forEach(function (x) { if (P.level >= x[0]) r = x[1]; }); return r; }
function need(level) { return Math.round(12 * Math.pow(level, 1.75)); }
function plotsAt(level) { return Math.min(48, 4 + Math.floor((level - 1) * 0.75)); }
function room(P) { return 4 + 4 * (P.up.barn || 0); }
function benches(P) { return 1 + (P.up.bench || 0); }
function orderMax(P) { return P.level >= 30 ? 5 : P.level >= 12 ? 4 : 3; }
function mins(G, m) { return m * MIN * (G.S.pace === "quick" ? 0.15 : 1); }
function bump(G, k, n) { G.P.cnt[k] = (G.P.cnt[k] || 0) + (n === undefined ? 1 : n); dirty(G); }
function badge(G, id) { if (G.P.badges[id]) return []; var b = by(D.BADGES, id); G.P.badges[id] = today(G); dirty(G); G.news.push("You earned a badge: " + b[1] + "."); return [snd("badge"), say("You earned a badge: " + b[1] + "!")]; }
function earn(G, n) { var P = G.P; P.coins += n; P.earned += n; dirty(G); return P.coins >= 100000 ? badge(G, "rich") : []; }
function gain(G, xp) {
  var P = G.P, ev = [], was = P.level, r = rank(P), fresh = []; P.xp += Math.max(0, Math.round(xp)); dirty(G);
  while (P.xp >= need(P.level)) { P.xp -= need(P.level); P.level++; }
  if (P.level === was) return ev; size(P);
  D.CROPS.forEach(function (c) { if (c[3] > was && c[3] <= P.level) fresh.push("seeds for " + c[2]); }); D.ANIMALS.forEach(function (a) { if (a[4] > was && a[4] <= P.level) fresh.push(a[2] + " to buy"); }); D.RECIPES.forEach(function (x) { if (x[3] > was && x[3] <= P.level) fresh.push("a recipe for " + x[2]); });
  if (plotsAt(P.level) > plotsAt(was)) fresh.push(count(plotsAt(P.level) - plotsAt(was), "more field")); var gift = 10 * P.level;
  var t = "You are now a level " + P.level + " farmer." + (fresh.length ? " New: " + list(fresh) + "." : "") + " You get " + coins(gift) + "." + (rank(P) !== r ? " Your new title: " + rank(P) + "." : ""); G.news.push(t);
  return [snd("levelup"), say(t)].concat(earn(G, gift));
}
function size(P) { while (P.plots.length < plotsAt(P.level)) P.plots.push(null); }

// ---- The bag. "carrot:2" is an excellent carrot ----------------------------------------------------------------------------
function add(P, id, q, n) { if (n > 0) P.bag[id + ":" + q] = (P.bag[id + ":" + q] || 0) + n; }
function have(P, id) { return (P.bag[id + ":0"] || 0) + (P.bag[id + ":1"] || 0) + (P.bag[id + ":2"] || 0); }
function hasAll(P, w, times) { return Object.keys(w).every(function (id) { return have(P, id) >= w[id] * (times || 1); }); }
function take(P, id, n) { var qs = 0, q, k, m; for (q = 0; q < 3 && n > 0; q++) { k = id + ":" + q; m = Math.min(n, P.bag[k] || 0); if (m) { P.bag[k] -= m; if (!P.bag[k]) delete P.bag[k]; qs += q * m; n -= m; } } return qs; }
function takeAll(P, w, times) { var qs = 0, n = 0; Object.keys(w).forEach(function (id) { var m = w[id] * (times || 1); qs += take(P, id, m); n += m; }); return qs / n; }
function bagKeys(P) { var order = Object.keys(ITEM); return Object.keys(P.bag).sort(function (a, b) { var x = a.split(":"), y = b.split(":"); return order.indexOf(x[0]) - order.indexOf(y[0]) || y[1] - x[1]; }); }

// ---- The day: weather, market, chores, the gift box ------------------------------------------------------------------------------
function season(G) { var m = month(G); return G.S.south ? (m + 5) % 12 + 1 : m; }
function weather(G) { var r = K.makeRng(hash("sky" + today(G)))(), m = season(G); return (m === 12 || m < 3) && r < 0.3 ? "snow" : r < 0.25 ? "rain" : r < 0.4 ? "wind" : r < 0.6 ? "cloud" : "sun"; }
function inSeason(G, c) { return CROP[c].months.indexOf(season(G)) >= 0; }
function mood(G, id) { return 0.8 + 0.45 * K.makeRng(hash(today(G) + id))(); }
function price(G, id, q) { var P = G.P, x = ITEM[id]; return Math.max(1, Math.round(x.price * QMULT[q] * (id === P.day.hot ? 2 : mood(G, id)) * (x.kind === "crop" && inSeason(G, id) ? 1.25 : 1) * (1 + 0.05 * (P.up.cart || 0)))); }
function newDay(G) {
  var P = G.P, d = today(G); if (P.day && P.day.d === d) return; var r = K.makeRng(hash(d + P.id)), l, hot;
  hot = r.pick(D.CROPS.filter(function (c) { return c[3] <= P.level; }))[0];
  l = r.shuffle(D.CHORES).filter(function (c) { return c[4] === "animals" ? P.animals.length : c[4] === "work" ? P.level >= 2 : c[4] === "nocan" ? !P.up.can : true; }).slice(0, 3);
  P.day = { d: d, hot: hot, gift: false, sold: {}, dog: false, all: false, chores: l.map(function (c) { return { k: c[0], n: c[2] + Math.floor(c[3] * Math.min(50, P.level) / 10), from: P.cnt[c[0]] || 0, done: false }; }) }; dirty(G);
}
function choreText(c) { var x = by(D.CHORES, c.k), t = x[1].replace("{n}", c.n); return c.n === 1 ? t.replace("1 fields", "1 field").replace("1 orders", "1 order").replace("1 walks", "one walk").replace("1 things", "one thing").replace("1 animals", "1 animal") : t; }
function choreDone(P, c) { return clamp((P.cnt[c.k] || 0) - c.from, 0, c.n); }
function fairOf(G) { var m = month(G), f = D.FAIRS[m - 1], P = G.P, id = today(G).slice(0, 7); if (!P.fair || P.fair.id !== id) { P.fair = { id: id, m: m, n: 0, goal: 8 + Math.min(40, Math.floor(P.level * 1.2)) }; dirty(G); } return { name: f[0], kind: f[1], words: f[2], n: P.fair.n, goal: P.fair.goal, m: m }; }

// ---- Time goes on: rain, babies, new orders, finished chores. Called before everything -------------------------------------------------
function settleTime(G) {
  var P = G.P, ev = [], t = now(G), n = P && P.nest, a; if (!P) return ev; size(P); newDay(G);
  if (weather(G) === "rain") P.plots.forEach(function (x) { if (x) x.w = 1; });
  if (n && t >= n.end) {
    var k = ANIMAL[n.k], born = []; P.nest = null; for (var i = 0; i < (n.twins ? 2 : 1); i++) { a = newAnimal(G, n.k, true, n.gold && !i); a.fresh = 1; P.animals.push(a); born.push(a); }
    bump(G, "born", born.length); var text = (n.twins ? "Twins! Two little ones are born: " : "A baby is born: ") + list(born.map(function (x) { return x.name + ", " + an(coat(x) + " " + k.baby); })) + ". " + (n.twins ? "You can give them other names." : "You can give it another name."); G.news.push(text);
    ev = ev.concat([snd("born"), { after: n.k + "_b" }, say(text)], badge(G, "baby"), n.twins ? badge(G, "twins") : [], seenCoat(G, born), gain(G, 10 + Math.sqrt(k.min)));
  }
  while (P.orders.length < orderMax(P) && t >= P.nextOrder) { P.orders.push(newOrder(G)); if (P.orders.length >= 2) P.nextOrder = t + mins(G, 6); dirty(G); }
  P.day.chores.forEach(function (c) { if (!c.done && choreDone(P, c) >= c.n) { var pay = 15 + P.level * 4; c.done = true; dirty(G); ev = ev.concat([snd("good"), say("A chore is done: " + low(choreText(c)) + ". You get " + coins(pay) + ".")], earn(G, pay), gain(G, 5 + P.level)); } });
  if (!P.day.all && P.day.chores.length && P.day.chores.every(function (c) { return c.done; })) { P.day.all = true; P.compost += 5; ev = ev.concat([snd("gift"), say("All chores for today are done! You get five compost, too.")]); }
  return ev;
}
function an(s) { return (/^[aeiou]/i.test(s) ? "an " : "a ") + s; }

// ---- Fields ------------------------------------------------------------------------------------------------------------------------------
function plotState(G, x) { var t = now(G); return !x ? "empty" : t >= x.end ? "ready" : !x.p && t >= x.at + (x.end - x.at) * 0.3 ? "weeds" : "grows"; }
function fields(G) { var r = { empty: 0, ready: 0, weeds: 0, dry: 0, unfed: 0, grows: 0 }; G.P.plots.forEach(function (x) { var s = plotState(G, x); r[s]++; if (x && s !== "ready") { if (!x.w) r.dry++; if (!x.f) r.unfed++; if (s === "weeds") r.grows++; } }); return r; }
function plant(G, id) {
  var P = G.P, c = CROP[id], f = fields(G), n, free = false, ev = [], t = now(G), fed = 0; if (!c || c.level > P.level) return [];
  if (!f.empty) return note(G, "All your fields are full.", "bad");
  n = Math.min(P.fillAll ? f.empty : 1, Math.floor(P.coins / c.cost));
  if (!n && id === "radish") { n = 1; free = true; } if (!n) return note(G, "One field of " + c.many + " costs " + coins(c.cost) + ". You have " + coins(P.coins) + ".", "bad");
  if (!free) P.coins -= n * c.cost; var left = n;
  P.plots = P.plots.map(function (x) { if (x || !left) return x; left--; var e = { c: id, at: t, end: t + mins(G, c.min), w: P.up.can ? 1 : 0, p: P.up.crow ? 1 : 0, f: 0 }; if (P.up.bin && P.compost > 0) { P.compost--; e.f = 1; fed++; } return e; });
  P.last = id; bump(G, "plant", n); if (P.up.can) bump(G, "water", n); if (!P.tips.water && !P.up.can) { P.tips.water = 1; ev = [say("Now water them. In Fields, press W. When the weeds come, press D. And with C, you give them compost. Two of those make a good crop. All three make an excellent one.", "opal")]; }
  if (f.empty - n <= 0 && G.page.id === "plant") go(G, "fields");
  return note(G, free ? "You have no coins, so Opal gives you radish seeds for one field." : "You planted " + count(n, "field") + " of " + c.many + " for " + coins(n * c.cost) + ". Ready in " + dur(mins(G, c.min)) + "." + (inSeason(G, id) ? " They are in season." : ""), "plant").concat(ev);
}
function care(G, what) {
  var P = G.P, n = 0, ev = [], X = { water: ["w", "water", "You watered ", "All your plants have water."], weed: ["p", "weeds", "You pulled the weeds in ", "There are no weeds now."], feed: ["f", "compost", "You spread compost on ", "Every plant has compost."] }[what];
  P.plots.forEach(function (x) { var s = plotState(G, x); if (!x || s === "ready" || x[X[0]]) return; if (what === "weed" && s !== "weeds") return; if (what === "feed") { if (P.compost < 1) return; P.compost--; } x[X[0]] = 1; n++; });
  if (!n) return note(G, what === "feed" && P.compost < 1 && fields(G).unfed ? "You have no compost. You get it from weeds and from animals." : fields(G).grows ? X[3] : "Nothing is growing right now.", "bad");
  if (what === "water") bump(G, "water", n); if (what === "weed") { bump(G, "weeds", n); var c = Math.ceil(n / 3); P.compost += c; ev.push("They become " + count(c, "compost", "compost") + "."); }
  dirty(G); return note(G, X[2] + count(n, "field") + ". " + (what === "feed" ? P.compost + " compost left." : ev.join(" ")), X[1]).concat(gain(G, Math.ceil(n / 3)));
}
function harvest(G) {
  var P = G.P, got = {}, n = 0, xp = 0, best = 0, ev = [];
  P.plots = P.plots.map(function (x) { if (plotState(G, x) !== "ready") return x; var q = clamp(x.w + x.p + x.f - 1, 0, 2); got[x.c + ":" + q] = (got[x.c + ":" + q] || 0) + 3; n++; xp += CROP[x.c].xp; best = Math.max(best, q); P.grown[x.c] = (P.grown[x.c] || 0) + 1; return null; });
  if (!n) { var f = P.plots.filter(Boolean).sort(function (a, b) { return a.end - b.end; })[0]; return note(G, f ? "Nothing is ready yet. The first are the " + CROP[f.c].many + ", in " + dur(f.end - now(G)) + "." : "Your fields are empty. Press P to plant something.", "bad"); }
  for (var k in got) add(P, k.split(":")[0], +k.split(":")[1], got[k]); bump(G, "harvest", n);
  [["first", 1], ["h100", P.cnt.harvest >= 100], ["h1000", P.cnt.harvest >= 1000], ["excellent", best === 2], ["crops10", Object.keys(P.grown).length >= 10], ["cropsall", Object.keys(P.grown).length === D.CROPS.length]].forEach(function (b) { if (b[1]) ev = ev.concat(badge(G, b[0])); });
  return note(G, "You harvested " + list(Object.keys(got).map(function (g) { return things(got[g], g.split(":")[0], +g.split(":")[1]); })) + ".", "harvest").concat(gain(G, xp), ev);
}
// The fields in groups: "Fields 1 to 4: radishes, watered, ready in 1 minute."
function groups(G) {
  var P = G.P, t = now(G), out = [], last = "";
  P.plots.forEach(function (x, i) { var s = plotState(G, x), d = s === "empty" ? "empty" : s === "ready" ? CROP[x.c].many + ", ready to harvest" : CROP[x.c].many + ", " + (x.w ? "watered" : "thirsty") + (s === "weeds" ? ", full of weeds" : x.p ? ", no weeds" : "") + (x.f ? ", with compost" : "") + ", ready in " + dur(x.end - t); if (d === last) out[out.length - 1].b = i + 1; else out.push({ a: i + 1, b: i + 1, d: d }); last = d; });
  return out.map(function (g) { return (g.a === g.b ? "Field " + g.a : "Fields " + g.a + " to " + g.b) + ": " + g.d + "."; });
}

// ---- The barn --------------------------------------------------------------------------------------------------------------------------------
var NAMES = "Dotty Clover Pepper Biscuit Maple Poppy Hazel Noodle Pickles Waffles Bramble Sunny Olive Peaches Nutmeg Daisy Mocha Juniper Teddy Pumpkin Button Rosie Cocoa Willow Basil Ginger Marigold Toffee Pebbles Figaro Honeybun Moose Dumpling Sprout Fern Cricket Tulip Muffin Rusty Pearl Bean Truffles Marshmallow Barnaby Lulu Otto Winnie Gus Stella Ziggy".split(" ");
function newAnimal(G, k, baby, gold) {
  var P = G.P, used = P.animals.map(function (a) { return a.name; }), free = NAMES.filter(function (n) { return used.indexOf(n) < 0; }), x = ANIMAL[k], nm = free.length ? rng.pick(free) : rng.pick(NAMES) + " " + (P.animals.length + 1);
  var t = now(G);
  var a = { id: "a" + Math.floor(rng() * 1e12).toString(36), k: k, name: nm, coat: rng.pick(x.coats), gold: !!gold, love: baby ? 2 : 0, brushed: 0, end: 0, grown: baby ? t + mins(G, x.min * 4) : 0 }; if (!x.eats && !baby) a.end = t + mins(G, x.min); return a;
}
function coat(a) { return a.gold ? "golden" : a.coat; }
function isBaby(G, a) { return a.grown > now(G); }
function kindName(G, a) { return coat(a) + " " + (isBaby(G, a) ? ANIMAL[a.k].baby : ANIMAL[a.k].one); }
function panOf(P, a) { var i = P.animals.indexOf(a), n = P.animals.length; return n < 2 ? 0 : -0.8 + 1.6 * i / (n - 1); }
function voiceOf(G, a) { return snd(a.k + (isBaby(G, a) ? "_b" : ""), panOf(G.P, a), 0.9); }
function animalState(G, a) { var t = now(G); return isBaby(G, a) ? "baby" : !a.end ? (ANIMAL[a.k].eats ? "hungry" : "idle") : t >= a.end ? "ready" : "busy"; }
function animalText(G, a) { var s = animalState(G, a), t = now(G), g = ITEM[ANIMAL[a.k].gives]; return s === "baby" ? "grown up in " + dur(a.grown - t) : s === "hungry" ? "hungry" : s === "ready" ? "has " + (a.gold ? "2 " + g.many : an(g.one)) + " for you" : s === "busy" ? g.one + " in " + dur(a.end - t) : "resting"; }
function barn(G) { var r = { hungry: 0, ready: 0, brush: 0, baby: 0, busy: 0, idle: 0 }; G.P.animals.forEach(function (a) { r[animalState(G, a)]++; if (canBrush(G, a)) r.brush++; }); return r; }
function canBrush(G, a) { return now(G) - a.brushed >= mins(G, 60) && a.love < 10; }
function seenCoat(G, l) { var P = G.P, ev = []; l.forEach(function (a) { P.coats[a.k + ":" + coat(a)] = 1; if (a.gold) ev = ev.concat(badge(G, "gold")); }); if (D.ANIMALS.every(function (k) { return P.animals.some(function (a) { return a.k === k[0]; }); })) ev = ev.concat(badge(G, "kinds")); dirty(G); return ev; }
function buyAnimal(G, k) {
  var P = G.P, x = ANIMAL[k], a; if (!x || x.level > P.level) return [];
  if (P.animals.length + (P.nest ? 2 : 0) >= room(P)) return note(G, "Your barn is full. The tool shop can make it bigger.", "bad");
  if (P.coins < x.price) return note(G, cap(an(x.one)) + " costs " + coins(x.price) + ". You need " + (x.price - P.coins) + " more.", "bad");
  P.coins -= x.price; a = newAnimal(G, k, false, rng() < 0.02); P.animals.push(a); P.feed += x.eats * 2; dirty(G); go(G, "naming", { who: a.id });
  return [{ hush: true }, snd("cash"), voiceOf(G, a), say("This is " + a.name + ", " + an(coat(a) + " " + x.one) + "." + (x.eats ? " Some feed came along." : "") + " Type another name, or press Enter to keep this one.")].concat(badge(G, "animal"), seenCoat(G, [a]), gain(G, 8));
}
// Names. A new animal or pet comes with one, and you are asked once if you would like another.
function named(P, id) { return PETS[id] ? (P.up[id] ? PETS[id] : null) : by(P.animals, id) || null; }
function nameOf(P, id) { return PETS[id] ? petName(P, id) : by(P.animals, id).name; }
function whatIs(G, id) { return PETS[id] ? PETS[id].one : isBaby(G, by(G.P.animals, id)) ? ANIMAL[by(G.P.animals, id).k].baby : ANIMAL[by(G.P.animals, id).k].one; }
function callOf(G, id) { return PETS[id] ? snd(id) : voiceOf(G, by(G.P.animals, id)); }
function unnamed(P) { var a = P.animals.filter(function (x) { return x.fresh; })[0]; return a ? a.id : ["dog", "cat"].filter(function (k) { return P.up[k] && !P.pets[k]; })[0] || ""; }
function onceAsked(G, id) { if (PETS[id]) G.P.pets[id] = petName(G.P, id); else delete by(G.P.animals, id).fresh; dirty(G); }
function askName(G, id, before) { onceAsked(G, id); go(G, "naming", { who: id }); return [{ hush: true }].concat(before || [], callOf(G, id), say("This is " + nameOf(G.P, id) + ", your " + whatIs(G, id) + ". Type another name, or press Enter to keep this one.")); }
function setName(G, id, l) { if (PETS[id]) G.P.pets[id] = l; else by(G.P.animals, id).name = l; dirty(G); }
var CUDDLES = ["{n} leans against your leg, and will not move until tomorrow.", "{n} rolls over. This is clearly the best part of the day."], CUDDLE = { dog: ["{n} wags so hard that the whole back half comes along.", "{n} brings you a stick. It is a small tree."], cat: ["{n} purrs like a very small tractor.", "{n} sits down on your boots. So you are not going anywhere."] };
function cuddle(G, k) { if (!PETS[k] || !G.P.up[k]) return []; bump(G, "cuddles"); return note(G, rng.pick(CUDDLES.concat(CUDDLE[k])).replace("{n}", petName(G.P, k)), k); }
function feedAll(G) {
  var P = G.P, saved = 0, n = 0, t = now(G), hungry = 0, voice = null; P.animals.forEach(function (a) { if (animalState(G, a) !== "hungry") return; hungry++; var x = ANIMAL[a.k], e = x.eats; if (P.feed < e) return; if (P.up.cat && rng() < 0.25) saved += e; else P.feed -= e; a.end = t + mins(G, x.min); n++; voice = voice || a; });
  if (!P.animals.length) return note(G, "You have no animals yet.", "bad"); if (!hungry) return note(G, "Nobody is hungry.", "bad"); if (!n) return note(G, "You do not have enough feed. You have " + P.feed + ".", "bad");
  bump(G, "fed", n); return note(G, "You fed " + count(n, "animal") + ". " + P.feed + " feed left." + (n < hungry ? " " + count(hungry - n, "animal is", "animals are") + " still hungry." : "") + (saved ? " " + petName(P, "cat") + " saved " + saved + " of it from the mice." : ""), "feed").concat([voiceOf(G, voice)], gain(G, n));
}
function collectAll(G) {
  var P = G.P, got = {}, n = 0, xp = 0, s = "egg", t = now(G); P.animals.forEach(function (a) { if (animalState(G, a) !== "ready") return; var x = ANIMAL[a.k], q = a.love >= 8 ? 2 : a.love >= 4 ? 1 : 0, k = x.gives + ":" + q; got[k] = (got[k] || 0) + (a.gold ? 2 : 1); a.end = x.eats ? 0 : t + mins(G, x.min); P.compost += a.k === "horse" ? 3 : 1; n++; xp += 2 + Math.sqrt(x.min); s = x.sound; });
  if (!P.animals.length) return note(G, "You have no animals yet.", "bad"); if (!n) return note(G, "Nobody has anything for you yet.", "bad");
  for (var k in got) add(P, k.split(":")[0], +k.split(":")[1], got[k]); bump(G, "collect", n); return note(G, "You collected " + list(Object.keys(got).map(function (g) { return things(got[g], g.split(":")[0], +g.split(":")[1]); })) + ", and some compost.", s).concat(gain(G, xp));
}
function brushAll(G, one) {
  var P = G.P, l = (one ? [one] : P.animals).filter(function (a) { return canBrush(G, a); }), full = [], ev = [], t = now(G); if (!P.animals.length) return note(G, "You have no animals yet.", "bad");
  if (!l.length) return note(G, one ? (one.love >= 10 ? one.name + " loves you with all ten hearts." : one.name + " is still shiny. Come back later.") : "Everybody is still shiny. Come back later.", "good").concat(one ? [voiceOf(G, one)] : []);
  l.forEach(function (a) { a.brushed = t; a.love = Math.min(10, a.love + (P.up.radio ? 2 : 1)); if (a.love >= 10) full.push(a.name); }); bump(G, "brushed", l.length); if (full.length) ev = badge(G, "hearts");
  return note(G, one ? one.name + " leans on you. " + count(one.love, "heart") + "." : "You brushed " + count(l.length, "animal") + "." + (full.length ? " " + list(full) + (full.length === 1 ? " has" : " have") + " all ten hearts." : ""), "brush").concat([voiceOf(G, l[0])], gain(G, l.length), ev);
}
function partner(G, a) { return a.love < 4 || isBaby(G, a) ? null : G.P.animals.filter(function (b) { return b !== a && b.k === a.k && b.love >= 4 && !isBaby(G, b); })[0]; }
function breed(G, a) {
  var P = G.P, b = partner(G, a), x = ANIMAL[a.k]; if (P.nest) return note(G, "There is already a little one on the way.", "bad"); if (!b) return note(G, "For a baby, you need two grown up " + x.many + " with four hearts each.", "bad");
  if (P.animals.length + 2 > room(P)) return note(G, "Make room for two first. It could be twins.", "bad"); var g = a.gold || b.gold ? 0.25 : 0.04;
  P.nest = { k: a.k, end: now(G) + mins(G, x.min * 3), twins: rng() < 0.15, gold: rng() < g }; dirty(G); return note(G, a.name + " and " + b.name + " are building a nest. The little one comes in " + dur(mins(G, x.min * 3)) + ".", "born");
}

// ---- The workshop ------------------------------------------------------------------------------------------------------------------------------
function craft(G, id) {
  var P = G.P, r = REC[id], n = P.batch, t; if (!r || r.level > P.level) return [];
  if (P.jobs.length >= benches(P)) return note(G, "All your work tables are busy.", "bad");
  while (n > 1 && !hasAll(P, r.needs, n)) n--; if (!hasAll(P, r.needs, n)) return note(G, "For " + an(r.one) + ", you need " + wants(r.needs) + "." + missing(P, r.needs), "bad");
  var q = Math.floor(takeAll(P, r.needs, n) + 0.01); t = mins(G, r.min * (1 + (n - 1) * 0.25)); P.jobs.push({ r: id, n: n, q: q, end: now(G) + t }); dirty(G);
  return note(G, "You are making " + things(n, id) + ". Ready in " + dur(t) + ".", r.sound);
}
function missing(P, w) { var l = Object.keys(w).filter(function (i) { return have(P, i) < w[i]; }).map(function (i) { return things(w[i] - have(P, i), i); }); return l.length ? " " + cap(list(l)) + " missing." : ""; }
function jobsReady(G) { return G.P.jobs.filter(function (j) { return now(G) >= j.end; }); }
function pickUp(G) {
  var P = G.P, l = jobsReady(G), xp = 0, ev, n = 0; if (!l.length) return note(G, P.jobs.length ? "Not ready yet. " + cap(ITEM[P.jobs[0].r].many) + " in " + dur(P.jobs[0].end - now(G)) + "." : "Nothing is in the works.", "bad");
  l.forEach(function (j) { add(P, j.r, j.q, j.n); xp += REC[j.r].xp * j.n; n += j.n; }); P.jobs = P.jobs.filter(function (j) { return l.indexOf(j) < 0; }); bump(G, "craft", n); ev = badge(G, "craft"); if (P.cnt.craft >= 50) ev = ev.concat(badge(G, "craft50"));
  return note(G, "You made " + list(l.map(function (j) { return things(j.n, j.r, j.q); })) + ".", "timer").concat(gain(G, xp), ev);
}

// ---- The market and the tool shop ----------------------------------------------------------------------------------------------------------------------
function sell(G, key, amount) {
  var P = G.P, id = key.split(":")[0], q = +key.split(":")[1], n = Math.min(P.bag[key] || 0, amount), p, full, half, got; if (!n) return 0; p = price(G, id, q);
  full = clamp(30 - (P.day.sold[id] || 0), 0, n); half = n - full; got = full * p + half * Math.max(1, Math.floor(p / 2));   // after 30 of one thing in a day, the market pays half
  P.bag[key] -= n; if (!P.bag[key]) delete P.bag[key]; P.day.sold[id] = (P.day.sold[id] || 0) + n; bump(G, "sold", n); return got;
}
function sellOne(G, key) { var P = G.P, id = key.split(":")[0], had = P.bag[key] || 0, q = +key.split(":")[1], n = Math.min(had, P.sellBy || had); if (!n) return []; var c = sell(G, key, n), ev = earn(G, c); return note(G, "You sold " + things(n, id, q) + " for " + coins(c) + ". You have " + coins(P.coins) + "." + (P.day.sold[id] > 30 ? " The market has enough " + ITEM[id].many + " today, and pays half." : ""), "cash").concat(gain(G, c / 25), ev); }
// Everything that no order asks for.
function sellRest(G) {
  var P = G.P, keep = {}, total = 0, n = 0; P.orders.forEach(function (o) { for (var i in o.want) keep[i] = (keep[i] || 0) + o.want[i]; });
  bagKeys(P).slice().reverse().forEach(function (k) { var id = k.split(":")[0], spare = have(P, id) - (keep[id] || 0), m = Math.min(spare, P.bag[k]); if (id === "feather" || m <= 0) return; total += sell(G, k, m); n += m; });
  if (!n) return note(G, "There is nothing to sell, except what the neighbors asked for.", "bad"); var ev = earn(G, total); return note(G, "You sold " + count(n, "thing") + " for " + coins(total) + ". You have " + coins(P.coins) + ".", "cash").concat(gain(G, total / 25), ev);
}
function buyTool(G, id) {
  var P = G.P, s = by(D.TOOLS, id), l = P.up[id] || 0; if (!s) return []; if (l >= s[2].length) return note(G, "You already have that.", "bad"); if (P.coins < s[2][l]) return note(G, "That costs " + coins(s[2][l]) + ". You need " + (s[2][l] - P.coins) + " more.", "bad");
  P.coins -= s[2][l]; P.up[id] = l + 1; if (id === "can") P.plots.forEach(function (x) { if (x) x.w = 1; }); if (id === "crow") P.plots.forEach(function (x) { if (x) x.p = 1; }); dirty(G); if (PETS[id]) return askName(G, id, [snd("cash")]); return note(G, "You bought it: " + low(s[1]) + ". " + s[3], "cash");
}

// ---- The neighbors: orders and stories --------------------------------------------------------------------------------------------------------------------
function folk(P, id) { return P.folk[id] || (P.folk[id] = { h: 0, n: 0 }); }
function possible(G) {
  var P = G.P, ok = {}; D.CROPS.forEach(function (c) { if (c[3] <= P.level) ok[c[0]] = 1; }); P.animals.forEach(function (a) { if (!a.grown || a.grown < now(G)) ok[ANIMAL[a.k].gives] = 1; });
  if (P.cnt.walks) ["wildberry", "mushroom", "nut", "wildflower"].forEach(function (i) { ok[i] = 1; }); if (P.cnt.fish) ["perch", "trout"].forEach(function (i) { ok[i] = 1; }); if (P.cnt.fish && P.level >= 8) ok.carp = 1; if (P.cnt.fish && P.up.rod) ok.catfish = 1;
  D.RECIPES.forEach(function (r) { if (r[3] <= P.level && Object.keys(r[6]).every(function (i) { return ok[i]; })) ok[r[0]] = 1; }); return ok;
}
function newOrder(G) {
  var P = G.P, ok = possible(G), busy = P.orders.map(function (o) { return o.who; }), free = D.FOLK.filter(function (f) { return busy.indexOf(f.id) < 0; }), f = rng.pick(free.length ? free : D.FOLK), want = {}, all = Object.keys(ok), likes = f.likes.filter(function (i) { return ok[i]; }), kinds = P.level > 3 && rng() < 0.5 ? 2 : 1, value = (18 + P.level * 7) * (0.7 + rng() * 0.7), i, id, total = 0;
  for (i = 0; i < kinds; i++) { id = likes.length && rng() < 0.65 ? rng.pick(likes) : rng.pick(all); if (want[id]) continue; want[id] = clamp(Math.round(value / kinds / ITEM[id].price), 1, ITEM[id].kind === "crop" ? 9 : 4); total += want[id] * ITEM[id].price; }
  if (!P.cnt.orders && !P.orders.length) { f = D.FOLK[0]; want = { radish: 3 }; total = 15; }
  return { who: f.id, want: want, pay: Math.round(total * 1.7 + 6), xp: Math.round(5 + total / 9), ask: Math.floor(rng() * f.asks.length) };
}
function fill(G, i) {
  var P = G.P, o = P.orders[i], f = o && by(D.FOLK, o.who), p, q, pay, ev; if (!o) return []; if (!hasAll(P, o.want)) return note(G, f.name + " wants " + wants(o.want) + "." + missing(P, o.want), "bad");
  q = takeAll(P, o.want); pay = Math.round(o.pay * (1 + q * 0.25)); P.orders.splice(i, 1); P.nextOrder = Math.max(P.nextOrder, now(G) + mins(G, 3)); p = folk(P, o.who); p.h++; bump(G, "orders"); ev = earn(G, pay);
  if (P.cnt.orders >= 10) ev = ev.concat(badge(G, "order10")); if (P.cnt.orders >= 100) ev = ev.concat(badge(G, "order100"));
  return note(G, f.name + " pays " + coins(pay) + (q >= 1 ? ", with extra for the quality" : "") + ". " + count(p.h, "heart") + " with " + f.name + "." + (storyReady(P, f) ? " " + f.name + " would like to tell you something." : ""), "cash").concat([say(P.cnt.orders % 5 === 3 ? me(P, f.praise) : rng.pick(f.thanks), o.who)], gain(G, o.xp), ev);
}
// Who asked for this, and does not have it yet: ", Opal asked for it".
function asked(P, id) { var l = P.orders.filter(function (o) { return o.want[id] && have(P, id) < o.want[id]; }).map(function (o) { return by(D.FOLK, o.who).name; }); return l.length ? ", " + list(l.filter(function (n, i) { return l.indexOf(n) === i; })) + " asked for it" : ""; }
function give(G, id) {
  var P = G.P, t = by(D.TOWN, id), ev; if (!t) return []; if (P.town[id]) return note(G, t[3], "good"); if (P.coins < t[2]) return note(G, "That costs " + coins(t[2]) + ". You need " + comma(t[2] - P.coins) + " more.", "bad");
  P.coins -= t[2]; P.town[id] = today(G); dirty(G); ev = badge(G, "town"); if (D.TOWN.every(function (x) { return P.town[x[0]]; })) ev = ev.concat(badge(G, "townall")); return note(G, "You gave the town something: " + low(t[1]) + ". " + t[3], "fanfare").concat(gain(G, 50 + t[2] / 100), ev);
}
function skip(G, i) { var P = G.P, o = P.orders[i]; if (!o) return []; P.orders.splice(i, 1); P.nextOrder = Math.max(P.nextOrder, now(G) + mins(G, 5)); dirty(G); return note(G, "You tell " + by(D.FOLK, o.who).name + " that you can't do that now. That is all right.", "page"); }
function storyReady(P, f) { var x = folk(P, f.id); return x.n < f.story.length && x.h >= f.story[x.n][0]; }
function allTold(P) { return D.FOLK.every(function (f) { return folk(P, f.id).n >= f.story.length; }); }
function node(G, n, before, after) { var P = G.P; P.node = n; dirty(G); go(G, "node", { news: news(G) }); return (before || []).concat(sayNode(n), after || []); }
function sayNode(n) { return n.text.map(function (t) { return t[0] === "sound" ? { after: t[1] } : say(t[1], t[0]); }); }
function talk(G, id) { var f = by(D.FOLK, id), c = f && storyReady(G.P, f) && f.story[folk(G.P, id).n]; if (!c) return []; return node(G, { title: f.name + " comes by", who: id, text: [[id, c[1]]], opts: [[c[2], "reply:0"], [c[4], "reply:1"]] }, [{ hush: true }]); }
function doIt(G, tok) {
  var P = G.P, n = P.node; if (!n || G.page.id !== "node" || !n.opts.some(function (o) { return o[1] === tok; })) return [];
  if (tok === "end") { P.node = null; dirty(G); if (allTold(P) && !P.bell) return finale(G); return home(G); }
  if (tok === "ring") { P.bell = P.bell || today(G); return node(G, { title: "The bell rings", who: "bell", text: [["sound", "townbell"]].concat(copy(D.FINALE2)), opts: [["Dance until the stars come out", "end"]] }, [{ hush: true }], badge(G, "bell").concat(P.cnt.bell ? [] : (bump(G, "bell"), earn(G, 1000)), [{ after: "dance" }])); }
  var id = n.who, f = by(D.FOLK, id), x = folk(P, id), c = f.story[x.n]; if (!c) return home(G); x.n++; x.h++; dirty(G);
  return node(G, { title: "With " + f.name, who: id, text: [[id, c[tok === "reply:0" ? 3 : 5]]], opts: [[allTold(P) && !P.bell ? "The whole town is walking to the town hall. Go, too" : "Back to work", "end"]] }, [{ hush: true }, snd("good")], gain(G, 12 + x.n * 8));
}
function finale(G) { return node(G, { title: "Noon", who: "bell", text: copy(D.FINALE).map(function (t) { return [t[0], me(G.P, t[1])]; }), opts: [["Stand next to Junie, like a tree", "ring"]] }, [{ hush: true }]); }

// ---- Today: the gift box, the fair, the farm dog -------------------------------------------------------------------------------------------------------------
function openGift(G) {
  var P = G.P, t, r = rng(), ev = []; if (P.day.gift) return note(G, "You opened the gift box today. There is a new one tomorrow.", "bad"); P.day.gift = true; P.days++;
  if (r < 0.45) { var c = 15 + P.level * 6; t = coins(c); ev = earn(G, c); } else if (r < 0.65) { P.compost += 6; t = "6 compost"; } else if (r < 0.8 && P.animals.length) { P.feed += 10; t = "10 feed"; } else { var id = rng.pick(D.CROPS.filter(function (x) { return x[3] <= P.level + 3; }))[0]; add(P, id, 2, 3); t = things(3, id, 2); }
  if (P.up.dog) { var d = rng.pick(D.DOG); add(P, d[0], 0, 1 + Math.floor(rng() * 2)); t += ". And your dog, " + petName(P, "dog") + ", " + d[1]; }
  dirty(G); if (P.days >= 7) ev = ev.concat(badge(G, "days7")); return note(G, "In the gift box, you find " + t + ". This is your morning number " + P.days + ".", "gift").concat(P.up.dog ? [{ after: "dog" }] : [], ev);
}
function fairItems(P, f) { return bagKeys(P).filter(function (k) { return ITEM[k.split(":")[0]].kind === f.kind && k.indexOf("boot") !== 0; }); }
function bring(G, key) {
  var P = G.P, f = fairOf(G), ks = key === "all" ? fairItems(P, f) : [key], n = 0, ev = []; if (f.n >= f.goal) return note(G, "You already won the ribbon this month.", "bad");
  ks.forEach(function (k) { if (ITEM[k.split(":")[0]].kind !== f.kind) return; var m = Math.min(P.bag[k] || 0, key === "all" ? f.goal - f.n - n : Math.min(P.sellBy || 1e9, f.goal - f.n)); if (m <= 0) return; P.bag[k] -= m; if (!P.bag[k]) delete P.bag[k]; n += m; });
  if (!n) return note(G, "The fair wants " + f.words + ". You have nothing like that now.", "bad"); P.fair.n += n; dirty(G); if (P.fair.n < f.goal) return note(G, "You brought " + count(n, "thing") + ". That makes " + P.fair.n + " of " + f.goal + ".", "bag");
  var c = 100 + P.level * 25; P.ribbons[f.m] = f.goal && today(G).slice(0, 4); ev = badge(G, "ribbon"); if (Object.keys(P.ribbons).length === 12) ev = ev.concat(badge(G, "ribbons")); return note(G, "You won the blue ribbon of " + low(f.name) + ", and " + coins(c) + "!", "fanfare").concat(earn(G, c), gain(G, 20 + P.level * 4), ev);
}

// ---- Gifts from farm to farm: a code that carries the gift. Nothing goes over the internet -----------------------------------------------------------------------------
var ABC = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ", GROUPS = [D.CROPS, D.THINGS, D.RECIPES];
function codeOf(id, q, n) {   // kind 2 bits, number 6, quality 2, amount 4, random 16: 30 bits, and 15 to check it
  var g = 0, i = -1; GROUPS.forEach(function (l, k) { l.forEach(function (x, j) { if (x[0] === id) { g = k; i = j; } }); }); var v = ((((g * 64 + i) * 4 + q) * 16 + n) * 65536) + Math.floor(rng() * 65536), c = hash("farm" + v) % 32768, s = "", k;
  v = (v ^ (c * 32768 + c)) >>> 0; for (k = 0; k < 6; k++) { s = ABC[v % 32] + s; v = Math.floor(v / 32); } for (k = 0; k < 3; k++) { s += ABC[c % 32]; c = Math.floor(c / 32); } return s.slice(0, 3) + "-" + s.slice(3, 6) + "-" + s.slice(6);
}
function readCode(s) {
  s = String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); if (s.length !== 9) return null; var v = 0, c = 0, k, d; for (k = 0; k < 6; k++) { d = ABC.indexOf(s[k]); if (d < 0) return null; v = v * 32 + d; } for (k = 8; k > 5; k--) { d = ABC.indexOf(s[k]); if (d < 0) return null; c = c * 32 + d; }
  v = (v ^ (c * 32768 + c)) >>> 0; if (hash("farm" + v) % 32768 !== c) return null; var r = Math.floor(v / 65536), n = r % 16, q, i, g; r = Math.floor(r / 16); q = r % 4; r = Math.floor(r / 4); i = r % 64; g = Math.floor(r / 64); if (!GROUPS[g] || !GROUPS[g][i] || q > 2 || !n) return null; return { id: GROUPS[g][i][0], q: q, n: n, code: s };
}
function spell(c) { return c.replace(/-/g, "").split("").join(", "); }
function send(G, key) { var P = G.P, id = key.split(":")[0], q = +key.split(":")[1], n = Math.min(P.bag[key] || 0, P.sellBy || 15, 15), c; if (!n) return []; P.bag[key] -= n; if (!P.bag[key]) delete P.bag[key]; c = codeOf(id, q, n); P.lastCode = { c: c, t: things(n, id, q) }; bump(G, "sent"); go(G, "code"); return [{ hush: true }, snd("gift"), say("The gift is wrapped: " + P.lastCode.t + ". The code is: " + spell(c) + ".")].concat(badge(G, "gift")); }
// The code of the developers is not in here, only its fingerprint. It fills the farm up to 200 million coins.
function isDeveloper(s) { s = String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); return s.length > 9 && [hash("farm life one " + s), hash(s + " two"), hash("three " + s.split("").reverse().join(""))].join("-") === "3300256582-2804942850-3200842436"; }
function redeem(G, s) { var P = G.P, r = readCode(s); if (isDeveloper(s)) { P.coins = Math.max(P.coins, DEVELOPER); dirty(G); return note(G, "Welcome, developer! You have " + coins(P.coins) + ".", "fanfare").concat(badge(G, "rich")); } if (!r) return note(G, "That is not a gift code. It has nine letters and numbers.", "bad"); if (P.codes[r.code]) return note(G, "You opened that gift already.", "bad"); P.codes[r.code] = 1; add(P, r.id, r.q, r.n); dirty(G); return note(G, "You open the gift. It is " + things(r.n, r.id, r.q) + "!", "gift").concat(badge(G, "gift")); }

// ---- Going outside: the live parts ------------------------------------------------------------------------------------------------------------------------------------
function outside(G, k) {
  var P = G.P, S = G.S, o = { level: S.level, noRush: S.noRush, known: P.known }, L; if (k === "walk") { o.basket = P.up.basket || 0; o.bunny = P.level >= 4 && P.bunnyDay !== today(G) && rng() < 0.22; L = K.walk(o); } else if (k === "pond") { o.rod = P.up.rod || 0; L = K.pond(o); }
  else { if (!P.animals.length) return note(G, "You have no animals yet.", "bad"); o.animals = P.animals.map(function (a) { return { id: a.id, name: a.name, sound: a.k + (isBaby(G, a) ? "_b" : "") }; }); L = K.home(o); }
  L.weather = weather(G); go(G, "live"); G.live = L; var first = !P.tips["live" + k]; P.tips["live" + k] = 1; dirty(G);
  return [{ hush: true }, say(first ? K.HELP[k] : k === "walk" ? "You walk into the forest." : k === "pond" ? "You sit down at the pond. Press Space to throw your line." : "Time to call the animals home.")];
}
function finish(G) {
  var P = G.P, L = G.live, got = Object.keys(L.got), n = 0, t, ev = [], back; G.live = null;
  if (L.k === "home") { var l = P.animals.filter(function (a) { return L.got[a.id]; }), more = 0; l.forEach(function (a) { if (canBrush(G, a)) { a.love = Math.min(10, a.love + 1); a.brushed = now(G); more++; } }); go(G, "barn"); bump(G, "homes"); return note(G, count(L.right, "animal") + " came when you called" + (L.missed ? ", and the rest followed" : "") + "." + (more ? " " + count(more, "of them has", "of them have") + " one more heart for you." : ""), "good").concat(gain(G, 4 + L.right)); }
  got.forEach(function (id) { add(P, id, 0, L.got[id]); n += L.got[id]; }); back = L.k; go(G, "outside");
  if (back === "walk") {
    bump(G, "walks"); t = got.length ? "You come home with " + wants(L.got) + "." : "You come home with muddy boots and a clear head."; ev = badge(G, "walk"); if (!L.missed) { t += " You did not miss a thing."; ev = ev.concat(badge(G, "clean")); }
    if (L.bunny) { P.bunnyDay = today(G); ev = ev.concat(badge(G, "lost")); if (P.animals.length < room(P) - (P.nest ? 2 : 0)) { var a = newAnimal(G, "rabbit", true, rng() < 0.1); a.fresh = 1; P.animals.push(a); t += " The lost bunny stays with you. Its name is " + a.name + ", and you can give it another one."; ev = ev.concat(seenCoat(G, [a])); } else { t += " Junie gives the lost bunny a home, and pays you 60 coins."; ev = ev.concat(earn(G, 60)); } }
  } else { var f = n - (L.got.boot || 0); bump(G, "fish", f); t = got.length ? "You pack up. In your bucket: " + wants(L.got) + "." : "The fish were smarter today. But it was nice and quiet."; if (f) ev = badge(G, "fish"); if (L.got.goldfish) ev = ev.concat(badge(G, "golden")); }
  return note(G, t, got.length ? "bag" : "page").concat(gain(G, 3 + n * 1.5), ev);
}
function tick(G, dt, busy) { var L = G.live; if (!L) return []; var ev = K.tick(L, dt, busy); return L.over && !busy ? ev.concat(finish(G)) : ev; }
function liveKey(G, k) { var L = G.live; if (k === "escape") return [{ hush: true }].concat(finish(G)); return K.key(L, k, function (id) { return ITEM[id].one; }); }

// ---- Pages ------------------------------------------------------------------------------------------------------------------------------------------------------------------
function go(G, id, extra) { G.page = Object.assign({ id: id }, extra || {}); G.pv++; G.live = null; return []; }
function news(G) { var n = G.news.slice(-6); G.news = []; return n; }
// Says what happened, writes it at the top of the page you are on, and stays there.
function note(G, t, sound) { G.page.note = t; G.pv++; return [{ hush: true }, snd(sound || "good"), say(t)]; }
function B(label, act, key, main, desc) { if (key && key.length === 1 && label.toUpperCase().indexOf(key.toUpperCase() + ". ") !== 0) label = key.toUpperCase() + ". " + label; return { t: "button", label: label, act: act, key: key || null, main: !!main, desc: desc || null }; }
function X(s) { return { t: "text", text: s }; }
function locked(t) { return [snd("bad"), help(t)]; }
function start(G) { var cur = G.store.current && G.store.players[G.store.current]; if (cur && !cur.pin && G.S.stay) return signedIn(G, cur); return signin(G); }
function farmers(G) { var l = G.store.last; return Object.keys(G.store.players).sort(function (a, b) { return (b === l) - (a === l); }); }   // the last one is first, so Enter signs in
function signin(G, t) { G.P = null; go(G, "signin", { note: t || "" }); var n = farmers(G).length; return [{ hush: true }, G.S.music ? { track: "theme" } : { track: null }, say((t ? t + " " : "") + "Welcome to Farm Life. " + (n ? "Choose your farm to sign in, or start a new one." : "Start a new farm to begin."))]; }
function taken(G, nm, but) { return Object.keys(G.store.players).some(function (k) { return k !== but && G.store.players[k].name.toLowerCase() === nm.toLowerCase(); }) ? "Somebody called " + nm + " already has a farm here. Choose another name." : ""; }
function arrive(G, hi) {
  var ev = settleTime(G), P = G.P, f = fields(G), b = barn(G), l = [], w = D.WEATHER[weather(G)]; seenNow(G); if (!P.gave) { P.gave = 1; hi += " There is a present for your farm: " + coins(START) + "!"; dirty(G); }
  if (!P.farm && !P.tips.farm) { P.tips.farm = 1; dirty(G); hi += " Your farm has no name yet. To give it one, press Y, or the button You and your farm."; }
  if (f.ready) l.push(count(f.ready, "field is", "fields are") + " ready to harvest"); if (b.ready) l.push(count(b.ready, "animal has", "animals have") + " something for you"); if (jobsReady(G).length) l.push("the workshop is done");
  return home(G, hi + " " + w + (l.length ? " " + cap(list(l)) + "." : "")).concat(P.bell ? [snd("townbell", 0, 0.7)] : [snd("rooster", -0.4, 0.5)], ev);
}
function home(G, t) { go(G, "home", { note: t || "", news: news(G) }); return [{ hush: true }, { track: null }, say(t || farmName(G.P) + ". " + coins(G.P.coins) + ".")]; }
function hello(P) { return [say(me(P, "There you are! You must be the {granddaughter}. I am Opal, from the next farm. Your grandmother left you this place. It is a little wild. So was she."), "opal"), say("Everything here grows in real time, also when you are away. Radishes need only two minutes. So let us begin with those.", "opal"), say("Press N. That always brings you to the next thing to do.", "opal")]; }
// The next useful thing: one key for the whole farm.
function next(G) {
  var P = G.P, f = fields(G), b = barn(G), i, s = D.FOLK.filter(function (x) { return storyReady(P, x); })[0];
  if (P.node) return ["Go on: " + low(P.node.title), "resume"]; if (allTold(P) && !P.bell) return ["The whole town is walking to the town hall", "finale"];
  if (P.cnt.harvest && !P.day.gift) return ["Open today's gift box", "gift"]; if (f.ready) return ["Harvest " + count(f.ready, "field"), "harvest"]; for (i = 0; i < P.orders.length; i++) if (hasAll(P, P.orders[i].want)) return ["Bring " + by(D.FOLK, P.orders[i].who).name + " " + wants(P.orders[i].want), "fill:" + i];
  if (s) return [s.name + " would like to tell you something", "talk:" + s.id]; if ((i = unnamed(P))) return ["Choose a name for your " + (PETS[i] ? PETS[i].one : "new " + whatIs(G, i)), "name:" + i]; if (f.empty && P.last && P.coins >= CROP[P.last].cost && P.cnt.plant > 8) return ["Plant " + count(f.empty, "empty field") + ". Choose the seeds", "plantpage"]; if (f.empty) return ["Plant something in " + count(f.empty, "empty field"), "plantpage"];
  if (f.dry) return ["Water " + count(f.dry, "thirsty field"), "water"]; if (f.weeds) return ["Pull the weeds in " + count(f.weeds, "field"), "weed"]; if (f.unfed && P.compost) return ["Spread compost", "compost"]; if (b.ready) return ["Collect from " + count(b.ready, "animal"), "collect"]; if (jobsReady(G).length) return ["Pick up what you made in the workshop", "pickup"];
  if (b.hungry && P.feed) return ["Feed " + count(b.hungry, "hungry animal"), "feed"]; if (b.brush) return ["Brush " + count(b.brush, "animal"), "brush"]; if (P.coins < 15 && bagKeys(P).length) return ["Sell something at the market", "market"]; return ["Take a walk in the forest", "walk"];
}
function homeView(G) {
  var P = G.P, p = G.page, n = next(G), f = fields(G), b = barn(G), fair = fairOf(G), ch = P.day.chores.filter(function (c) { return c.done; }).length, fillable = P.orders.filter(function (o) { return hasAll(P, o.want); }).length, x = function (l) { l = l.filter(Boolean); return l.length ? ": " + l.join(", ") : ""; };
  return { id: "home", title: farmName(P), lines: [p.note, P.name + ", " + low(rank(P)) + ", level " + P.level + ". " + coins(P.coins) + ". " + comma(need(P.level) - P.xp) + " points to the next level.", D.WEATHER[weather(G)]].concat(p.news || []).filter(Boolean), items: [
    B("Next: " + low(n[0]), "next", "n", true), B("Fields" + x([f.ready && f.ready + " ready", f.grows && f.grows + " growing", f.empty && f.empty + " empty"]), "fields", "1"), B("Barn" + x([P.animals.length ? count(P.animals.length, "animal") : "no animals yet", b.ready && b.ready + " with something for you", b.hungry && b.hungry + " hungry"]), "barn", "2"),
    B("Workshop" + x([jobsReady(G).length && "something is done", P.jobs.length && P.jobs.length + " of " + benches(P) + " tables busy"]), "work", "3"), B("Market: sell what you have", "market", "4"), B("Neighbors" + x([count(P.orders.length, "order"), fillable && fillable + " you can fill now"]), "orders", "5"), B("Outside: the forest and the pond", "outside", "6"),
    B("Today" + x([P.day.gift ? "" : "a gift box", ch + " of " + P.day.chores.length + " chores done", low(fair.name)]), "today", "7"), B("Tool shop", "shop", "8"), B("Your notebook: bag, badges, stories and more", "book", "9"), B("Gifts from farm to farm", "gifts", "g"),
    B("You and your farm: names, character, PIN", "about", "y"), B("Save your progress", "save", "v"), B("Settings", "settings", "s"), B("Help", "help", "h"), B("Sign out", "signout", "o")].concat(G.plat.canQuit ? [B("Save and quit", "quit", "q")] : []) };
}
function amount(P) { return { t: "choose", label: "How many at once", options: [["1", "1"], ["5", "Up to 5"], ["10", "Up to 10"], ["0", "All of them"]], value: String(P.sellBy), act: "sellby" }; }
function bagLine(P) { var k = bagKeys(P); return k.length ? "In your bag: " + list(k.map(function (x) { var y = x.split(":"); return things(P.bag[x], y[0], +y[1]); })) + "." : "Your bag is empty."; }
function page(id, title, G, lines, items, back) { return { id: id, title: title, lines: [G.page.note || ""].concat(lines).filter(Boolean), items: items.filter(Boolean).concat([B("Back", back, "b")]), back: back }; }
function view2(G) {
  var p = G.page, P = G.P, items = [], ids = farmers(G);
  switch (p.id) {
    case "signin": ids.forEach(function (id) { var x = G.store.players[id]; items.push(B("Sign in to " + place(x) + ", level " + x.level + (x.pin ? ", with a PIN" : ""), "signin:" + id, null, !items.length)); }); items.push(B("Start a new farm", "newplayer", "n", !items.length)); if (ids.length) items.push(B("Remove a farm", "removeplayers")); items.push(B("Settings", "settings", "s"), B("Help", "help", "h")); if (G.plat.canQuit) items.push(B("Quit", "quit", "q"));
      return { id: "signin", title: "Farm Life: sign in", lines: [p.note || "", "A quiet farm that grows in real time. Your progress is saved by itself, on this device, under your name."].filter(Boolean), items: items };
    case "pin": { var x = G.store.players[p.who]; return { id: "pin", title: "Sign in to " + place(x), lines: [p.note || "Type your PIN, then press Enter."], items: [{ t: "entry", id: "pin", label: "PIN", secret: true, submit: "pinok" }, B("Sign in", "pinok", null, true), B("Back", "signinpage")], back: "signinpage" }; }
    // A new farm: one question on each page.
    case "newplayer": return { id: "newplayer", title: "New farm: your name", lines: [p.note || "What is your name? Type it, then press Enter."], items: [{ t: "entry", id: "name", label: "Your name", value: p.v.name, submit: "newfarm" }, B("Next", "newfarm", null, true), B("Back", "signinpage")], back: "signinpage" };
    case "newfarm": return { id: "newfarm", title: "New farm: its name", lines: ["Hello, " + p.v.name + "! What is the name of your farm? You can leave it empty, and choose one later."], items: [{ t: "entry", id: "farm", label: "Name of your farm", value: p.v.farm, submit: "newwho" }, B("Next", "newwho", null, true), B("Back", "newplayer")], back: "newplayer" };
    case "newwho": return { id: "newwho", title: "New farm: who are you?", lines: ["Who are you on your farm? The neighbors talk about you that way, and you look that way in the pictures."], items: Object.keys(WHO).map(function (w, i) { return B(WHO[w], "newpin:" + w, String(i + 1), p.v.me ? p.v.me === w : !i); }).concat([B("Back", "newfarm", "b")]), back: "newfarm" };
    case "newpin": return { id: "newpin", title: "New farm: a PIN?", lines: ["With a PIN, only you can sign in to your farm. You do not need one. Leave it empty, and press Enter."], items: [{ t: "entry", id: "pin", label: "PIN (you may leave it empty)", secret: true, submit: "create" }, B("Open the gate", "create", null, true), B("Back", "newwho")], back: "newwho" };
    case "remove": ids.forEach(function (id) { items.push(B("Remove " + place(G.store.players[id]), "askremove:" + id)); }); items.push(B("Back", "signinpage", null, true)); return { id: "remove", title: "Remove a farm", lines: ["Everything on that farm will be deleted."], items: items, back: "signinpage" };
    case "askremove": { var y = G.store.players[p.who]; return { id: "askremove", title: "Remove " + place(y) + "?", lines: ["This cannot be undone."].concat(p.note ? [p.note] : []), items: (y.pin ? [{ t: "entry", id: "pin", label: "PIN of " + y.name, secret: true, submit: "doremove" }] : []).concat([B("No, keep it", "removeplayers", null, true), B("Yes, remove it", "doremove")]), back: "removeplayers" }; }
    case "home": return homeView(G);
    case "live": return liveView(G);
    case "node": return nodeView(G);
    case "fields": { var f = fields(G); return page("fields", "Fields", G, [count(P.plots.length, "field") + ". " + count(P.compost, "compost", "compost") + ". " + coins(P.coins) + "."], [B("Plant" + (f.empty ? ": " + count(f.empty, "empty field") : ""), "plantpage", "p", !f.ready && !!f.empty), P.last ? B("Plant " + CROP[P.last].many + " again", "plant:" + P.last, "a") : B("Plant radishes", "plant:radish", "a"), B("Harvest" + (f.ready ? ": " + count(f.ready, "field is", "fields are") + " ready" : ": nothing ready yet"), "harvest", "h", !!f.ready), B("Water" + (f.dry ? ": " + f.dry + " thirsty" : ""), "water", "w"), B("Pull weeds" + (f.weeds ? ": in " + count(f.weeds, "field") : ""), "weed", "d"), B("Spread compost" + (f.unfed ? ": " + f.unfed + " without it" : ""), "compost", "c")].concat(groups(G).map(X)), "home"); }
    case "plant": { var l = D.CROPS.filter(function (c) { return c[3] <= P.level; }).reverse(), after = D.CROPS.filter(function (c) { return c[3] > P.level; })[0]; return page("plant", "Choose seeds", G, [count(fields(G).empty, "empty field") + ". " + coins(P.coins) + ". Every field gives three of what you plant."], [{ t: "check", label: "Fill all empty fields at once", value: P.fillAll, act: "fillall" }].concat(l.map(function (c, i) { var o = CROP[c[0]]; return B(cap(o.many) + ": " + coins(o.cost) + " a field, " + dur(mins(G, o.min)) + (inSeason(G, o.id) ? ", in season" : "") + (o.id === P.day.hot ? ", the market pays double today" : "") + asked(P, o.id), "plant:" + o.id, i < 9 ? String(i + 1) : null, !i); }), after ? [X("On level " + after[3] + ", you get seeds for " + after[2] + ".")] : []), "fields"); }
    case "barn": { var b = barn(G); return page("barn", "Barn", G, [count(P.animals.length, "animal") + ", room for " + room(P) + ". " + P.feed + " feed.", P.nest ? "There is a nest for " + an(ANIMAL[P.nest.k].baby) + ": " + dur(P.nest.end - now(G)) + "." : ""], [B("Collect" + (b.ready ? ": " + b.ready + " have something for you" : ": nothing yet"), "collect", "c", !!b.ready), B("Feed everybody" + (b.hungry ? ": " + b.hungry + " hungry" : ""), "feed", "f", !b.ready && !!b.hungry), B("Brush everybody" + (b.brush ? ": " + b.brush + " would like that" : ""), "brush", "r"), B("Call the animals home: play by ear", "callhome", "h"), B("Buy 10 feed for 12 coins", "buyfeed", "k"), have(P, "wheat") ? B("Turn a bundle of wheat into 8 feed. You have " + have(P, "wheat"), "mill", "w") : null, B("Buy an animal", "animals", "a", !P.animals.length)].concat(P.animals.map(function (a) { return B(a.name + ", " + kindName(G, a) + ", " + count(a.love, "heart") + ", " + animalText(G, a), "animal:" + a.id); })).concat(["dog", "cat"].filter(function (k) { return P.up[k]; }).map(function (k) { return B(petName(P, k) + ", your " + PETS[k].one, "petpage:" + k); })), "home"); }
    case "naming": if (!named(P, p.who)) return page("naming", "Barn", G, ["That animal is not here."], [], "barn"); return page("naming", "A name for your " + (PETS[p.who] ? PETS[p.who].one : "new " + whatIs(G, p.who)), G, ["This is " + nameOf(P, p.who) + (PETS[p.who] ? "" : ", " + an(kindName(G, by(P.animals, p.who)))) + ". Type another name, or keep this one."], [{ t: "entry", id: "name", label: "Name", value: nameOf(P, p.who), max: 20, submit: "named:" + p.who }, B("This is the name", "named:" + p.who, null, true)], "barn");
    case "petpage": { var pk = PETS[p.who]; return page("petpage", petName(P, pk.id), G, [petName(P, pk.id) + " is your " + pk.one + ". " + by(D.TOOLS, pk.id)[3]], [B("Pet " + petName(P, pk.id), "cuddle:" + pk.id, "p", true), B("Listen to " + petName(P, pk.id), "listen:" + pk.id, "l"), { t: "entry", id: "name", label: "New name", value: petName(P, pk.id), max: 20, submit: "rename:" + pk.id, later: true }, B("Change the name", "rename:" + pk.id)], "barn"); }
    case "about": return page("about", "You and your farm", G, ["Change what you like, then save it. Your coins, fields and animals stay as they are."], [{ t: "entry", id: "farm", label: "Name of your farm", value: P.farm, submit: "aboutok" }, { t: "entry", id: "name", label: "Your name", value: P.name, submit: "aboutok", later: true }, { t: "choose", label: "Who you are on your farm", options: Object.keys(WHO).map(function (w) { return [w, WHO[w]]; }), value: P.me, act: "me" },
      { t: "entry", id: "pin", label: P.pin ? "New PIN (leave it empty to keep the old one)" : "PIN for signing in (you may leave it empty)", secret: true, submit: "aboutok", later: true }, B("Save the changes", "aboutok", null, true), P.pin ? B("Take the PIN away", "nopin") : null], "home");
    case "animals": return page("animals", "Buy an animal", G, [coins(P.coins) + ". " + count(P.animals.length, "animal") + ", room for " + room(P) + "."], D.ANIMALS.map(function (a, i) { var o = ANIMAL[a[0]], g = ITEM[o.gives]; return o.level <= P.level ? B(cap(an(o.one)) + ", " + coins(o.price) + ". Gives " + an(g.one) + " every " + dur(mins(G, o.min)), "buy:" + o.id, String(i + 1), !i) : X(cap(o.many) + " come on level " + o.level + "."); }), "barn");
    case "animal": { var a = by(P.animals, p.who); if (!a) return page("animal", "Barn", G, ["That animal is not here."], [], "barn"); var k = ANIMAL[a.k]; return page("animal", a.name, G, [cap(an(kindName(G, a))) + ", " + count(a.love, "heart") + " of 10, " + animalText(G, a) + ".", a.love >= 8 ? "Everything from " + a.name + " is excellent." : a.love >= 4 ? "Everything from " + a.name + " is good. From eight hearts, it is excellent." : "From four hearts, everything from " + a.name + " is good."], [B("Brush and pet " + a.name, "pet:" + a.id, "p", true), B("Listen to " + a.name, "listen:" + a.id, "l"), isBaby(G, a) ? null : B("Have a little " + k.baby, "breed:" + a.id, "h"), { t: "entry", id: "name", label: "New name", value: a.name, max: 20, submit: "rename:" + a.id, later: true }, B("Change the name", "rename:" + a.id), B("Find a new home for " + a.name, "askgive:" + a.id)], "barn"); }
    case "askgive": { var z = by(P.animals, p.who); return { id: "askgive", title: "A new home for " + z.name + "?", lines: ["A kind family will take " + z.name + ", and gives you " + coins(Math.round(ANIMAL[z.k].price / 2)) + "."], items: [B("No, " + z.name + " stays", "animal:" + z.id, null, true), B("Yes, say goodbye", "give:" + z.id)], back: "animal:" + z.id }; }
    case "work": { var rs = D.RECIPES.filter(function (r) { return r[3] <= P.level; }).reverse(), nx = D.RECIPES.filter(function (r) { return r[3] > P.level; }).sort(function (q, r) { return q[3] - r[3]; })[0], rd = jobsReady(G).length; return page("work", "Workshop", G, [count(benches(P), "work table") + "."].concat(P.jobs.map(function (j) { return cap(things(j.n, j.r, j.q)) + ": " + (now(G) >= j.end ? "done." : "ready in " + dur(j.end - now(G)) + "."); })), [B("Pick up what is done" + (rd ? "" : ": nothing yet"), "pickup", "u", !!rd), { t: "choose", label: "How many at once", options: [["1", "1"], ["2", "Up to 2"], ["3", "Up to 3"], ["5", "Up to 5"], ["10", "Up to 10"]], value: String(P.batch), act: "batch" }].concat(rs.map(function (r, i) { var o = REC[r[0]]; return B(cap(an(o.one)) + ": " + wants(o.needs) + ". " + dur(mins(G, o.min)) + ". " + (hasAll(P, o.needs) ? "You have everything" : "Not enough yet") + asked(P, o.id), "craft:" + o.id, i < 9 ? String(i + 1) : null, !rd && !i); }), nx ? [X("On level " + nx[3] + ", you learn to make " + nx[2] + ".")] : []), "home"); }
    case "market": { var ks = bagKeys(P); return page("market", "Market", G, ["Today, the market pays double for " + ITEM[P.day.hot].many + ". You have " + coins(P.coins) + "."], [ks.length ? B("Sell everything that no neighbor asked for", "sellrest", "a", true) : X("Your bag is empty."), ks.length ? amount(P) : null].concat(ks.map(function (k, i) { var c = k.split(":"); return B(cap(things(P.bag[k], c[0], +c[1])) + ", " + coins(price(G, c[0], +c[1])) + " each", "sell:" + k, i < 9 ? String(i + 1) : null); })), "home"); }
    case "orders": D.FOLK.forEach(function (f) { if (storyReady(P, f)) items.push(B(f.name + " would like to tell you something", "talk:" + f.id, "t", true)); }); P.orders.forEach(function (o, i) { var f = by(D.FOLK, o.who), ok = hasAll(P, o.want); items.push(X(f.name + ": " + f.asks[o.ask % f.asks.length])); items.push(B(f.name + " wants " + wants(o.want) + ", for " + coins(o.pay) + ". " + (ok ? "You have it. Bring it now" : "You have " + list(Object.keys(o.want).map(function (w) { return Math.min(have(P, w), o.want[w]) + " of " + o.want[w]; }))), "fill:" + i, String(i + 1), ok)); items.push(B("Say no to " + f.name + " this time", "skip:" + i)); }); if (P.orders.length < orderMax(P)) items.push(X("The next order comes in " + dur(Math.max(1000, P.nextOrder - now(G))) + "."));
      items.push(B("Give something to the town: " + Object.keys(P.town).length + " of " + D.TOWN.length, "town", "g"));
      return page("orders", "Neighbors", G, ["Orders pay much more than the market, and every one brings you a heart."], items, "home");
    case "town": return page("town", "For the town", G, ["You have " + coins(P.coins) + "."], D.TOWN.map(function (t, i) { return P.town[t[0]] ? B(t[1] + ": it is there, thanks to you", "townbuy:" + t[0], String(i + 1)) : B(t[1] + ": " + coins(t[2]), "townbuy:" + t[0], String(i + 1), !i); }), "orders");
    case "outside": return page("outside", "Outside", G, [D.WEATHER[weather(G)], "These are played live, by ear. Headphones help."], [B("Walk in the forest, and gather what you hear", "walk", "1", true), B("Fish at the pond", "pond", "2"), P.animals.length ? B("Call the animals home", "callhome", "3") : null, B("Learn the sounds", "sounds", "4")], "home");
    case "sounds": return { id: "sounds", title: "Learn the sounds", lines: ["Press one to hear it."], items: FLS.GUIDE.map(function (g, i) { return B(g[1], "hear:" + i, null, !i); }).concat(D.ANIMALS.map(function (a, i) { return B("The voice of " + an(a[1]), "hear:" + (FLS.GUIDE.length + i)); }), [B("Back", "outside", "b")]), back: "outside" };
    case "today": { var fr = fairOf(G), won = fr.n >= fr.goal; return page("today", "Today", G, [MONTHS[month(G) - 1] + " " + new Date(now(G)).getDate() + ". " + D.WEATHER[weather(G)], "In season now: " + list(D.CROPS.filter(function (c) { return c[3] <= P.level + 5 && inSeason(G, c[0]); }).map(function (c) { return c[2]; })) + "."], [B(P.day.gift ? "The gift box is empty. There is a new one tomorrow" : "Open the gift box", "gift", "g", !P.day.gift)].concat(P.day.chores.map(function (c) { return X("Chore: " + low(choreText(c)) + ". " + (c.done ? "Done." : choreDone(P, c) + " of " + c.n + ".")); }), [X(fr.name + ", all " + MONTHS[fr.m - 1] + ". They want " + fr.words + ". " + (won ? "You won the blue ribbon." : fr.n + " of " + fr.goal + ".")), won ? null : B("Bring what you have to the fair", "bring:all", "f"), won ? null : B("Choose what to bring", "fair", "c")]), "home"); }
    case "fair": { var fa = fairOf(G), fi = fairItems(P, fa); return page("fair", fa.name, G, ["They want " + fa.words + ". " + fa.n + " of " + fa.goal + "."], [fi.length ? amount(P) : X("You have nothing like that now.")].concat(fa.n >= fa.goal ? [X("You won the blue ribbon.")] : fi.map(function (k, i) { var c = k.split(":"); return B(cap(things(P.bag[k], c[0], +c[1])), "bring:" + k, i < 9 ? String(i + 1) : null, !i); })), "today"); }
    case "shop": return page("shop", "Tool shop", G, ["You have " + coins(P.coins) + "."], D.TOOLS.map(function (s, i) { var l = P.up[s[0]] || 0, m = s[2].length; return B(s[1] + (m > 1 && l ? ", " + l + " of " + m : "") + ": " + (l >= m ? "you have it" : coins(s[2][l])) + ". " + s[3], "tool:" + s[0], i < 9 ? String(i + 1) : null, !i); }), "home");
    case "gifts": return page("gifts", "Gifts from farm to farm", G, ["Wrap something from your bag, and you get a code of nine letters and numbers. Tell it to a friend who plays Farm Life. When your friend types it in, the gift is there. Nothing goes over the internet."], [{ t: "entry", id: "code", label: "A gift code from a friend", submit: "redeem", later: true }, B("Open the gift", "redeem", "o"), P.lastCode ? B("My last code: " + P.lastCode.t, "code", "l") : null, bagKeys(P).length ? amount(P) : X("Your bag is empty, so there is nothing to wrap.")].concat(bagKeys(P).map(function (k, i) { var c = k.split(":"); return B("Wrap " + things(P.bag[k], c[0], +c[1]), "send:" + k, null, !i); })), "home");
    case "code": return page("code", "Your gift code", G, ["For " + P.lastCode.t + ":", P.lastCode.c, "Letter by letter: " + spell(P.lastCode.c) + ".", "Each farm can open it once."], [B("Say it again, slowly", "saycode", "r", true)], "gifts");
    case "book": return page("book", "Your notebook", G, [P.name + ", " + low(rank(P)) + ", level " + P.level + ". " + count(P.cnt.harvest || 0, "field") + " harvested, " + count(P.cnt.orders || 0, "order") + " filled, " + coins(P.earned) + " earned in all."], [B("What is in your bag", "bag", "1", true), B("The neighbors and their stories", "folks", "2"), B("Badges: " + Object.keys(P.badges).length + " of " + D.BADGES.length, "badges", "3"), B("Ribbons from the fairs: " + Object.keys(P.ribbons).length + " of 12", "ribbons", "4"), B("Crops you have grown: " + Object.keys(P.grown).length + " of " + D.CROPS.length, "grown", "5"), B("Animals you have met", "coats", "6"), P.bell ? B("Remember the day the bell rang", "finale", "7") : null], "home");
    case "bag": return page("bag", "Your bag", G, [count(P.compost, "compost", "compost") + ", and " + P.feed + " feed."], bagKeys(P).length ? bagKeys(P).map(function (k) { var c = k.split(":"); return X(cap(things(P.bag[k], c[0], +c[1]))); }) : [X("Your bag is empty.")], "book");
    case "folks": return page("folks", "The neighbors", G, [], D.FOLK.map(function (f, i) { var h = folk(P, f.id); return B(f.name + " " + f.about + ". " + count(h.h, "heart") + ". " + (h.n ? "Read the story so far, " + h.n + " of " + f.story.length : "No story yet") + (h.n < f.story.length && h.h < f.story[h.n][0] ? ". The next part comes with " + count(f.story[h.n][0], "heart") : ""), "story:" + f.id, String(i + 1), !i); }), "book");
    case "story": { var fo = by(D.FOLK, p.who), hh = folk(P, p.who); return page("story", "The story of " + fo.name, G, [fo.name + " " + fo.about + "."], hh.n ? fo.story.slice(0, hh.n).map(function (c, i) { return X((i + 1) + ". " + c[1]); }) : [X("Bring " + fo.name + " something, and you will hear more.")], "folks"); }
    case "badges": return page("badges", "Your badges", G, [Object.keys(P.badges).length + " of " + D.BADGES.length + "."], D.BADGES.map(function (b) { return X((P.badges[b[0]] ? "Earned: " : "Not yet: ") + b[1] + ". To earn it, " + b[2] + "."); }), "book");
    case "ribbons": return page("ribbons", "Ribbons", G, ["Every month has a fair, and each one comes back every year."], D.FAIRS.map(function (f, i) { return X(MONTHS[i] + ": " + f[0] + ". " + (P.ribbons[i + 1] ? "Blue ribbon, " + P.ribbons[i + 1] + "." : "No ribbon yet.")); }), "book");
    case "grown": return page("grown", "Crops", G, [], D.CROPS.map(function (c) { return X(cap(c[2]) + ", level " + c[3] + ", " + dur(mins(G, c[4])) + ". " + (P.grown[c[0]] ? "You harvested " + count(P.grown[c[0]], "field") + "." : "Not grown yet.")); }), "book");
    case "coats": return page("coats", "Animals", G, ["Little ones can have a new color. A golden coat is very rare, and golden animals give twice as much."], D.ANIMALS.map(function (a) { return X(cap(a[2]) + ": " + (a[10].concat(["golden"]).filter(function (c) { return P.coats[a[0] + ":" + c]; }).join(", ") || "none yet") + ".")  ; }), "book");
    case "settings": return settingsView(G);
    case "help": return { id: "help", title: "Help", lines: [], items: helpLines().map(X).concat([B("Back", P ? "home" : "signinpage", "b", true)]), back: P ? "home" : "signinpage" };
  }
  return { id: "none", title: NAME, lines: [], items: [B("Home", P ? "home" : "signinpage", null, true)] };
}
function nodeView(G) {
  var n = G.P.node, items = []; if (!n) return { id: "none", title: NAME, lines: [], items: [B("Home", "home", null, true)] };
  n.text.forEach(function (t) { if (t[0] === "sound") return; items.push(X((t[0] === "narrator" ? "" : by(D.ROLES, t[0]).name + ": ") + t[1])); }); (G.page.news || []).forEach(function (t) { items.push(X(t)); });
  n.opts.forEach(function (o, i) { items.push(B(o[0], "do:" + o[1], n.opts.length === 1 ? "n" : String(i + 1), !i)); }); items.push(B("Say it again", "again", "r"), B("Later. It will wait for you", "home", "b")); return { id: "node" + G.pv, title: n.title, lines: [], items: items, back: "home" };
}
function liveView(G) {
  var L = G.live, items = [], k = function (key, label, main) { items.push(B(label, "k:" + key, null, main)); }; if (!L) return { id: "none", title: NAME, lines: [], items: [B("Home", "home", null, true)] };
  k("left", "Left"); if (L.k === "pond") k("space", "Throw, or pull (Space)", true); else k("up", L.k === "walk" ? "Up: jump" : "Up: straight ahead", true); if (L.k === "walk") k("down", "Down: duck"); k("right", "Right"); k("r", "R: what is there?"); k("p", "P: pause"); k("escape", "Go home (Escape)");
  return { id: "live", title: { walk: "The forest", pond: "The pond", home: "Calling the animals home" }[L.k], lines: [], items: items, live: true, back: "home" };
}

// ---- Help and settings -------------------------------------------------------------------------------------------------------------------------------------------------
function helpLines() {
  return ["Farm Life is a quiet farm that you can play fully by ear. Plant, harvest, raise animals, make things, and help your neighbors. Nothing dies, nothing rots, and nobody hurries you.",
    "Tab and Shift+Tab move between the buttons. Enter or Space presses one. Most buttons also have a letter or a number, which is said first. Escape goes back.", "On a phone, swipe and double tap with TalkBack, or just touch.",
    "On the home page, N always does the next useful thing. You can run the whole farm with N alone.",
    "Everything grows in real time, also while the game is closed. Radishes need two minutes, and moonflowers a whole day. If that is too slow for you, choose Quick in Settings.",
    "In Fields: P plants, H harvests, W waters, D pulls weeds, and C spreads compost. Water, no weeds and compost: with two of them, the crop is good. With all three, it is excellent, and worth twice as much.",
    "A crop that is in season sells for more. Every day, the market pays double for one thing. After 30 of the same thing in one day, it pays half.",
    "In the barn: F feeds everybody, C collects, and R brushes. Brushing gives hearts. From four hearts, what they give is good, and from eight, excellent. Two animals of a kind with four hearts each can have a little one, and sometimes it is twins. Hungry animals only wait. They are never sick, and they never leave you.",
    "In the workshop, you make bread, jam, cheese, sweaters and more. Good things make good things.",
    "Your neighbors are Opal, Hank, Marisol, Theo and Junie. Fill their orders, and they tell you more and more about the old bell. When you choose seeds, you hear what they asked for. And if you have many coins one day, you can give something to the town.",
    "Outside, you play live, by ear. A sound on your left: press Left. On your right: press Right. A creaking log: Up. A swishing branch: Down. At the pond, wait for the splash with the bell, and press Space. R tells you what is there. In Settings, you can choose how much time you have, or No rush.",
    "Under Today, there is a gift box every day, three chores, and the fair of the month. If you miss a day, you lose nothing.",
    "Gifts from farm to farm are codes. They carry the gift inside, so nothing goes over the internet.",
    "When the game starts, you sign in: your last farm is the first button. Several people can have a farm on this device, each with a PIN if they like. If you are the only one, turn on Stay signed in, in Settings.", "Your progress saves by itself, all the time, and also when you sign out or quit. V on the home page saves it right now. Everything stays on this device. There is nothing to buy with real money.",
    "With Y on the home page, you can change the name of your farm, your own name, who you are, and your PIN. Every new animal can get a name from you, and so can the dog and the cat. You can change a name later, on the page of the animal.",
    "F1 is help. F2 turns the app voice on and off. F3 turns sounds on and off. F4 turns background sounds on and off.",
    "The animals are real recordings. Everything else you hear, and all the music, is made by the game.",
    "Farm Life " + VERSION + ". Copyright (C) 2026 Carol and Josh (jhdrummer3). Free software, GNU AGPL version 3 or later. All people in it are made up."];
}
function settingsView(G) {
  var S = G.S, pl = G.plat, ck = function (label, k) { return { t: "check", label: label, value: S[k], act: "set:" + k }; }, opts = function (o) { return Object.keys(o).map(function (k) { return [k, o[k]]; }); }, items = [
    { t: "choose", label: "How fast the farm grows", options: opts(PACES), value: S.pace, act: "pace" }, { t: "choose", label: "How fast the forest and the pond are", options: opts(LEVELS), value: S.level, act: "level" }, ck("No rush: the forest and the pond wait for you", "noRush"), ck("I live in the southern half of the world, where summer is in January", "south"), ck("Tell me when something is ready while I play", "tell")];
  if (pl.name !== "web") items.push(ck("Notifications when something is ready while the game is closed. Never at night", "notify"));
  items.push(ck("Stay signed in: open my farm at once, if it has no PIN", "stay"));
  items.push(ck("The neighbors and the narrator speak", "voicesOn"), { t: "choose", label: "Whose voice", options: (pl.piper ? [["piper", "AI voices (Piper), several different ones. Each downloads the first time, about 60 to 120 MB."]] : []).concat([["reader", "Your screen reader's voice"], ["system", pl.name === "android" ? "The phone's voices" : "The computer's voices"]]), value: S.voiceKind === "piper" && !pl.piper ? "system" : S.voiceKind, act: "voicekind" });
  if (pl.piperMissing) items.push(X("The natural AI voices (Piper) are not installed, so your computer's voices are used. Run the Linux installer again to add them."));
  D.ROLES.forEach(function (r) { if (pl.piper) items.push({ t: "choose", label: r.name + ": voice", options: D.PIPER_VOICES, value: S.voices[r.id], act: "voice:" + r.id }); else if (pl.phoneVoices && pl.phoneVoices.length) items.push({ t: "choose", label: r.name + ": voice", options: [["", "The phone's own voice"]].concat(pl.phoneVoices), value: S.phoneVoices[r.id] || "", act: "phonevoice:" + r.id }); });
  items.push({ t: "choose", label: "How fast they talk", options: [["0.85", "Slow"], ["1", "Normal"], ["1.15", "Fast"], ["1.3", "Very fast"], ["1.6", "Fastest"]], value: String(S.voiceRate), act: "setn:voiceRate" }, ck("Sound effects and animals", "sounds"), { t: "choose", label: "Sound volume", options: [["50", "Quiet"], ["70", "Medium"], ["85", "Loud"], ["100", "Loudest"]], value: String(S.volume), act: "setn:volume" },
    ck("Background sounds: birds, wind, the barn, the pond", "ambience"), { t: "choose", label: "Background volume", options: [["20", "Quiet"], ["40", "Medium"], ["60", "Loud"]], value: String(S.ambVolume), act: "setn:ambVolume" }, ck("Music on the first page", "music"), ck("App voice reads short messages and menus (turn off if your screen reader does)", "speech"));
  if (pl.speakMenusOption) items.push(ck("Read buttons aloud as I move", "speakMenus")); items.push(ck("Show the pictures", "pictures"), ck("Large text", "large"), ck("High contrast", "contrast"), B("Back", G.P ? "home" : "signinpage", null, true));
  return { id: "settings", title: "Settings", lines: ["Changes are saved by themselves."], items: items, back: G.P ? "home" : "signinpage" };
}

// ---- What a button does ----------------------------------------------------------------------------------------------------------------------------------------------------
var TIPS = { barn: "This is the barn. Buy an animal with A. Feed them with F, and later, collect with C. Brush them with R. An animal that knows you gives you better things.", work: "Your grandmother's workshop! Put in what you have, and make something better. It takes a while, but it does not need you for that.", orders: "These are the neighbors. If you bring somebody what they ask for, they pay well. And they remember it.", market: "The market is always open. The A key sells everything that nobody asked for.", outside: "Out here, use your ears. The game plays every sound for you first, if you go to Learn the sounds." };
function open(G, id, t, extra) { var tip = TIPS[id] && !G.P.tips[id]; go(G, id, extra); if (tip) { G.P.tips[id] = 1; dirty(G); } return [{ hush: true }, snd("page", 0, 0.6), say(t)].concat(tip ? [say(TIPS[id], "opal")] : []); }
function act2(G, a, value, values) {
  var i = a.indexOf(":"), cmd = i < 0 ? a : a.slice(0, i), arg = i < 0 ? "" : a.slice(i + 1), P = G.P, S = G.S, H = { hush: true }, x; values = values || {};
  switch (cmd) {
    case "signinpage": return signin(G);
    case "signout": dirty(G); G.store.current = null; return signin(G, "Signed out. Your progress is saved, and your farm goes on growing.");
    case "signin": x = G.store.players[arg]; if (!x) return signin(G); if (x.pin) { go(G, "pin", { who: arg }); return [H, { track: null }, help("Type your PIN, " + x.name + ".")]; } return signedIn(G, x);
    case "pinok": x = G.store.players[G.page.who]; if (!x) return signin(G); if (hash(x.id + String(values.pin || "").trim()) === x.pin) return signedIn(G, x); go(G, "pin", { who: x.id, note: "That PIN is not right. Try again." }); return locked("That PIN is not right. Try again.");
    case "newplayer": case "newfarm": case "newwho": case "newpin": case "create": {
      var v = /^new/.test(G.page.id) ? Object.assign({}, G.page.v) : {}, bad; ["name", "farm"].forEach(function (k) { if (k in values) v[k] = clean(values[k]); }); if (cmd === "newpin" && WHO[arg]) v.me = arg;
      if (cmd === "newplayer") { go(G, cmd, { v: v }); return [H, { track: null }, help("New farm. Type your name.")]; }
      bad = !v.name ? "Please type your name first." : taken(G, v.name); if (bad) { go(G, "newplayer", { v: v, note: bad }); return locked(bad); }
      if (cmd !== "create") { go(G, cmd, { v: v }); return [H, snd("page", 0, 0.6), help(cmd === "newfarm" ? "Hello, " + v.name + "! Type the name of your farm." : cmd === "newwho" ? "Who are you on your farm?" : "You can type a PIN, or leave it empty. Then press Enter.")]; }
      var np = newPlayer(v.name, String(values.pin || "").trim()); np.farm = v.farm || ""; np.me = v.me || "other"; G.store.players[np.id] = np; G.P = np; G.store.current = G.store.last = np.id; dirty(G); settleTime(G); seenNow(G); home(G, "Welcome to " + (np.farm || "your farm") + ", " + np.name + "!"); return [H, { track: null }, snd("rooster", -0.4, 0.8), say(G.page.note)].concat(hello(np)); }
    case "removeplayers": go(G, "remove"); return [help("Remove a farm.")];
    case "askremove": if (!G.store.players[arg]) return signin(G); go(G, "askremove", { who: arg }); return [help("Are you sure? This cannot be undone.")];
    case "doremove": x = G.store.players[G.page.who]; if (x && x.pin && hash(x.id + String(values.pin || "").trim()) !== x.pin) { go(G, "askremove", { who: x.id, note: "That PIN is not right." }); return locked("That PIN is not right."); } if (x) delete G.store.players[x.id]; if (x && G.store.current === x.id) G.store.current = null; if (x && G.store.last === x.id) G.store.last = null; dirty(G); return signin(G, x ? cap(place(x)) + (x.farm ? "," : "") + " was removed." : "");
    case "quit": dirty(G); return [{ quit: true }];
    case "help": go(G, "help"); return [H, help("Help. Escape goes back.")];
    case "settings": go(G, "settings"); return [H, help("Settings. Changes are saved by themselves.")];
    case "level": if (LEVELS[value]) S.level = value; dirty(G); return [];
    case "pace": if (PACES[value]) S.pace = value; dirty(G); return [help("This counts for everything you start from now on.")];
    case "set": if (typeof S[arg] === "boolean") S[arg] = !!value; dirty(G); if (arg === "ambience" || arg === "sounds") G.sent = {}; return (arg === "speech" || arg === "voicesOn") && !value ? [H] : arg === "voicesOn" ? [say("Welcome to Farm Life.")] : arg === "music" && !value ? [{ track: null }] : [];
    case "setn": if (typeof S[arg] === "number" && +value > 0) S[arg] = +value; dirty(G); G.sent = {}; return arg === "volume" ? [snd("hen")] : arg === "voiceRate" ? [H, say("This is how fast I talk now.")] : [];
    case "voicekind": S.voiceKind = value; dirty(G); return [H, say("This is how we sound now.", "opal")];
    case "voice": S.voices[arg] = value; dirty(G); return [H, say("Three radishes, please. This is my voice.", arg)];
    case "phonevoice": S.phoneVoices[arg] = value; dirty(G); return [H, say("Three radishes, please. This is my voice.", arg)];
  }
  if (!P) return signin(G); if (G.live && cmd !== "k" && cmd !== "home") return [];
  var pre = settleTime(G), out = act3(G, cmd, arg, value, values, H); return out.concat(pre, settleTime(G));
}
function act3(G, cmd, arg, value, values, H) {
  var P = G.P, x, l;
  switch (cmd) {
    case "home": return G.live ? liveKey(G, "escape") : home(G);
    case "save": dirty(G); G.askedSave = true; return note(G, "Your progress is saved: " + place(P) + ", level " + P.level + ", " + coins(P.coins) + ".", "good");
    case "about": go(G, "about"); return [H, snd("page", 0, 0.6), help("You and your farm. The name of your farm is first.")];
    case "me": if (WHO[value]) P.me = value; dirty(G); return [];
    case "aboutok": { var nm = "name" in values ? clean(values.name) : P.name, no = !nm ? "You need a name." : taken(G, nm, P.id), pin = String(values.pin || "").trim(); if (no) { note(G, no); return locked(no); } P.name = nm; if ("farm" in values) P.farm = clean(values.farm); if (pin) P.pin = hash(P.id + pin); dirty(G); x = "Saved. This is " + place(P) + "." + (pin ? " Your new PIN counts from now on." : ""); go(G, "home", {}); return note(G, x, "good"); }
    case "nopin": P.pin = 0; dirty(G); return note(G, "The PIN is gone. Everybody at this device can sign in to your farm now.", "good");
    case "name": return named(P, arg) ? askName(G, arg) : home(G);
    case "named": if (!named(P, arg)) return []; setName(G, arg, clean(values.name, 20) || nameOf(P, arg)); x = unnamed(P); l = "The name is " + nameOf(P, arg) + "."; if (x && !PETS[x]) return askName(G, x, [say(l)]); go(G, PETS[arg] ? "petpage" : "animal", { who: arg }); return note(G, l, "good").concat([callOf(G, arg)]);
    case "petpage": if (!PETS[arg] || !P.up[arg]) return []; if (!P.pets[arg]) return askName(G, arg); go(G, "petpage", { who: arg }); return [H, snd(arg), say(petName(P, arg) + ", your " + PETS[arg].one + ".")];
    case "cuddle": return cuddle(G, arg);
    case "next": return act3(G, next(G)[1].split(":")[0], next(G)[1].split(":").slice(1).join(":"), null, {}, H);
    case "k": return G.live ? liveKey(G, arg) : [];
    case "resume": if (!P.node) return home(G); go(G, "node"); return [H].concat(sayNode(P.node));
    case "do": return doIt(G, arg);
    case "again": return P.node && G.page.id === "node" ? [H].concat(sayNode(P.node)) : [];
    case "finale": return allTold(P) || P.bell ? finale(G) : [];
    case "fields": x = fields(G); return open(G, "fields", "Fields. " + (x.ready ? count(x.ready, "field is", "fields are") + " ready." : x.grows ? count(x.grows, "field is", "fields are") + " growing." : "Nothing is growing yet."));
    case "plantpage": if (!fields(G).empty) return note(G, "All your fields are full.", "bad"); return open(G, "plant", "Choose seeds. " + count(fields(G).empty, "empty field") + ".");
    case "fillall": P.fillAll = !!value; dirty(G); return [];
    case "plant": return plant(G, arg);
    case "harvest": return harvest(G); case "water": return care(G, "water"); case "weed": return care(G, "weed"); case "compost": return care(G, "feed");
    case "barn": x = open(G, "barn", "The barn. " + (P.animals.length ? count(P.animals.length, "animal") + "." : "It is empty, and it smells of old hay.")); return P.animals.length ? x.concat([snd("barn", 0, 0.5), voiceOf(G, rng.pick(P.animals))]) : x;
    case "animals": return open(G, "animals", "Buy an animal. You have " + coins(P.coins) + "."); case "buy": return buyAnimal(G, arg);
    case "collect": return collectAll(G); case "feed": return feedAll(G); case "brush": return brushAll(G);
    case "buyfeed": if (P.coins < 12) return note(G, "Feed costs 12 coins. You have " + P.coins + ".", "bad"); P.coins -= 12; P.feed += 10; dirty(G); return note(G, "You have " + P.feed + " feed now.", "bag");
    case "mill": if (!have(P, "wheat")) return []; take(P, "wheat", 1); P.feed += 8; dirty(G); return note(G, "You have " + P.feed + " feed now.", "feed");
    case "animal": x = by(P.animals, arg); if (!x) return []; go(G, "animal", { who: arg }); return [H, voiceOf(G, x), say(x.name + ", " + kindName(G, x) + ", " + count(x.love, "heart") + ".")];
    case "pet": x = by(P.animals, arg); return x ? brushAll(G, x) : []; case "listen": return named(P, arg) ? [callOf(G, arg)] : []; case "breed": x = by(P.animals, arg); return x ? breed(G, x) : [];
    case "rename": l = clean(values.name, 20); if (!named(P, arg)) return []; if (!l) return note(G, "Type the new name first.", "bad"); setName(G, arg, l); return note(G, "This is " + l + " now.", "good").concat([callOf(G, arg)]);
    case "askgive": x = by(P.animals, arg); if (!x) return []; go(G, "askgive", { who: arg }); return [H, help("Are you sure?")];
    case "give": x = by(P.animals, arg); if (!x || G.page.id !== "askgive") return []; P.animals.splice(P.animals.indexOf(x), 1); go(G, "barn"); l = Math.round(ANIMAL[x.k].price / 2); return note(G, x.name + " has a new home. You get " + coins(l) + ".", "cash").concat(earn(G, l));
    case "callhome": return outside(G, "home"); case "walk": return outside(G, "walk"); case "pond": return outside(G, "pond");
    case "work": return open(G, "work", "The workshop." + (jobsReady(G).length ? " Something is done." : "")); case "batch": if (+value > 0) P.batch = +value; dirty(G); return []; case "craft": return craft(G, arg); case "pickup": return pickUp(G);
    case "market": return open(G, "market", "The market. Today, " + ITEM[P.day.hot].many + " sell for double."); case "sellby": P.sellBy = Math.max(0, +value || 0); dirty(G); return []; case "sell": return sellOne(G, arg); case "sellrest": return sellRest(G);
    case "orders": return open(G, "orders", "The neighbors. " + count(P.orders.length, "order") + "."); case "fill": return fill(G, +arg); case "skip": return skip(G, +arg); case "talk": return talk(G, arg);
    case "town": return open(G, "town", "For the town. You have " + coins(P.coins) + "."); case "townbuy": return give(G, arg);
    case "outside": return open(G, "outside", "Outside. The forest, and the pond."); case "sounds": go(G, "sounds"); return [H, help("Press one to hear it.")];
    case "hear": x = +arg; l = FLS.GUIDE.length; if (x >= l) return D.ANIMALS[x - l] ? [H, Object.assign(snd(D.ANIMALS[x - l][0]), { force: true })] : []; return FLS.GUIDE[x] ? [H, Object.assign(snd(FLS.GUIDE[x][0], FLS.GUIDE[x][2] || 0), { force: true })] : [];
    case "today": x = P.day.chores.filter(function (c) { return !c.done; }).length; return open(G, "today", (P.day.gift ? "" : "There is a gift box for you. ") + (x ? count(x, "chore is", "chores are") + " still open." : "All chores are done.")); case "gift": return openGift(G);
    case "fair": return open(G, "fair", "The fair wants " + fairOf(G).words + "."); case "bring": return bring(G, arg);
    case "shop": return open(G, "shop", "The tool shop. You have " + coins(P.coins) + "."); case "tool": return buyTool(G, arg);
    case "gifts": return open(G, "gifts", "Gifts from farm to farm."); case "send": return send(G, arg); case "redeem": return redeem(G, values.code); case "code": case "saycode": if (!P.lastCode) return []; go(G, "code"); return [H, say("The code is: " + spell(P.lastCode.c) + ".")];
    case "book": return open(G, "book", "Your notebook."); case "bag": return open(G, "bag", bagLine(P)); case "folks": return open(G, "folks", "The neighbors."); case "badges": return open(G, "badges", "You have " + count(Object.keys(P.badges).length, "badge") + "."); case "ribbons": return open(G, "ribbons", "You have " + count(Object.keys(P.ribbons).length, "ribbon") + "."); case "grown": return open(G, "grown", "Your crops."); case "coats": return open(G, "coats", "Your animals.");
    case "story": return by(D.FOLK, arg) ? open(G, "story", "The story of " + by(D.FOLK, arg).name + ".", { who: arg }) : [];
  }
  return [];
}
function signedIn(G, p) { G.P = p; G.store.current = G.store.last = p.id; dirty(G); return [{ track: null }].concat(arrive(G, "Welcome back" + (p.farm ? " to " + p.farm : "") + ", " + p.name + ".")); }
function key2(G, k) {
  var S = G.S;
  if (k === "f1") { if (G.live) return [{ hush: true }, say(K.HELP[G.live.k])]; return act2(G, "help"); }
  if (k === "f2") { S.speech = !S.speech; dirty(G); return [{ say: S.speech ? "App voice on." : "App voice off.", who: "help", urgent: true, force: true }]; }
  if (k === "f3") { S.sounds = !S.sounds; dirty(G); G.sent = {}; return [help(S.sounds ? "Sounds on." : "Sounds off.")]; }
  if (k === "f4") { S.ambience = !S.ambience; dirty(G); G.sent = {}; return [help(S.ambience ? "Background sounds on." : "Background sounds off.")]; }
  if (G.live) return liveKey(G, k); var v = view2(G); if (k === "escape") return v.back ? act2(G, v.back) : null;
  for (var i = 0; i < v.items.length; i++) { var it = v.items[i]; if (it.t === "button" && it.key === k) return act2(G, it.act); } return null;
}

// ---- What is ready: while you play (pulse), and while the game is closed (leaving) -----------------------------------------------------------------------------------------------
function coming(G) {   // [when, a key, the words]
  var P = G.P, l = [], done = {}; if (!P) return l;
  P.plots.forEach(function (x) { if (!x) return; var k = "c" + x.c + Math.round(x.end / 1000); if (!done[k]) { done[k] = 1; l.push([x.end, k, CROP[x.c].many, "ripe"]); } }); P.animals.forEach(function (a) { if (a.end && !isBaby(G, a)) l.push([a.end, a.id + a.end, (a.gold ? ITEM[ANIMAL[a.k].gives].many : an(ITEM[ANIMAL[a.k].gives].one)) + " from " + a.name, a.k]); });
  P.jobs.forEach(function (j) { l.push([j.end, "j" + j.r + j.end, things(j.n, j.r), "timer"]); }); if (P.nest) l.push([P.nest.end, "nest" + P.nest.end, "a little " + ANIMAL[P.nest.k].baby, "born"]); return l;
}
function seenNow(G) { var t = now(G); G.seen = {}; coming(G).forEach(function (c) { if (c[0] <= t) G.seen[c[1]] = 1; }); }
function pulse(G) {
  var P = G.P, t = now(G), l, ev, had; if (!P || G.live || G.page.id === "node") return []; had = !!P.nest; ev = settleTime(G); l = coming(G).filter(function (c) { return c[0] <= t && !G.seen[c[1]]; }); l.forEach(function (c) { G.seen[c[1]] = 1; });
  if (!l.length && !(had && !P.nest)) return ev; if (/^(home|fields|barn|work)$/.test(G.page.id)) G.pv++;
  return (l.length && G.S.tell ? [snd(l[0][3] === "timer" ? "timer" : "ripe"), say("Ready: " + list(short(l)) + ".")] : []).concat(ev);
}
function short(l) { var w = l.map(function (c) { return c[2]; }); return w.length > 4 ? w.slice(0, 3).concat(["more"]) : w; }
// Nothing at night: what is ready between ten in the evening and eight in the morning is told at eight.
function daytime(t) { var d = new Date(t), h = d.getHours(); if (h >= 8 && h < 22) return t; if (h >= 22) d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0); return d.getTime(); }
function leaving(G) {
  // Whoever only came to the sign-in page is still told about the farm that was open last. After signing out, nobody is.
  var t = now(G), l, out = [], cur = G.P || G.store.players[G.store.current]; if (!cur || !G.S.notify) return null; if (!G.P) G = Object.assign({}, G, { P: cur }); l = coming(G).filter(function (c) { return c[0] > t; }).map(function (c) { return [daytime(c[0])].concat(c.slice(1)); }).sort(function (a, b) { return a[0] - b[0]; });
  l.forEach(function (c) { var o = out[out.length - 1]; if (o && c[0] - o.first < 20 * MIN) { o.l.push(c); o.at = c[0]; } else out.push({ first: c[0], at: c[0], l: [c] }); });
  out = out.slice(0, 8).map(function (o) { return { at: o.at, text: "Ready " + (cur.farm ? "at " + cur.farm : "on your farm") + ": " + list(short(o.l)) + "." }; }); return out.length ? out : null;
}

// ---- The background sound of each page. Only changes are sent ------------------------------------------------------------------------------------------------------------------------
function settle(G, ev) {
  if (!ev) return ev; var id = G.page.id, L = G.live, h = new Date(now(G)).getHours(), night = h < 6 || h >= 21, rain = G.P && weather(G) === "rain", want = null;
  if (L) want = L.k === "pond" ? "amb_pond" : L.k === "walk" ? "amb_forest" : "amb_night"; else if (G.P) want = /^(barn|animal|animals|askgive)$/.test(id) ? "amb_barn" : id === "work" ? "amb_work" : /^(market|fair|shop)$/.test(id) ? "amb_market" : /^(settings|help|book|sounds|bag|badges)$/.test(id) ? null : rain ? "amb_rain" : night ? "amb_night" : "amb_farm";
  var s = want || ""; if (G.sent.amb !== s) { G.sent.amb = s; ev.push({ loop: "amb", name: want, level: L ? 0.7 : 0.5 }); } return ev;
}

// ---- The picture: what draw.js shows. Everything in it is also spoken ------------------------------------------------------------------------------------------------------------------
function picture(G) {
  var P = G.P, id = G.page.id, L = G.live, h = new Date(now(G)).getHours(), s = { kind: "farm", weather: weather(G), night: h < 6 || h >= 21, snow: weather(G) === "snow", bell: !!(P && P.bell), me: P ? P.me : "" }, t = now(G);
  if (L) { s.kind = L.k; s.cue = L.cue ? L.cue.id : ""; s.side = L.cue ? L.cue.key : L.phase === "fight" ? L.side : ""; s.last = L.last; s.phase = L.phase || ""; s.foot = L.foot; s.sound = L.cue ? L.cue.sound : ""; s.left = L.k === "pond" ? L.casts : L.cues.length - L.i; return s; }
  if (/^(signin|home|about|today|orders|shop|market|town)$/.test(id)) { s.animals = P ? P.animals.slice(0, 6).map(function (a) { return a.k; }) : ["hen", "cow", "sheep"]; s.plots = P ? plotPics(G, t) : []; return s; }
  if (id === "fields" || id === "plant") { s.kind = "fields"; s.plots = plotPics(G, t); return s; }
  if (id === "barn" || id === "animal" || id === "naming") { s.kind = "barn"; s.animals = (id !== "barn" ? P.animals.filter(function (a) { return a.id === G.page.who; }) : P.animals.slice(0, 12)).map(function (a) { return { k: a.k, coat: coat(a), baby: isBaby(G, a), name: a.name, love: a.love }; }); return s.animals.length ? s : null; }
  if (id === "node" && P.node) { s.kind = P.node.who === "bell" ? "bell" : "talk"; s.who = P.node.who; return s; } return null;
}
function plotPics(G, t) { return G.P.plots.map(function (x) { return x ? { c: x.c, k: clamp((t - x.at) / (x.end - x.at), 0, 1), weeds: plotState(G, x) === "weeds", w: x.w } : null; }); }
function view(G) { var v = view2(G); v.scene = picture(G); return v; }
return { VERSION: VERSION, NAME: NAME, NOT_SAVED: "Your progress could not be saved. Is this device full?", ROLES: D.ROLES, PIPER_VOICES: D.PIPER_VOICES, newGame: newGame, view: view, picture: picture, rank: rank, leaving: leaving, autoKey: function (G) { return G.live ? K.autoKey(G.live) : null; },
  test: { codeOf: codeOf, readCode: readCode, need: need, next: next, fields: fields, barn: barn, weather: weather, price: price, hasAll: hasAll, ITEM: ITEM, CROP: CROP, REC: REC, ANIMAL: ANIMAL, possible: possible, storyReady: storyReady, room: room, benches: benches, fairOf: fairOf, partner: partner },
  start: function (G) { return settle(G, start(G)); }, act: function (G, a, v, vs) { return settle(G, act2(G, a, v, vs)); }, key: function (G, k) { return settle(G, key2(G, k)); }, tick: function (G, dt, busy) { return settle(G, tick(G, dt, busy)); }, pulse: function (G) { return settle(G, pulse(G)); } };
})();
if (typeof module !== "undefined") module.exports = FL;

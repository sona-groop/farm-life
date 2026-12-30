// SPDX-License-Identifier: AGPL-3.0-or-later
// Farming Life: the three things you play live, by ear. A walk in the forest, fishing at the pond, and calling the
// animals home. A sound comes from the left, the right or straight ahead, and you answer with that arrow key.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
//   FLK.walk / pond / home(options) -> L      FLK.tick(L, seconds, busy) -> events      FLK.key(L, key) -> events
"use strict";
var FLK = (function () {
function makeRng(seed) {
  var a = (seed >>> 0) || 1, r = function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.pick = function (l) { return l[Math.floor(r() * l.length)]; };
  r.shuffle = function (l) { l = l.slice(); for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), x = l[i]; l[i] = l[j]; l[j] = x; } return l; };
  return r;
}
var rng = makeRng((Date.now() & 0x7fffffff) || 7);
function say(t, who) { return { say: t, who: who || "narrator" }; }
function snd(n, pan, vol) { return { sound: n, pan: pan || 0, vol: vol === undefined ? 1 : vol }; }
var SIDE = { left: -0.85, right: 0.85, up: 0, down: 0 }, WAY = { left: "on your left", right: "on your right", up: "straight ahead", down: "straight ahead" }, KEYNAME = { left: "Left", right: "Right", up: "Up", down: "Down", space: "Space" };
// How long you have for an answer, in seconds. "No rush" waits for you.
var TIME = { easy: 6, normal: 3.6, hard: 2.2 };
var FINDS = [["wildberry", "f_berry", "Berries", 30], ["mushroom", "f_mushroom", "Mushrooms", 22], ["nut", "f_nut", "Falling nuts", 24], ["wildflower", "f_flower", "Wild flowers", 20], ["feather", "f_chest", "Something shiny", 5]];

function base(k, o) { return { k: k, t: 0, wait: 1.2, level: o.level || "easy", noRush: !!o.noRush, known: o.known || {}, cues: [], i: 0, cue: null, got: {}, right: 0, missed: 0, over: false, paused: false, last: "", foot: 0, step: 0.4, warned: false }; }
function walk(o) {
  var L = base("walk", o), n = 10 + (o.basket || 0) * 2, i, r, x, total = 0; FINDS.forEach(function (f) { total += f[3]; });
  for (i = 0; i < n; i++) {
    if (i > 1 && rng() < 0.26) { x = rng() < 0.5; L.cues.push(x ? { id: "log", sound: "f_log", key: "up", name: "A log on the path", done: "jump", ok: "Over it.", late: "You climb over the log, slowly." } : { id: "branch", sound: "f_branch", key: "down", name: "A low branch", done: "duckdown", ok: "Under it.", late: "The branch brushes your hat off. You pick it up." }); continue; }
    r = rng() * total; for (x = 0; x < FINDS.length - 1 && r >= FINDS[x][3]; x++) r -= FINDS[x][3];
    L.cues.push({ id: FINDS[x][0], sound: FINDS[x][1], key: rng() < 0.5 ? "left" : "right", name: FINDS[x][2], item: FINDS[x][0], n: 1 + (rng() < 0.4 ? 1 : 0) + (rng() < (o.basket || 0) * 0.3 ? 1 : 0), done: "pick" });
  }
  if (o.bunny) L.cues[2 + Math.floor(rng() * (n - 2))] = { id: "bunny", sound: "f_bunny", key: rng() < 0.5 ? "left" : "right", name: "Small feet, hopping", done: "rabbit_b", ok: "A little lost bunny! It hops into your basket.", bunny: true };
  return L;
}
function home(o) {
  var L = base("home", o), list = [], n = Math.max(6, Math.min(12, o.animals.length)); while (list.length < n) list = list.concat(rng.shuffle(o.animals)); list = list.slice(0, n);
  list.forEach(function (a) { L.cues.push({ id: "call", sound: a.sound, key: rng.pick(["left", "right", "up"]), name: a.name, animal: a.id, done: "good", ok: a.name + " comes to you." }); }); return L;
}
function pond(o) { var L = base("pond", o); L.phase = "ready"; L.casts = 5; L.rod = o.rod || 0; L.fish = null; L.wait = 0; return L; }
function pickFish(rod) {
  var r = rng(), t = [["goldfish", 0.015 + rod * 0.012], ["catfish", 0.08 + rod * 0.05], ["carp", 0.16 + rod * 0.05], ["trout", 0.28], ["boot", 0.07 - rod * 0.015]], i;
  for (i = 0; i < t.length; i++) { if (r < t[i][1]) return t[i][0]; r -= t[i][1]; } return "perch";
}
function limit(L) { return L.noRush ? Infinity : TIME[L.level] || TIME.easy; }
function near(L) { return L.noRush ? 0.8 : Math.min(1, 0.45 + 0.55 * (L.at / limit(L))); }
function hint(c) { return c.name + ", " + WAY[c.key] + ". Press " + KEYNAME[c.key] + "."; }
// The first two times, each new sound is explained in words, and nothing hurries you.
function begin(L, c) { L.cue = c; L.at = 0; L.rep = 1.15; L.teach = (L.known[c.id] || 0) < 2; L.known[c.id] = (L.known[c.id] || 0) + 1; L.last = c.name; return [snd(c.sound, SIDE[c.key], L.teach ? 0.9 : near(L))].concat(L.teach ? [say(c.id === "call" ? c.name + " calls. Where from? Press Left, Up or Right." : hint(c))] : []); }
function tick(L, dt, busy) {
  if (L.over || L.paused) return []; L.t += dt; var ev = [];
  if (L.k === "pond") return pondTick(L, dt, busy);
  if (L.cue) {
    L.rep -= dt; if (!busy || !L.teach) L.at += dt;
    if (L.at > (L.teach ? limit(L) * 2 : limit(L))) { var c = L.cue; L.cue = null; L.missed++; L.wait = 1.4; L.last = c.name + ", missed"; return c.key === "up" && L.k === "walk" || c.key === "down" ? [snd("bump"), say(c.late)] : [snd("page", SIDE[c.key], 0.6), { status: c.name + ": you walked past." }]; }
    if (L.rep <= 0 && !busy) { L.rep = 1.25; ev.push(snd(L.cue.sound, SIDE[L.cue.key], near(L))); }
    return ev;
  }
  if (busy) return ev;
  if (L.k === "walk") { L.step -= dt; if (L.step <= 0) { L.step = 0.56; L.foot = 1 - L.foot; ev.push(snd("step", L.foot ? 0.15 : -0.15)); } }
  L.wait -= dt; if (L.wait > 0) return ev;
  if (L.i >= L.cues.length) { L.over = true; return ev; }
  L.wait = 1.3 + rng() * 1.5; return ev.concat(begin(L, L.cues[L.i++]));
}
function solved(L) {
  var c = L.cue, ev = [snd(c.done, SIDE[c.key])]; L.cue = null; L.right++; L.wait = 1 + rng() * 1.2;
  if (c.item) { L.got[c.item] = (L.got[c.item] || 0) + c.n; L.last = c.name + ", " + L.got[c.item]; ev.push({ status: c.name + ": " + L.got[c.item] + " so far." }); }
  if (c.bunny) L.bunny = true; if (c.animal) { L.got[c.animal] = 1; L.last = c.name; } if (c.ok) ev.push(c.bunny ? say(c.ok) : { status: c.ok }); return ev;
}
function pondTick(L, dt, busy) {
  var ev = [];
  if (busy) return ev; L.wait -= dt;
  if (L.phase === "wait" && L.wait <= 0) {
    if (L.nibbles > 0) { L.nibbles--; L.wait = 1 + rng() * 2; L.last = "a nibble"; ev.push(snd("nibble")); if ((L.known.nibble || 0) < 1) { L.known.nibble = 1; ev.push(say("That was only a nibble. Keep still.")); } return ev; }
    L.phase = "bite"; L.at = 0; L.rep = 1.6; L.last = "a bite!"; L.teach = !(L.known.bite >= 1); L.known.bite = (L.known.bite || 0) + 1; return [snd("bite")].concat(L.teach ? [say("A bite! Press Space!")] : []);
  }
  if (L.phase === "bite" || L.phase === "fight") {
    L.at += dt; L.rep -= dt; var max = (L.phase === "bite" ? limit(L) * 0.7 : limit(L)) * (L.teach ? 2 : 1);
    if (L.at > max) { if (L.phase === "fight" && !L.slipped) { L.slipped = true; return pull(L); } return lose(L, "The fish is faster, and swims away."); }
    if (L.rep <= 0) { L.rep = 1.6; ev.push(L.phase === "bite" ? snd("bite", 0, 0.8) : snd("pull", SIDE[L.side], 0.9)); }
  }
  return ev;
}
function lose(L, t) { L.missed++; L.last = "got away"; return [snd("page")].concat(again(L, t)); }
function again(L, t) { L.phase = "ready"; if (L.casts <= 0) { L.over = true; return [say(t)]; } return [say(t + " " + (L.casts === 1 ? "One more throw." : "Press Space to throw again."))]; }
function pull(L) { L.side = rng() < 0.5 ? "left" : "right"; L.at = 0; L.rep = 1.6; L.last = "it pulls to the " + L.side; L.teach = (L.known.pull || 0) < 2; L.known.pull = (L.known.pull || 0) + 1; return [snd("pull", SIDE[L.side])].concat(L.teach ? [say("It pulls to the " + L.side + ". Press " + KEYNAME[L.side] + ".")] : []); }
function pondKey(L, k, name) {
  if (k === "space") {
    if (L.phase === "ready") { L.casts--; L.phase = "wait"; L.wait = 2 + rng() * 2.5; L.nibbles = Math.floor(rng() * 3); L.last = "waiting"; return [{ hush: true }, snd("cast")]; }
    if (L.phase === "wait") return [{ hush: true }].concat(lose(L, "Too early. The fish is gone."));
    if (L.phase === "bite") { L.phase = "fight"; L.fish = pickFish(L.rod); L.pulls = L.fish === "boot" ? 1 : 2 + (L.fish === "perch" ? 0 : 1) + (L.fish === "goldfish" ? 1 : 0); L.slipped = false; return [{ hush: true }, snd("reel")].concat(pull(L)); }
    return [];
  }
  if ((k === "left" || k === "right") && L.phase === "fight") {
    if (k !== L.side) return [snd("bad", SIDE[k], 0.7)];
    L.pulls--; if (L.pulls > 0) return [{ hush: true }, snd("reel", SIDE[k])].concat(pull(L));
    var f = L.fish; L.got[f] = (L.got[f] || 0) + 1; L.right++; L.last = name(f); return [{ hush: true }, snd("caught")].concat(again(L, f === "boot" ? "You caught an old boot. It is not even your size." : f === "goldfish" ? "It shines! You caught the golden fish!" : "You caught a " + name(f) + "!"));
  }
  return [];
}
function where(L) {
  if (L.k === "pond") return L.phase === "ready" ? "Press Space to throw your line. " + L.casts + " throws left." : L.phase === "wait" ? "Wait for the bite. It is a splash, with a small bell." : L.phase === "bite" ? "A bite! Press Space!" : "The fish pulls to the " + L.side + ". Press " + KEYNAME[L.side] + ".";
  return L.cue ? hint(L.cue) : L.k === "walk" ? "You are walking. Listen. " + (L.cues.length - L.i) + " more things on this path." : "Listen for the next call. " + (L.cues.length - L.i) + " to go.";
}
function key(L, k, name) {
  if (k === "p") { L.paused = !L.paused; return [{ hush: true }, say(L.paused ? "Pause. Press P to go on." : "Go on.")]; }
  if (L.paused) return [say("Pause. Press P to go on.")];
  if (k === "r") return [{ hush: true }].concat(L.cue ? [snd(L.cue.sound, SIDE[L.cue.key])] : [], [say(where(L))]);
  if (L.k === "pond") return pondKey(L, k, name);
  if (!SIDE.hasOwnProperty(k)) return [];
  if (!L.cue) return [];
  if (k === L.cue.key) return [{ hush: true }].concat(solved(L));
  return [snd("bad", SIDE[k], 0.7)];
}
// For tests: what a perfect player would press now.
function autoKey(L) { if (L.over || L.paused) return null; if (L.k === "pond") return L.phase === "ready" || L.phase === "bite" ? "space" : L.phase === "fight" ? L.side : null; return L.cue ? L.cue.key : null; }
var HELP = { walk: "Walk along the path and listen. When you hear something on your left, press Left. On your right, press Right. A log creaks straight ahead: press Up to jump. A low branch swishes: press Down to duck. R tells you what is there. Escape goes home.",
  pond: "Press Space to throw your line. Small plops are only nibbles. A big splash with a bell is a bite: press Space at once. Then the fish pulls to one side. Press Left or Right, to the side where you hear it. You have five throws. Escape goes home.",
  home: "The sun goes down, and the animals are all over the meadow. Each one calls you. Press Left, Up or Right, to where the call comes from. R tells you where it is. Escape goes home." };
return { makeRng: makeRng, rng: rng, say: say, snd: snd, walk: walk, pond: pond, home: home, tick: tick, key: key, autoKey: autoKey, where: where, HELP: HELP, SIDE: SIDE };
})();
if (typeof module !== "undefined") module.exports = FLK;

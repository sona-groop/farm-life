// SPDX-License-Identifier: AGPL-3.0-or-later
// Farming Life: the sounds. The animals are real recordings (www/animals.js, CC0). Everything else, and every
// tune, is made here. All of it is uncompressed, at 48,000 samples a second in 24-bit stereo: nothing is
// squeezed into MP3 or OGG. The Linux app saves the sounds as WAV files; Windows and Android use Web Audio.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
"use strict";
function FarmingLifeSounds() {
var RATE = 48000, PI2 = Math.PI * 2;
function buf(sec) { var n = Math.max(1, Math.ceil(sec * RATE)); return { l: new Float32Array(n), r: new Float32Array(n) }; }
var seed = 1;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
function noise() { return rnd() * 2 - 1; }
function put(b, i, v, pan) { if (i < 0 || i >= b.l.length) return; var p = pan || 0; b.l[i] += v * Math.min(1, 1 - p); b.r[i] += v * Math.min(1, 1 + p); }
function bandpass(f, q) {
  var b0, b2, a1, a2, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  var run = function (x) { var y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
  run.set = function (fr) { var w = PI2 * Math.min(fr, RATE * 0.45) / RATE, a = Math.sin(w) / (2 * q), a0 = 1 + a; b0 = a / a0; b2 = -a / a0; a1 = -2 * Math.cos(w) / a0; a2 = (1 - a) / a0; };
  run.set(f); return run;
}
function lowpass(f) { var k = 1 - Math.exp(-PI2 * f / RATE), y = 0; return function (x) { y += k * (x - y); return y; }; }
function highpass(f) { var lp = lowpass(f); return function (x) { return x - lp(x); }; }
function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
function at(t) { return Math.floor(t * RATE); }
function mix(a, b2, k, off) { var o0 = at(off || 0), n = Math.max(a.l.length, b2.l.length + o0), o = buf(n / RATE); for (var i = 0; i < n; i++) { o.l[i] = (a.l[i] || 0); o.r[i] = (a.r[i] || 0); } for (var j = 0; j < b2.l.length; j++) { o.l[j + o0] += b2.l[j] * k; o.r[j + o0] += b2.r[j] * k; } return o; }
function loopify(b, fade) { var n = b.l.length, f = at(fade); for (var i = 0; i < f; i++) { var k = i / f; b.l[i] = b.l[i] * k + b.l[n - f + i] * (1 - k); b.r[i] = b.r[i] * k + b.r[n - f + i] * (1 - k); } return { l: b.l.subarray(0, n - f), r: b.r.subarray(0, n - f) }; }

// ---- Building blocks ------------------------------------------------------------------------------------------
// A burst of filtered noise. shape(t 0..1) gives the loudness.
function burst(b, t0, dur, f, q, vol, pan, shape) { var bp = bandpass(f, q), s0 = at(t0), n = at(dur); for (var i = 0; i < n; i++) { var k = i / n; put(b, s0 + i, bp(noise()) * vol * (shape ? shape(k) : Math.exp(-k * 6)), pan); } }
function sweep(b, t0, dur, f0, f1, q, vol, pan) { var s0 = at(t0), n = at(dur), bp = bandpass(f0, q); for (var i = 0; i < n; i++) { var k = i / n; if (i % 64 === 0) bp.set(f0 + (f1 - f0) * k); put(b, s0 + i, bp(noise()) * Math.sin(Math.PI * k) * vol, pan); } }
function thump(b, t0, f, decay, vol, pan, noiseAmt) { var s0 = at(t0), n = at(Math.min(1.2, 6 / decay)), lp = lowpass(f * 4); for (var i = 0; i < n; i++) { var t = i / RATE; put(b, s0 + i, (Math.sin(PI2 * f * t * (1 - t * 0.6)) + lp(noise()) * (noiseAmt || 0.4)) * Math.exp(-t * decay) * vol, pan); } }
function click(b, t0, f, vol, pan, len) { var s0 = at(t0), n = at(len || 0.02), bp = bandpass(f, 2); for (var i = 0; i < n; i++) put(b, s0 + i, (bp(noise()) * 1.5 + noise() * 0.3) * Math.exp(-i / (n / 5)) * vol, pan); }
function tone(b, t0, dur, f, vol, pan, o) {
  o = o || {}; var s0 = at(t0), n = at(dur), ph = 0, f1 = o.to || f, atk = o.attack || 0.005, rel = o.release || 0.03;
  for (var i = 0; i < n; i++) {
    var t = i / RATE, k = i / n, fr = (o.exp ? f * Math.pow(f1 / f, k) : f + (f1 - f) * k) * (1 + (o.vib || 0) * Math.sin(PI2 * (o.vibRate || 6) * t));
    ph += PI2 * fr / RATE; var w = o.wave === "square" ? (Math.sin(ph) > 0 ? 0.6 : -0.6) : o.wave === "saw" ? ((ph / PI2) % 1) * 1.2 - 0.6 : o.wave === "tri" ? Math.asin(Math.sin(ph)) * 0.64 : Math.sin(ph);
    var e = Math.min(1, t / atk) * Math.min(1, (dur - t) / rel) * (o.decay ? Math.exp(-t * o.decay) : 1);
    put(b, s0 + i, w * e * vol, pan);
  }
}
// Instruments for the tunes.
function bell(b, t0, f, vol, pan, len) { var s0 = at(t0), n = at(len || 1.6); for (var i = 0; i < n; i++) { var t = i / RATE; put(b, s0 + i, (Math.sin(PI2 * f * t) * Math.exp(-t * 2.5) + 0.5 * Math.sin(PI2 * f * 2.76 * t) * Math.exp(-t * 5) + 0.3 * Math.sin(PI2 * f * 5.4 * t) * Math.exp(-t * 8)) * Math.min(1, i / 30) * vol, pan); } }
function box(b, t0, f, vol, pan) { var s0 = at(t0), n = at(1.2); for (var i = 0; i < n; i++) { var t = i / RATE; put(b, s0 + i, (Math.sin(PI2 * f * t) + 0.25 * Math.sin(PI2 * f * 4 * t) * Math.exp(-t * 12) + 0.1 * Math.sin(PI2 * f * 6.3 * t) * Math.exp(-t * 20)) * Math.exp(-t * 3.5) * Math.min(1, i / 20) * vol, pan); } }
function pluck(b, t0, f, vol, pan, dur, bright) {
  var N = Math.max(2, Math.round(RATE / f)), line = new Float32Array(N), s0 = at(t0), n = at(dur || 1.2), idx = 0, damp = bright || 0.5;
  for (var j = 0; j < N; j++) line[j] = noise();
  for (var i = 0; i < n; i++) { var a = line[idx], c = line[(idx + 1) % N]; line[idx] = (a * damp + c * (1 - damp)) * 0.996; put(b, s0 + i, a * vol * Math.min(1, (n - i) / 400), pan); idx = (idx + 1) % N; }
}
function piano(b, t0, f, vol, pan, dur) {
  var s0 = at(t0), n = at(dur || 1.4);
  for (var i = 0; i < n; i++) { var t = i / RATE, v = 0; for (var h = 1; h <= 6; h++) v += Math.sin(PI2 * f * h * (1 + 0.0004 * h * h) * t) * Math.exp(-t * (1.5 + h * 1.2)) / h; put(b, s0 + i, v * Math.min(1, i / 40) * Math.min(1, (n - i) / 600) * vol, pan); }
  click(b, t0, 2500, vol * 0.1, pan, 0.01);
}
function organ(b, t0, dur, f, vol, pan) { var s0 = at(t0), n = at(dur); for (var i = 0; i < n; i++) { var t = i / RATE, w = PI2 * f * t, e = Math.min(1, t / 0.02) * Math.min(1, (dur - t) / 0.05); put(b, s0 + i, (Math.sin(w) + 0.5 * Math.sin(2 * w) + 0.3 * Math.sin(3 * w) + 0.15 * Math.sin(4 * w)) * e * vol * 0.4, (pan || 0) + 0.2 * Math.sin(PI2 * 5 * t)); } }
function brass(b, t0, dur, f, vol, pan) { var s0 = at(t0), n = at(dur), y = 0, ph = 0; for (var i = 0; i < n; i++) { var t = i / RATE, e = Math.min(1, t / 0.04) * Math.min(1, (dur - t) / 0.06), fc = 400 + 3000 * Math.min(1, t / 0.08) * (0.6 + 0.4 * e), k = 1 - Math.exp(-PI2 * fc / RATE); ph += PI2 * f * (1 + 0.004 * Math.sin(PI2 * 5.5 * t)) / RATE; y += k * ((((ph / PI2) % 1) * 2 - 1) - y); put(b, s0 + i, y * e * vol, pan); } }
function marimba(b, t0, f, vol, pan) { var s0 = at(t0), n = at(0.6); for (var i = 0; i < n; i++) { var t = i / RATE; put(b, s0 + i, (Math.sin(PI2 * f * t) * Math.exp(-t * 7) + 0.3 * Math.sin(PI2 * f * 4 * t) * Math.exp(-t * 25)) * Math.min(1, i / 15) * vol, pan); } }
// Notes: [midi or [chord], beats, instrument]. Plays a tune.
function tune(notes, tempo, inst, vol, tail, pan) {
  var beat = 60 / tempo, total = 0; notes.forEach(function (x) { total += x[1]; });
  var b = buf(total * beat + (tail || 1)), t = 0;
  notes.forEach(function (x) {
    var ms = x[0] === null ? [] : Array.isArray(x[0]) ? x[0] : [x[0]], d = x[1] * beat, ins = x[2] || inst;
    ms.forEach(function (m) { var f = mtof(m), v = vol / Math.sqrt(ms.length);
      if (ins === "bell") bell(b, t, f, v * 0.5, pan); else if (ins === "box") box(b, t, f, v * 0.5, pan); else if (ins === "pluck") pluck(b, t, f, v * 0.5, pan, Math.max(0.6, d * 1.5)); else if (ins === "harp") pluck(b, t, f, v * 0.45, pan, 1.6, 0.35);
      else if (ins === "piano") piano(b, t, f, v * 0.5, pan, Math.max(0.5, d * 1.3)); else if (ins === "organ") organ(b, t, d * 0.95, f, v, pan); else if (ins === "brass") brass(b, t, d * 0.92, f, v * 0.35, pan);
      else if (ins === "marimba") marimba(b, t, f, v * 0.6, pan);
      else if (ins === "bassoon") tone(b, t, d * 0.7, f, v * 0.3, pan, { wave: "square", release: 0.04 }); else tone(b, t, d * 0.9, f, v * 0.4, pan); });
    t += d;
  });
  return b;
}
// A voice-like sound: a buzzing source shaped by the mouth (formants). Used for the animals and the
// baby. vowel: [F1, F2, F3].
var VOW = { a: [800, 1200, 2500], e: [450, 1900, 2600], i: [300, 2300, 3000], o: [500, 850, 2400], u: [350, 750, 2300], m: [260, 1100, 2300], uh: [600, 1300, 2400] };
function voice(b, t0, dur, f0, vowel, vol, pan, o) {
  o = o || {}; var V = VOW[vowel] || vowel, s0 = at(t0), n = at(dur), ph = 0, f1 = o.to || f0;
  var F = V.map(function (f, k) { return bandpass(f * (o.size || 1), k === 0 ? 5 : 8); }), g = [1, 0.6, 0.3], h = highpass(150);
  for (var i = 0; i < n; i++) {
    var t = i / RATE, k = i / n, fr = (f0 + (f1 - f0) * k) * (1 + (o.vib || 0.01) * Math.sin(PI2 * 5.5 * t)), e = Math.min(1, t / (o.attack || 0.03)) * Math.min(1, (dur - t) / (o.release || 0.05));
    ph += fr / RATE; var src = (ph % 1) * 2 - 1, br = noise() * (o.breath || 0.08);
    if (o.flutter) src *= 0.6 + 0.4 * Math.sin(PI2 * o.flutter * t);
    var v = 0; for (var j = 0; j < 3; j++) v += F[j](src + br) * g[j];
    put(b, s0 + i, h(v) * e * vol, pan);
  }
}
function glass(b, t0, f, vol, pan) { var s0 = at(t0), n = at(0.7); for (var i = 0; i < n; i++) { var t = i / RATE; put(b, s0 + i, (Math.sin(PI2 * f * t) + 0.6 * Math.sin(PI2 * f * 2.32 * t) * Math.exp(-t * 8) + 0.4 * Math.sin(PI2 * f * 3.9 * t) * Math.exp(-t * 14)) * Math.exp(-t * 6) * vol, pan); } click(b, t0, f * 1.5, vol * 0.4, pan, 0.005); }
function bubbles(dur, vol) { var b = buf(dur); for (var t = 0; t < dur - 0.1; t += 0.03 + rnd() * 0.09) { var f = 300 + rnd() * 900; tone(b, t, 0.04 + rnd() * 0.04, f, vol * (0.4 + rnd() * 0.6), rnd() - 0.5, { to: f * 2.2, exp: true, attack: 0.002, release: 0.01 }); } var lp = lowpass(200); for (var i = 0; i < b.l.length; i++) put(b, i, lp(noise()) * vol * 0.8, 0); return b; }
function chirps(b, t0, dur, vol) { for (var t = t0; t < t0 + dur; t += 0.5 + rnd() * 0.4) { var f = 4200 + rnd() * 500, p = rnd() * 1.6 - 0.8; for (var k = 0; k < 3; k++) tone(b, t + k * 0.05, 0.03, f, vol, p, { attack: 0.003, release: 0.01 }); } }
function roomTone(b, vol, f) { var lp = lowpass(f || 300); for (var i = 0; i < b.l.length; i++) { var v = lp(noise()) * vol; b.l[i] += v; b.r[i] += lp(noise()) * vol; } }
function chime(notes, vol) { var b = buf(notes.length * 0.12 + 1.5); notes.forEach(function (m, k) { bell(b, k * 0.12, mtof(m), vol || 0.4, 0); }); return b; }

// ---- Farming Life ---------------------------------------------------------------------------------------------
function fade(b, a, r) { var n = b.l.length; for (var i = 0; i < n; i++) { var k = Math.min(1, i / at(a)) * Math.min(1, (n - i) / at(r)); b.l[i] *= k; b.r[i] *= k; } return b; }
function rainy(dur, vol) { var b = buf(dur), hp = highpass(1800), hr = highpass(1500); for (var i = 0; i < b.l.length; i++) { b.l[i] = hp(noise()) * vol; b.r[i] = hr(noise()) * vol; } for (var k = 0; k < dur * 60; k++) click(b, rnd() * dur, 1500 + rnd() * 4000, vol, rnd() * 2 - 1, 0.01); return b; }
function windy(dur, vol, f0) { var b = buf(dur), bp = bandpass(f0, 1.5), lp = lowpass(500); for (var i = 0; i < b.l.length; i++) { var t = i / RATE; if (i % 64 === 0) bp.set(f0 * (1 + 0.5 * Math.sin(t * 1.1) + 0.2 * Math.sin(t * 2.7))); var v = (bp(noise()) * 1.2 + lp(noise()) * 0.7) * vol * (0.6 + 0.4 * Math.sin(t * 0.9 + 1)); put(b, i, v, 0.4 * Math.sin(t * 0.7)); } return b; }
function stream(dur, vol) { var b = buf(dur), a = bandpass(700, 0.6), c = bandpass(900, 0.6); for (var i = 0; i < b.l.length; i++) { b.l[i] = a(noise()) * vol * 0.4; b.r[i] = c(noise()) * vol * 0.4; } for (var t = 0; t < dur - 0.1; t += 0.015 + rnd() * 0.06) { var f = 350 + rnd() * 900; tone(b, t, 0.03 + rnd() * 0.05, f, vol * (0.1 + rnd() * 0.3), rnd() * 1.4 - 0.7, { to: f * 1.8, exp: true, attack: 0.002, release: 0.01 }); } return b; }
// Three songbirds: a robin-like whistle, a chickadee's two notes, and a trill.
function bird(b, t, kind, vol, pan) {
  var k, f; if (kind === 0) for (k = 0; k < 5; k++) { f = 2300 + rnd() * 1500; tone(b, t + k * 0.17, 0.13, f, vol, pan, { to: f * (0.8 + rnd() * 0.5), attack: 0.015, release: 0.03, vib: 0.02, vibRate: 22 }); }
  else if (kind === 1) { tone(b, t, 0.32, 3900, vol, pan, { attack: 0.03, release: 0.06 }); tone(b, t + 0.4, 0.42, 3350, vol, pan, { attack: 0.03, release: 0.08 }); }
  else for (k = 0; k < 13; k++) tone(b, t + k * 0.055, 0.035, 4500 - k * 45, vol, pan, { to: 5000, attack: 0.004, release: 0.01 });
}
function birds(b, dur, vol, many) { for (var k = 0; k < many; k++) bird(b, (k + rnd() * 0.7) * (dur - 1.2) / many, Math.floor(rnd() * 3), vol * (0.4 + rnd() * 0.6), rnd() * 1.8 - 0.9); return b; }
var ready = {};
function decode(s) {
  var u, i, n; if (typeof imports !== "undefined" && imports.gi) u = imports.gi.GLib.base64_decode(s); else if (typeof Buffer !== "undefined") u = Buffer.from(s, "base64"); else { var t = atob(s); n = t.length; u = new Uint8Array(n); for (i = 0; i < n; i++) u[i] = t.charCodeAt(i); }
  n = Math.floor(u.length / 3); var o = new Float32Array(n); for (i = 0; i < n; i++) o[i] = ((u[i * 3] | (u[i * 3 + 1] << 8) | (u[i * 3 + 2] << 16)) << 8 >> 8) / 8388608; return o;
}
// A recording, laid into b. speed 1.3: higher and shorter, for the little ones.
function rec(b, t, name, vol, pan, speed) {
  var d = ready[name] || (ready[name] = decode(FLREC[name])), s = speed || 1, s0 = at(t), n = Math.floor((d.length - 2) / s);
  for (var i = 0; i < n; i++) { var p = i * s, j = Math.floor(p); put(b, s0 + i, (d[j] + (d[j + 1] - d[j]) * (p - j)) * vol, pan); } return b;
}
function call(name, speed, times) { return function () { var len = FLREC[name].length / 4 / RATE / (speed || 1), b = buf(len * (times || 1) + 0.1); for (var k = 0; k < (times || 1); k++) rec(b, k * len, name, 1, 0, (speed || 1) * (1 + k * 0.04)); return b; }; }
function rustle(b, t, dur, vol, pan) { for (var k = 0; k < dur * 60; k++) click(b, t + rnd() * dur, 2500 + rnd() * 4500, vol * (0.3 + rnd() * 0.7), pan + rnd() * 0.2 - 0.1, 0.012); burst(b, t, dur, 4200, 0.5, vol * 0.4, pan, function (x) { return Math.sin(Math.PI * x); }); }
function dig(b, t, vol, pan) { burst(b, t, 0.16, 900, 0.7, vol, pan); thump(b, t + 0.02, 95, 26, vol * 0.7, pan, 0.9); for (var k = 0; k < 9; k++) click(b, t + 0.12 + rnd() * 0.18, 1200 + rnd() * 1800, vol * 0.4, pan + rnd() * 0.3 - 0.15, 0.01); }
function splash(b, t, vol, pan) { burst(b, t, 0.5, 900, 0.6, vol, pan, function (x) { return Math.exp(-x * 4); }); burst(b, t, 0.35, 3000, 0.7, vol * 0.6, pan); for (var k = 0; k < 16; k++) { var f = 700 + rnd() * 1400; tone(b, t + 0.1 + rnd() * 0.8, 0.04, f, vol * 0.15, pan, { to: f * 2, exp: true, attack: 0.001, release: 0.01 }); } }
function tuneOf(quick) {   // an original tune: walking out to the fields in the morning
  var tempo = quick ? 132 : 92, m = tune([[67, 1], [71, 0.5], [74, 0.5], [76, 1], [74, 1], [71, 0.5], [72, 0.5], [71, 0.5], [69, 0.5], [67, 2], [64, 1], [67, 0.5], [69, 0.5], [71, 1], [69, 0.5], [67, 0.5], [69, 1], [62, 1], [66, 0.5], [67, 0.5], [69, 1], [67, 1], [71, 0.5], [74, 0.5], [79, 1], [76, 0.5], [74, 0.5], [71, 0.5], [74, 0.5], [71, 0.5], [69, 0.5], [67, 2.5]], tempo, "pluck", 1.1, 1.4, 0.2);
  var c = tune([[43, 1], [[59, 62], 1], [48, 1], [[60, 64], 1], [43, 1], [[59, 62], 1], [43, 1], [[59, 62], 1], [40, 1], [[59, 64], 1], [45, 1], [[60, 64], 1], [38, 1], [[57, 60], 1], [38, 1], [[57, 60], 1], [43, 1], [[59, 62], 1], [48, 1], [[60, 64], 1], [43, 0.5], [38, 0.5], [38, 1], [43, 2]], tempo, "harp", 1, 1, -0.3), b = mix(m, c, 0.85);
  if (quick) for (var k = 0; k < 24; k++) { thump(b, k * 60 / tempo, 70, 22, 0.25, 0, 0.3); burst(b, (k + 0.5) * 60 / tempo, 0.05, 6500, 0.7, 0.12, 0.3); } return b;
}
var M = {
  click: function () { var b = buf(0.06); click(b, 0, 1800, 0.6, 0, 0.02); return b; },
  good: function () { return chime([76, 81], 0.5); },
  bad: function () { var b = buf(0.5); marimba(b, 0, mtof(52), 0.8, 0); marimba(b, 0.14, mtof(48), 0.8, 0); return b; },
  tick: function () { var b = buf(0.12); click(b, 0, 2200, 0.8, 0, 0.03); tone(b, 0, 0.06, 1100, 0.3, 0, { decay: 40 }); return b; },
  cash: function () { var b = buf(1.3); thump(b, 0, 130, 30, 0.6, 0, 0.8); bell(b, 0.12, 2093, 0.5, 0.1, 1); glass(b, 0.3, 3700, 0.2, 0.2); glass(b, 0.38, 4100, 0.2, -0.1); return b; },
  badge: function () { return chime([72, 76, 79, 84], 0.5); },
  levelup: function () { return tune([[67, 0.5], [71, 0.5], [74, 0.5], [[67, 71, 74, 79], 2.5]], 150, "pluck", 1.4, 1); },
  fanfare: function () { return tune([[[60, 67, 72], 0.5], [[60, 67, 72], 0.25], [[64, 72, 76], 0.75], [[62, 71, 74], 0.5], [[64, 72, 79], 2]], 130, "brass", 1.6, 0.8); },
  ripe: function () { var b = chime([79, 83, 86], 0.4); return b; },
  // The fields
  plant: function () { var b = buf(1.1); dig(b, 0, 0.9, -0.1); dig(b, 0.36, 0.7, 0.1); thump(b, 0.8, 140, 34, 0.5, 0, 0.8); return b; },
  water: function () { var b = buf(2), h = highpass(2200); for (var i = 0; i < b.l.length; i++) { var t = i / RATE; put(b, i, h(noise()) * 0.45 * Math.min(1, t * 5) * Math.min(1, (2 - t) * 2.5), Math.sin(t * 3) * 0.6); } return mix(b, bubbles(1.8, 0.35), 0.8, 0.1); },
  weeds: function () { var b = buf(1.1); [0, 0.36, 0.72].forEach(function (t, k) { rustle(b, t, 0.16, 0.7, k * 0.4 - 0.4); burst(b, t + 0.16, 0.09, 1300, 1.2, 0.9, k * 0.4 - 0.4); }); return b; },
  compost: function () { var b = buf(1.2); [0, 0.5].forEach(function (t) { sweep(b, t, 0.25, 700, 1700, 0.8, 0.7, 0); burst(b, t + 0.2, 0.3, 500, 0.6, 0.9, 0.2); }); return b; },
  harvest: function () { var b = buf(1.5); [0, 0.32, 0.64].forEach(function (t, k) { rustle(b, t, 0.18, 0.6, k * 0.5 - 0.5); click(b, t + 0.17, 1100, 0.9, k * 0.5 - 0.5, 0.03); thump(b, t + 0.27, 170, 30, 0.6, 0, 0.6); }); return b; },
  // The barn
  barn: function () { var b = buf(1.5); for (var k = 0; k < 40; k++) tone(b, k * 0.02, 0.025, 260 + k * 7 + rnd() * 50, 0.25, -0.2, { wave: "saw", attack: 0.004, release: 0.008 }); thump(b, 0.9, 85, 15, 1, 0.1, 0.8); return b; },
  feed: function () { var b = buf(1.7); for (var k = 0; k < 130; k++) click(b, rnd() * 0.6, 2500 + rnd() * 3500, 0.3 + rnd() * 0.4, rnd() * 0.6 - 0.3, 0.008); [0.75, 0.98, 1.2, 1.42].forEach(function (t) { burst(b, t, 0.12, 1700, 0.8, 0.8, 0.1, function (x) { return Math.sin(Math.PI * x); }); }); return b; },
  brush: function () { var b = buf(1.5); [0, 0.45, 0.9].forEach(function (t, k) { sweep(b, t, 0.4, 2600, 4200, 0.7, 0.8, k * 0.3 - 0.3); }); return b; },
  milk: function () { var b = buf(1.6); for (var k = 0; k < 5; k++) { sweep(b, k * 0.29, 0.2, 2600, 4600, 1.5, 0.8, k % 2 ? 0.2 : -0.2); tone(b, k * 0.29 + 0.03, 0.14, 700 + k * 60, 0.14, 0, { decay: 20 }); } return b; },
  egg: function () { var b = buf(0.8); rustle(b, 0, 0.4, 0.5, 0); marimba(b, 0.45, 900, 0.6, 0); return b; },
  shear: function () { var b = buf(1.3); for (var k = 0; k < 6; k++) { click(b, k * 0.2, 5200, 0.8, 0.1, 0.03); burst(b, k * 0.2 + 0.03, 0.1, 6500, 1, 0.5, 0.1); } return b; },
  born: function () { return tune([[79, 0.5], [84, 0.5], [83, 0.5], [86, 0.5], [84, 1.5]], 150, "box", 1.1, 1); },
  // The workshop
  oven: function () { var b = buf(1.4); thump(b, 0, 120, 14, 0.9, 0, 0.8); glass(b, 0.05, 900, 0.2, 0.2); for (var k = 0; k < 7; k++) click(b, 0.5 + k * 0.11, 2600, 0.4, 0.1, 0.012); return b; },
  timer: function () { var b = buf(1.2); for (var k = 0; k < 9; k++) bell(b, k * 0.07, 2637, 0.4, 0, 0.4); return b; },
  bag: function () { var b = buf(0.5); for (var k = 0; k < 26; k++) click(b, rnd() * 0.32, 2200 + rnd() * 5200, 0.3 + rnd() * 0.6, rnd() * 0.5 - 0.25, 0.012); burst(b, 0, 0.35, 5200, 0.5, 0.4, 0); return b; },
  hammer: function () { var b = buf(1.2); [0, 0.3, 0.6].forEach(function (t) { thump(b, t, 300, 40, 0.8, 0, 0.7); click(b, t, 2800, 0.8, 0, 0.02); }); return b; },
  gift: function () { var b = buf(1.6); rustle(b, 0, 0.5, 0.5, 0); return mix(b, chime([74, 79, 83], 0.4), 0.9, 0.45); },
  page: function () { var b = buf(0.4); sweep(b, 0, 0.3, 1800, 4200, 0.7, 0.6, 0.2); return b; },
  // The forest walk. Side sounds are made in the middle; the game puts them left or right.
  step: function () { var b = buf(0.35); thump(b, 0, 105, 32, 0.5, 0, 0.7); rustle(b, 0.01, 0.14, 0.45, 0); return b; },
  f_berry: function () { var b = buf(0.8); [0, 0.13, 0.26].forEach(function (t, k) { marimba(b, t, mtof(79 + k * 4), 0.7, 0); }); rustle(b, 0, 0.3, 0.3, 0); return b; },
  f_mushroom: function () { var b = buf(0.8); [0, 0.2].forEach(function (t) { tone(b, t, 0.13, 240, 0.8, 0, { to: 460, exp: true, attack: 0.005, release: 0.03 }); }); return b; },
  f_nut: function () { var b = buf(0.8); [0, 0.11, 0.2, 0.27, 0.32].forEach(function (t, k) { click(b, t, 1500, 0.9 - k * 0.14, 0, 0.018); thump(b, t, 520, 70, 0.4 - k * 0.06, 0, 0.2); }); return b; },
  f_flower: function () { var b = buf(0.9); [84, 88, 91].forEach(function (m, k) { bell(b, k * 0.09, mtof(m), 0.35, 0, 0.7); }); return b; },
  f_chest: function () { var b = buf(1.1); for (var k = 0; k < 8; k++) glass(b, k * 0.08, 2400 + rnd() * 2400, 0.35, 0); return b; },
  f_log: function () { var b = buf(0.9); for (var k = 0; k < 24; k++) tone(b, k * 0.024, 0.03, 130 + k * 4 + rnd() * 25, 0.6, 0, { wave: "saw", attack: 0.004, release: 0.01 }); thump(b, 0.6, 62, 13, 1, 0, 0.6); return b; },
  f_branch: function () { var b = buf(0.8); sweep(b, 0, 0.45, 5200, 1500, 0.7, 0.9, 0); rustle(b, 0.1, 0.35, 0.6, 0); return b; },
  f_bunny: function () { var b = buf(1); [0, 0.18, 0.5, 0.68].forEach(function (t) { thump(b, t, 150, 34, 0.6, 0, 0.6); }); rustle(b, 0.02, 0.8, 0.25, 0); return b; },
  jump: function () { var b = buf(0.8); sweep(b, 0, 0.3, 500, 1700, 1, 0.6, 0); thump(b, 0.45, 90, 20, 0.9, 0, 0.8); rustle(b, 0.46, 0.2, 0.5, 0); return b; },
  duckdown: function () { var b = buf(0.6); sweep(b, 0, 0.4, 1700, 500, 1, 0.8, 0); return b; },
  bump: function () { var b = buf(0.6); thump(b, 0, 80, 14, 1, 0, 0.9); rustle(b, 0.05, 0.35, 0.6, 0); return b; },
  pick: function () { var b = buf(0.5); rustle(b, 0, 0.14, 0.6, 0); marimba(b, 0.12, mtof(84), 0.6, 0); return b; },
  // The pond
  cast: function () { var b = buf(1.7); sweep(b, 0, 0.4, 700, 3200, 1.2, 0.8, 0); for (var k = 0; k < 18; k++) click(b, 0.3 + k * 0.03, 3200, 0.25, 0, 0.008); splash(b, 1.0, 0.45, 0); return b; },
  nibble: function () { var b = buf(0.35); tone(b, 0, 0.09, 420, 0.8, 0, { to: 760, exp: true, attack: 0.003, release: 0.03 }); return b; },
  bite: function () { var b = buf(1.1); splash(b, 0, 1, 0); bell(b, 0, 1568, 0.5, 0, 0.5); bell(b, 0.12, 1568, 0.5, 0, 0.5); return b; },
  pull: function () { var b = buf(0.8); splash(b, 0, 0.8, 0); for (var k = 0; k < 14; k++) click(b, k * 0.04, 2600, 0.5, 0, 0.012); return b; },
  reel: function () { var b = buf(0.7); for (var k = 0; k < 18; k++) click(b, k * 0.035, 3000 + k * 40, 0.6, 0, 0.012); return b; },
  caught: function () { var b = buf(1.4); splash(b, 0, 0.7, 0); for (var k = 0; k < 6; k++) thump(b, 0.5 + k * 0.11, 210, 38, 0.6, 0, 0.8); return b; },
  thunder: function () { var b = buf(3.4), lp = lowpass(130), l2 = lowpass(420); for (var i = 0; i < b.l.length; i++) { var t = i / RATE; put(b, i, (lp(noise()) * 4 + l2(noise()) * 0.6) * Math.min(1, t * 9) * Math.exp(-t * 1.1) * (0.7 + 0.3 * Math.sin(t * 13)), 0.3 * Math.sin(t)); } return b; },
  townbell: function () { var b = buf(5); [0, 1.5].forEach(function (t) { [1, 2, 2.4, 3, 4.1].forEach(function (h, k) { tone(b, t, 3.4, 196 * h, 0.5 / (k + 1), 0, { decay: 0.9 + k * 0.5, attack: 0.003, release: 0.4 }); }); click(b, t, 1500, 0.6, 0, 0.02); }); return b; },
  // The animals: real recordings. The little ones are the same voices, higher.
  hen: call("hen"), duck: call("duck"), rabbit: call("rabbit"), goat: call("goat2"), sheep: call("sheep"), cow: call("cow"), pig: call("pig"), bees: function () { return fade(rec(buf(2.9), 0, "bees", 1, 0), 0.4, 0.6); }, horse: call("horse"), dog: call("dog", 1, 2), cat: call("cat"), rooster: call("rooster"),
  hen_b: call("hen2", 1.9), duck_b: call("duck2", 1.7), rabbit_b: call("rabbit", 1.5), goat_b: call("goat", 1.4), sheep_b: call("sheep", 1.45), cow_b: call("cow", 1.4), pig_b: call("pig", 1.4), bees_b: function () { return fade(rec(buf(2.2), 0, "bees", 1, 0, 1.25), 0.3, 0.5); }, horse_b: call("horse", 1.35),
  // Music, all original
  theme: function () { return tuneOf(false); },
  dance: function () { return tuneOf(true); },
  // Places, looped
  amb_farm: function () { var b = windy(13, 0.14, 330); birds(b, 13, 0.14, 7); rec(b, 3, "hen", 0.1, 0.7); rec(b, 7.6, "cow", 0.06, -0.8); rec(b, 10, "sheep", 0.05, 0.5); return loopify(b, 1); },
  amb_night: function () { var b = buf(11); roomTone(b, 0.12, 220); chirps(b, 0, 9.8, 0.05); chirps(b, 0.27, 9.4, 0.035); tone(b, 5, 0.3, 392, 0.05, -0.7, { attack: 0.06, release: 0.12 }); tone(b, 5.45, 0.7, 370, 0.05, -0.7, { attack: 0.06, release: 0.2 }); return loopify(b, 1); },
  amb_rain: function () { return loopify(rainy(9, 0.2), 1); },
  amb_barn: function () { var b = buf(13); roomTone(b, 0.2, 260); for (var k = 0; k < 9; k++) rustle(b, rnd() * 12, 0.3, 0.05, rnd() * 1.6 - 0.8); rec(b, 1.5, "hen2", 0.12, 0.6); rec(b, 6, "goat", 0.08, -0.7); rec(b, 9.3, "hen", 0.1, 0.3); return loopify(b, 1); },
  amb_forest: function () { var b = windy(13, 0.18, 420); birds(b, 13, 0.2, 13); return loopify(b, 1); },
  amb_pond: function () { var b = stream(12, 0.4); birds(b, 12, 0.08, 4); [2.2, 5.1, 8.3].forEach(function (t, k) { for (var q = 0; q < 3; q++) voice(b, t + q * 0.22, 0.14, 95, "o", 0.25, k * 0.6 - 0.6, { flutter: 30, size: 1.2 }); }); return loopify(b, 1); },
  amb_market: function () { var b = buf(12), k; roomTone(b, 0.25, 380); for (k = 0; k < 40; k++) { var f = 110 + rnd() * 130; voice(b, rnd() * 11, 0.12 + rnd() * 0.2, f, ["a", "e", "o", "uh"][Math.floor(rnd() * 4)], 0.14, rnd() * 1.8 - 0.9, { to: f * 0.9, breath: 0.2 }); } for (k = 0; k < 6; k++) glass(b, rnd() * 11, 2600 + rnd() * 1500, 0.05, rnd() * 1.6 - 0.8); birds(b, 12, 0.05, 3); return loopify(b, 1); },
  amb_work: function () { var b = buf(9), k; for (k = 0; k < 90; k++) click(b, rnd() * 8.9, 1200 + rnd() * 3000, 0.1 + rnd() * rnd() * 0.5, rnd() * 0.8 - 0.4, 0.014); roomTone(b, 0.7, 160); for (k = 0; k < 9; k++) click(b, k, 3000, 0.1, 0.5, 0.01); return loopify(b, 1); }
};
var SOUND_NAMES = Object.keys(M);
var LEVEL = { click: 0.3, tick: 0.45, good: 0.55, bad: 0.5, cash: 0.5, levelup: 0.6, badge: 0.6, ripe: 0.5, page: 0.3, bag: 0.45, theme: 0.5, dance: 0.5, thunder: 0.6, step: 0.32, water: 0.45, bump: 0.6, nibble: 0.5, bees: 0.5, bees_b: 0.45,
  amb_farm: 0.16, amb_night: 0.12, amb_rain: 0.15, amb_barn: 0.15, amb_forest: 0.16, amb_pond: 0.16, amb_market: 0.16, amb_work: 0.13 };
// For the sound list: [sound, what it means, left or right]
var GUIDE = [["f_berry", "Forest: berries, here on the left. Press Left", -0.85], ["f_mushroom", "Forest: mushrooms, here on the right. Press Right", 0.85], ["f_nut", "Forest: nuts fall from a tree"], ["f_flower", "Forest: wild flowers"], ["f_chest", "Forest: something shiny! It is worth it"], ["f_bunny", "Forest: a small animal that is lost"], ["f_log", "Forest: a log on the path. Press Up to jump"], ["f_branch", "Forest: a low branch. Press Down to duck"], ["bump", "You walked into it. Nothing is lost"],
  ["nibble", "Pond: only a nibble. Wait"], ["bite", "Pond: a bite! Press Space at once"], ["pull", "Pond: the fish pulls, here to the left. Press Left", -0.85], ["caught", "Pond: a fish in your net"], ["ripe", "Something on the farm is ready"], ["timer", "The workshop is done"], ["levelup", "You reached a new level"], ["badge", "You earned a badge"], ["born", "An animal is born"]];

function normalize(b, peak) { var m = 0; for (var i = 0; i < b.l.length; i++) m = Math.max(m, Math.abs(b.l[i]), Math.abs(b.r[i])); if (m > 0) { var k = peak / m; for (var j = 0; j < b.l.length; j++) { b.l[j] *= k; b.r[j] *= k; } } return b; }
function make(name) { seed = 12345 + name.length * 977 + name.charCodeAt(0) * 31; return normalize((M[name] || M.click)(), LEVEL[name] || 0.6); }
function wavBytes(b) {
  var n = b.l.length, out = new Uint8Array(44 + n * 6), v = new DataView(out.buffer);
  var w = function (o, s) { for (var i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 6, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 6, true); v.setUint16(32, 6, true); v.setUint16(34, 24, true); w(36, "data"); v.setUint32(40, n * 6, true);
  for (var i = 0, o = 44; i < n; i++) for (var c = 0; c < 2; c++) { var x = Math.max(-1, Math.min(1, (c ? b.r : b.l)[i])), s = Math.round(x * 8388607); if (s < 0) s += 16777216; out[o++] = s & 255; out[o++] = (s >> 8) & 255; out[o++] = (s >> 16) & 255; }
  return out;
}
var LOOPS = SOUND_NAMES.filter(function (n) { return /^amb_/.test(n); }), LOOP_SECONDS = { amb_farm: 12, amb_night: 10, amb_rain: 8, amb_barn: 12, amb_forest: 12, amb_pond: 11, amb_market: 11, amb_work: 8 };
return { RATE: RATE, SOUND_NAMES: SOUND_NAMES, LOOPS: LOOPS, LOOP_SECONDS: LOOP_SECONDS, GUIDE: GUIDE, make: make, wavBytes: wavBytes };
}
if (typeof module !== "undefined" && typeof FLREC === "undefined") var FLREC = require("./animals.js");
var FLS = FarmingLifeSounds();
if (typeof module !== "undefined") module.exports = FLS;

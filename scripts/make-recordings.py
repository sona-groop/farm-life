# SPDX-License-Identifier: AGPL-3.0-or-later
# Farming Life. Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Makes www/animals.js: the real voices of the animals. Every original is CC0 (public domain): see www/SOURCES.md.
# It downloads each original once into a folder outside the project, checks its fingerprint, cuts out one call,
# and keeps it uncompressed: 48,000 Hz, 24-bit PCM.
#   nix-shell -p 'python3.withPackages (p: [ p.numpy p.scipy p.soundfile ])' --run 'python3 -I scripts/make-recordings.py CACHE_FOLDER'
import base64, hashlib, json, os, sys, time, urllib.parse, urllib.request
import numpy as np, soundfile as sf
from scipy.signal import resample_poly, butter, sosfilt
RATE = 48000
CACHE, ROOT = sys.argv[1], os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BSB = "Joseph Sardin, BigSoundBank.com"
def commons(name): h = hashlib.md5(name.encode()).hexdigest(); return "https://upload.wikimedia.org/wikipedia/commons/%s/%s/%s" % (h[0], h[:2], urllib.parse.quote(name))
def bank(n): return "https://bigsoundbank.com/UPLOAD/bwf-en/%s.wav" % n
# file: (address, what it is, who made it, sha256 of the original)
ORIGINALS = {
  "0282.wav": (bank("0282"), "Henhouse", BSB, ""), "0283.wav": (bank("0283"), "Rooster song", BSB, ""), "0276.wav": (bank("0276"), "Ducks", BSB, ""),
  "2383.wav": (bank("2383"), "Cow moos", BSB, ""), "2343.wav": (bank("2343"), "Sheep", BSB, ""), "0880.wav": (bank("0880"), "Dwarf goat bleating", BSB, ""),
  "0863.wav": (bank("0863"), "Horse neighing", BSB, ""), "0682.wav": (bank("0682"), "Barking of a Spitz", BSB, ""), "1890.wav": (bank("1890"), "Meow, cat", BSB, ""),
  "pig.flac": (commons("618483_foleyhaven_piglet-squeal-01.flac"), "Piglet squeal", "Foleyhaven, Wikimedia Commons", ""),
  "rabbit.wav": (commons("Rabbit_oinks_and_squeaks.wav"), "Rabbit oinks and squeaks", "kessir, Wikimedia Commons", ""),
  "bees.ogg": (commons("Honeybee-hive.ogg"), "Honeybee hive", "Skinkie, Wikimedia Commons", ""),
}
# name: (original, from second, seconds). None: from the first loud moment.
CUTS = json.load(open(os.path.join(ROOT, "scripts", "cuts.json")))
SUMS = json.load(open(os.path.join(ROOT, "scripts", "originals.json"))) if os.path.exists(os.path.join(ROOT, "scripts", "originals.json")) else {}
def original(f):
    os.makedirs(CACHE, exist_ok=True); path = os.path.join(CACHE, f)
    if not os.path.exists(path):
        req = urllib.request.Request(ORIGINALS[f][0], headers={"User-Agent": "GameSoundFetcher/1.0"})
        with urllib.request.urlopen(req, timeout=120) as r, open(path + ".part", "wb") as o: o.write(r.read())
        os.replace(path + ".part", path); time.sleep(1)
    s = hashlib.sha256(open(path, "rb").read()).hexdigest()
    if SUMS.setdefault(f, s) != s: sys.exit(f + " is not the original this was made from")
    x, sr = sf.read(path, always_2d=True, dtype="float64"); x = x.mean(axis=1)
    if sr != RATE: g = np.gcd(RATE, sr); x = resample_poly(x, RATE // g, sr // g)
    return sosfilt(butter(2, 60, "high", fs=RATE, output="sos"), x)   # only the rumble below hearing goes
out = {}
for name, (f, a, n) in CUTS.items():
    x = original(f); y = x[int(a * RATE):int((a + n) * RATE)].copy()
    i, o = int(.008 * RATE), int(min(.12, n / 4) * RATE); y[:i] *= np.linspace(0, 1, i); y[-o:] *= np.linspace(1, 0, o)
    y *= 0.9 / np.abs(y).max(); v = np.clip(np.round(y * 8388607), -8388608, 8388607).astype("<i4")
    out[name] = base64.b64encode(v.view(np.uint8).reshape(-1, 4)[:, :3].tobytes()).decode(); print(name, f, len(y) / RATE, "seconds")
with open(os.path.join(ROOT, "www", "animals.js"), "w") as o:
    o.write("// Farming Life. Copyright (C) 2026 Carol and Josh (jhdrummer3). The recordings are CC0: see SOURCES.md. Uncompressed 48,000 Hz, 24-bit PCM.\nvar FLREC = " + json.dumps(out, separators=(",", ":")) + ";\nif (typeof module !== \"undefined\") module.exports = FLREC;\n")
json.dump(SUMS, open(os.path.join(ROOT, "scripts", "originals.json"), "w"), indent=1)
with open(os.path.join(ROOT, "www", "SOURCES.md"), "w") as o:
    o.write("# Where the animals' voices come from\n\nReal recordings, all CC0 1.0 (public domain). `scripts/make-recordings.py` cut them. All other sounds and\nall tunes are made by the game itself.\n\n")
    for f, (u, what, who, _) in ORIGINALS.items(): o.write("- %s, by %s: %s\n" % (what, who, u))

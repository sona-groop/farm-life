# SPDX-License-Identifier: AGPL-3.0-or-later
# Farm Life. Copyright (C) 2026 Carol and Josh (jhdrummer3).
# The listener of accessibility-test.sh. Run it only through that script: it makes the private folders first.
import os, subprocess, sys, time
T, D = os.environ["TEST_DIR"], os.environ["DISPLAY"]
assert D != ":0" and os.environ["XDG_RUNTIME_DIR"].startswith(T) and os.environ["HOME"].startswith(T)
launcher = subprocess.Popen([os.environ["AT_SPI_LAUNCHER"], "--launch-immediately"], stderr=subprocess.DEVNULL); time.sleep(1)
where = subprocess.run(["gdbus", "call", "--session", "--dest", "org.a11y.Bus", "--object-path", "/org/a11y/bus", "--method", "org.a11y.Bus.GetAddress"], capture_output=True, text=True).stdout
print("accessibility bus:", where.strip()); assert T in where, "this is not a private accessibility bus"
import gi
gi.require_version("Atspi", "2.0")
from gi.repository import Atspi, GLib
Atspi.init(); heard = []; twice = []; bad = []; n = 0
def words(o):
    r = o.get_role_name(); s = o.get_state_set(); t = o.get_name() or ""
    if r == "check box": t += ", " + ("checked" if s.contains(Atspi.StateType.CHECKED) else "not checked")
    # GTK gives the focus to a nameless button inside a list. Linda and Orca then read the list above it, and what is chosen in it.
    if r == "toggle button" and not t:
        p = o.get_parent()
        while p and p.get_role_name() not in ("combo box", "frame"): p = p.get_parent()
        if p and p.get_role_name() == "combo box": return chosen(p)
    return (r, t)
def chosen(p):
    q = Atspi.Accessible.get_selection_iface(p); c = q.get_selected_child(0) if q and q.get_n_selected_children() else None
    return ("combo box", (p.get_name() or "") + ", " + ((c.get_name() if c else "") or ""))
def on(e):
    try:
        if e.type.startswith("object:state-changed:focused") and e.detail1: heard.append(words(e.source))
    except GLib.Error: pass
lis = Atspi.EventListener.new(on); lis.register("object:state-changed:focused")
app = subprocess.Popen(["gjs", "linux/main.js"], stdout=open(T + "/said", "w"), stderr=open(T + "/log", "w"))
loop = GLib.MainContext.default()
def settle(s=0.35):
    end = time.time() + s
    while time.time() < end:
        while loop.pending(): loop.iteration(False)
        time.sleep(0.01)
def x(*a): return subprocess.run(["xdotool", *a], capture_output=True, text=True).stdout.strip()
win = ""
for _ in range(60):
    settle(0.2); win = x("search", "--onlyvisible", "--name", "Farm Life").split("\n")[0]
    if win: break
assert win, "no window: " + open(T + "/log").read()[-500:]
x("windowfocus", win); settle(1.5)
def press(k, s=0.35):   # a busy computer gets up to 4 seconds more to answer
    heard.clear(); x("key", k); settle(s); end = time.time() + 4
    while not heard and k != "Escape" and time.time() < end: settle(0.1)
    if heard: settle(0.05)
    return heard[-1] if heard else None
def must(ok, what):
    global n; n += 1
    if not ok: bad.append(what); print("NOT OK " + what)
def frame():
    d = Atspi.get_desktop(0)
    for i in range(d.get_child_count()):
        a = d.get_child_at_index(i)
        if a and a.get_child_count(): return a.get_child_at_index(0)
def walk(o, out):
    if not o: return out
    s = o.get_state_set()
    if not s.contains(Atspi.StateType.SHOWING) and o.get_role_name() not in ("frame",): pass
    out.append((o.get_role_name(), chosen(o)[1] if o.get_role_name() == "combo box" else o.get_name() or "", s.contains(Atspi.StateType.FOCUSABLE), s.contains(Atspi.StateType.VISIBLE), s.contains(Atspi.StateType.FOCUSED)))
    if o.get_role_name() != "combo box":
        for i in range(o.get_child_count()): walk(o.get_child_at_index(i), out)
    return out
# Every page: a title, a place to be, and a name on everything that can have the focus; Tab reaches all of it
def look(title, back=None):
    f = frame(); name = f.get_name(); tree = walk(f, []); can = [t for t in tree if t[2] and t[3] and t[0] not in ("frame", "panel", "scroll pane", "viewport")]
    first = [t for t in tree if t[4]]; print("  %-46s first: %s, %d places" % (name, first[:1], len(can))); must(title in name, "should be " + title + ", not " + name); must(len(first) > 0 and first[0][1], name + " has no first place")
    for r, t, _a, _b, _c in can: must(t.strip() != "", "%s: a %s has no name" % (name, r))
    seen = [t[1] for t in first]
    for _ in range(len(can) + 2):
        q = press("Tab", 0.05); twice.append(len(heard))
        if q: seen.append(q[1]); must(q[1].strip() != "", name + ": Tab comes to a nameless " + q[0]); must(q[0] != "combo box" or (", " in q[1] and not q[1].endswith(", ")), name + ": a list does not say what is chosen: " + q[1])
    missing = {t[1] for t in can if t[0] in ("push button", "button")} - set(seen); must(not missing, name + ": Tab does not reach " + ", ".join(sorted(missing)))
def go(k, title, s=0.4): h = press(k, s); must(h is not None and h[1], k + " says no first place"); look(title)
def back(title): press("Escape", 0.4); must(title in frame().get_name(), "Escape goes back to " + title + ", not " + frame().get_name())
def tab_to(ok, what):
    for _ in range(50):
        q = press("Tab", 0.05)
        if q and ok(q): return q
    must(False, "Tab finds " + what)
def lists(): return [t[1] for t in walk(frame(), []) if t[0] == "combo box"]
def end():
    log = open(T + "/log").read(); must("JS ERROR" not in log and "CRITICAL" not in log, "errors in the log: " + log[-600:]); app.terminate(); launcher.terminate()
    print("  focus messages for one Tab:", sorted(set(twice))); print("ACCESSIBILITY %s: %d checks, %d faults" % ("OK" if not bad else "NOT OK", n, len(bad))); sys.exit(1 if bad else 0)
PART = os.environ.get("TEST_PART", "")   # 1: every page. 2: what happens on them. Nothing: both. So the two can run side by side
look("sign in")
if PART != "2":
    go("h", "Help"); back("sign in"); go("s", "Settings")
    # A list with the arrows: open it, go down, choose; the new choice is heard
    tab_to(lambda q: q[1].startswith("How fast the farm"), "how fast the farm grows"); old = lists()[0]
    heard.clear(); x("key", "space"); settle(0.5); x("key", "Down"); settle(0.3); x("key", "Return"); settle(0.5); new = lists()[0]; said = open(T + "/said").read()
    print("  a list:", new); must(new != old and new.startswith("How fast the farm grows, "), "choosing in a list works and is named: " + new); must("SAY " + new.split(", ", 1)[1][:12] in said, "the app voice says the entries of an open list: " + said[-300:])
    back("sign in")
go("n", "New farm"); tab_to(lambda q: q[1] == "Your name", "the name")
x("type", "Ann"); settle(0.3); h = press("Return", 0.8); must(h and h[1] == "Name of your farm", "then the name of the farm: " + str(h)); look("New farm: its name"); tab_to(lambda q: q[1] == "Name of your farm", "the name of the farm")
x("type", "Owl Creek"); settle(0.3); h = press("Return", 0.8); must(h and h[1].startswith("1. A girl"), "then who you are: " + str(h)); look("who are you"); h = press("3", 0.8); must(h and h[1].startswith("PIN"), "then the PIN: " + str(h)); look("a PIN")
tab_to(lambda q: q[1].startswith("PIN"), "the PIN"); h = press("Return", 0.8); print("  the farm:", h); must(h and h[1].startswith("N. Next"), "the next thing to do is heard first"); look("Owl Creek")
if PART != "2":
    for k, title in [("1", "Fields"), ("2", "Barn"), ("3", "Workshop"), ("4", "Market"), ("5", "Neighbors"), ("6", "Outside"), ("7", "Today"), ("8", "Tool shop"), ("9", "Your notebook"), ("g", "Gifts from farm to farm"), ("s", "Settings"), ("h", "Help"), ("y", "You and your farm")]: go(k, title); back("Owl Creek")
    h = press("v", 0.6); must(h is None or h[1], "saving keeps the place"); must("Your progress is saved: Owl Creek" in open(T + "/said").read(), "saving is said")
    press("8", 0.4); tab_to(lambda q: "A farm dog" in q[1], "the dog"); h = press("Return", 0.8); print("  the dog:", h); must(h and h[1] == "Name", "the name of the dog is asked"); look("A name for your farm dog"); tab_to(lambda q: q[1] == "Name", "the name"); x("type", "Bear"); settle(0.3); h = press("Return", 0.8); must(h and h[1] == "P. Pet Bear", "typing replaces the first name: " + str(h)); look("Bear"); back("Barn"); back("Owl Creek")
    press("9", 0.4)
    for k, title in [("1", "Your bag"), ("2", "The neighbors"), ("3", "Your badges"), ("4", "Ribbons"), ("5", "Crops"), ("6", "Animals")]: go(k, title); back("Your notebook")
    back("Owl Creek")
if PART == "1":
    h = press("o", 0.8); must(h and h[1].startswith("Sign in to Owl Creek"), "signing out, and the farm is first: " + str(h)); look("sign in"); tab_to(lambda q: q[1].startswith("Sign in to"), "the farm"); h = press("Return", 0.8); must(h and h[1].startswith("N. "), "signed in again: " + str(h)); end()
h = press("n", 0.6); must("Choose seeds" in frame().get_name(), "N goes to the seeds"); look("Choose seeds")
tab_to(lambda q: "Radishes" in q[1], "radishes"); h = press("Return", 0.8); print("  planted:", h); must(h and h[1], "a place after planting"); look("Fields")
for k, what in [("w", "water"), ("d", "weeds"), ("c", "compost")]: h = press(k, 0.6); print("  %s: %s" % (what, h)); must(h and h[1], "a place after the " + what)
said = open(T + "/said").read(); must("You watered 4 fields" in said, "the watering is said"); heard.clear(); settle(11); must(not heard, "a growing field does not move the focus: " + str(heard[:2])); back("Owl Creek")
press("7", 0.4); h = press("g", 0.8); print("  the gift:", h); must(h and h[1], "a place after the gift"); must("you find" in open(T + "/said").read(), "the gift is said"); look("Today"); back("Owl Creek")
press("6", 0.4); go("4", "Learn the sounds"); back("Outside")
for k, title, first in [("1", "The forest", "Up"), ("2", "The pond", "Throw")]:
    h = press(k, 0.8); print("  outside:", h); must(h and first in h[1], "the first button outside is heard"); look(title); heard.clear(); settle(2); must(not heard, "the moving picture is silent: " + str(heard[:2])); press("p", 0.5); look(title); press("Escape", 0.6); must("Outside" in frame().get_name(), "Escape goes home from " + title + ": " + frame().get_name())
back("Owl Creek"); end()

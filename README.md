# Farm Life

A quiet farm that grows in real time, and that you can play fully by ear. Plant, harvest, raise animals, make
things, and help your neighbors. Walk through a forest that you hear around you, and find out why the old bell in
town is silent. Made for blind and sighted players alike. For Windows, Linux and Android, and it also runs in a
web browser.

Nothing dies, nothing rots, and nobody hurries you. There is nothing to buy with real money.

## Your own farm

- You sign in when the game starts. Your last farm is the first button, so Enter is enough. A PIN is up to you. If
  you are the only one who plays, turn on "Stay signed in" in Settings. This sign in is only on your device: it is
  not an account on the internet.
- Give your farm a name, and choose who you are: a girl or a woman, a boy or a man, or just a farmer. The neighbors
  talk about you that way.
- Choose the name of every animal, of the farm dog and of the barn cat.
- Y on the home page changes all of that later. V saves your progress right now. It also saves by itself.

## One key for the whole farm

On the home page, N always does the next useful thing. You can run the farm with N alone, or go everywhere yourself.
Tab and Enter work everywhere. Most buttons have a letter or a number that is said first. Escape goes back.

- F1 help, F2 app voice, F3 sounds, F4 background sounds.

## The farm

- Every farm starts with 20,000 coins.
- 28 crops, from radishes (two minutes) to moonflowers (a whole day). They also grow while the game is closed.
  If real time is too slow for you, choose Quick in Settings.
- Water, pull the weeds, and spread compost. Two of them make a good crop. All three make an excellent one.
- Up to 48 fields. You get more with every few levels.
- Nine kinds of animals, with their real voices. Brush them, and win their hearts. Two friends
  can have a little one, and sometimes it is twins. A golden coat is very rare.
- A workshop with 20 recipes: bread, jam, cheese, sweaters, pies and more.
- A market with new prices every day, crops in season, and a tool shop with a scarecrow named Gus.

## Outside, by ear

In the forest, things are on your left, on your right, or straight ahead. Press the arrow key to where you hear
them. Jump over logs, duck under branches, and maybe find somebody who is lost. At the pond, wait for the splash with
the bell. In the evening, call your animals home. Three speeds, and "No rush" waits for you. Headphones help.

## The people

Opal, Hank, Marisol, Theo and Junie order from your farm, and tell you more each time: 25 chapters, and one bell.

## Every day

A gift box, three chores, and the fair of the month. If you miss a day, you lose nothing.

You can send a gift to another farm: the game gives you a code of nine letters and numbers, and your friend types
it in. The gift is inside the code, so nothing goes over the internet.

While the game is closed, a notification tells you what is ready, never between ten at night and eight in the
morning. You can turn that off. In a web browser, there are no notifications.

## Make it fit you

Large text, high contrast, and pictures for those who can see them; everything in the pictures is also spoken. Several
people can play on one device, each with an own farm. Everything stays on your device.

## Voices and sounds

The people speak with Piper AI voices on Windows and Linux. Each voice downloads the first time, 60 to 120 MB. On
Android, or if you like it better, the phone's or computer's own voices speak, or your screen reader does. The
animals are real recordings, all CC0: see `www/SOURCES.md`. All other sounds and tunes are made by the game itself.
Everything is uncompressed.

## Install

Every release has:

- Windows: `FarmLife-Setup.exe`, or `FarmLife-Windows.zip`.
- Linux: `FarmLife-Linux-Installer.sh`. Run `bash FarmLife-Linux-Installer.sh`. It works on Arch, Debian,
  Ubuntu, Fedora and NixOS (Sona).
- Android: `FarmLife.apk`.
- Web: `FarmLife-Web.zip`. Unpack it, and open `index.html`.

## Tests

`node tests/test_game.js` plays whole farms with a clock of its own, for weeks, to the end of the story, and also
with a player who presses anything. The other files in `tests` run the windows on a hidden screen, listen to what a
screen reader gets, and try the Linux download on each Linux family.

All people and places in this game are made up.

Copyright (C) 2026 Carol and Josh (jhdrummer3). GNU AGPL version 3 or later.

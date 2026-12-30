# SPDX-License-Identifier: AGPL-3.0-or-later
# Farming Life. Copyright (C) 2026 Carol and Josh (jhdrummer3).
{ lib, stdenv, gjs, gtk3, gobject-introspection, wrapGAppsHook3, gst_all_1, at-spi2-core, libsoup_3, glib-networking
, gsettings-desktop-schemas, python3, espeak-ng, procps, piper-tts }:

stdenv.mkDerivation {
  pname = "farming-life";
  version = "1.0.0";
  src = lib.cleanSource ./.;
  nativeBuildInputs = [ wrapGAppsHook3 gobject-introspection ];
  buildInputs = [ gjs gtk3 at-spi2-core libsoup_3 glib-networking gsettings-desktop-schemas
    gst_all_1.gstreamer gst_all_1.gst-plugins-base gst_all_1.gst-plugins-good ];
  dontBuild = true;
  installPhase = ''
    runHook preInstall
    d=$out/share/farming-life
    mkdir -p $d/www $d/linux $out/bin
    cp www/farm.js www/animals.js www/sounds.js www/outdoors.js www/game.js www/draw.js www/SOURCES.md $d/www/
    cp linux/main.js linux/makesounds.js linux/away.js linux/speak_helper.py linux/app_voices.py $d/linux/
    cat > $out/bin/farming-life <<SH
    #!${stdenv.shell}
    exec ${gjs}/bin/gjs $d/linux/main.js "\$@"
    SH
    chmod +x $out/bin/farming-life
    install -Dm644 data/org.sona.FarmingLife.desktop $out/share/applications/org.sona.FarmingLife.desktop
    install -Dm644 data/org.sona.FarmingLife.svg $out/share/icons/hicolor/scalable/apps/org.sona.FarmingLife.svg
    runHook postInstall
  '';
  preFixup = ''
    gappsWrapperArgs+=(--prefix PATH : ${lib.makeBinPath [ python3 espeak-ng procps gjs ]} --set-default BP_PIPER ${piper-tts}/bin/piper)
  '';
  meta = {
    description = "Farming Life: a quiet farm that grows in real time, with crops, animals, neighbors and a forest played by ear. An accessible audio game";
    license = lib.licenses.agpl3Plus;
    mainProgram = "farming-life";
    platforms = lib.platforms.linux;
  };
}

; SPDX-License-Identifier: AGPL-3.0-or-later
; Copyright (C) 2026 Carol and Josh (jhdrummer3).
Unicode true
!include "MUI2.nsh"
Name "Farming Life"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Farming Life"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define UKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\FarmingLife"
!define MUI_ICON "${SRC}/resources/app/icon.ico"
!insertmacro MUI_PAGE_LICENSE "${SRC}/LICENSE-FARMING-LIFE.txt"
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\FarmingLife.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
; While reminders are on, the game is still running beside the clock, and its files cannot be replaced. Its
; own program is asked to close, and then stopped. The game is saved after every step.
!macro CloseGame
  nsExec::Exec 'taskkill /IM FarmingLife.exe'
  Pop $0
  Sleep 1500
  nsExec::Exec 'taskkill /F /IM FarmingLife.exe'
  Pop $0
  Sleep 500
!macroend
Section
  !insertmacro CloseGame
  SetOutPath "$INSTDIR"
  File /r "${SRC}/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Farming Life.lnk" "$INSTDIR\FarmingLife.exe" "" "$INSTDIR\resources\app\icon.ico"
  CreateShortcut "$DESKTOP\Farming Life.lnk" "$INSTDIR\FarmingLife.exe" "" "$INSTDIR\resources\app\icon.ico"
  WriteRegStr HKCU "Software\Classes\AppUserModelId\org.sona.FarmingLife" "DisplayName" "Farming Life"
  WriteRegStr HKCU "${UKEY}" "DisplayName" "Farming Life"
  WriteRegStr HKCU "${UKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
  !insertmacro CloseGame
  DeleteRegKey HKCU "Software\Classes\AppUserModelId\org.sona.FarmingLife"
  Delete "$SMPROGRAMS\Farming Life.lnk"
  Delete "$DESKTOP\Farming Life.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Farming Life"
  DeleteRegKey HKCU "${UKEY}"
SectionEnd

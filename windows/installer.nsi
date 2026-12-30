; SPDX-License-Identifier: AGPL-3.0-or-later
; Copyright (C) 2026 Carol and Josh (jhdrummer3).
Unicode true
!include "MUI2.nsh"
Name "Farm Life"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Farm Life"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define UKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\FarmLife"
!define MUI_ICON "${SRC}/resources/app/icon.ico"
!insertmacro MUI_PAGE_LICENSE "${SRC}/LICENSE-FARM-LIFE.txt"
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\FarmLife.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
; While reminders are on, the game is still running beside the clock, and its files cannot be replaced. Its
; own program is asked to close, and then stopped. The game is saved after every step.
!macro CloseGame
  nsExec::Exec 'taskkill /IM FarmingLife.exe'
  Pop $0
  nsExec::Exec 'taskkill /IM FarmLife.exe'
  Pop $0
  Sleep 1500
  nsExec::Exec 'taskkill /F /IM FarmingLife.exe'
  Pop $0
  nsExec::Exec 'taskkill /F /IM FarmLife.exe'
  Pop $0
  Sleep 500
!macroend
Section
  !insertmacro CloseGame
  ; The game was called Farming Life before 1.1.0: take away the old program and its shortcuts.
  ; Farms and settings (in AppData\Roaming\Farming Life) stay, and Farm Life uses them.
  Delete "$SMPROGRAMS\Farming Life.lnk"
  Delete "$DESKTOP\Farming Life.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Farming Life"
  DeleteRegKey HKCU "Software\Classes\AppUserModelId\org.sona.FarmingLife"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\FarmingLife"
  SetOutPath "$INSTDIR"
  File /r "${SRC}/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Farm Life.lnk" "$INSTDIR\FarmLife.exe" "" "$INSTDIR\resources\app\icon.ico"
  CreateShortcut "$DESKTOP\Farm Life.lnk" "$INSTDIR\FarmLife.exe" "" "$INSTDIR\resources\app\icon.ico"
  WriteRegStr HKCU "Software\Classes\AppUserModelId\org.sona.FarmLife" "DisplayName" "Farm Life"
  WriteRegStr HKCU "${UKEY}" "DisplayName" "Farm Life"
  WriteRegStr HKCU "${UKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
  !insertmacro CloseGame
  DeleteRegKey HKCU "Software\Classes\AppUserModelId\org.sona.FarmLife"
  Delete "$SMPROGRAMS\Farm Life.lnk"
  Delete "$DESKTOP\Farm Life.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Farm Life"
  DeleteRegKey HKCU "${UKEY}"
SectionEnd

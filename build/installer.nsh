; Hooks do instalador NSIS (o electron-builder inclui build/installer.nsh sozinho).
;
; customCheckAppRunning substitui a verificação padrão de "app aberto". A padrão
; conta os processos com (Get-CimInstance ...).Count, e no PowerShell 5.1 esse
; .Count vem vazio quando há um processo só. Era o caso do servidor MCP que o
; Claude abre (Sunup.exe com ELECTRON_RUN_AS_NODE, sem janela): o instalador
; achava que nada estava aberto, não fechava o processo e a desinstalação da
; versão antiga falhava com "Falha ao desinstalar ... : 2".
;
; Aqui fechamos tudo o que roda de dentro da pasta de instalação (o app e
; qualquer servidor MCP) e conferimos com o tasklist antes de seguir.
;
; Até a 0.34 o app tinha outro nome (OLD_NAME). O instalador reconhece aquela
; versão pelo "guid" fixo do package.json, fecha o executável antigo e instala
; em ...\Sunup no lugar de ...\Morrow.
!define /ifndef OLD_NAME "Morrow"

!ifndef BUILD_UNINSTALLER
  Var oldInstallDir
  Var noDesktopLink
!endif

!macro sunupIsRunning _FILE _RETURN
  ; 0 = tem um _FILE deste usuário aberto
  nsExec::Exec `"$CmdPath" /C tasklist /FI "USERNAME eq %USERNAME%" /FI "IMAGENAME eq ${_FILE}" /FO CSV /NH | "$SYSDIR\findstr.exe" /B /I /C:"\"${_FILE}\""`
  Pop ${_RETURN}
!macroend

!macro sunupAnyRunning _RETURN
  !insertmacro sunupIsRunning "${APP_EXECUTABLE_FILENAME}" ${_RETURN}
  !ifndef BUILD_UNINSTALLER
    ${if} ${_RETURN} != 0
      !insertmacro sunupIsRunning "${OLD_NAME}.exe" ${_RETURN}
    ${endIf}
  !endif
!macroend

!macro sunupKill _DIR _FILE
  ; Pelo caminho: tudo o que roda de dentro da pasta de instalação.
  ${if} "${_DIR}" != ""
    nsExec::Exec `"$PowerShellPath" -NoProfile -NonInteractive -ExecutionPolicy Bypass -C "@(Get-CimInstance -ClassName Win32_Process | ? {$$_.ExecutablePath -and $$_.ExecutablePath.StartsWith('${_DIR}\', 'OrdinalIgnoreCase')}) | % { Stop-Process -Id $$_.ProcessId -Force -ErrorAction SilentlyContinue }"`
    Pop $0
  ${endIf}
  ; Pelo nome, caso o PowerShell não esteja disponível ou bloqueado. Sem /T: junto com
  ; o filtro de usuário o taskkill nunca termina, e os filhos têm o mesmo nome.
  nsExec::Exec `"$CmdPath" /C taskkill /F /IM "${_FILE}" /FI "USERNAME eq %USERNAME%"`
  Pop $0
!macroend

!macro sunupKillAll
  !insertmacro sunupKill "$INSTDIR" "${APP_EXECUTABLE_FILENAME}"
  !ifndef BUILD_UNINSTALLER
    !insertmacro sunupKill "$oldInstallDir" "${OLD_NAME}.exe"
  !endif
!macroend

; A pasta de instalação e o atalho da versão com o nome antigo. Roda no começo da
; instalação, com ou sem telas, antes de a versão antiga ser desinstalada (ela sabe a
; própria pasta pelo registro).
!macro sunupFromOldName
  ReadRegStr $oldInstallDir SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
  StrCpy $noDesktopLink "0"
  StrLen $R2 "\${OLD_NAME}"
  StrCpy $R3 $oldInstallDir "" -$R2
  ${if} $R3 == "\${OLD_NAME}"
    ; quem tinha apagado o atalho da área de trabalho continua sem ele
    ${if} ${isUpdated}
    ${andIfNot} ${FileExists} "$oldDesktopLink"
      StrCpy $noDesktopLink "1"
    ${endIf}
    ${if} $INSTDIR == $oldInstallDir
    ${orIf} $INSTDIR == "$oldInstallDir\${APP_FILENAME}"
      StrCpy $R3 $oldInstallDir -$R2
      StrCpy $INSTDIR "$R3\${APP_FILENAME}"
      StrCpy $appExe "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    ${endIf}
  ${endIf}
!macroend

!macro customInstall
  ${if} $noDesktopLink == "1"
    Delete "$newDesktopLink"
  ${endIf}
!macroend

!macro customCheckAppRunning
  !ifndef BUILD_UNINSTALLER
    !insertmacro sunupFromOldName
  !endif
  !insertmacro sunupAnyRunning $R0
  ${if} $R0 == 0
    ${ifNot} ${isUpdated}
      MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "$(appRunning)" /SD IDOK IDOK sunupDoClose
      Quit
    ${endIf}
    sunupDoClose:
    DetailPrint "$(appClosing)"
    StrCpy $R1 0
    sunupCloseLoop:
      !insertmacro sunupKillAll
      Sleep 700
      !insertmacro sunupAnyRunning $R0
      ${if} $R0 != 0
        Goto sunupClosed
      ${endIf}
      IntOp $R1 $R1 + 1
      ${if} $R1 < 5
        Sleep 1000
        Goto sunupCloseLoop
      ${endIf}
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(appCannotBeClosed)" /SD IDCANCEL IDRETRY sunupRetry
      Quit
      sunupRetry:
      StrCpy $R1 0
      Goto sunupCloseLoop
    sunupClosed:
    ; dá um tempo para o Windows soltar os arquivos
    Sleep 500
  ${endIf}
!macroend

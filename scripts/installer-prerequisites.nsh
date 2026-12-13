!ifndef CANVAS_ATLAS_PREREQUISITES_INCLUDED
!define CANVAS_ATLAS_PREREQUISITES_INCLUDED

!include "LogicLib.nsh"

; electron-builder also reads custom includes while generating its uninstaller.
; Prerequisites apply only to installation and portable application startup.
!ifndef BUILD_UNINSTALLER
  Var AtlasRuntimePowerShell
  Var AtlasRuntimeExitCode
  Var AtlasRuntimeLog

  Function EnsureCanvasAtlasRuntime
    InitPluginsDir
    StrCpy $AtlasRuntimeLog "$TEMP\Canvas-Atlas-runtime.log"

    ClearErrors
    File /oname=$PLUGINSDIR\ensure-windows-runtime.ps1 "${PROJECT_DIR}\scripts\ensure-windows-runtime.ps1"
    ${If} ${Errors}
      MessageBox MB_OK|MB_ICONSTOP "Canvas Atlas could not prepare its Windows runtime check. Check temporary-folder permissions and available disk space, then try again.$\r$\n$\r$\nRuntime log (if available): $AtlasRuntimeLog" /SD IDOK
      SetErrorLevel 1
      Quit
    ${EndIf}

    ; NSIS is a 32-bit process. Sysnative reaches native 64-bit Windows
    ; PowerShell without relying on PATH, PowerShell 7, or global redirection.
    StrCpy $AtlasRuntimePowerShell "$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe"
    IfFileExists "$AtlasRuntimePowerShell" atlas_runtime_powershell_ready
    StrCpy $AtlasRuntimePowerShell "$WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe"
    IfFileExists "$AtlasRuntimePowerShell" atlas_runtime_powershell_ready
      MessageBox MB_OK|MB_ICONSTOP "Canvas Atlas requires the built-in Windows PowerShell runtime check. Windows PowerShell could not be found. Repair Windows PowerShell and try again.$\r$\n$\r$\nRuntime log (if available): $AtlasRuntimeLog" /SD IDOK
      SetErrorLevel 1
      Quit

    atlas_runtime_powershell_ready:
    StrCpy $AtlasRuntimeExitCode 1
    ClearErrors
    ExecWait '$\"$AtlasRuntimePowerShell$\" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File $\"$PLUGINSDIR\ensure-windows-runtime.ps1$\" -LogPath $\"$AtlasRuntimeLog$\"' $AtlasRuntimeExitCode
    ${If} ${Errors}
      MessageBox MB_OK|MB_ICONSTOP "Canvas Atlas could not run the Windows runtime check. Check that Windows PowerShell is available and try again.$\r$\n$\r$\nRuntime log (if available): $AtlasRuntimeLog" /SD IDOK
      SetErrorLevel 1
      Quit
    ${EndIf}
    ${If} $AtlasRuntimeExitCode == 3010
      MessageBox MB_OK|MB_ICONINFORMATION "The Microsoft Visual C++ runtime needs a Windows restart. Restart Windows, then open Canvas Atlas again.$\r$\n$\r$\nRuntime log: $AtlasRuntimeLog" /SD IDOK
      SetErrorLevel 3010
      Quit
    ${ElseIf} $AtlasRuntimeExitCode != 0
      MessageBox MB_OK|MB_ICONSTOP "Canvas Atlas could not prepare the Microsoft Visual C++ runtime (exit code $AtlasRuntimeExitCode). If Windows requested permission, allow the official Microsoft installer and try again. An internet connection is needed only when the runtime is missing.$\r$\n$\r$\nRuntime log: $AtlasRuntimeLog" /SD IDOK
      SetErrorLevel $AtlasRuntimeExitCode
      Quit
    ${EndIf}
  FunctionEnd

  ; Used by electron-builder's standard Setup installer. The custom portable
  ; script explicitly calls the same function before extracting the app.
  !macro customInit
    Call EnsureCanvasAtlasRuntime
  !macroend
!endif

!endif

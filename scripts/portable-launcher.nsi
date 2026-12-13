; Based on electron-builder 26.15.3's portable.nsi. Build this custom wrapper
; with the NSIS target and nsis.script; the stock portable target ignores it.
!include "common.nsh"
!include "extractAppPackage.nsh"
!include "${PROJECT_DIR}\scripts\installer-prerequisites.nsh"

!ifndef REQUEST_EXECUTION_LEVEL
  !define REQUEST_EXECUTION_LEVEL "user"
!endif

CRCCheck on
WindowIcon Off
AutoCloseWindow True
RequestExecutionLevel ${REQUEST_EXECUTION_LEVEL}

Var AtlasAppExitCode

Function .onInit
  !insertmacro check64BitAndSetRegView
  ; Check before hiding the extraction UI so prerequisite failures remain
  ; visible during a normal launch. An explicit /S still suppresses dialogs.
  Call EnsureCanvasAtlasRuntime
  !ifndef SPLASH_IMAGE
    SetSilent silent
  !endif
FunctionEnd

Function .onGUIInit
  InitPluginsDir
  !ifdef SPLASH_IMAGE
    File /oname=$PLUGINSDIR\splash.bmp "${SPLASH_IMAGE}"
    BgImage::SetBg $PLUGINSDIR\splash.bmp
    BgImage::Redraw
  !endif
FunctionEnd

Section
  !ifdef SPLASH_IMAGE
    HideWindow
  !endif

  ; Each launch owns a unique NSIS temporary directory. It is never an
  ; installation directory and concurrent launches cannot delete each other.
  InitPluginsDir
  StrCpy $INSTDIR "$PLUGINSDIR\app"
  SetOutPath "$INSTDIR"

  !ifdef APP_DIR_64
    !ifdef APP_DIR_ARM64
      !ifdef APP_DIR_32
        ${If} ${IsNativeARM64}
          File /r "${APP_DIR_ARM64}\*.*"
        ${ElseIf} ${RunningX64}
          File /r "${APP_DIR_64}\*.*"
        ${Else}
          File /r "${APP_DIR_32}\*.*"
        ${EndIf}
      !else
        ${If} ${IsNativeARM64}
          File /r "${APP_DIR_ARM64}\*.*"
        ${Else}
          File /r "${APP_DIR_64}\*.*"
        ${EndIf}
      !endif
    !else
      !ifdef APP_DIR_32
        ${If} ${RunningX64}
          File /r "${APP_DIR_64}\*.*"
        ${Else}
          File /r "${APP_DIR_32}\*.*"
        ${EndIf}
      !else
        File /r "${APP_DIR_64}\*.*"
      !endif
    !endif
  !else
    !ifdef APP_DIR_32
      File /r "${APP_DIR_32}\*.*"
    !else
      !insertmacro extractEmbeddedAppPackage
    !endif
  !endif

  System::Call 'Kernel32::SetEnvironmentVariable(t, t)i ("PORTABLE_EXECUTABLE_DIR", "$EXEDIR").r0'
  System::Call 'Kernel32::SetEnvironmentVariable(t, t)i ("PORTABLE_EXECUTABLE_FILE", "$EXEPATH").r0'
  System::Call 'Kernel32::SetEnvironmentVariable(t, t)i ("PORTABLE_EXECUTABLE_APP_FILENAME", "${APP_FILENAME}").r0'
  ${StdUtils.GetAllParameters} $R0 0

  !ifdef SPLASH_IMAGE
    BgImage::Destroy
  !endif

  StrCpy $AtlasAppExitCode 1
  ClearErrors
  ExecWait '$\"$INSTDIR\${APP_EXECUTABLE_FILENAME}$\" $R0' $AtlasAppExitCode
  ${If} ${Errors}
    MessageBox MB_OK|MB_ICONSTOP "Canvas Atlas could not start from its temporary folder. Check available disk space and try again.$\r$\n$\r$\nRuntime log: $AtlasRuntimeLog"
    StrCpy $AtlasAppExitCode 1
  ${EndIf}

  SetOutPath "$EXEDIR"
  RMDir /r "$INSTDIR"
  SetErrorLevel $AtlasAppExitCode
SectionEnd

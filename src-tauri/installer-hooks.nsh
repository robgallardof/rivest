!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    SetShellVarContext current
    ClearErrors
    RMDir /r "$APPDATA\${BUNDLEID}"
    RMDir /r "$LOCALAPPDATA\${BUNDLEID}"
    ${If} ${FileExists} "$APPDATA\${BUNDLEID}\*.*"
    ${OrIf} ${FileExists} "$LOCALAPPDATA\${BUNDLEID}\*.*"
      IfSilent +2
        MessageBox MB_ICONEXCLAMATION "Rivet could not remove all local data. Close Rivet and remove its dev.rivet.desktop folders from AppData and LocalAppData."
      SetErrorLevel 1
    ${EndIf}
  ${EndIf}
!macroend

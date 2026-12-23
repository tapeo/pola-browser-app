!macro customInstall
  WriteRegStr SHCTX "Software\Classes\PolaHTML" "" "Pola HTML Document"
  WriteRegStr SHCTX "Software\Classes\PolaHTML\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHCTX "Software\Classes\PolaHTML\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'

  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\Pola" "" "Pola"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\Pola\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\Pola\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\Pola\Capabilities" "ApplicationName" "Pola"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\Pola\Capabilities" "ApplicationDescription" "Pola Browser - organized browsing for maximum productivity"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\Pola\Capabilities" "ApplicationIcon" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\Pola\Capabilities\URLAssociations" "http" "PolaHTML"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\Pola\Capabilities\URLAssociations" "https" "PolaHTML"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\Pola\Capabilities\FileAssociations" ".htm" "PolaHTML"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\Pola\Capabilities\FileAssociations" ".html" "PolaHTML"

  WriteRegStr SHCTX "Software\RegisteredApplications" "Pola" "Software\Clients\StartMenuInternet\Pola\Capabilities"

  WriteRegStr SHCTX "Software\Classes\pola" "" "URL:Pola link"
  WriteRegStr SHCTX "Software\Classes\pola" "URL Protocol" ""
  WriteRegStr SHCTX "Software\Classes\pola\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHCTX "Software\Classes\pola\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue SHCTX "Software\RegisteredApplications" "Pola"
    DeleteRegKey SHCTX "Software\Clients\StartMenuInternet\Pola"
    DeleteRegKey SHCTX "Software\Classes\PolaHTML"
    DeleteRegKey SHCTX "Software\Classes\pola"
  ${endIf}
!macroend

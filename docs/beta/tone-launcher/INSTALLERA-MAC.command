#!/bin/bash
set -e
app="$HOME/Applications/JUMP Launcher.app"
mkdir -p "$HOME/Applications"
/usr/bin/osacompile -o "$app" <<'APPLESCRIPT'
on open location requestedURL
 if requestedURL is "jump-tone://open/me80" then
  my launchTone(false)
 else if requestedURL is "jump-tone://dock/me80" then
  my launchTone(true)
 end if
end open location
on run
 my launchTone(false)
end run
on launchTone(dockWindow)
 try
  do shell script "/usr/bin/open -a " & quoted form of "BOSS TONE STUDIO for ME-80"
 on error
  display dialog "BOSS TONE STUDIO for ME-80 hittades inte. Kontrollera installationen." buttons {"OK"}
  return
 end try
 if dockWindow then
  try
   tell application "Finder" to set screenRect to bounds of window of desktop
   set halfWidth to ((item 3 of screenRect) - (item 1 of screenRect)) div 2
   repeat 30 times
    tell application "System Events"
     if exists process "BOSS TONE STUDIO for ME-80" then
      tell process "BOSS TONE STUDIO for ME-80"
       if exists window 1 then
        set position of window 1 to {(item 1 of screenRect) + halfWidth, 32}
        set size of window 1 to {halfWidth, (item 4 of screenRect) - 65}
        return
       end if
      end tell
     end if
    end tell
    delay 0.3
   end repeat
  on error
   display dialog "Tillåt vid behov JUMP Launcher under Integritet och säkerhet > Hjälpmedel, eller använd macOS fönsterplacering." buttons {"OK"}
   return
  end try
  display dialog "BOSS startades, men fönstret gick inte att placera. Använd macOS fönsterplacering." buttons {"OK"}
 end if
end launchTone
APPLESCRIPT
plist="$app/Contents/Info.plist"
/usr/libexec/PlistBuddy -c 'Delete :CFBundleURLTypes' "$plist" 2>/dev/null || true
/usr/libexec/PlistBuddy -c 'Add :CFBundleURLTypes array' "$plist"
/usr/libexec/PlistBuddy -c 'Add :CFBundleURLTypes:0 dict' "$plist"
/usr/libexec/PlistBuddy -c 'Add :CFBundleURLTypes:0:CFBundleURLName string JUMP Tone' "$plist"
/usr/libexec/PlistBuddy -c 'Add :CFBundleURLTypes:0:CFBundleURLSchemes array' "$plist"
/usr/libexec/PlistBuddy -c 'Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string jump-tone' "$plist"
/usr/bin/codesign --force --sign - "$app"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$app"
echo 'JUMP Launcher installerad. Ingen Python behövs.'

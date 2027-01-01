#!/bin/bash
set -e
app="$HOME/Applications/JUMP Launcher.app"
mkdir -p "$HOME/Applications"
/usr/bin/osacompile -o "$app" <<'APPLESCRIPT'
on open location ignoredURL
  my launchTone()
end open location
on run
  my launchTone()
end run
on launchTone()
  try
    do shell script "/usr/bin/open -a " & quoted form of "BOSS TONE STUDIO for ME-80"
  on error
    display dialog "BOSS TONE STUDIO for ME-80 hittades inte. Kontrollera installationen." buttons {"OK"}
  end try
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

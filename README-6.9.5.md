Bandstudio 6.9.4
Ersätt docs/index.html och docs/Las-mig.txt. Om du uppgraderar från före 6.9.3 och vill använda Tone Studio-integrationen, uppdatera även docs/JUMP-Engine.py och den lokala motorn (säkerhetskopiera först). Ingen SQL-ändring. Behåll config.js och övriga filer.
6.9.4: Avgränsade ljudnivåindikatorer, tydliga draghandtag i setlistor och spelkö, uppdaterad hjälp och versionshistorik. Mobil: använd pilarna. Ctrl+F5 efter publicering.
Testat: JavaScript-syntax, isolerade komponenttester i Chromium med appens CSS vid 1440x900 och 390x844, indikatorernas storlek och synlighet samt musdragning. Fullständig inloggning, Supabase, ljuduppspelning och fysisk utrustning ej testade.

6.9.5: JUMP Launcher utan Python för BOSS TONE STUDIO. Publicera index.html, Las-mig.txt och båda JUMP-Launcher-filerna i docs. Installera rätt launcher via Verktyg. Ingen SQL-ändring. Avinstallation Windows: ta bort HKCU\Software\Classes\jump-tone och %LOCALAPPDATA%\JUMP-Launcher. Mac: ta bort ~/Applications/JUMP Launcher.app. OS-installation och fysisk ME-80 ej testade.

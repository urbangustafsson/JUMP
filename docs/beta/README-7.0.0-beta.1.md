# Bandstudio 7.0.0-beta.1

**Utgåva 2 januari 2027 · parallell beta på 6.9.6-bas.** Avsedd för befintligt Bandstudio-repository och samma Supabase-projekt. docs/index.html och docs/config.js ligger inte i paketet och ersätts inte. Ingen produktionsdatabas eller GitHub-sida har ändrats av leveransen.

## Installera betan – utan att ersätta stabil version

1. Säkerhetskopiera befintligt GitHub-repository och Supabase (tabeller och Storage). Behåll 6.9.6 publicerad.
2. Kör **supabase/migrations/7.0.0-beta.1.sql** i befintliga Supabase-projektets SQL Editor. Det är en additiv migration i en transaktion, med ett revisionsskyddat MIDI-projektregister, releasebehörighet, logg och en RPC för att städa raderade låtar ur den egna setlistan. Ingen befintlig tabell tas bort eller ändras i schema. Den utgår från 6.9.6:s befintliga jump_profiles, jump_books och jump_setlists. Utan migration går det att skapa/exportera MIDI lokalt men inte spara MIDI i molnet eller använda publiceringsadministrationen.
3. Packa upp ZIP och lägg **hela docs/beta/** under nuvarande docs/. Resultat: docs/index.html kvar som stabil, docs/config.js kvar och docs/beta/index.html ny. Lägg inte betans index på rotnivån. Bilder, MIDI-moduler och nedladdningsbara hjälpprogram måste följa med.
4. Tillåt betans exakta URL i Supabase Authentication → URL Configuration → Redirect URLs. Lägg till både .../beta/ och, om du använder den, .../beta/index.html. Behåll de befintliga redirect-adresserna för stabil version. OAuth och länkar för återställning kontrolleras i den publicerade miljön.
5. Commita och publicera enligt hur repot tidigare publicerats. Öppna den vanliga Bandstudio-adressen med beta/ sist, t.ex. https://urbangustafsson.github.io/REPO/beta/ där REPO ersätts med ditt repo. Om stabil ligger på en egen domän används motsvarande sökväg.
6. Logga in med samma konto. Sessionerna är separata per sökväg men bibliotek, profiler, band, delningar, låtfiler och setlistor kommer från samma Supabase-projekt. Stäng gärna den andra fliken när du redigerar en låt, eftersom 6.x fortfarande sparar biblioteket med revisionskontroll. Välj stabil version under Inställningar om du vill tillbaka.

### Databas och återgång

- MIDI-projekten har ett eget register jump_midi70, knutet till konto och låt-ID. Stabil 6.9.6 känner inte till detta register, så sparning i den stabila versionen skriver inte över MIDI-projektet. Det nya MIDI-registret använder RLS med ägare och aktiv profil samt en revisionskontroll.
- MIDI-utkast lagras även i webbläsarens localStorage per konto/låt. Om molnet har en nyare revision blockeras skrivningen. Exportera din kopia eller läs molnversionen för att lösa konflikten. Exportera viktiga projekt som .mid; projektfärg och liknande appartefakter ingår inte i standard-MIDI.
- Befintliga låtar, stamfiler och tagningar fortsätter använda den tidigare datamodellen. MIDI som endast finns i beta kan inte spelas i 6.9.6. Frys till WAV, tysta MIDI-originalet och spara WAV-tagningen om även den stabila versionen eller andra bandmedlemmar ska kunna spela ljudet. MIDI-projekt delas inte automatiskt genom den gamla bandkopieringen.
- Vid återgång: använd stabila adressen igen eller ta bort docs/beta/ från publiceringen. Låt de nya tabellerna finnas kvar. Ta inte bort SQL-tabeller bara för att du vill återgå till stabilt webbgränssnitt.
- MIDI-rader för låtar i papperskorgen behålls för återställning. Permanent rensning av föräldralösa MIDI-projekt och större migration av låtbiblioteket är inte implementerad i denna beta.

## Nyheter

### Studio
- Nytt spår: ljudspår, MIDI-instrument, trummor och extern MIDI.
- Standard-MIDI (.mid/.midi), import och export typ 0 och 1 (PPQ), flera spår, noter, anslagsstyrka, MIDI-kanaler och kanalhändelser.
- Piano Roll med steg, val av ton, start, längd och velocity, drag av noter, tangentbord/USB-MIDI-inspelning där webbläsaren stöder det, kvantisering, transponering samt lokal undo/redo.
- Interna instrument (piano, bas, synth, orgel och stråkar) samt trummor. MIDI-spår renderas till virtuella ljudspår i Studions mixer, med spelartransport, loop, panorering, Mute och Solo. Intern renderingskvalitet 24 kHz mono. Det är enkla genererade instrument, inte samplade studioinstrument.
- Trummaskin: 8/16/32 steg, rutnät 1/8–1/32, 1/4, swing, velocity, kick, snare, clap, hi-hats, ride, crash, tom, cowbell, namngivna mönster och kopiering framåt.
- Tempo- och taktartsmarkörer i MIDI-projektet, export av tempo/taktart. MIDI-projektets tempon är separat från låtens äldre metronominställningar; full automatisk audio/MIDI-tempo-map och synkad punch-in är inte implementerade. Inspelning följer den interna MIDI-klockan.
- VST3 (PC/Mac) och AU (Mac) via en valfri lokal **offline-renderande** pluginvärd. MIDI-instrument och effektkedjor kan renderas till ljudtagningar. Inga plugins medföljer. Full live-pluginhosting, per-spår preset/state och automatisk delay compensation ingår inte.
- Frys valt internt MIDI-spår till WAV (ny tagning är tystad som standard för att undvika dubbelt ljud). Tysta originalspåret och öppna WAV-tagningen efter kontroll.
- Enhetlig ordning för spårverktygen även när spåret är minimerat, automatiska instrumentikoner och färger, större touchytor, tydligare stoppknapp för pågående ljudinspelning.
- Extern MIDI spelar hårdvara via Web MIDI där stöd finns. Volym/ljudnivå för den externa enheten är inte en lokal ljudsignal; spela in instrumentets ljud via ljudingång om det ska höras i WAV-mixen. Använd separata MIDI-kanaler för externa ljudmoduler. SysEx stöds inte.

### Spelare och mobil
- Låtverktyg samlar markörer, ackordtransponering (endast visning), fokuserat scenläge och köförberedelse.
- Fortsatt enkel spelare med text/ackord, ljud, queue och kompakt mobilvisning. Studio är fortfarande valfri på telefon.
- Förbered spelkö: upp till 192 MiB sparade ljudfiler i flikens minne, opt-in. Ursprunglig 96 MiB automatiska nästa-låt-förladdning finns kvar på dator. Detta är inte en permanent offline-PWA: omladdning förlorar sessionens cache, YouTube är inte offline, inloggning och synkning kräver normalt nät.
- Senaste låt prioriterar stabilt lokalt låt-ID och behåller den gamla indexbaserade molnpreferensen som fallback.
- Hjälp, introduktionsguide och versionshistorik uppdaterade. Mobilknappar, spårhuvuden och dialoger följer i möjligaste mån HIG-principer på webben. Ingen fullständig Apple/HIG-, VoiceOver- eller App Store-certifiering är gjord.

### BOSS TONE STUDIO
- BOSS-knappen när ME-80 detekteras. Öppna separat eller docka till höger med operativsystemets fönsterplacering.
- Hämta Launcher 7.0 ZIP från BOSS-dialogen, granska filerna, kör rätt installerare som vanlig användare. Python behövs inte för BOSS. Windows lokala PowerShell-policy kan blockera osignerade skript; ändra inte den globala säkerhetspolicyn. macOS kan kräva hjälpmedelsbehörighet. Dockning placerar BOSS-programmet till höger om möjligt; placera webbläsaren till vänster med Windows Snap/macOS fönsterplacering. Det är inte en iframe eller ett faktiskt inbäddat program.
- Om dockning inte fungerar: använd separat öppning eller OS-fönsterplaceringen. 6.9.5-launchern finns kvar för separat öppning.

## Aktivera publicering från Admin (engångsinställning)

Den vanliga webbappen kan inte begära GitHub-åtkomst på egen hand. Publicering sker via en separat serverfunktion. Installationsmomenten nedan behövs bara första gången.

1. Kör SQL-steget ovan i det gemensamma Supabase-projektet.
2. Lägg **.github/workflows/bandstudio-release70.yml** och **scripts/install_release70.py** i roten av ditt befintliga GitHub-repository, på huvudgrenen (oftast main). De är betrodda installationsfiler. Publiceringsjobbet validerar versionsformat, SHA-256, ZIP-sökvägar, filtyper och deklarerad version. Det kör inte skript från uppladdat paket. Endast statiska filer i vald kanal kopieras.
3. Aktivera GitHub Actions under repository Settings → Pages → Build and deployment → Source = GitHub Actions om du vill använda den medföljande publiceringsworkflowen. Om det finns en befintlig Pages-pipeline ska den inte köras parallellt och skriva över publiceringen. Grenskydd och Pages-miljön kan kräva att en administratör godkänner jobbet. Publiceringsworkflowen commitar endast statiska filer till rätt katalog och publicerar sedan hela docs, så båda kanalerna finns kvar. Vid fel efter commit men före Pages-deploy måste publiceringsjobbet köras om.
4. Skapa en **begränsad GitHub-token** för endast det här repositoryt, med Contents och Actions read/write (och metadata read). Undvik en bred klassisk token. Token ska ligga i Supabase-secrets, aldrig i GitHub Pages, config.js, ZIP, browser eller chatt. Rotera den när den inte längre används.
5. Deploya supabase/functions/bandstudio-release70/index.ts som Supabase Edge Function bandstudio-release70. Ange följande secrets i Supabase Dashboard:
   - BANDSTUDIO_GITHUB_REPO: exakt ägare/repo, t.ex. urbangustafsson/REPO
   - BANDSTUDIO_GITHUB_TOKEN: den begränsade token
   - BANDSTUDIO_GITHUB_REF: huvudgrenen, t.ex. main
   - BANDSTUDIO_ORIGIN: exakt origin, t.ex. https://urbangustafsson.github.io (ingen sökväg eller avslutande slash).
   Supabase-funktionen använder inbyggda projektvariabler för Auth och service role enbart på servern. Den verifierar användarens token och separat, tidsbegränsad publiceringsbehörighet knuten till adminsessionen. Ingen token exponeras för klienten. Om projektet använder nyare nyckelkonfiguration, kontrollera att servern har motsvarande Supabase-variabler.
6. I 7.0: Inställningar → Aktivera adminläge → Administration → Versionshantering. Lås upp publicering. Välj Beta eller Stabil och exakt version, ladda upp korrekt ZIP (max 18 MiB), därefter Publicera. Uppdatera status; först när GitHub-postens körning visar success är publiceringen klar. Uppladdning är inte samma sak som publicering.
7. En beta får versionsformat 7.0.0-beta.1, 7.0.0-beta.2, osv., med docs/beta/index.html och Beta-filer. Stabil får format 7.0.0, 7.0.1 osv., med docs/index.html och fulla stabila webbfiler. Stabil måste vara förberedd som eget paket med riktig versionskonstant och rätt relativa config-sökväg. Samma version kan inte laddas upp på nytt över ett befintligt repo-releasepaket; skapa nytt versionsnummer. En tidigare uppladdad version kan väljas och publiceras igen för återgång.
8. Innan du aktiverar denna funktion på en delad databas, kontrollera att ett vanligt medlemskonto inte kan läsa/logga/dispatcha releaseåtgärder. Kontrollera även att låst/utgången adminsession nekas. Backend och workflow är färdiga som källkod men har inte anropats mot ditt faktiska GitHub- och Supabase-projekt.

## Valfria lokala komponenter (inte krav för grundappen)

- Den befintliga JUMP Audio Engine från 6.9.6 medföljer oförändrad. Använd den som tidigare för ljudinspelning.
- Plugin Host 7.0 hämtas från MIDI Studio → Plugins. Kör på en betrodd PC/Mac med Python 3.12 och Tkinter i separat venv; exakta kommandon finns i dess README. Välj en installerad betrodd .vst3 eller på Mac .component. Starta pluginvärden, ange anslutningskod, rendera. Den valfria hosten använder pedalboard, kräver kompatibla plugins och Python. Ingen kompilerad fristående host för VST ingår.
- BOSS Launcher använder native OS-verktyg och kräver ingen Python. Du behöver fortfarande en redan installerad kompatibel BOSS TONE STUDIO for ME-80.

## Verifiering vid paketering

- 45 tidigare isolerade JS-regressionskontroller har körts på uppdaterad frontend (45/45, inklusive korrigering av automatisk synthikon).
- 14 MIDI-kontroller: SMF 0/1, kanaldata och noter, tempokarta, taktart, kvantisering, trumsteg, ljudrendering, extern MIDI, validering och gränser (14/14).
- 4 tester av pluginvärdens validering, HTTP Origin/kod och WAV (4/4). Ingen installerad plugin eller fysisk ljudhårdvara testad.
- 4 installatörstester: stabil och Beta bevaras i båda riktningarna, fel versionsnummer och ZIP-traversal nekas (4/4).
- Samtliga exekverbara JavaScript-block/moduler syntaxkontrollerade; Python och Mac-shell syntaxkontrollerade. 6.9.6:s initiala ljudmotor ändras inte; tidigare audit innehöll 573 simulerade motorkontroller.
- Kvar: full körning i PC/Mac/iPhone/Android-webbläsare, verklig Supabase/RLS, verkliga ljudenheter, VST/AU, macOS/Windows launcher, GitHub Pages workflow, fysiska touchytor och VoiceOver. Det lokala Chromium-programmet saknades i byggmiljön. Paketet är därför **Beta**, inte verifierad stabil 7.0.
- Extern MIDI, inbyggd synt och drum sequencer är de nya kärnfunktionerna. Full realtids-pluginhosting, native routing och PDC, permanent offline-lagring, avancerad ljudpitch/tempo, full samredigering, gemensamma bandsetlistor och fullständiga automatiska integrations-/acceptanstester är **inte färdiga**.
- Testerna för nya funktioner finns i tests/. Kör python tests/check.py, node tests/midi.test.cjs, python tests/plugin_test.py och python tests/install_test.py från den uppackade releaseroten. Testerna kräver ingen autentisering, hårdvara eller installerad plugin.

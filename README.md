# J.U.M.P Studio

**Version 4.4.3** · Privat låtbibliotek och repetitionsverktyg för band.

[Öppna J.U.M.P Studio](https://urbangustafsson.github.io/JUMP/)

## Användning

| Vy | Funktion |
| --- | --- |
| Låtbibliotek | Startsida. Sök, skapa och öppna låtar, hantera ljudkällor och ackordblad. |
| Setlistor | Skapa, namnge och ordna sparade låtlistor med individuella källval. |
| Spelaren | Uppspelning, spelkö, video, text och ackord samt mixer. |
| Studio | Separata ljudspår, inspelning, mixning och export. |

Loggan leder tillbaka till Låtbibliotek. Profilmenyn innehåller profilbild, kontoinställningar och administration för behöriga användare. Bandfunktioner och chatt nås via menyn. Se även den inbyggda hjälpen.

### Låtar och ljudkällor

Skapa en låt i biblioteket och lägg till text och ackord samt önskad ljudkälla. Importera egna ljud- eller videofiler, eller ange en YouTube- eller Spotify-länk. Använd endast material du har rätt att använda.

| Källa | Uppspelning i J.U.M.P | Automatiskt låtbyte | Mixer för separata spår |
| --- | --- | --- | --- |
| Ljudfil | Ja | Avsett att stödjas | Ja, om separata spår finns |
| YouTube | Ja, om inbäddning tillåts | Avsett att stödjas | Nej |
| Spotify | Nej, öppnas externt | Nej | Nej |

Spotify-länken ska avse en låt. Spara länken och välj Spotify (extern) som källa. Fortsätt till nästa låt manuellt. J.U.M.P styr inte extern Spotify-uppspelning eller textsynk. Auto väljer en tillgänglig källa enligt appens logik.

### Setlistor och spelkö

1. Skapa en setlista och lägg till låtar i önskad ordning.
2. Välj källa per låt vid behov.
3. Tryck Spela setlista, eller välj setlistan i Spelaren. Avsikten är att ersätta tidigare kö och börja på första låten. Spela härifrån börjar på vald rad.
4. Använd föregående, nästa, repeat, shuffle och autoplay. Ändra kön efter behov med dess låtmenyer och ordningskontroller.
5. Spara den ändrade kön som setlista om du vill behålla den. Återställ från setlista för att återgå till originalet.

Setlistan är den sparade originalversionen; kön är arbetskopian. Hela kön ska vara tillgänglig även när sista låten spelas. Ändringar i kön ska inte ändra originalet automatiskt.

### Spelaren och Studio

Spela med är en genväg till Spelaren med text och ackord. Växla mellan video, delad vy, text/ackord och mixer. Använd A−/A+, helskärm, Följ text och Tidsätt. Textsynk kräver tidsatta rader eller kompatibel LRC-fil. Master Out styr den gemensamma volymen för stödda interna källor.

Studio är avsedd för arbete med separata spår, Mute/Solo, spårvolym, inspelning, tempo, klick, loop och export. Spår kan visas eller döljas. Ljudseparation kan göras i webbläsaren eller med lokala Python-verktyg. Första körningen kan kräva stora modellnedladdningar. Mikrofonåtkomst kräver webbläsarens tillstånd.

## Teknisk struktur

Webbappen publiceras med GitHub Pages från `main/docs`. Supabase används för autentisering, profiler, låtbibliotek, setlistor, privata ljudfiler, delning och chatt. Uppspelning och ljudbearbetning använder webbläsarens ljudfunktioner och externa integrationer.

| Fil | Syfte |
| --- | --- |
| `README.md` | Projektdokumentation i repots rot. |
| `docs/index.html` | Webbapplikationen. |
| `docs/config.js` | Supabase-projektets publika klientkonfiguration. |
| `docs/split-worker.js` | Webbläsarbaserad ljudseparation. |
| `docs/JUMP-MP3.py` | Nedladdningsbart lokalt konverteringsverktyg. |
| `docs/JUMP-Split.py` | Nedladdningsbart lokalt separationsverktyg. |
| `docs/Las-mig.txt` | Kort uppdateringsguide. |
| `setup.sql` | Databasinstallation; behåll utanför publiceringsmappen. |
| `local/` | Äldre eller alternativa lokala verktyg; kontrollera beroenden innan radering. |

## Installation och uppdatering

### Befintlig fungerande installation

1. Spara ändringar och behåll en återställningspunkt i GitHub.
2. Ersätt `docs/index.html` med version 4.4.3 om den inte redan är installerad.
3. Behåll `config.js`, worker och Python-verktyg.
4. Publicera ändringen och kontrollera GitHub Actions/Pages. Ladda om med Ctrl+F5.
5. Kontrollera versionsnumret i profilmenyn.

Ingen ny SQL-migrering är avsedd för uppdateringen från 4.4.2 till 4.4.3.

### Ny installation

Skapa ett separat Supabase-projekt och konfigurera databas, RLS, lagringspolicyer och eventuella tidigare migreringar samt Edge Function `jump-admin`. Den aktuella klienten använder bland annat `jump_books`, `jump_profiles`, `jump_faces`, `jump_prefs`, `jump_setlists`, `jump_shares`, `jump_chat` och lagringsytorna `jump-private` och `jump-chat-files`.

Kontrollera att installations-SQL faktiskt skapar alla nödvändiga objekt innan publicering. Denna dokumentation ersätter inte en komplett verifierad installationsuppsättning.

`docs/config.js` ska definiera `PROJECT_URL` och `PUBLISHABLE_KEY` enligt appens krav. Använd endast Supabase publika klientnyckel (`sb_publishable_...`). Konfigurera tillåtna omdirigeringsadresser och e-postinloggning samt Google/Microsoft OAuth om dessa ska användas. Minsta lösenordslängd är avsedd att vara nio tecken; kontrollera även serverinställningen.

## Säkerhet

GitHub-repot och publicerade klientfiler kan vara offentliga även om låtbiblioteket är privat. Lägg aldrig service-role-nycklar, OAuth-hemligheter, lösenord eller privata ljudfiler i repot. Behörigheter ska kontrolleras på serversidan med RLS och lagringspolicyer, inte bara genom dolda knappar. Kontoradering kan vara permanent; säkerhetskopiera först.

## Versionshistorik

- **4.4.3:** Hem tas bort som separat vy; Låtbibliotek blir startsida och loggans destination.
- **4.4.2:** Korrigering av initiering av setlistor och tidigare uppspelningshändelser.
- **4.4.1:** Externa Spotify-länkar som låtkälla.
- **4.4.0:** Gemensam Spelare och Spela med, visningslägen och redigerbar spelkö.

## Kontroll efter publicering

Kontrollera inloggning, profilmeny, logga, setlistor, hela kön, nästa/föregående, repeat, shuffle, källval, Master Out, textsynk på iPhone, Studio och sparande. Testa särskilt att en ny setlista ersätter en tidigare kö även under uppspelning.

Dokumentationen bygger på klientkoden i 4.4.3 och tidigare versionsbeskrivningar. Funktionerna har inte verifierats genom ett nytt inloggat webbläsartest. Exakt innehåll i nuvarande setup.sql och övriga publicerade filer har inte kontrollerats.

# J.U.M.P Studio

[Öppna J.U.M.P](https://urbangustafsson.github.io/JUMP/)

Bandets webbapp för låtbibliotek, setlistor, rep, inspelning och chatt. GitHub Pages serverar webbappen. Supabase hanterar inloggning, databas och filer.

## Uppdatera den befintliga installationen

Ersätt `README.md` och `setup.sql` i projektets rot. Behåll `docs/` och din befintliga `docs/config.js`. De två filerna i det här paketet uppdaterar dokumentationen och installationsunderlaget.

**Kör inte setup.sql i den befintliga databasen.** Filen är avsedd för nyinstallation. Den innehåller inga användarkonton, låtar eller inspelningar. Ändringar i en befintlig databas behöver en separat migrering.

## Använd appen

- **Låtbibliotek** samlar dina låtar. Öppna en låt för att arbeta med ljud, text och ackord. Dela låten med bandet när andra ska få tillgång till den.
- **Setlistor** låter dig ordna låtar inför ett rep eller gig.
- **Spelaren** används för uppspelning och tidsättning av text och ackord.
- **Studio** utgår från den valda låten. Importera ljud eller spela in ett spår. Justera nivåer i mixern och exportera mixen som WAV. Spara ändringar innan du byter låt.
- **Click** håller takten och **Count-in** räknar in före start. A och B anger loopens start och slut i sekunder från låtens början.
- **Bandet** visar delade låtar. **Chatt** är gemensam för aktiva medlemmar.

Studio är främst avsedd för PC och Mac. Den är normalt dold på telefoner. Öppna **Inställningar** för att ändra synligheten.

### Lokala ljudverktyg

Hämta skripten under **Verktyg** på datorn. Börja med 64-bitars Python 3.11 eller 3.12. Behåll Tkinter om du använder de grafiska verktygen. Vanlig uppspelning kräver ingen Python-installation.

1. Starta `JUMP-Engine.py` på datorn där ljudkortet är anslutet. Låt programmet vara öppet.
2. Öppna **Studio → Audio Engine → Scan Devices** och ange koden från hjälpprogrammet. Välj ljudkort och ingång.
3. Välj **Dry** för ren signal, **Wet** för bearbetad signal eller **Dry + Wet** för båda. Gör en kort provtagning och lyssna på resultatet.
4. Använd ljudkortets Direct Monitor för ren medhörning. Stäng av den när du vill lyssna enbart via effekterna i ljudmotorn. Dubbla signalvägar kan ge eko.

VST3 är ett pluginformat. Installera en kompatibel effekt på samma dator som ljudmotorn och välj VST3 i förstärkarpanelen. Ett fristående gitarrprogram skickar inte automatiskt sitt ljud till Studio. En nedladdad förstärkarmodell behöver ett plugin som kan läsa modellformatet.

## Nyinstallation i ett separat Supabase-projekt

Du behöver hela webbappen i `docs/` från projektet. SQL-filen och denna guide räcker inte ensamma för att publicera appen.

1. Skapa ett tomt Supabase-projekt för bandet. Skapa först administratörens användare under **Authentication → Users** och bekräfta e-postadressen.
2. Öppna en kopia av `setup.sql`. Ersätt `admin@example.invalid` med den bekräftade adressen. Spara inte din personliga adress i den publika filen.
3. Kör hela kopian en gång i **SQL Editor**. Skriptet avbryter om det hittar befintliga JUMP-tabeller, funktioner, lagringsutrymmen eller schemat `jump_internal`. Sista frågan ska visa Admin med både `enabled` och `is_admin` satta till `true`.
4. Ange webbappens fullständiga adress som **Site URL** och tillåten omdirigeringsadress under **Authentication → URL Configuration**. Ta med sökvägen och avslutande snedstreck, exempelvis `https://urbangustafsson.github.io/JUMP/`.
5. Ange projektets publika uppgifter i `docs/config.js`.

```js
const PROJECT_URL = "https://DITT-PROJEKT.supabase.co",
      PUBLISHABLE_KEY = "sb_publishable_BYT_UT";
```

6. Publicera via **GitHub → Settings → Pages → Deploy from a branch** med `main` och `/docs`. Vid annan webbadress behöver även tillåtet ursprung i de lokala hjälpprogrammen kontrolleras.
7. Logga in som administratör. Registrera sedan ett testkonto och godkänn det från administrationen. Kontrollera att kontot bara ser sina egna och uttryckligen delade låtar. Testa även att spara en setlista, ladda om sidan och skicka en chattbilaga.

### Tjänster som konfigureras separat

För inbjudningar, administrativ lösenordsåterställning och borttagning av konton behövs Supabase Edge Function `jump-admin`. Den ingår inte i SQL-filen eller dokumentationspaketet. Vid en befintlig installation behåller du den publicerade funktionen. Vid nyinstallation behöver du även funktionskoden från den tidigare installationen. Kontrollera måladressen `target` före publicering och prova e-postleveransen med ett testkonto.

Lägg aldrig en hemlig API-nyckel eller `service_role` i webbappen. Konfigurera eventuell egen SMTP och inloggning med Google eller Microsoft separat i Supabase.

## Databas och lagring

| Tabell | Innehåll |
| --- | --- |
| jump_books | Personligt låtbibliotek med revisionsnummer |
| jump_profiles | Visningsnamn, godkännande och administratörsroll |
| jump_shares | Delade låtar och sökvägar till ljud |
| jump_setlists | Personliga setlistor |
| jump_prefs | Senast vald låt |
| jump_faces | Profilbilder |
| jump_chat | Bandets meddelanden och bilagereferenser |
| jump_seen | Senast lästa meddelande per medlem |

Alla åtta tabeller har radbaserad åtkomstkontroll (RLS). Ljud lagras i den privata bucketen `jump-private` och chattbilagor i `jump-chat-files`. Alla aktiva medlemmar tillhör samma band. Säkerhetskopiera databas och lagrade filer separat före större ändringar.

# J.U.M.P – privat repertoar

## Första installation
1. Skapa ett nytt tomt projekt på https://supabase.com/dashboard. Spara databaslösenordet privat. Kör setup.sql en gång i SQL Editor. Använd ett separat projekt utan gamla åtkomstregler.
2. Stäng av Allow new users to sign up i Authentication. Skapa din användare manuellt under Users → Add user med bekräftad e-post och ett unikt lösenord.
3. I docs/config.js fyller du i Project URL och Publishable key från projektets Connect-panel mellan citattecknen. Använd endast sb_publishable_… här. Lägg aldrig in lösenord, hemliga nycklar eller service_role.
4. Skapa ett GitHub-repo. Ladda upp mappens innehåll med docs i roten på main. Settings → Pages → Deploy from a branch → main → /docs → Save. Med GitHub Free krävs normalt ett offentligt repo. Sidan och dess kod är offentliga. Behåll media och texter utanför GitHub.
5. Öppna adressen som Pages visar. Logga in, skapa en testlåt och invänta Sparat. Öppna samma adress på mobilen med samma konto. Kontrollera även att ett annat testkonto får ett tomt bibliotek och inte kan hämta dina filer. Radera testkontot när du är klar.
6. Bokmärk sidan eller välj Lägg till på hemskärmen i mobilens delningsmeny. Internet krävs. Vid omladdning krävs ny inloggning. Byt enhet först efter Sparat. Ladda om för att läsa senaste versionen. Vid konflikt, kopiera egna ändringar före omladdning.

## Musik
Använd egna filer. YouTube-länkar visas i separat spelare. Vid videoimport sparas hela videon privat och ljudavkodning beror på webbläsaren. MP3 rekommenderas. För stora filer gäller projektets storleksgränser och mobilens minne. Ersatta filer finns kvar i Storage och tar plats tills du tar bort dem manuellt. En användare per privat bibliotek. Ingen automatisk migrering från Windows-versionen.

## Valfri lokal ljudseparering
På dator med Python 3.11 och installerade paket från den tidigare Windows-versionen kan du använda dess env/Scripts/python.exe. Annars installera i en separat Python-miljö med följande kommandon.

```
python -m pip install imageio-ffmpeg "numpy<2" soundfile torch==2.5.1 torchaudio==2.5.1 demucs==4.0.1
python local/prepare.py "min video.mp4"
```

En mapp med suffixet -JUMP skapas intill filen. Filer med samma namn i den mappen skrivs över. Importera Mix.mp3 först och välj sedan övriga MP3 samtidigt under Importera separata spår. Filerna heter vocals, drums, guitar, bass, piano och other. Första körningen hämtar en modell. Detta körs på datorn, inte på GitHub.

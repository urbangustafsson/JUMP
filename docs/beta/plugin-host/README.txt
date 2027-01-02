Bandstudio 7.0 Plugin Host – valfri, lokal offline-rendering (inte komplett realtids-DAW).
Windows: Python 3.12, 64-bitars, Tkinter:
  py -3.12 -m venv .venv
  .venv\Scripts\python.exe -m pip install --only-binary=:all: -r requirements.txt
  STARTA-PLUGIN-PC.cmd
Mac: Python 3.12 med Tkinter:
  python3.12 -m venv .venv
  .venv/bin/python -m pip install --only-binary=:all: -r requirements.txt
  /bin/bash STARTA-PLUGIN-MAC.command
Välj bara betrodda VST3-instrument/effekter eller Audio Unit-bundles på Mac. Inga plugins medföljer. Välj FX i ordning. Kopiera koden till Studio > MIDI > Plugins. Rendera valt MIDI-spår eller valt ljudspår via effekterna. Spara lokal WAV-tagning i Studio. Stäng pluginvärden när du är klar.
Värden kör en separat process per rendering, max 5 min och 125 s bearbetningstid; öppna editor endast när du har tid att stänga den före timeout. Preferenser/presets sparas inte automatiskt i 7.0.0-beta.1; pluginen kan kräva egna licenser, kompatibel arkitektur och GUI. Localhost 47617, exakt godkänd origin (urbangustafsson.github.io), slumpmässig kod. Ändra origin manuellt i källan endast om du själv driver appen på annan betrodd HTTPS-adress. Browsern kan kräva tillåtelse för lokal åtkomst.
Python/pedalboard är inte automatiskt installerat. Det är INTE ett krav för BOSS Launcher, vanlig ljuduppspelning eller intern MIDI/trummaskin. Fysisk Win/Mac/plugin har inte verifierats här. Pedalboard-dokumentation: https://spotify.github.io/pedalboard/examples.html

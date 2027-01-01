# Bandstudio 6.9.2 – releasekandidat

Direkt uppgradering från 6.9.0: ersätt docs/index.html och docs/Las-mig.txt. Behåll config.js, SQL och motorer.

- Administration direkt under Inställningar endast i aktivt adminläge.
- Illustrerad introduktion i åtta steg, återöppningsbar från Hjälp.
- Versionshistorik och hjälp uppdaterade.
- Node syntaxkontroll utförd; webbläsar- och behörighetstest återstår.
- Introduktionsbilder är schematiska illustrationer och befintlig gitarrbild, inte nya skärmbilder.

# Bandstudio 6.9.1 – releasekandidat

Utgår från 6.9.0. Ersätt docs/index.html. Behåll config.js, SQL och Python-motorer. Hjälpbilderna är inbäddade för visning; behåll docs/bilder för länkar till originalbilderna.

## Versionshistorik
- Mörk spårdialog, vänsterställda kontroller och kompakt minimerad vågform på dator.
- Gemensam nivågradient, separat Master Out-mätare och valbara nivåmätare i Spelaren.
- A−/A+ gemensamt för Studio och Spelaren; tidslinjezoom separat; tvånivåfokus i Studio.
- Anslutningskod är inte längre ett password-fält. Visuell maskering i kompatibla webbläsare.
- Stoppa visas även vid förlorad ingång; reservavslut för webbinspelning.
- Integrerad hjälp och versionshistorik uppdaterade.

## Verifiering
JavaScript-syntax kontrollerad med Node. Ingen autentiserad webbläsar-, ljud- eller mobiltest utförd. Edge-lösenordsdialog måste reproduktionstestas. Mobilens förmixade uppspelning saknar individuella nivåer; visar Mixläge. Inställning för textstorlek är lokal i webbläsaren (befintlig lagring), inte synkroniserad per konto. Ingen ny separat kasta-pågående-tagning-funktion. Visuell harmonisering gäller främst spårdialogen, inte samtliga äldre dialoger.

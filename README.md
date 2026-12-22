# SuperTuxKart Classic TV 1.3.0

Inoffizielle Offline-Fassung für den [LG OLED55G49LS](https://www.lg.com/de/tvs-und-soundbars/oled-evo/oled55g49ls/). Zielplattform ist webOS 24 mit [Chromium 108](https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine). Die App rendert regulär in 1280 × 720, die Oberfläche in 1920 × 1080. Sie enthält alle Spieldaten und braucht beim Spielen weder Internet noch einen lokalen Server.

**[IPK installieren](dist/de.stkclassic.tv_1.3.0_all.ipk)** · [3D-Vorschau ohne Menüs](Vorschau.jpg) · [Quellen und Lizenzen](app/NOTICE.txt)

## Neu in Version 1.3.0

Aus den blauen Boxen bekommst du jetzt **acht verschiedene Items**. Zu Turbo, Schild und Kugel kommen fünf neue hinzu. Unter **Steuerung & Infos → Items ansehen** und in der **Pause** findest du alle Symbole und ihre Wirkung.

| Neues Item | Wirkung |
|---|---|
| Torte | Trifft das nächste Kart vor dir und weitere Gegner im Umkreis von 4,5 m. |
| Saugglocke | Zieht dich bei einem Treffer bis zu 2,8 Sekunden zum vorausfahrenden Kart. |
| Kaugummi | Hinterlässt eine Falle für bis zu 12 Sekunden. Sie bremst das erste andere Kart für 2 Sekunden. |
| Fliegenklatsche | Erwischt 4 Sekunden lang jedes Kart im Umkreis von 4,5 m einmal. Getroffene fahren 1,6 Sekunden platt und langsamer. |
| Fallschirm | Bremst alle noch fahrenden Karts vor dir für 2,5 Sekunden. |

An der Spitze geben die Boxen Turbo, Schild, Kaugummi oder Fliegenklatsche aus. Ab Platz zwei kommen Kugel, Torte und Saugglocke dazu, ab Platz vier auch der Fallschirm. Die Computerfahrer verwenden dieselben Items. Alle Items lassen sich auch ohne Ziel einsetzen. Ein Schild wehrt einen Treffer ab.

## Steuerung und Leistung

- **Lenkhilfe** im Hauptmenü mit ← und → auf **Aus**, **Leicht**, **Mittel**, **Stark** oder **Sehr stark** stellen. Standard ist **Stark**. Wer in 1.1.0 die Lenkhilfe ausgeschaltet hatte, fährt weiter manuell. **Leicht** entspricht der bisherigen Hilfe. Bestzeiten werden je Stufe getrennt gespeichert. Ältere Zeiten mit Hilfe findest du unter **Leicht**.
- **Mitlenken** spart auf allen Hilfestufen Zeit. Höhere Stufen führen dich stärker zur Mitte zurück und bremsen weniger. Ohne Hilfe hält das Kart die Fahrtrichtung. Am Rand zeigt ein Pfeil, wohin du lenken musst, um wieder loszufahren.
- **Zwei Items** passen ins Kart. OK oder A setzt das erste ein. Die Reserve rückt automatisch nach. Auch als Spitzenreiter kannst du eine Kugel abfeuern. Sie rollt ohne Ziel nach vorne und verschwindet. Ein Schild wehrt einen Treffer ab.
- **Nitro** zündest du mit ↑ oder X, auch wenn beide Item-Plätze belegt sind. Die Taste verbraucht alle gesammelten Ladungen. Nitro und Turbo haben getrennte Laufzeiten. Zusammen geben sie zusätzlichen Schub. Im Rennen siehst du beide Items, den Nitro-Vorrat und die aktiven Effekte rechts unten.
- **Effekte** zeigen unter anderem Reifenrauch, Funken beim Bremsen und in Kurven, blaue und orange Düsen, einen zerplatzenden Schild, Explosionen, Luftblasen unter Wasser und Konfetti im Ziel. Der TV-Renderer nutzt Parameter aus sechs mitgelieferten SuperTuxKart-Dateien und zeichnet bis zu 160 Partikel in einem gemeinsamen WebGL-Aufruf. Bei hoher Last lässt er einige Details weg.
- **Leistung** bleibt auf etwa 30 Bilder pro Sekunde ausgelegt. Bei weniger als 24 Bildern pro Sekunde über 2,5 Sekunden reduziert das Spiel entfernte Details. Bleibt die Bildrate im nächsten Messfenster niedrig, schaltet die 3D-Ansicht für das Rennen auf 1024 × 576. Im Hauptmenü gilt wieder 1280 × 720. Die Oberfläche bleibt bei 1920 × 1080.

Die App-ID bleibt `de.stkclassic.tv`. Zur Aktualisierung das neue IPK direkt installieren. Eine vorherige Deinstallation könnte lokale Bestzeiten entfernen.

## Inhalt

Die TV-Fassung nutzt 14 Strecken, 11 Karts und die fünf Cup-Listen aus dem Git-Tag v0.4. Es gibt Einzelrennen gegen fünf Computerfahrer, Zeitfahren und Grand Prix. Der Marathon enthält wie im Original 13 Strecken. Die Wanderdünen stehen separat zur Wahl. Beim Zeitfahren gibt es keine Gegner und keine Sammelgegenstände.

Die aktuelle C++-Version benötigt separat gepflegte Spieldaten, die im bereitgestellten Checkout fehlen. Die älteren 3D-Modelle, Strecken, Fahrspuren und Sounds sind in dessen Git-Historie enthalten. Der Konverter übernimmt sie direkt. Die TV-Version verwendet eigenen JavaScript-Code für Fahrphysik, KI, Gegenstände und Menüs sowie einen WebGL-Renderer. Die Spurführung begrenzt das Kart auf die Strecke. Einzelne Dekorationen haben keine Kollision. An steilen Übergängen können die Räder kurz in der Fahrbahn versinken oder darüber schweben. Die aktuelle Desktop-Engine, Story, Mehrspieler und Netzwerkfunktionen sind nicht enthalten.

## Installation auf dem Fernseher

Wenn der Fernseher bereits als Gerät für die webOS CLI eingerichtet ist, genügen die beiden Befehle in Schritt 4 mit dem vorhandenen Gerätenamen.

1. PC und Fernseher mit demselben Netzwerk verbinden. Auf dem TV **Developer Mode** aus LG Apps installieren, mit einem LG-Entwicklerkonto anmelden, **Dev Mode Status** aktivieren und den Fernseher neu starten. In der App **Key Server** einschalten. [LG-Anleitung zum Entwicklermodus](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app)
2. Falls nötig die [webOS CLI](https://webostv.developer.lge.com/develop/tools/cli-installation) auf dem PC installieren.

   ```sh
   npm install -g @webos-tools/cli
   ares-config --profile tv
   ares-setup-device
   ```

3. In der Einrichtung **add** wählen. Als Namen `g4`, die IP-Adresse des Fernsehers, Port `9922` und Benutzer `prisoner` eintragen. Schlüssel abrufen, die am TV angezeigte Passphrase eingeben und Verbindung testen.

   ```sh
   ares-novacom --device g4 --getkey
   ares-device --system-info --device g4
   ```

4. Im Verzeichnis `lg/` die App [installieren und starten](https://webostv.developer.lge.com/develop/tools/cli-dev-guide).

   ```sh
   ares-install --device g4 dist/de.stkclassic.tv_1.3.0_all.ipk
   ares-launch --device g4 de.stkclassic.tv
   ```

5. Für einen Offline-Test die Netzwerkverbindung trennen, die App aus dem TV-Menü neu starten und ein Rennen fahren. Zur Kontrolle eine Runde auf der Rennstrecke wählen, pausieren und fortsetzen. Nach dem Zieleinlauf prüfen, ob die Bestzeit beim nächsten Start noch angezeigt wird.

**Grenze des Entwicklermodus** — LG deaktiviert den Modus nach zehn Neustarts ohne Netzwerk oder bei einem Neustart nach Ablauf der Sitzung. Dabei werden die darüber installierten Apps entfernt. Unter **Remain Session** die Restlaufzeit prüfen und vor Ablauf mit Netzwerk über **EXTEND** verlängern. Dauerhaftes Offline-Sideloading ist auf diesem Weg nicht gewährleistet. [Hinweise von LG](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app)

## Steuerung

| Funktion | Magic Remote / Tastatur | Gamepad, falls von webOS erkannt |
|---|---|---|
| Menü auswählen | ↑ ↓ | Steuerkreuz / Stick |
| Wert ändern | ← → | Steuerkreuz / Stick |
| Bestätigen oder erstes Item einsetzen | OK / Enter | A |
| Nitro zünden | ↑ | X oder Steuerkreuz ↑ |
| Lenken | ← → | Steuerkreuz / linker Stick |
| Bremsen | ↓ halten | Steuerkreuz ↓ oder linker Trigger |
| Pause, zurück | Zurück / Esc | B, im Rennen auch Start |

Das Kart gibt automatisch Gas. Bei aktiver Lenkhilfe in Kurven zur Innenseite lenken, um möglichst viel Tempo zu halten. Münzen laden Nitro auf. Blaue Boxen liefern eines von acht Items. Bananen verursachen einen Dreher. Bestzeiten und Einstellungen werden lokal gespeichert, sofern die Firmware das zulässt. Bei fehlendem WebGL wechselt die App zur vereinfachten Draufsicht.

## Lokaler Start und Neubau

Für eine PC-Vorschau [app/index.html](app/index.html) direkt im Browser öffnen. Die Dateien in `app/` sind vollständig. Zum Paketbau unter Linux werden Bash, Node.js 22, GNU tar, gzip, binutils und dpkg benötigt. Für die erneute Datenkonvertierung zusätzlich Git, Python 3 mit NumPy und Pillow mit WebP-Unterstützung sowie FFmpeg mit MP3-Encoder installieren.

```sh
node tests/offline.test.cjs
./tools/build.sh --package-only
# Vollständiger Neubau aus ../original/stk-code
./tools/build.sh
```

Der vollständige Build exportiert v0.4 nach `.build/classic/` und liest zusätzlich Symbole, Schriften und Partikelparameter aus dem aktuellen Checkout. Er verändert den Git-Arbeitsbaum des Originals nicht. Die IPK-Erstellung erfolgt mit tar und ar. Der Build entpackt das Paket erneut mit dpkg-deb und vergleicht es mit dem gepackten Dateibaum.

## Release neu erstellen

Mit `python3 tools/release.py` entstehen unter `dist/` das IPK, das ZIP mit Installationsskript, Anleitung, Lizenzhinweisen und Vorschau sowie eine gemeinsame SHA-256-Prüfsummendatei. Das Skript kontrolliert die Paketmetadaten und vergleicht die entpackte App mit dem lokalen Dateibaum.

## Prüfstand

Die lokalen Tests prüfen Ressourcen, Geometrie, alle fünf Einstellungen der Lenkhilfe auf allen Strecken, alle acht Items, die Reserve, freie Schüsse, Nitro, Gamepad, Musik, Fernbedienung, Pause, Neustart, Bestzeiten, Lastanpassung und Cup-Punkte. Für die Oberfläche verwenden die Tests eine simulierte Browserumgebung. Die 3D-Vorschau wurde separat mit den Shadern der App über Mesa/OpenGL ES erzeugt. Für 1.3.0 stehen Tests im Browser und auf dem G4 einschließlich Ton, Eingabeverhalten und Bildrate noch aus.

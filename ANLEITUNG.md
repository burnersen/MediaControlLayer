# MediaControlLayer: Anleitung

[English](MANUAL.md) · **Deutsch** · [Zurück zur Übersicht](README.de.md)

## Installieren

**Firefox**

1. `MediaControlLayer-firefox.xpi` aus der [neuesten Version](https://github.com/burnersen/MediaControlLayer/releases/latest) in Firefox öffnen.
2. Die Installation bestätigen. Firefox sagt, dass die Erweiterung Daten auf allen Webseiten lesen und ändern darf. Das braucht sie, weil Videos überall sein können. Sie schickt nichts irgendwohin.

Die Datei ist von Mozilla signiert und bleibt deshalb auch nach einem Neustart installiert.

**Chrome, Edge, Brave, Vivaldi**

1. `MediaControlLayer-chrome.zip` in einen Ordner entpacken, der dort bleiben kann.
2. `chrome://extensions` öffnen und den **Entwicklermodus** einschalten.
3. Auf **Entpackte Erweiterung laden** klicken und den Ordner `MediaControlLayer` wählen.

Seiten, die vorher schon offen waren, müssen einmal neu geladen werden.

**Aktualisieren:** Firefox: die neue Datei öffnen wie oben. Chrome: den Inhalt des Ordners ersetzen und auf `chrome://extensions` auf den runden Pfeil klicken. Deine Einstellungen bleiben. Die Erweiterung sucht nie von selbst nach Updates.

## Alle Tasten auf einen Blick

![Alle Tasten mit dem, was sie tun, auf dem Video](screenshots/06-keys-de.png)

**E** zeigt deine Tasten auf dem Video. Jede andere Taste schließt die Übersicht und tut, was sie immer tut, ein Klick irgendwohin schließt sie nur, und nach 8 Sekunden geht sie von selbst weg. Sie zeigt immer die Tasten, wie du sie eingestellt hast, auch die Länge der Sprünge und deine Tempos.

## Springen

![Ein Sprung um dreißig Sekunden, auf dem Video mit der neuen Zeit angezeigt](screenshots/01-jump-de.png)

Die Pfeiltasten springen 10 Sekunden, mit Umschalt 30, mit Strg 60. Die Tasten 0 bis 9 springen zu 0 bis 90 % des Videos. Alle Längen lassen sich ändern.

**U** geht zurück vor den letzten Sprung, wie "Zurück" im Browser. Mehrmals schnell hintereinander gedrückt zählt als ein Sprung. Es klappt auch nach einem Klick auf die Leiste der Seite, und nochmal drücken geht weiter zurück.

In einem Livestream kannst du so weit zurück, wie die Seite ihn aufhebt.

## Qualität wählen

![Die Liste der Qualitäten auf dem Video](screenshots/03-quality-de.png)

**Q** öffnet die Liste der Qualitäten, die der Player anbietet. Deine Auswahl wird für die Seite gemerkt. In den Einstellungen kannst du einen Wunsch für alle Seiten festlegen, zum Beispiel 1080p. Hat ein Video sie nicht, wird die nächstniedrigere genommen.

Manche Player lassen sich die Qualität von außen nicht ändern. Dann kürzt die Erweiterung die Liste der Qualitäten, die der Player lädt, und das wirkt erst, wenn die Seite neu geladen wird. Das Feld sagt dir das und hat einen Knopf dafür.

## Bild anpassen

![Das Feld für das Bild mit Reglern für Helligkeit, Kontrast und mehr](screenshots/02-picture-de.png)

**B** öffnet die Regler. Ein Doppelklick auf einen Regler stellt ihn zurück.

- **Helligkeit, Kontrast, Sättigung, Gamma, Wärme, Farbton, Grau, Sepia, Umkehren**
- **Schwarze Balken:** wegschneiden oder das Bild darüber strecken. Balken, die im Film selbst stecken, gehen mit **Zoom** weg.
- **Zoomen und verschieben**, um 90° **drehen**, **spiegeln**, **auf den Kopf** stellen

Das Bild wird für die Seite gemerkt. Gamma und Wärme brauchen mehr Leistung als die anderen Regler. Wenn ein 4K-Video ruckelt, stell zuerst diese beiden zurück.

## Tempo

**S** und **D** ändern das Tempo in Schritten von 0,05. **G** ist dein Standardtempo (1,25×), **H** der Schnellcheck (1,75×), dieselbe Taste nochmal geht zurück auf normal. Solange du **X** gedrückt hältst, läuft das Video doppelt so schnell. **R** ist das normale Tempo.

Das Tempo wird für die Seite gemerkt. Livestreams starten immer mit normalem Tempo.

## Schleife

**L** setzt den Anfang, nochmal **L** das Ende, dann wiederholt sich der Abschnitt. Beim dritten Druck ist Schluss.

## Da weiterschauen, wo du aufgehört hast

Videos über 5 Minuten starten da, wo du zuletzt aufgehört hast. **U** springt zum Anfang. Macht die Seite das schon selbst oder nennt ein Link eine Stelle im Video, hält sich die Erweiterung raus.

Die Stellen werden unter einer Zahl gespeichert, die aus der Adresse berechnet wird, nie als Liste dessen, was du geschaut hast. In privaten Fenstern wird gar nichts gespeichert.

## Mausrad

Im Vollbild ändert das Rad über dem Video die Lautstärke, mit Umschalt springt es. In den Einstellungen lässt sich das abschalten oder auch außerhalb vom Vollbild einschalten. Die Seite scrollt dann nicht, solange die Maus über einem Video ist.

## Der Knopf in der Symbolleiste

![Das kleine Fenster des Knopfs mit Tempo, Qualität und dem Schalter für die Seite](screenshots/05-popup-de.png)

Hier schaltest du die Erweiterung für die Seite an oder aus und wählst, ob sie Pause macht, wenn du den Tab oder das Fenster wechselst.

## Einstellungen

![Die Einstellungen mit allen Tasten](screenshots/04-settings-de.png)

Klick auf eine Taste und drück die neue. Esc lässt alles, wie es war, die Rücktaste nimmt sie weg. Doppelt belegte Tasten sind rot. Alles, was für eine Seite gemerkt wurde, steht unter **Gemerkt** und lässt sich dort löschen.

## Wann gehört eine Taste dem Video und wann der Seite?

- Solange du in ein Feld tippst, gehört jede Taste dem Feld.
- Pfeil hoch, Pfeil runter und die Leertaste scrollen die Seite, bis du das Video benutzt: mit Ton abspielst, es anklickst oder ins Vollbild gehst. Ein Klick neben das Video gibt der Seite diese Tasten zurück.
- Stumme Videos, die eine Seite nur schmücken, bleiben in Ruhe.
- Bei TikTok und YouTube Shorts wechseln Pfeil hoch und runter weiter zum nächsten Clip.

## Wo es Grenzen gibt

- **Keine Erweiterung läuft auf jeder Seite.** Browser sperren ihre eigenen Seiten und ihre Stores.
- **Die Qualität** lässt sich bei YouTube wählen, in eingebetteten Vimeo-Videos und bei Playern mit hls.js, dash.js, Shaka Player, video.js, JW Player oder Plyr, und das ist ein großer Teil des Netzes. Player, die ihr Video auf eigene Art laden, zum Beispiel Twitch, bieten hier keine Auswahl.
- **Netflix:** Springen von außen bricht das Video dort mit einem Fehler ab, deshalb bleiben die Pfeiltasten die von Netflix. Andere Dienste mit Kopierschutz sind nicht getestet.

## Wenn etwas nicht klappt

| Problem | Was du tun kannst |
|---|---|
| Bei keiner Taste passiert etwas | Lade die Seite neu. Das ist nach dem Installieren einmal nötig, wenn sie schon offen war. Schau dann auf den Knopf in der Symbolleiste: Ist es für diese Seite an? |
| "Die Erweiterung darf noch nicht auf Webseiten arbeiten." | Klick neben der Meldung auf **Erlauben**. In Firefox geht es auch unter Add-ons > MediaControlLayer > Berechtigungen. |
| "Der Browser lässt das Video nicht starten." | Browser starten ein Video mit Ton erst nach einem Klick auf die Seite. Klick es einmal an. |
| "Diese Seite erlaubt hier kein Vollbild." | Die Seite verbietet das Vollbild für ein eingebettetes Video. Öffne das Video auf seiner eigenen Seite. |
| "Dieser Player bietet keine Auswahl der Qualität." | Siehe [Grenzen](#wo-es-grenzen-gibt). Hat das Video gerade erst angefangen, versuch es nach ein paar Sekunden nochmal. |
| Eine andere Erweiterung macht dasselbe | Zwei Erweiterungen für dieselben Tasten kommen sich in die Quere. Schalte eine davon aus. |

## Selbst bauen

Du brauchst Node.js 22.

```
npm ci --ignore-scripts
npm test
node build.js
```

Danach liegen die Erweiterungen in `dist/firefox` und `dist/chrome`. Zum Ausprobieren in Firefox: `about:debugging` > Dieser Firefox > Temporäres Add-on laden, und `dist/firefox/manifest.json` wählen. Die Tests in echten Browsern sind `npm run test:chrome` und `npm run test:firefox`.

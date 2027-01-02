<div align="center">

# MediaControlLayer

### Dieselbe gute Steuerung für jedes Video, in Firefox und Chrome

**Kleine Sprünge mit den Pfeiltasten, größere mit Umschalt, ganz große mit Strg.** Dazu Tempo, Qualität, Bild und Schleife, auf fast jeder Webseite und immer mit denselben Tasten.

[![CI](https://github.com/burnersen/MediaControlLayer/actions/workflows/ci.yml/badge.svg)](https://github.com/burnersen/MediaControlLayer/actions/workflows/ci.yml)
[![Firefox 142+](https://img.shields.io/badge/Firefox-142%2B-FF7139?logo=firefoxbrowser&logoColor=white)](#-voraussetzungen)
[![Chrome 119+](https://img.shields.io/badge/Chrome-119%2B-4285F4?logo=googlechrome&logoColor=white)](#-voraussetzungen)
[![Lizenz: GPLv3](https://img.shields.io/badge/Lizenz-GPLv3-blue)](#-lizenz)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-Unterst%C3%BCtzen-FF5E5B?logo=kofi&logoColor=white)](https://ko-fi.com/burnersen)

[English](README.md) · **Deutsch**

**[⬇️ Neueste Version herunterladen](https://github.com/burnersen/MediaControlLayer/releases/latest)** · **[🌐 Webseite](https://tech.burnersen.de/tools/mediacontrollayer/)** · **[☕ Spendier mir einen Kaffee](https://ko-fi.com/burnersen)**

*Kostenlos für alle, privat und im Beruf. Open Source unter der [GPLv3](#-lizenz).*

![Ein Sprung um dreißig Sekunden, auf dem Video mit der neuen Zeit angezeigt](screenshots/01-jump-de.png)

</div>

> 💜 **Gefällt dir MediaControlLayer?** Ein ⭐ auf GitHub ist die einfachste Art, mir das zu sagen. Oder
> [erzähl mir, wofür du es nutzt](https://github.com/burnersen/MediaControlLayer/issues/new), ich lese jede Nachricht.

---

## ⚡ 30 Sekunden, ohne Anleitung

**Firefox:** `MediaControlLayer-firefox.xpi` aus der [neuesten Version](https://github.com/burnersen/MediaControlLayer/releases/latest) in Firefox öffnen und bestätigen.

**Chrome:** `MediaControlLayer-chrome.zip` entpacken, `chrome://extensions` öffnen, den **Entwicklermodus** einschalten, auf **Entpackte Erweiterung laden** klicken und den Ordner wählen.

Dann die Seite mit dem Video neu laden und eine Pfeiltaste drücken.

## 📸 So sieht es aus

**E drücken und alle deine Tasten sehen**, immer so, wie du sie eingestellt hast:

![Alle Tasten mit dem, was sie tun, auf dem Video](screenshots/06-keys-de.png)

| Bild anpassen (B) | Qualität wählen (Q) |
|---|---|
| ![Das Feld für das Bild mit Reglern für Helligkeit, Kontrast und mehr](screenshots/02-picture-de.png) | ![Die Liste der Qualitäten auf dem Video](screenshots/03-quality-de.png) |

Die [Einstellungen](ANLEITUNG.md#einstellungen) und der [Knopf in der Symbolleiste](ANLEITUNG.md#der-knopf-in-der-symbolleiste) sind in der Anleitung zu sehen.

## ✨ Was es kann

| Taste | Was passiert |
|---|---|
| ← → | 10 Sekunden zurück oder vor |
| Umschalt + ← → | 30 Sekunden |
| Strg + ← → | 60 Sekunden |
| , und . | Genau ein Bild zurück oder vor |
| U | Zurück vor den letzten Sprung |
| ↑ ↓, M | Lautstärke, stumm |
| Leertaste, F | Pause, Vollbild |
| **J, K, L** | **Rückwärts, Pause oder abspielen, vorwärts, wie im Schnittprogramm.** Jeder Druck auf J oder L ist schneller: 1×, 2×, 4×, 8× |
| S, D, R | Langsamer, schneller, normal |
| G, H | Dein Standardtempo (1,25×), Schnellcheck (1,75×) |
| X gedrückt halten | Doppeltes Tempo, bis du loslässt |
| A | Schleife: Anfang, Ende, aus |
| Q, B | Qualität wählen, Bild anpassen |
| P | Speichert das Bild als PNG oder JPG, in voller Größe des Videos |
| 0 bis 9 | Springt zu 0 bis 90 % |
| **E** | **Zeigt alle deine Tasten auf dem Video** |

- **Jede Taste und jede Zahl lässt sich ändern**, auch die Länge der Sprünge.
- **Qualität, wie du sie willst:** direkt auf dem Video wählen oder einen Wunsch festlegen, etwa "überall 1080p". Hat ein Video sie nicht, wird die nächstniedrigere genommen.
- **Bild anpassen:** Helligkeit, Kontrast, Sättigung, Gamma, Wärme, Farbton, Zoom, Drehen, Spiegeln, schwarze Balken wegschneiden.
- **Merkt sich pro Seite:** Tempo, Qualität und Bild. Lange Videos gehen da weiter, wo du aufgehört hast.
- **Macht von selbst Pause**, wenn du magst, sobald du den Tab oder das Fenster wechselst.
- **Kommt dir nicht in die Quere:** Tippen, Regler und Scrollen gehen weiter wie gewohnt, und für einzelne Seiten lässt es sich abschalten.
- **Keine Daten verlassen deinen Browser.** Kein Konto, keine Statistik, keine eigene Verbindung ins Netz.

## 💻 Voraussetzungen

Firefox ab Version 142 oder Chrome ab Version 119 (auch Edge, Brave, Vivaldi), am Computer.

Nicht jede Seite lässt sich komplett steuern. Die Tasten klappen mit fast jedem Video. Die Qualität lässt sich nur wählen, wo der Player mehrere anbietet und sich steuern lässt. Dienste mit Kopierschutz wie Netflix sind absichtlich außen vor. Genaueres steht in der [Anleitung](ANLEITUNG.md#wo-es-grenzen-gibt).

## 📖 Mehr

- [Anleitung](ANLEITUNG.md): jede Funktion, alle Einstellungen, Grenzen, Hilfe, wenn etwas nicht klappt
- [Was sich in jeder Version geändert hat](https://github.com/burnersen/MediaControlLayer/releases)

## 📜 Lizenz

GPL-3.0-only, siehe [LICENSE](LICENSE). Kostenlos, privat und im Beruf, ohne jede Gewähr. Die Erweiterung enthält keinen Code anderer Projekte, außer der kleinen gemeinfreien Prüfsumme cyrb53 von bryc.

## 💬 Rückmeldung

Fehler gefunden oder eine Idee? [Schreib ein Issue](https://github.com/burnersen/MediaControlLayer/issues). Nenn bitte die Webseite, den Browser und die Taste, die du gedrückt hast.

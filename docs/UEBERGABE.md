# Kistenkrawall – Übergabe

Stand: 26. Dezember 2026. Diese Datei sagt, wo das Projekt gerade steht und was als Nächstes zu tun ist. Den vollständigen Überblick gibt `docs/PROJEKTSTAND.md`.

## Wo wir stehen

| | Stand |
| --- | --- |
| Live auf GitHub Pages | `f6d86f1` (PR #69: Bildrate „Offen“) |
| `main` | `f6d86f1` |
| Offener Pull Request | keiner. Laufender Auftrag „Mehrspieler zuverlässig machen und Musik im Hintergrund“ (Drive: `Kistenkrawall-Auftrag-Mehrspieler-Hintergrundmusik.md`), mit Daniela abgestimmt: Teil 2 erledigt (#47: Wiederverbinden nach dem Hintergrund, Einladung mit Link). Teil 3 erledigt (#48: Verbindungsdetails, robusteres Wiederverbinden). Musik-Testseite (Teil 4, erster Schritt) live seit #49 (`musiktest.html`, Einstellungen › Ton); erster Test (installierte App): läuft im Hintergrund, Pause/Fortsetzen gehen, Stückwechsel nicht. Zweite Runde (#50) getestet: Rechenzeit 6 bis 12 s pro Stück, Wechsel ohne Tippen klappt auch im Hintergrund. Runde 3 (#51) getestet: Übergabe klappt, Lücke kaum hörbar, Regler wirkt, gesperrt läuft sie weiter. Umbau im Spiel live seit #52 (`js/bgmusic.js`, Schalter „Musik im Hintergrund“); erster Test im echten Spiel (4. Dezember): Musik lief beim Wegwischen nicht weiter, Menü hing beim Kartenwechsel; Notlösung #53: ab Werk aus. Ursache gefunden (hängt nur mit eingeschalteter Hintergrundmusik): Kartenwechsel lädt die Seite neu, alle Stücke wurden neu gerechnet. #54: Stücke bleiben im Cache-Speicher, Rechnen in Häppchen und erst nach 4 s ohne Tippen, Anzeige unter dem Schalter. Test von #54: Musik lief im Hintergrund erst nach einmal Aus- und Einschalten; Ursache: Start beim Aufsetzen des Fingers, iOS erlaubt ihn erst beim Loslassen. #55 behebt das. Nächster Schritt: Daniela testet weiter (Wartezeit bis „Bereit“, Menü dabei bedienbar?, Kartenwechsel, Wegwischen). Danach den Musiktest entfernen (Eintrag in Einstellungen › Ton, `musiktest.html`, Einträge in `pages.yml`, `sw.js` und im Test), so mit Daniela abgesprochen. Bekannt: Tippen auf die Musik im Sperrbildschirm öffnet die Borstenbrigade (gleiche Adresse `daniela-dettmann.github.io`). Teil 1 (TURN): Anbieter Cloudflare, Daniela richtet Konto und Worker nach `Kistenkrawall-Anleitung-Cloudflare-TURN.md` (Drive) ein und schickt nur die Worker-Adresse. Teil 4 (Musik im Hintergrund): erst eine kleine Testseite, Daniela prüft auf dem iPhone, dann der Umbau. Am Ende: Checkliste für den Test mit zwei echten Geräten. Offen bei Daniela außerdem: „Require status checks“ für `main`; FPS auf dem iPhone |

Der Mehrspieler-Test läuft nur noch lokal. Auf GitHub läuft nur der schnelle Test (`CI=true`; `KK_MP_TEST=1` erzwingt den Mehrspieler-Teil).

## Was noch zu tun ist

0. **Realistischere Grafik** (Danielas Wunsch vom Dezember): Teil 1 Natur, Himmel, Spiegelungen ist #56, Teil 2 Gebäude, nasse Straßen und Pfützen ist #57, Teil 3 Blechlinge, Fahrzeuge, Kisten, Licht bei Nacht und Schalter ist #58. Nachbesserung Schnee (Schneedecke auf dem Weihnachtsmarkt, Tageslicht auf verschneiten Karten, Sprechblasen) ist #59. Mikroruckler (`js/shadow.js`, `js/warm.js`, Kartenwahl ohne Neuladen) ist #60. Petrols Anführer (`js/chief.js`) ist #61; Claude als Anführer ist eine Idee für später. Weitere Ideen, noch nicht bestellt: Explosionen und Rauch, übrige Karten (Buden, Mondbasis, Lava, Dünen), feinere Schatten. Offen: FPS vom iPhone. Danach Daniela an den TURN-Server erinnern (`turn-worker/worker.js` liegt bereit). Danach Grafik-Pakete vom 25. Dezember: A Boden und Ufer ist #64 (gemergt). B Gesten der Blechlinge und kleine Tiere ist #65 (gemergt, `js/gesture.js`, `js/animals.js`). Danach misst Daniela 30 bis 50 FPS auf dem iPhone; #66 (gemergt) bringt drei Schalter zum Flüssigerspielen und Gruppen im Grafikbereich. Es beginnt danach mit 60 FPS und bricht ein (vermutlich Drosselung des iPhones); #67 (gemergt) spart 8 bis 38 Prozent Zeit pro Bild. #68 bringt einen Messbericht zum Kopieren und eine Bildrate zum Einstellen (am Handy zuerst höchstens 40), gemergt. #69 (gemergt) ergänzt die Bildrate „Offen“. Erster Messbericht vom iPhone: 20 Sekunden 40 FPS, danach 25 bis 34, Grenze ist der Grafikchip. Vorgeschlagen, noch nicht bestellt: weniger Bildpunkte mit Nachschärfen. Offen: Blechlinge zusammenfassen. Vorgeschlagen, noch nicht bestellt: C Rinde, Holz, Stein, Luft und Basen.
1. **Auftrag „Grafik-Upgrade Wasser, Schnee und Plastizität“** (Drive: `Kistenkrawall-Auftrag-Grafik-Wasser-Schnee.md`), je Schritt ein Pull Request: #25 Wasser (gemergt), #26 Schnee (gemergt), #27 Kontaktschatten und Randlicht (gemergt, live erst mit #28). Danielas Rückmeldung vom 15. November: Fußspuren fehlten, Schnee zu gleichmäßig, Bildfehler: grüne gesprenkelte Fläche = Morgennebel (verschwindet beim Weiterlaufen und kurz danach), in #28 mit weichen Rändern; heller Halbkreis am Stapelplatz noch ungeklärt. iPhone-Messung danach: 59 FPS bei 76 Aufrufen, 26 FPS bei 567 Aufrufen (Schulter, viel im Bild). FPS vorher/nachher nur auf dem iPhone messbar, Daniela schickt Werte.
2. **Erste Messung vom iPhone 15 Pro Max (vor #23):** 33 FPS, längstes Bild 34 ms, 815 Zeichenvorgänge, 685.000 Dreiecke, „Schön“, Weihnachtsedition, Nacht, 18 Blechlinge. Dazu Flimmern an Kanten und am Ufer, einige Stellen überhellt. Nach #23 neu messen lassen. Zweiter Test nach #23: „Schön“ krisselte weiter und überstrahlte; im Testbrowser war es umgekehrt, der Test bildet das iPhone also nicht ab. Deshalb #24 ohne Nachbearbeitung. Nach #24 erbeten: zwei Screenshots derselben Stelle in „Schnell“ und „Schön“ plus FPS-Zeile. Wenn 60 FPS nicht erreicht werden: Materialien der Blechlinge vereinheitlichen (jeder hat 5 bis 10), einfachere Schattenfilter, geringere Auflösung.
3. **Frühere Notiz:** FPS-Anzeige im Menü einschalten und die Werte nennen lassen (FPS, Zeichenvorgänge), normal und in der Weihnachtsedition, „Schön“ und „Schnell“. Ziel 60 FPS. Weitere Stellschrauben, falls nötig: Schatten nur jedes zweite Bild, Einheiten zusammenfassen, Kugeln der Weihnachtsdeko gröber, Auflösung.
3. **Bereits bekannt:** Daniela prüft Grafik-Paket sowie Tag, Nacht und Wetter auf dem iPhone (flüssig? Schein und Farben zu stark? Nacht gut lesbar?). Aus dem Grafik-Paket noch offen: feinere Bodenübergänge, mehr Leben in der Welt (Wind, Tiere), Fußspuren.
3. **Hosting zieht später zu AWS um.** Nur die Veröffentlichung, der Code bleibt auf GitHub. Der GitLab-Umzug ist vom Tisch (Entscheidung vom 9. November 2026). Einzelheiten zu AWS sind noch nicht besprochen. Zu beachten: Bei einer neuen Adresse muss die App neu installiert werden, Spielstand und Einstellungen fangen neu an.
4. **Sicherung.** Eine ZIP-Datei und ein Git-Bundle vom Stand `0112df1` liegen in Google Drive.

## Offene Punkte ohne Auftrag

Aus `docs/PROJEKTSTAND.md`, „Grenzen und offene Punkte“:

- Kein TURN-Server: Mehrspieler übers Mobilfunknetz kann scheitern. Zwei echte Geräte in verschiedenen Netzen sind nicht getestet. Eintragen in `js/net.js` unter `NET_CFG.turn`.
- Nichts auf echten Handys getestet, nur in Chromium ohne Grafikkarte (Leistung von Weihnachtsedition und Gebirge auf älteren Geräten offen).
- Kein eigenes Bauruhe-Musikstück fürs Gebirge.
- Die Weihnachtsedition läuft gerade (1. November bis 10. Januar).

## Hinweise für die nächste Sitzung

- Vor jedem Push `node tests/smoke.cjs`, mit Mehrspieler-Test (läuft nur lokal, braucht das Paket `peer` aus `npm install`). Besonders wichtig bei Änderungen an `js/net.js`, weil GitHub diesen Teil nicht mehr prüft.
- Nur mergen, wenn der Browser-Test grün ist und Daniela zugestimmt hat. Seit #32 wird nach dem Merge nicht mehr getestet: alle vier Testteile im Pull Request müssen grün sein.
- Nach dem Merge immer den Deploy-Lauf auf `main` prüfen, bevor man sagt, dass etwas live ist.
- Mit Daniela auf Deutsch sprechen.

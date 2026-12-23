# Cotton Picker – Architettura

Prototipo giocabile in **JavaScript + Three.js**, servito da **Vite**. Scelto perché
si avvia con due comandi, gira in qualsiasi browser moderno e non richiede un editor
(Unity/Godot) per essere provato o modificato.

## Livelli

```
┌────────────────────────── UI (DOM) ──────────────────────────┐
│ Menus · SettingsPanel · SaveSlotsPanel · SkillMenu · ShopMenu │
│ HUD · UIManager (schermate, toast, popup, dialog)            │
└──────────────▲───────────────────────────────▲───────────────┘
               │ callback                      │ legge lo stato
┌──────────────┴──────── Game.js (orchestratore) ──────────────┐
│ StateMachine: MainMenu → Playing ⇄ Paused/SkillTree/Shop     │
│ EventBus: eventi di gioco → grafica, audio, UI               │
└──────▲──────────────────────────▲────────────────────▲───────┘
       │                          │                    │
┌──────┴──── logic/ (puro) ┐ ┌────┴── world/ (3D) ───┐ ┌┴── engine/ ───────┐
│ GameSession (modello)    │ │ World (scena, hub)    │ │ Renderer (qualità,│
│ FieldState (piante)      │ │ FieldView (instanced) │ │   risoluzione)    │
│ Backpack, Progression    │ │ Fences, Buildings     │ │ GameLoop (FPS,    │
│ SaveSystem (JSON/slot)   │ │ PlayerController      │ │   V-Sync)         │
│ Settings                 │ │ Interaction (mira)    │ │ Input (PointerLock│
└──────────▲───────────────┘ │ ToolViewModel, Particles│ │ Audio (WebAudio) │
           │                 └───────────────────────┘ └──────────────────┘
     config/balance.js (tutti i numeri di bilanciamento)
```

* **logic/** non importa Three.js né il DOM: è testabile con `npm test` (Node).
* **world/** disegna lo stato di `GameSession` e non modifica i dati di gioco
  se non tramite i metodi di `GameSession` (es. `harvestCycle`, `sell`, `useKey`).
* **config/balance.js** è l'unico posto dove cambiare costi, aree, utensili.

## Stati di gioco

| Stato      | Simulazione         | Giocatore/camera | Pointer Lock | Ingresso / uscita |
|------------|---------------------|------------------|--------------|-------------------|
| MainMenu   | campo dimostrativo  | camera orbitale  | no           | avvio · "Torna al menu" |
| Playing    | attiva              | attivi           | sì           | Nuova/Carica · Riprendi |
| Paused     | **ferma**           | bloccati         | no           | ESC (o perdita del lock) |
| SkillTree  | attiva (animazioni) | bloccati         | no           | TAB ⇄ TAB/ESC |
| Shop       | attiva (animazioni) | bloccati         | no           | E al chiosco ⇄ ESC |

Le transizioni permesse sono elencate in `core/StateMachine.js`; le altre vengono ignorate.

## Mondo, aree e cancelli

* **Territorio a zone** (v0.6–v0.7, `logic/Territory.js`): un'unica macchia dal contorno irregolare
  attorno alla piazza (quadrata, 38 m di lato), divisa in **5 zone** confinanti con confini curvi
  (settori polari con l'angolo deformato da un rumore liscio, più una "tasca" tonda a sud per
  l'Area 1 e una zona interna per l'Area 2). Una griglia di 0,5 m (zona di ogni cella, distanza dal
  confine, corridoi) serve a piante, movimento, staccionate, mappa e texture del terreno.
* **Cancelli a catena** (v0.7, `GATE_SPECS`): solo due sulla piazza (Area 1 e Area 3); gli altri sono
  tra un'area e l'altra (1 → 2, 3 → 4 → 5). Le staccionate seguono tutti i confini (`boundaryLines()`)
  e salgono e scendono con le colline; il terreno si appiana attorno ai cancelli interni.
  `canStand()` blocca il passaggio tra zone diverse tranne nel varco di un cancello aperto (`gateBetween`).
* **Sezioni** (v0.7): corridoi d'erba larghi ~5 m sui bordi di un diagramma di Voronoi (celle di 64 m,
  62% dei lati tenuti, tracciato ondulato) dividono il cotone; `decor()` ci mette alberi, cespugli,
  fiori e sassi in modo deterministico (gli alberi bloccano il passaggio con un collisore).
* **Colline** (`fieldHeight`): piazza piana, poi il terreno sale e scende di qualche metro
  (mai ripido). L'erba legge le altezze da una texture; piante, staccionate e giocatore seguono
  la stessa funzione. Oltre: campagna coltivata con fattorie, colline, montagne e lago.
* Piante **sparse in modo naturale**: trama a nido d'ape ruotata e "scossa" a caso, con il passo
  adattato a ogni zona perché le piante siano esattamente 1.800 / 13.500 / 36.000 / 63.000 / 75.600,
  5 batuffoli ciascuna (949.500 batuffoli in tutto), fuori dai corridoi e lontano da staccionate e cancelli. Una griglia spaziale (celle di 4 m) trova
  in tempo costante le piante vicine al giocatore.
* Ogni pianta ha `stock` batuffoli; il cotone **non ricresce**: a 0 la pianta sparisce con un'animazione.
* **Criterio di sblocco**: il cotone raccolto si accumula (anche se poi lo vendi). Il cancello
  dell'area N+1 si apre quando il cotone raccolto raggiunge il **70%** di tutto il cotone delle aree 1..N
  (6.300 → Area 2, 53.550 → Area 3, 179.550 → Area 4, 400.050 → Area 5). Il progresso è scritto sul cartello del cancello.
* Ogni batuffolo vale **0,25 $** (più l'eventuale bonus vendita); i soldi hanno i centesimi.
* Raccolta: 2,5 s per batuffolo a mani nude; upgrade e utensili lo riducono (Mani svelte −20% max,
  utensili fino a ×2,5) e gli utensili migliori lavorano più piante insieme (3 e 6).
* **Ora fissa di giorno** (v0.7, `GAME_TIME` in `logic/DayTime.js`; prima era il tramonto): il ciclo
  giorno/notte resta nel codice (`world/DayCycle.js`) ma il gioco è sempre a metà mattina; l'ora salvata viene ignorata.
  Nuvole "di zucchero filato": centinaia di batuffoli morbidi sempre rivolti alla camera (`createClouds` in `world/Sky.js`). Cielo, sole/luna/stelle, luci, nebbia, nuvole,
  lampioni e finestre delle fattorie seguono l'ora.

## Grafica e prestazioni

* Piante: chunk di 16×16 m. Ogni chunk ha sempre una mesh "lontana" (una istanza per pianta, ~26
  triangoli); i chunk vicini costruiscono al volo (max 3 per frame) scheletri + batuffoli istanziati
  in due livelli (alto/medio) e li liberano quando ti allontani. Oltre la distanza massima del preset
  le piante non si disegnano. Matrici calcolate da seme + indice: niente oggetti per batuffolo.
  Oscillazione/scossa: solo le piante animate riscrivono le proprie matrici.
* Erba: tappeto di fili istanziati che segue il giocatore (posizioni stabili nel mondo tramite wrap
  nel vertex shader), vento e piegatura vicino al giocatore, maschera cotta insieme al terreno.
* Terreno di gioco: texture disegnata su canvas per ogni partita (solo prato e piazza, erba più scura lungo le staccionate), 4096 px su Medio/Alto.
* Piazza: lastricato 2048 px, legno 1024 px, texture procedurali condivise (cache) e RoundedBox.
* Paesaggio lontano con nebbia attenuata (`softFog`) per non perdere le montagne. I triangoli sono
  orientati verso il cielo (fino alla v0.5 erano invertiti e all'orizzonte si vedeva una fascia chiara).
* Alberi dello sfondo: tronco con corteccia, nucleo scuro e centinaia di ciuffi di foglie per chioma
  (carte con texture di foglie e normali "a sfera"); qualche albero autunnale arancio o rosso.
* Post-processing (Medio/Alto): correzione colore; Alto aggiunge il bloom.

## Salvataggio

`SaveSystem` scrive JSON in `localStorage` (`cottonpicker.save.1..3`):
`{ version, meta: { savedAt, areaId, areaName, money, progress, playTime }, data }`.
`data` contiene soldi, upgrade, utensili posseduti/equipaggiato/livelli, zaino, aree aperte,
posizione/visuale del giocatore e lo **stato di ogni pianta** (batuffoli rimasti).
Lo stock delle piante è una stringa di cifre (una per pianta, ~127 kB). I salvataggi delle versioni
precedenti (formati 1 e 2) sono riconosciuti e segnalati come non compatibili. Le posizioni delle piante non si salvano:
si rigenerano dal **seme** del campo.

Casi limite gestiti: slot occupato (conferma di sovrascrittura), slot corrotto,
salvataggio di versione futura, `localStorage` pieno o non disponibile,
uscita con modifiche non salvate (dialog + avviso del browser alla chiusura).


## Interfaccia (v0.7)

* **Menu TAB** (`ui/SkillMenu.js`): quaderno di pergamena con schede Giocatore / Strumenti / Mappa
  (Q / E, ↑ ↓, Invio). La mappa (`ui/MapScreen.js`, classe `MapView`) è orizzontale in stile carta
  antica, disegnata dalla griglia delle zone; il fondo resta in cache. Lo stato `Map` e il tasto M non ci sono più.
* **Dimensione interfaccia** (`uiScale` 0,75–1,4 in `logic/Settings.js`): variabile CSS `--ui-scale`
  applicata con `zoom` a pannelli e HUD; le misure legate allo schermo sono divise per la scala.
* Menu di pausa e principale orizzontali; barra delle schede delle impostazioni su un rettangolo pieno.

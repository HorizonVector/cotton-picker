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

* Mappa a **anelli quadrati concentrici** attorno all'hub centrale (chiosco + punto vendita).
  Area 1: lato 54 m, Area 2: 136 m, Area 3: 240 m, Area 4: 352 m (terreno di gioco 400×400 m).
  Oltre: campagna coltivata con fattorie, colline, montagne e lago.
* Piante in **file fitte** (1,2 m tra le file, circa 0,7 m sulla fila) che riempiono tutta l'area
  (restano liberi i viottoli verso i cancelli). La distanza sulla fila si adatta a ogni area
  perché le celle siano quasi esattamente quante le piante: nessuna radura o "buco" verde;
  le poche celle in più (<0,3%) sono saltate a caso, sparse: 2.000 / 15.000 / 40.000 / 70.000 piante,
  5 batuffoli ciascuna (635.000 batuffoli in tutto). Una griglia spaziale (celle di 4 m) trova
  in tempo costante le piante vicine al giocatore.
* Ogni pianta ha `stock` batuffoli; il cotone **non ricresce**: a 0 la pianta sparisce con un'animazione.
* **Criterio di sblocco**: il cotone raccolto si accumula (anche se poi lo vendi). Il cancello
  dell'area N+1 si apre quando il cotone raccolto raggiunge il **70%** di tutto il cotone delle aree 1..N
  (7.000 → Area 2, 59.500 → Area 3, 199.500 → Area 4). Il progresso è scritto sul cartello del cancello.
* Ogni batuffolo vale **0,25 $** (più l'eventuale bonus vendita); i soldi hanno i centesimi.
* Raccolta: 2,5 s per batuffolo a mani nude; upgrade e utensili lo riducono (Mani svelte −20% max,
  utensili fino a ×2,5) e gli utensili migliori lavorano più piante insieme (3 e 6).
* **Tramonto fisso** (v0.5, `SUNSET_TIME` in `logic/DayTime.js`): il ciclo giorno/notte resta nel
  codice (`world/DayCycle.js`) ma il gioco è sempre al tramonto; l'ora salvata viene ignorata. Cielo, sole/luna/stelle, luci, nebbia, nuvole,
  lampioni e finestre delle fattorie seguono l'ora.

## Grafica e prestazioni

* Piante: chunk di 16×16 m. Ogni chunk ha sempre una mesh "lontana" (una istanza per pianta, ~26
  triangoli); i chunk vicini costruiscono al volo (max 3 per frame) scheletri + batuffoli istanziati
  in due livelli (alto/medio) e li liberano quando ti allontani. Oltre la distanza massima del preset
  le piante non si disegnano. Matrici calcolate da seme + indice: niente oggetti per batuffolo.
  Oscillazione/scossa: solo le piante animate riscrivono le proprie matrici.
* Erba: tappeto di fili istanziati che segue il giocatore (posizioni stabili nel mondo tramite wrap
  nel vertex shader), vento e piegatura vicino al giocatore, maschera cotta insieme al terreno.
* Terreno di gioco: texture disegnata su canvas per ogni partita (prato, viottoli, prode), 4096 px su Medio/Alto.
* Piazza: lastricato 2048 px, legno 1024 px, texture procedurali condivise (cache) e RoundedBox.
* Paesaggio lontano con nebbia attenuata (`softFog`) per non perdere le montagne.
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

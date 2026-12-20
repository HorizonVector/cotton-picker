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
│ Backpack, Progression    │ │ Fences (cancelli)     │ │ GameLoop (FPS,    │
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
| SkillTree  | attiva (ricrescita) | bloccati         | no           | TAB ⇄ TAB/ESC |
| Shop       | attiva (ricrescita) | bloccati         | no           | E al chiosco ⇄ ESC |

Le transizioni permesse sono elencate in `core/StateMachine.js`; le altre vengono ignorate.

## Mondo, aree e chiavi

* Mappa a **anelli quadrati concentrici** attorno all'hub centrale (chiosco + punto vendita).
  Area 1: lato 60 m, Area 2: 110 m, Area 3: 170 m, Area 4: 240 m – ognuna più grande della precedente.
* Ogni pianta ha `stock` pezzi; quando arriva a 0 parte il cooldown `regrowTime`
  (boccioli verdi che crescono e sbiancano).
* **Criterio di completamento**: un'area è completata quando almeno il **70%** delle sue
  piante (75% per l'ultima) è stato raccolto almeno una volta. Completare l'area N
  dà la **chiave dell'area N+1**; si usa con E a uno dei 4 cancelli, che sprofondano nel terreno.
* Il cotone delle aree più lontane vale di più ($2 → $4 → $7 → $12 al pezzo).

## Salvataggio

`SaveSystem` scrive JSON in `localStorage` (`cottonpicker.save.1..3`):
`{ version, meta: { savedAt, areaId, areaName, money, playTime }, data }`.
`data` contiene soldi, upgrade, utensili posseduti/equipaggiato, zaino, aree sbloccate,
chiavi, aree completate, posizione/visuale del giocatore e lo **stato di ogni pianta**
(stock, timer di ricrescita, già raccolta). Le posizioni delle piante non si salvano:
si rigenerano dal **seme** del campo.

Casi limite gestiti: slot occupato (conferma di sovrascrittura), slot corrotto,
salvataggio di versione futura, `localStorage` pieno o non disponibile,
uscita con modifiche non salvate (dialog + avviso del browser alla chiusura).

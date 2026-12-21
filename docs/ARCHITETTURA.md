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
  Area 1: lato 52 m, Area 2: 88 m, Area 3: 128 m, Area 4: 176 m. Oltre: colline, montagne e lago.
* Piante in **file fitte** (1,3 m tra le file, 0,75 m sulla fila) raggruppate in appezzamenti
  decisi da un rumore a bassa frequenza: 210 / 450 / 780 / 1.200 piante (13.530 batuffoli in tutto).
* Ogni pianta ha `stock` batuffoli; il cotone **non ricresce**: a 0 la pianta sparisce con un'animazione.
* **Criterio di sblocco**: il cotone raccolto si accumula (anche se poi lo vendi). Il cancello
  dell'area N+1 si apre quando il cotone raccolto raggiunge il **70%** di tutto il cotone delle aree 1..N
  (441 → Area 2, 1.701 → Area 3, 4.431 → Area 4). Il progresso è scritto sul cartello del cancello.
* Ogni batuffolo vale **1 $** (più l'eventuale bonus vendita).

## Grafica e prestazioni

* Piante: chunk di 16×16 m con InstancedMesh (frustum culling) e LOD dei batuffoli per distanza.
* Erba: tappeto di fili istanziati che segue il giocatore (posizioni stabili nel mondo tramite wrap
  nel vertex shader), vento e piegatura vicino al giocatore, maschera cotta insieme al terreno.
* Terreno di gioco: texture disegnata su canvas per ogni partita (prato, viottoli, ghiaia, prode).
* Post-processing (Medio/Alto): correzione colore; Alto aggiunge il bloom.

## Salvataggio

`SaveSystem` scrive JSON in `localStorage` (`cottonpicker.save.1..3`):
`{ version, meta: { savedAt, areaId, areaName, money, progress, playTime }, data }`.
`data` contiene soldi, upgrade, utensili posseduti/equipaggiato/livelli, zaino, aree aperte,
posizione/visuale del giocatore e lo **stato di ogni pianta** (batuffoli rimasti).
I salvataggi della v1 (formato 1, con ricrescita) sono riconosciuti e segnalati come non compatibili. Le posizioni delle piante non si salvano:
si rigenerano dal **seme** del campo.

Casi limite gestiti: slot occupato (conferma di sovrascrittura), slot corrotto,
salvataggio di versione futura, `localStorage` pieno o non disponibile,
uscita con modifiche non salvate (dialog + avviso del browser alla chiusura).

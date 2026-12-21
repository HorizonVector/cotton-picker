# Cotton Picker

Gioco ideato da Luca. Prototipo in prima persona di **raccolta, vendita e progressione**:
raccogli il cotone, riempi lo zaino, vendilo al centro della mappa, migliora il personaggio,
compra utensili e sblocca aree sempre più grandi.

## Giocare sul PC (Windows) come programma

Il gioco è anche un **programma per PC** (Electron): si apre in una sua finestra, senza browser.

### Scaricare il programma già pronto
1. Su GitHub apri la scheda **Actions** → **Build Windows** → l'esecuzione più recente (spunta verde).
2. In fondo alla pagina, in **Artifacts**, scarica **CottonPicker-Windows** (è uno .zip).
3. Dentro trovi:
   * `CottonPicker-Setup-x.y.z.exe` → installer (crea l'icona sul desktop e nel menu Start);
   * `CottonPicker-Portable-x.y.z.exe` → versione portatile, si avvia con doppio clic senza installare.
4. Windows potrebbe mostrare "Windows ha protetto il PC" perché l'exe non è firmato:
   clicca **Ulteriori informazioni → Esegui comunque**.

Ogni volta che si fa push su GitHub, la build riparte da sola e genera un nuovo .exe.
Puoi avviarla anche a mano: **Actions → Build Windows → Run workflow**.

### Lavorare sul gioco e modificarlo (sul tuo PC)
Serve **Node.js 20.19 o più recente** ([nodejs.org](https://nodejs.org), versione LTS) e **Git**.

```bash
git clone https://github.com/HorizonVector/cotton-picker.git
cd cotton-picker
npm install          # una volta sola (scarica Three.js, Vite, Electron)
npm run app:dev      # apre il gioco nella finestra del programma; si aggiorna mentre modifichi src/
```

Altri comandi:

```bash
npm run app          # compila e apre il programma come lo vedrà il giocatore
npm run dist:win     # crea in release/ l'installer e la versione portatile .exe (da eseguire su Windows)
npm run dev          # in alternativa: gioca nel browser su http://localhost:5173
npm test             # test della logica di gioco
```

Nel programma: **F11** schermo intero, pulsante **Esci dal gioco** nel menu principale.
Salvataggi e impostazioni restano nel PC (`%APPDATA%\Cotton Picker`), anche aggiornando il gioco.
Se chiudi la finestra con modifiche non salvate, il gioco chiede conferma.

## Comandi

| Tasto | Azione |
|-------|--------|
| WASD / frecce | Muoviti · **Shift** corri · **Spazio** salta |
| Mouse | Guarda (clicca sul gioco se il cursore non è bloccato) |
| **E** o **click sinistro** (tieni premuto) | Raccogli il cotone dalla pianta mirata |
| **E** | Vendi al punto vendita · apri il chiosco · usa una chiave al cancello |
| **TAB** | Menu Abilità |
| **ESC** | Menu di pausa (Salva, Impostazioni, Torna al menu) |

## Come si gioca

1. Mira una pianta con batuffoli bianchi entro il raggio (anello luminoso a terra) e tieni premuto **E**.
2. Ogni ciclo mette cotone nello **zaino**; quando è pieno l'HUD lampeggia in rosso.
   Il cotone **non ricresce**: quando una pianta è vuota sparisce con un'animazione.
3. Torna all'**hub centrale**: al **Punto vendita** i due venditori comprano il cotone a **1 $ al pezzo**.
4. Con **TAB** apri il Menu Abilità:
   * **Personaggio**: capienza zaino, mani svelte, quantità per raccolta, raggio, bonus vendita, passo svelto
     (miglioramenti volutamente piccoli, con costi crescenti);
   * **Attrezzi**: potenzi di poco gli utensili che possiedi. Un utensile al massimo resta sempre
     più lento di quello successivo, quindi comprare l'attrezzo nuovo conviene sempre.
5. Al **Chiosco attrezzi** compri ed equipaggi utensili: guanti, cesoie, raccoglitore rapido,
   aspiracotone (cambiano velocità, resa, raggio, numero di piante per ciclo e animazione).
6. Il cotone raccolto **si accumula**: il cartello di ogni cancello mostra quanto ne hai raccolto
   rispetto alla quota (70% del cotone delle aree già aperte). Raggiunta la quota, premi **E** al cancello.
7. In basso a sinistra vedi la **percentuale di cotone raccolto** su tutti i campi (13.530 batuffoli).

## Grafica

Stile cartoon brillante: cielo a gradiente con nuvole, colline, montagne, lago, alberi,
erbetta che ondeggia e **si piega al tuo passaggio**, piante di cotone realistiche
(fusto e rami bruni, capsule scure, batuffoli bianchi, niente chioma verde).

## Struttura

```
index.html            pagina che ospita canvas 3D e UI
src/main.js           punto d'ingresso
src/Game.js           orchestratore: stati, input, eventi, loop
src/config/           bilanciamento (upgrade, utensili, aree)
src/core/             EventBus, StateMachine
src/logic/            modello di gioco puro: sessione, campo, zaino, progressione, salvataggi, impostazioni
src/engine/           renderer/qualità, game loop (FPS/V-Sync), input, audio sintetizzato
src/world/            scena 3D: hub, piante, recinzioni, giocatore, mira, utensile in mano, particelle
src/ui/               menu, HUD, abilità, chiosco, impostazioni, slot
src/styles/           CSS della UI
electron/             programma per PC: finestra, schermo intero, chiusura sicura
build/icon.png        icona del programma
.github/workflows/    build automatica dell'.exe per Windows
tests/                test della logica (npm test)
docs/ARCHITETTURA.md  architettura e decisioni di design
```

Dettagli tecnici in [docs/ARCHITETTURA.md](docs/ARCHITETTURA.md). Tutti i numeri del
bilanciamento sono in `src/config/balance.js`.

Debug: nella console del browser l'oggetto `game` espone lo stato
(es. `game.session.money += 1000`).

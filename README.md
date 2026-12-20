# Cotton Picker

Gioco ideato da Luca. Prototipo in prima persona di **raccolta, vendita e progressione**:
raccogli il cotone, riempi lo zaino, vendilo al centro della mappa, migliora il personaggio,
compra utensili e sblocca aree sempre più grandi.

## Avvio rapido

Serve **Node.js 20.19 o più recente** ([nodejs.org](https://nodejs.org)).

```bash
git clone https://github.com/HorizonVector/cotton-picker.git
cd cotton-picker
npm install        # installa Three.js e Vite (una volta sola)
npm run dev        # avvia il gioco su http://localhost:5173 e apre il browser
```

Altri comandi:

```bash
npm test           # test della logica di gioco (Node, senza browser)
npm run build      # versione ottimizzata in dist/
npm run preview    # prova la build di produzione
```

Browser consigliati: Chrome, Edge o Firefox recenti (serve WebGL).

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

1. Mira una pianta con batuffoli bianchi entro il raggio (anello giallo a terra) e tieni premuto **E**.
2. Ogni ciclo mette cotone nello **zaino**; quando è pieno l'HUD lampeggia in rosso.
3. Torna all'**hub centrale**: il carro **Punto vendita** converte il cotone in soldi.
4. Con **TAB** compri upgrade: capienza zaino, velocità di raccolta, quantità per raccolta,
   raggio d'interazione, bonus vendita, velocità di movimento (costi crescenti).
5. Al **Chiosco attrezzi** compri ed equipaggi utensili: guanti, cesoie, raccoglitore rapido,
   aspiracotone (cambiano velocità, resa, raggio, numero di piante per ciclo e animazione).
6. Raccogli almeno una volta il **70%** delle piante di un'area per ottenere la **chiave**
   della successiva; usala a un cancello per aprirlo.

## Impostazioni

* **Qualità grafica** Basso / Medio / Alto: ombre (assenti / 1024 px / 2048 px morbide),
  risoluzione interna, distanza nebbia, densità erba, luce di riempimento.
* **Risoluzione**: nativa o fissa (1080p, 900p, 720p...), scalata a tutto schermo.
* **Limite FPS** (30–144 o illimitato) e **contatore FPS** in gioco.
* **V-Sync**: attivo = ciclo legato al refresh del monitor; disattivo = ciclo a timer,
  limitato solo dal cap FPS (nel browser la presentazione a schermo resta comunque sincronizzata).
* **Sensibilità mouse**, asse Y invertito, volume: applicati subito e salvati.

Le impostazioni sono salvate nel browser, separate dagli slot di salvataggio (3 slot).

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
tests/                test della logica (npm test)
docs/ARCHITETTURA.md  architettura e decisioni di design
```

Dettagli tecnici in [docs/ARCHITETTURA.md](docs/ARCHITETTURA.md). Tutti i numeri del
bilanciamento sono in `src/config/balance.js`.

Debug: nella console del browser l'oggetto `game` espone lo stato
(es. `game.session.money += 1000`).

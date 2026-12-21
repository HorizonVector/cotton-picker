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
tests/                test della logica (npm test)
docs/ARCHITETTURA.md  architettura e decisioni di design
```

Dettagli tecnici in [docs/ARCHITETTURA.md](docs/ARCHITETTURA.md). Tutti i numeri del
bilanciamento sono in `src/config/balance.js`.

Debug: nella console del browser l'oggetto `game` espone lo stato
(es. `game.session.money += 1000`).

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
| Mouse | Guarda (se il cursore si sblocca basta un click o un tasto) |
| **E** o **click sinistro** (tieni premuto) | Raccogli il cotone dalla pianta mirata |
| **E** | Vendi al punto vendita · apri il chiosco · usa una chiave al cancello |
| **TAB** | Menu Abilità |
| **M** | Mappa del territorio |
| **ESC** | Menu di pausa (Salva, Impostazioni, Torna al menu) |

L'elenco dei comandi è anche nelle Impostazioni, scheda **Comandi**.

## Come si gioca

1. Mira una pianta con batuffoli bianchi entro il raggio (anello luminoso a terra) e tieni premuto **E**.
   Ogni pianta ha **5 batuffoli**; a mani nude serve circa **2,5 secondi per batuffolo**: la pianta
   oscilla mentre raccogli e dà una scossa a ogni batuffolo che stacchi.
2. Ogni ciclo mette cotone nello **zaino**; quando è pieno l'HUD lampeggia in rosso.
   Il cotone **non ricresce**: quando una pianta è vuota sparisce con un'animazione.
3. Torna all'**hub centrale**: al **Punto vendita** i due venditori comprano il cotone a **0,25 $ a batuffolo**.
4. Con **TAB** apri il Menu Abilità:
   * **Personaggio**: capienza zaino, mani svelte, quantità per raccolta, raggio, bonus vendita, passo svelto
     (miglioramenti volutamente piccoli, con costi crescenti: la velocità scende al massimo del 20%);
   * **Attrezzi**: potenzi di poco gli utensili che possiedi. Un utensile al massimo resta sempre
     più lento di quello successivo, quindi comprare l'attrezzo nuovo conviene sempre.
5. Al **Chiosco attrezzi** compri ed equipaggi utensili: guanti, cesoie, raccoglitore rapido,
   aspiracotone (cambiano velocità, resa, raggio, capienza, numero di piante per ciclo e animazione).
   Il raccoglitore lavora 3 piante insieme e l'aspiracotone 6: servono per le aree grandi.
6. Il cotone raccolto **si accumula**: il cartello di ogni cancello mostra quanto ne hai raccolto
   rispetto alla quota (70% del cotone delle aree già aperte). Raggiunta la quota, premi **E** al cancello.
7. In basso a sinistra vedi la **percentuale di cotone raccolto** su tutti i campi (635.000 batuffoli:
   2.000 piante nell'Area 1, 15.000 nella 2, 40.000 nella 3 e 70.000 nella 4).
8. Con **M** apri la mappa: vedi le aree, i loro nomi, quali sono ancora chiuse (lucchetto) e dove sei.

## Novità v0.6

* Sparita la **fascia chiara all'orizzonte**: il paesaggio lontano era disegnato "al rovescio".
* Terreno **tutto verde** (niente più terra marrone) e **colline** che salgono e scendono; la piazza resta piana.
* Le aree sono **zone dal contorno irregolare** di un unico territorio, con **un solo cancello**
  ciascuna sul lato della piazza (Area 1 a sud, 2 a est, 3 a nord, 4 a ovest).
* Piante di cotone **sparse in modo naturale**, sempre 2.000 / 15.000 / 40.000 / 70.000.
* **Mappa** con il tasto **M**: nomi delle aree, lucchetti su quelle da sbloccare, la tua posizione.
* Interfaccia con i **colori del tramonto** del menu (pesca, prugna, arancio).
* Alberi molto più **folti e dettagliati**, alcuni autunnali.

## Grafica

Il gioco è **sempre al tramonto** (dalla v0.5): sole rosso basso sopra le montagne, luce calda,
lampioni e finestre già accesi. Colori accesi e saturi, puntatore del mouse in stile cartoon.
Al centro della piazza (ora molto più grande, con mattoni di colori diversi che sporgono appena)
c'è una **grande quercia** con migliaia di foglie che ondeggiano. Erba alta ovunque, anche tra le
piante. Staccionate con traverse, croci e chiodi; pozzo rotondo in pietra; chioschi con scandole,
assi, sacchi, attrezzi appesi e bandierine. Il menu iniziale ha uno **sfondo animato**: tramonto
con il sole che scende dietro le montagne e piante di cotone che oscillano piano.
L'app desktop parte già **a schermo intero** (F11 per la finestra).

Stile cartoon brillante: cielo con **sole visibile**, luna e stelle,
nuvole lisce, colline con campagna coltivata a appezzamenti, siepi, fattorie con fienili, silos e
mulini, montagne, lago, erbetta che ondeggia e **si piega al tuo passaggio**.
Piante di cotone realistiche (fusto curvo e affusolato, rami ad arco, capsule a 5 brattee,
batuffoli a 4 spicchi lisci) con tre livelli di dettaglio in base alla distanza.
La **piazza centrale** è lastricata in pietra (texture ad alta risoluzione) con pozzo, panchine,
carretto, bacheca, fioriere e lampioni, con forme squadrate e smussate.
L'interfaccia è pulita: pannelli color pesca chiaro arrotondati, schede e pulsanti a pillola pesca
(quello attivo/principale arancio), interruttori e cursori color prugna, selettori ◀ valore ▶.
Ogni schermata entra con un'animazione fluida (sale dal basso fino al centro). Le impostazioni
sono divise in schede: **Gioco, Schermo, Grafica, Audio, Comandi**. Il menu iniziale ha come
sfondo un dipinto del campo di cotone (`public/menu-bg.jpg`) con il logo "Cotton Picker" in SVG.
Font: *Nunito* (interfaccia) e *Lilita One* (logo e numeri), entrambi con licenza OFL.
La mano in prima persona ha dita a tre falangi con unghie, polso e manica con polsino, e le
dita si chiudono a pinza mentre raccogli.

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

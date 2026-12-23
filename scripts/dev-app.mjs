/**
 * npm run app:dev – avvia il server di sviluppo Vite e apre il gioco in Electron.
 * Modifica i file in src/: la finestra si aggiorna da sola.
 */
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const electronPath = require('electron'); // percorso dell'eseguibile di Electron

const server = await createServer({ server: { open: false } });
await server.listen();
const url = server.resolvedUrls.local[0];
console.log(`Server di sviluppo: ${url}`);

const child = spawn(electronPath, ['.'], {
  stdio: 'inherit',
  env: { ...process.env, COTTON_DEV_URL: url },
});
child.on('exit', async (code) => {
  await server.close();
  process.exit(code ?? 0);
});

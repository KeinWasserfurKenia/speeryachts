import { openDb } from './db.js';
import { createApp } from './app.js';

const { PORT = 3000, HOST = '127.0.0.1', DB_PATH = 'data/speeryachts.db', BASE_URL = `http://localhost:${PORT}` } = process.env;
const db = openDb(DB_PATH);
const server = createApp({ db, basisUrl: BASE_URL });
server.listen(Number(PORT), HOST, () => {
  console.log(`Speer-Yachts läuft auf http://${HOST}:${PORT}`);
  if (!db.adminVorhanden()) console.log('Noch kein Admin angelegt: node bin/admin.js passwort');
});
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    server.close(() => { db.close(); process.exit(0); });
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), 5000).unref();
  });
}

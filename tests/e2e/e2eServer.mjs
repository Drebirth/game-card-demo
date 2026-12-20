import { createApp } from '../../src/app.js';
import { attachPvpWebSocketServer } from '../../src/ws/pvpServer.js';
import { createInMemoryPrisma } from './inMemoryPrisma.mjs';

const PORT = Number(process.env.E2E_PORT) || 4173;
const prisma = createInMemoryPrisma();
const app = createApp(prisma);

const server = app.listen(PORT, '127.0.0.1', () => {
    console.log(`E2E server listening on http://127.0.0.1:${PORT}`);
});
const pvpWs = attachPvpWebSocketServer(server, prisma);

const shutdown = async () => {
    try { await pvpWs.close(); } catch {}
    try { server.closeAllConnections?.(); } catch {}
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 500).unref();
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

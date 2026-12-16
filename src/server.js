import 'dotenv/config';
import { createPrismaClient } from './db/database.js';
import { seedDatabase } from './db/seed.js';
import { createApp } from './app.js';
import { attachPvpWebSocketServer } from './ws/pvpServer.js';

const PORT = Number(process.env.PORT) || 3000;

async function start() {
    const prisma = createPrismaClient();
    try {
        await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
    } catch {
        // Ignora caso PRAGMA nao se aplique ao ambiente
    }
    await seedDatabase(prisma);

    const app = createApp(prisma);
    const server = app.listen(PORT, () => {
        console.log(`Card Duel Arena servidor rodando em http://localhost:${PORT}`);
    });
    const pvpWs = attachPvpWebSocketServer(server, prisma);

    const shutdown = async () => {
        await pvpWs.close();
        server.close(async () => {
            await prisma.$disconnect();
            process.exit(0);
        });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
}

start().catch((err) => {
    console.error('Erro ao iniciar servidor:', err);
    process.exit(1);
});

import 'dotenv/config';
import { createPrismaClient } from './db/database.js';
import { seedDatabase } from './db/seed.js';
import { createApp } from './app.js';
import { attachPvpWebSocketServer } from './ws/pvpServer.js';

const PORT = Number(process.env.PORT) || 3000;
const CLIENT_PORT = Number(process.env.CLIENT_PORT) || 5174;

async function start() {
    const prisma = createPrismaClient();
    await seedDatabase(prisma);

    const app = createApp(prisma);
    const server = app.listen(PORT, () => {
        console.log(`Card Duel Arena servidor rodando em http://localhost:${PORT}`);
        console.log(`  ➜ Cliente (React):  http://localhost:${PORT}`);
        console.log(`  ➜ Arena de Duelo:   http://localhost:${PORT}/arena`);
        console.log(`  ➜ Painel Admin:     http://localhost:${PORT}/admin`);
        if (process.env.NODE_ENV !== 'production') {
            console.log(`  ➜ Cliente Dev Vite: http://localhost:${CLIENT_PORT} (npm run client:dev)`);
        }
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

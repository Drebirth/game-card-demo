import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createAuthRouter } from './routes/auth.js';
import { createCardsRouter } from './routes/cards.js';
import { createDeckRouter } from './routes/deck.js';
import { createDuelsRouter } from './routes/duels.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '../public');

export function createApp(prisma) {
    const app = express();

    app.use(express.json());
    app.use('/api/auth', createAuthRouter(prisma));
    app.use('/api', createCardsRouter(prisma));
    app.use('/api', createDeckRouter(prisma));
    app.use('/api', createDuelsRouter(prisma));

    app.use('/api', (req, res) => {
        res.status(404).json({ error: 'Rota da API não encontrada.' });
    });

    app.use(express.static(PUBLIC_DIR));

    app.use((req, res) => {
        res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
    });

    app.use((err, req, res, _next) => {
        console.error(err);
        if (res.headersSent) return;
        res.status(500).json({ error: 'Erro interno no servidor.' });
    });

    return app;
}

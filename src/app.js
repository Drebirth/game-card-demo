import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createAuthRouter } from './routes/auth.js';
import { createCardsRouter } from './routes/cards.js';
import { createDeckRouter } from './routes/deck.js';
import { createDuelsRouter } from './routes/duels.js';
import { createAdminRouter } from './routes/admin.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '../public');
const ADMIN_DIR = path.resolve(PUBLIC_DIR, 'admin');
const APP_DIR = path.resolve(PUBLIC_DIR, 'app');
const APP_INDEX = path.join(APP_DIR, 'index.html');

export function createApp(prisma) {
    const app = express();

    app.use(express.json());
    app.use('/api/auth', createAuthRouter(prisma));
    app.use('/api', createCardsRouter(prisma));
    app.use('/api', createDeckRouter(prisma));
    app.use('/api', createDuelsRouter(prisma));
    app.use('/api/admin', createAdminRouter(prisma));

    app.get('/api/health', async (_req, res) => {
        try {
            await prisma.$queryRawUnsafe('SELECT 1');
            return res.json({ status: 'ok', uptime: Math.round(process.uptime()) });
        } catch {
            return res.status(503).json({ status: 'error' });
        }
    });

    app.use('/api', (req, res) => {
        res.status(404).json({ error: 'Rota da API não encontrada.' });
    });

    app.use('/admin', express.static(ADMIN_DIR));
    app.use('/admin', (_req, res) => {
        res.sendFile(path.join(ADMIN_DIR, 'index.html'));
    });

    app.use('/app', express.static(APP_DIR));

    app.get(['/arena', '/arena.html'], (_req, res) => {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
    });

    app.use(express.static(PUBLIC_DIR, {
        index: false,
        setHeaders: (res, filePath) => {
            if (filePath.endsWith('.html')) {
                res.setHeader('Cache-Control', 'no-cache');
            }
        }
    }));

    app.use((req, res) => {
        res.setHeader('Cache-Control', 'no-cache');
        if (fs.existsSync(APP_INDEX)) {
            return res.sendFile(APP_INDEX);
        }
        return res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
    });

    app.use((err, req, res, _next) => {
        console.error(err);
        if (res.headersSent) return;
        res.status(500).json({ error: 'Erro interno no servidor.' });
    });

    return app;
}

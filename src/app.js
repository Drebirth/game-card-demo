import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createAuthRouter } from './routes/auth.js';
import { createCardsRouter } from './routes/cards.js';
import { createDeckRouter } from './routes/deck.js';
import { createDuelsRouter } from './routes/duels.js';
import { createAdminRouter } from './routes/admin.js';
import { createPacksRouter } from './routes/packs.js';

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
    app.use('/api', createPacksRouter(prisma));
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

    app.get(['/arena', '/arena.html'], (req, res) => {
        const query = req.query || {};
        if (query.view === 'studio') {
            return res.redirect(302, '/studio');
        }
        const params = new URLSearchParams();
        if (query.npcId) params.set('npcId', String(query.npcId));
        if (query.mode) params.set('mode', String(query.mode));
        const qs = params.toString();
        if (qs) {
            return res.redirect(302, `/duel?${qs}`);
        }
        return res.redirect(302, '/lobby');
    });

    app.use(express.static(PUBLIC_DIR, {
        index: false,
        setHeaders: (res, filePath) => {
            if (filePath.endsWith('.html') || path.basename(filePath) === 'sw.js') {
                res.setHeader('Cache-Control', 'no-cache');
            } else if (filePath.endsWith('.webmanifest')) {
                res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
                res.setHeader('Cache-Control', 'no-cache');
            }
        }
    }));

    app.use((req, res) => {
        res.setHeader('Cache-Control', 'no-cache');
        if (fs.existsSync(APP_INDEX)) {
            return res.sendFile(APP_INDEX);
        }
        return res.status(503).send('Cliente React não compilado. Execute "npm run client:build".');
    });

    app.use((err, req, res, _next) => {
        console.error(err);
        if (res.headersSent) return;
        res.status(500).json({ error: 'Erro interno no servidor.' });
    });

    return app;
}

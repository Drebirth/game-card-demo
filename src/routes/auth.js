import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { signToken, requireAuth } from '../middleware/auth.js';
import { sanitizeUser } from '../db/database.js';
import { grantStarterPack } from '../db/seed.js';

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/;

export function createAuthRouter(prisma) {
    const router = Router();

    router.post('/register', async (req, res) => {
        const rawUsername = String(req.body?.username || '').trim();
        const displayName = String(req.body?.displayName || '').trim();
        const password = String(req.body?.password || '');

        if (!USERNAME_REGEX.test(rawUsername)) {
            return res.status(400).json({
                error: 'Username deve ter 3 a 20 caracteres (letras, números ou _).'
            });
        }

        if (displayName.length < 2 || displayName.length > 30) {
            return res.status(400).json({
                error: 'Nome de exibição deve ter entre 2 e 30 caracteres.'
            });
        }

        if (password.length < 4) {
            return res.status(400).json({
                error: 'A senha deve ter pelo menos 4 caracteres.'
            });
        }

        const username = rawUsername.toLowerCase();
        const existing = await prisma.user.findUnique({
            where: { username },
            select: { id: true }
        });
        if (existing) {
            return res.status(409).json({ error: 'Este username já está em uso.' });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        let userRow;
        try {
            userRow = await prisma.$transaction(async (tx) => {
                const created = await tx.user.create({
                    data: { username, displayName, passwordHash }
                });
                await grantStarterPack(tx, created.id);
                return created;
            });
        } catch (err) {
            if (err?.code === 'P2002') {
                return res.status(409).json({ error: 'Este username já está em uso.' });
            }
            throw err;
        }

        const user = sanitizeUser(userRow);
        const token = signToken(user);

        return res.status(201).json({ token, user });
    });

    router.post('/login', async (req, res) => {
        const username = String(req.body?.username || '').trim().toLowerCase();
        const password = String(req.body?.password || '');

        if (!username || !password) {
            return res.status(400).json({ error: 'Informe username e senha.' });
        }

        const row = await prisma.user.findUnique({
            where: { username }
        });

        if (!row || !(await bcrypt.compare(password, row.passwordHash))) {
            return res.status(401).json({ error: 'Username ou senha inválidos.' });
        }

        const user = sanitizeUser(row);
        const token = signToken(user);

        return res.json({ token, user });
    });

    router.get('/me', requireAuth, async (req, res) => {
        const row = await prisma.user.findUnique({
            where: { id: req.userId }
        });

        if (!row) {
            return res.status(401).json({ error: 'Usuário não encontrado.' });
        }

        return res.json({ user: sanitizeUser(row) });
    });

    return router;
}

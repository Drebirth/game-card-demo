import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { createRequireAuth, requireAdmin } from '../middleware/auth.js';
import { sanitizeUser } from '../db/database.js';

function parseUserId(rawId) {
    const id = Number(rawId);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function formatAdminUser(row) {
    return {
        ...sanitizeUser(row),
        cardsCount: row._count?.playerCards ?? 0,
        duelsCount: row._count?.duelHistory ?? 0
    };
}

function generateTempPassword(length = 10) {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghijkmnopqrstuvwxyz';
    const digits = '23456789';
    const symbols = '@#$!*';
    const all = upper + lower + digits + symbols;

    const chars = [
        upper[crypto.randomInt(upper.length)],
        lower[crypto.randomInt(lower.length)],
        digits[crypto.randomInt(digits.length)],
        symbols[crypto.randomInt(symbols.length)]
    ];

    while (chars.length < length) {
        chars.push(all[crypto.randomInt(all.length)]);
    }

    for (let i = chars.length - 1; i > 0; i--) {
        const j = crypto.randomInt(i + 1);
        const tmp = chars[i];
        chars[i] = chars[j];
        chars[j] = tmp;
    }

    return chars.join('');
}

async function countActiveAdmins(prisma, excludeUserId = null) {
    return prisma.user.count({
        where: {
            role: 'admin',
            isActive: true,
            ...(excludeUserId ? { id: { not: excludeUserId } } : {})
        }
    });
}

export function createAdminRouter(prisma) {
    const router = Router();
    const requireAuth = createRequireAuth(prisma);

    router.use(requireAuth, requireAdmin);

    router.get('/roles', async (_req, res) => {
        const roles = await prisma.role.findMany({
            orderBy: { id: 'asc' }
        });
        return res.json({ roles });
    });

    router.get('/users', async (req, res) => {
        const search = String(req.query.search || '').trim().toLowerCase();
        const roleFilter = String(req.query.role || '').trim();
        const statusFilter = String(req.query.status || '').trim();

        const rows = await prisma.user.findMany({
            orderBy: { createdAt: 'desc' },
            include: {
                _count: {
                    select: {
                        playerCards: true,
                        duelHistory: true
                    }
                }
            }
        });

        const summary = {
            total: rows.length,
            active: 0,
            blocked: 0,
            admins: 0
        };

        for (const r of rows) {
            if (r.isActive) summary.active += 1;
            else summary.blocked += 1;
            if (r.role === 'admin') summary.admins += 1;
        }

        const filtered = rows
            .filter(r => {
                if (roleFilter && roleFilter !== 'all' && r.role !== roleFilter) {
                    return false;
                }
                if (statusFilter === 'active' && !r.isActive) return false;
                if (statusFilter === 'blocked' && r.isActive) return false;
                if (search) {
                    const nameMatch = r.displayName.toLowerCase().includes(search);
                    const userMatch = r.username.toLowerCase().includes(search);
                    if (!nameMatch && !userMatch) return false;
                }
                return true;
            })
            .map(formatAdminUser);

        return res.json({ users: filtered, summary });
    });

    router.patch('/users/:id/role', async (req, res) => {
        const targetId = parseUserId(req.params.id);
        if (!targetId) {
            return res.status(400).json({ error: 'ID de usuário inválido.' });
        }

        if (targetId === req.user.id) {
            return res.status(400).json({ error: 'Você não pode alterar a sua própria role.' });
        }

        const nextRole = String(req.body?.role || '').trim();
        const validRole = await prisma.role.findUnique({ where: { code: nextRole } });
        if (!validRole) {
            return res.status(400).json({ error: 'Role inválida ou não cadastrada.' });
        }

        const target = await prisma.user.findUnique({ where: { id: targetId } });
        if (!target) {
            return res.status(404).json({ error: 'Usuário não encontrado.' });
        }

        if (target.role === 'admin' && nextRole !== 'admin' && target.isActive) {
            const remainingAdmins = await countActiveAdmins(prisma, targetId);
            if (remainingAdmins === 0) {
                return res.status(400).json({ error: 'Não é possível rebaixar o último administrador ativo.' });
            }
        }

        const demoted = target.role === 'admin' && nextRole !== 'admin';
        const updated = await prisma.user.update({
            where: { id: targetId },
            data: {
                role: nextRole,
                ...(demoted ? { tokenVersion: { increment: 1 } } : {})
            },
            include: {
                _count: { select: { playerCards: true, duelHistory: true } }
            }
        });

        return res.json({ user: formatAdminUser(updated) });
    });

    router.patch('/users/:id/status', async (req, res) => {
        const targetId = parseUserId(req.params.id);
        if (!targetId) {
            return res.status(400).json({ error: 'ID de usuário inválido.' });
        }

        if (targetId === req.user.id) {
            return res.status(400).json({ error: 'Você não pode bloquear a própria conta.' });
        }

        if (typeof req.body?.isActive !== 'boolean') {
            return res.status(400).json({ error: 'Informe isActive como booleano (true/false).' });
        }
        const nextActive = req.body.isActive;

        const target = await prisma.user.findUnique({ where: { id: targetId } });
        if (!target) {
            return res.status(404).json({ error: 'Usuário não encontrado.' });
        }

        if (!nextActive && target.role === 'admin' && target.isActive) {
            const remainingAdmins = await countActiveAdmins(prisma, targetId);
            if (remainingAdmins === 0) {
                return res.status(400).json({ error: 'Não é possível bloquear o último administrador ativo.' });
            }
        }

        const updated = await prisma.user.update({
            where: { id: targetId },
            data: {
                isActive: nextActive,
                ...(!nextActive ? { tokenVersion: { increment: 1 } } : {})
            },
            include: {
                _count: { select: { playerCards: true, duelHistory: true } }
            }
        });

        return res.json({ user: formatAdminUser(updated) });
    });

    router.post('/users/:id/reset-password', async (req, res) => {
        const targetId = parseUserId(req.params.id);
        if (!targetId) {
            return res.status(400).json({ error: 'ID de usuário inválido.' });
        }

        const target = await prisma.user.findUnique({ where: { id: targetId } });
        if (!target) {
            return res.status(404).json({ error: 'Usuário não encontrado.' });
        }

        const useGenerated = Boolean(req.body?.generate);
        const plainPassword = useGenerated
            ? generateTempPassword(10)
            : String(req.body?.newPassword || '');

        if (plainPassword.length < 4 || plainPassword.length > 100) {
            return res.status(400).json({ error: 'A nova senha deve ter entre 4 e 100 caracteres.' });
        }

        const mustChangePassword = req.body?.mustChangePassword !== false;
        const passwordHash = await bcrypt.hash(plainPassword, 10);

        const updated = await prisma.user.update({
            where: { id: targetId },
            data: {
                passwordHash,
                mustChangePassword,
                tokenVersion: { increment: 1 }
            },
            include: {
                _count: { select: { playerCards: true, duelHistory: true } }
            }
        });

        return res.json({
            user: formatAdminUser(updated),
            temporaryPassword: useGenerated ? plainPassword : null
        });
    });

    router.delete('/users/:id', async (req, res) => {
        const targetId = parseUserId(req.params.id);
        if (!targetId) {
            return res.status(400).json({ error: 'ID de usuário inválido.' });
        }

        if (targetId === req.user.id) {
            return res.status(400).json({ error: 'Você não pode excluir a sua própria conta.' });
        }

        const target = await prisma.user.findUnique({ where: { id: targetId } });
        if (!target) {
            return res.status(404).json({ error: 'Usuário não encontrado.' });
        }

        if (target.role === 'admin' && target.isActive) {
            const remainingAdmins = await countActiveAdmins(prisma, targetId);
            if (remainingAdmins === 0) {
                return res.status(400).json({ error: 'Não é possível excluir o último administrador ativo.' });
            }
        }

        await prisma.user.delete({ where: { id: targetId } });
        return res.json({ deletedId: targetId });
    });

    return router;
}

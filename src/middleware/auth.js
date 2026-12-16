import jwt from 'jsonwebtoken';

const FALLBACK_SECRET = 'card-duel-local-dev-secret';

export function getJwtSecret() {
    return process.env.JWT_SECRET || FALLBACK_SECRET;
}

export function signToken(user) {
    return jwt.sign(
        {
            sub: user.id,
            username: user.username,
            role: user.role || 'player',
            tv: Number.isInteger(user.tokenVersion) ? user.tokenVersion : 0
        },
        getJwtSecret(),
        { expiresIn: '7d' }
    );
}

function extractBearerToken(req) {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    return token || null;
}

export function createRequireAuth(prisma) {
    return async function requireAuthWithDb(req, res, next) {
        const token = extractBearerToken(req);
        if (!token) {
            return res.status(401).json({ error: 'Token de autenticação não informado.' });
        }

        let payload;
        try {
            payload = jwt.verify(token, getJwtSecret());
        } catch {
            return res.status(401).json({ error: 'Sessão expirada ou inválida. Faça login novamente.' });
        }

        const userId = Number(payload.sub);
        if (!Number.isInteger(userId) || userId <= 0) {
            return res.status(401).json({ error: 'Token inválido.' });
        }

        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user) {
            return res.status(401).json({ error: 'Sessão inválida ou conta removida.' });
        }
        if (!user.isActive) {
            return res.status(403).json({ error: 'Seu acesso foi suspenso por um administrador.' });
        }

        const tokenVersion = Number.isInteger(payload.tv) ? payload.tv : 0;
        if (tokenVersion !== user.tokenVersion) {
            return res.status(401).json({ error: 'Sua sessão foi revogada. Faça login novamente.' });
        }

        req.userId = user.id;
        req.user = user;
        return next();
    };
}

export function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Acesso restrito a administradores.' });
    }
    return next();
}

export function requireAuth(req, res, next) {
    const token = extractBearerToken(req);
    if (!token) {
        return res.status(401).json({ error: 'Token de autenticação não informado.' });
    }

    try {
        const payload = jwt.verify(token, getJwtSecret());
        req.userId = Number(payload.sub);
        if (!Number.isInteger(req.userId) || req.userId <= 0) {
            return res.status(401).json({ error: 'Token inválido.' });
        }
        return next();
    } catch {
        return res.status(401).json({ error: 'Sessão expirada ou inválida. Faça login novamente.' });
    }
}

import jwt from 'jsonwebtoken';

const FALLBACK_SECRET = 'card-duel-local-dev-secret';

export function getJwtSecret() {
    return process.env.JWT_SECRET || FALLBACK_SECRET;
}

export function signToken(user) {
    return jwt.sign(
        { sub: user.id, username: user.username },
        getJwtSecret(),
        { expiresIn: '7d' }
    );
}

export function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Token de autenticação não informado.' });
    }

    const token = authHeader.slice(7).trim();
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

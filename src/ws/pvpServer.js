import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { WebSocketServer, WebSocket } from 'ws';
import { getJwtSecret } from '../middleware/auth.js';
import { mapCard, sanitizeUser } from '../db/database.js';
import { DECK_RULES } from '../routes/deck.js';
import { createDuelEngine } from './engineHost.js';
import { createPvpSession } from './pvpSession.js';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DEFAULT_ROOM_TTL_MS = 5 * 60 * 1000;
const DEFAULT_HEARTBEAT_MS = 25000;

function generateRoomCode(existingRooms) {
    for (let attempt = 0; attempt < 20; attempt++) {
        let code = '';
        for (let i = 0; i < 6; i++) {
            code += ROOM_CODE_CHARS[crypto.randomInt(ROOM_CODE_CHARS.length)];
        }
        if (!existingRooms.has(code)) {
            return code;
        }
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function sendJson(ws, payload) {
    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
    }
}

async function loadValidatedDeck(prisma, userId) {
    const rows = await prisma.playerDeckCard.findMany({
        where: { userId },
        include: { card: true }
    });

    const deck = [];
    for (const row of rows) {
        const mapped = mapCard(row.card);
        for (let i = 0; i < row.quantity; i++) {
            deck.push({ ...mapped });
        }
    }

    if (deck.length < DECK_RULES.minDeckSize || deck.length > DECK_RULES.maxDeckSize) {
        return {
            ok: false,
            error: `Seu deck precisa ter entre ${DECK_RULES.minDeckSize} e ${DECK_RULES.maxDeckSize} cartas salvas para duelar.`
        };
    }

    return { ok: true, deck };
}

export function attachPvpWebSocketServer(httpServer, prisma, options = {}) {
    const engine = options.engine || createDuelEngine();
    const roomTtlMs = options.roomTtlMs || DEFAULT_ROOM_TTL_MS;
    const trapTimeoutMs = options.trapTimeoutMs || 20000;
    const graveyardTimeoutMs = options.graveyardTimeoutMs || 20000;
    const turnTimeoutMs = options.turnTimeoutMs || 60000;
    const maxConsecutiveTimeouts = options.maxConsecutiveTimeouts || 3;
    const reconnectTimeoutMs = options.reconnectTimeoutMs || 30000;
    const heartbeatMs = options.heartbeatMs || DEFAULT_HEARTBEAT_MS;

    const rooms = new Map(); // code -> { code, status: 'waiting'|'playing', host, session, ttlTimer }
    const userRoomIndex = new Map(); // userId -> roomCode
    const queue = []; // [{ ws, user }]
    const userSockets = new Map(); // userId -> ws

    const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

    function removeFromQueue(userId) {
        for (let i = queue.length - 1; i >= 0; i--) {
            if (queue[i].user.id === userId) {
                queue.splice(i, 1);
            }
        }
    }

    function cleanupWaitingRoom(room) {
        if (!room) return;
        if (room.ttlTimer) {
            clearTimeout(room.ttlTimer);
            room.ttlTimer = null;
        }
        if (room.session) {
            room.session.destroy();
        }
        rooms.delete(room.code);
        if (room.host && userRoomIndex.get(room.host.user.id) === room.code) {
            userRoomIndex.delete(room.host.user.id);
        }
        if (room.guest && userRoomIndex.get(room.guest.user.id) === room.code) {
            userRoomIndex.delete(room.guest.user.id);
        }
    }

    function sendToRoomSeat(room, seatKey, payload) {
        const targetUser = seatKey === 'player' ? room.host.user : room.guest.user;
        const ws = userSockets.get(targetUser.id);
        sendJson(ws, payload);
    }

    function launchMatch(code, hostEntry, guestEntry) {
        const room = rooms.get(code) || {
            code,
            status: 'playing',
            host: hostEntry,
            guest: guestEntry,
            ttlTimer: null,
            session: null
        };
        if (room.ttlTimer) {
            clearTimeout(room.ttlTimer);
            room.ttlTimer = null;
        }
        room.status = 'playing';
        room.host = hostEntry;
        room.guest = guestEntry;

        const session = createPvpSession({
            roomCode: code,
            seatA: { user: hostEntry.user, deck: hostEntry.deck },
            seatB: { user: guestEntry.user, deck: guestEntry.deck },
            engine,
            trapTimeoutMs,
            graveyardTimeoutMs,
            turnTimeoutMs,
            maxConsecutiveTimeouts,
            reconnectTimeoutMs,
            onSend: (seatKey, payload) => sendToRoomSeat(room, seatKey, payload)
        });

        room.session = session;
        rooms.set(code, room);
        userRoomIndex.set(hostEntry.user.id, code);
        userRoomIndex.set(guestEntry.user.id, code);

        const starter = crypto.randomInt(2) === 0 ? 'player' : 'npc';
        session.startMatch(starter);
    }

    async function authenticateConnection(req) {
        const url = new URL(req.url || '/ws', 'http://localhost');
        const token = url.searchParams.get('token') || '';
        if (!token) return null;

        let payload;
        try {
            payload = jwt.verify(token, getJwtSecret());
        } catch {
            return null;
        }

        const userId = Number(payload.sub);
        if (!Number.isInteger(userId) || userId <= 0) return null;

        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user || !user.isActive) return null;

        const tv = Number.isInteger(payload.tv) ? payload.tv : 0;
        if (tv !== user.tokenVersion) return null;

        return sanitizeUser(user);
    }

    wss.on('connection', async (ws, req) => {
        let user;
        try {
            user = await authenticateConnection(req);
        } catch {
            user = null;
        }

        if (!user) {
            ws.close(4001, 'Não autenticado');
            return;
        }

        const previousWs = userSockets.get(user.id);
        if (previousWs && previousWs !== ws && previousWs.readyState === WebSocket.OPEN) {
            previousWs.close(4002, 'Substituído por nova conexão');
        }

        ws.isAlive = true;
        ws.userId = user.id;
        userSockets.set(user.id, ws);

        // Reconexão automática se usuário possui duelo em andamento
        const activeCode = userRoomIndex.get(user.id);
        if (activeCode) {
            const activeRoom = rooms.get(activeCode);
            if (activeRoom && activeRoom.status === 'playing' && activeRoom.session) {
                const seatKey = activeRoom.session.getSeatForUserId(user.id);
                if (seatKey) {
                    activeRoom.session.handleReconnect(seatKey);
                }
            }
        }

        ws.on('pong', () => {
            ws.isAlive = true;
        });

        ws.on('message', async rawData => {
            let msg;
            try {
                msg = JSON.parse(String(rawData || ''));
            } catch {
                sendJson(ws, { type: 'ERROR', error: 'Mensagem inválida.' });
                return;
            }

            if (!msg || typeof msg.type !== 'string') return;

            if (msg.type === 'PING') {
                sendJson(ws, { type: 'PONG' });
                return;
            }

            if (msg.type === 'CREATE_ROOM') {
                removeFromQueue(user.id);
                const prevCode = userRoomIndex.get(user.id);
                if (prevCode) {
                    const prevRoom = rooms.get(prevCode);
                    if (prevRoom && prevRoom.status === 'waiting') {
                        cleanupWaitingRoom(prevRoom);
                    } else if (prevRoom && prevRoom.status === 'playing') {
                        sendJson(ws, { type: 'ERROR', error: 'Você já possui uma partida PvP ativa.' });
                        return;
                    }
                }

                const deckRes = await loadValidatedDeck(prisma, user.id);
                if (!deckRes.ok) {
                    sendJson(ws, { type: 'ERROR', error: deckRes.error });
                    return;
                }

                const code = generateRoomCode(rooms);
                const room = {
                    code,
                    status: 'waiting',
                    host: { user, deck: deckRes.deck },
                    guest: null,
                    session: null,
                    ttlTimer: setTimeout(() => {
                        const r = rooms.get(code);
                        if (r && r.status === 'waiting') {
                            sendJson(userSockets.get(user.id), {
                                type: 'ROOM_CLOSED',
                                reason: 'Sala expirada por inatividade.'
                            });
                            cleanupWaitingRoom(r);
                        }
                    }, roomTtlMs)
                };

                rooms.set(code, room);
                userRoomIndex.set(user.id, code);
                sendJson(ws, { type: 'ROOM_CREATED', code });
                return;
            }

            if (msg.type === 'JOIN_ROOM') {
                const code = String(msg.code || '').trim().toUpperCase();
                if (!code) {
                    sendJson(ws, { type: 'ERROR', error: 'Informe o código da sala.' });
                    return;
                }

                const room = rooms.get(code);
                if (!room || room.status !== 'waiting') {
                    sendJson(ws, { type: 'ERROR', error: 'Sala não encontrada ou já iniciada.' });
                    return;
                }

                if (room.host.user.id === user.id) {
                    sendJson(ws, { type: 'ERROR', error: 'Você não pode entrar na própria sala como oponente.' });
                    return;
                }

                const deckRes = await loadValidatedDeck(prisma, user.id);
                if (!deckRes.ok) {
                    sendJson(ws, { type: 'ERROR', error: deckRes.error });
                    return;
                }

                removeFromQueue(user.id);
                launchMatch(code, room.host, { user, deck: deckRes.deck });
                return;
            }

            if (msg.type === 'LEAVE_ROOM') {
                removeFromQueue(user.id);
                const code = userRoomIndex.get(user.id);
                if (!code) return;
                const room = rooms.get(code);
                if (!room) {
                    userRoomIndex.delete(user.id);
                    return;
                }

                if (room.status === 'waiting') {
                    cleanupWaitingRoom(room);
                    sendJson(ws, { type: 'ROOM_CLOSED', reason: 'Sala fechada.' });
                    return;
                }

                if (room.status === 'playing' && room.session) {
                    const seatKey = room.session.getSeatForUserId(user.id);
                    if (seatKey) {
                        const st = room.session.getState();
                        if (st && !st.winner) {
                            room.session.handleAction(seatKey, { type: 'CONCEDE' });
                        }
                    }
                    cleanupWaitingRoom(room);
                }
                return;
            }

            if (msg.type === 'QUEUE_JOIN') {
                const active = userRoomIndex.get(user.id);
                if (active) {
                    const existingRoom = rooms.get(active);
                    if (existingRoom && existingRoom.status === 'playing') {
                        sendJson(ws, { type: 'ERROR', error: 'Você já está em uma partida PvP ativa.' });
                        return;
                    }
                    if (existingRoom && existingRoom.status === 'waiting') {
                        cleanupWaitingRoom(existingRoom);
                    }
                }

                const deckRes = await loadValidatedDeck(prisma, user.id);
                if (!deckRes.ok) {
                    sendJson(ws, { type: 'ERROR', error: deckRes.error });
                    return;
                }

                removeFromQueue(user.id);
                if (queue.length > 0) {
                    const opponent = queue.shift();
                    if (opponent && opponent.user.id !== user.id && userSockets.get(opponent.user.id)?.readyState === WebSocket.OPEN) {
                        const code = generateRoomCode(rooms);
                        launchMatch(code, opponent, { user, deck: deckRes.deck });
                        return;
                    }
                }

                queue.push({ user, deck: deckRes.deck });
                sendJson(ws, { type: 'QUEUE_WAITING', position: queue.length });
                return;
            }

            if (msg.type === 'QUEUE_LEAVE') {
                removeFromQueue(user.id);
                sendJson(ws, { type: 'QUEUE_LEFT' });
                return;
            }

            // Ações dentro da partida ativa
            const roomCode = userRoomIndex.get(user.id);
            const room = roomCode ? rooms.get(roomCode) : null;
            if (!room || room.status !== 'playing' || !room.session) {
                sendJson(ws, { type: 'ERROR', error: 'Nenhuma partida PvP ativa no momento.' });
                return;
            }

            const seatKey = room.session.getSeatForUserId(user.id);
            if (!seatKey) return;

            room.session.handleAction(seatKey, msg);
        });

        ws.on('close', () => {
            if (userSockets.get(user.id) !== ws) return;
            userSockets.delete(user.id);
            removeFromQueue(user.id);

            const roomCode = userRoomIndex.get(user.id);
            const room = roomCode ? rooms.get(roomCode) : null;
            if (!room) return;

            if (room.status === 'waiting') {
                cleanupWaitingRoom(room);
                return;
            }

            if (room.status === 'playing' && room.session) {
                const seatKey = room.session.getSeatForUserId(user.id);
                if (seatKey) {
                    room.session.handleDisconnect(seatKey);
                }
            }
        });
    });

    const heartbeatTimer = setInterval(() => {
        for (const ws of wss.clients) {
            if (ws.isAlive === false) {
                ws.terminate();
                continue;
            }
            ws.isAlive = false;
            ws.ping();
        }
    }, heartbeatMs);

    async function close() {
        clearInterval(heartbeatTimer);
        for (const room of rooms.values()) {
            if (room.ttlTimer) clearTimeout(room.ttlTimer);
            if (room.session) room.session.destroy();
        }
        rooms.clear();
        userRoomIndex.clear();
        queue.length = 0;

        for (const client of wss.clients) {
            client.terminate();
        }

        await new Promise(resolve => wss.close(resolve));
    }

    return {
        wss,
        rooms,
        queue,
        close
    };
}

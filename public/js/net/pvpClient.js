(function () {
    'use strict';

    const root = typeof window !== 'undefined' ? window : globalThis;
    root.CardDuel = root.CardDuel || {};

    let socket = null;
    let shouldReconnect = false;
    let reconnectTimer = null;
    let pingTimer = null;
    const listeners = new Map();

    function getAuthToken() {
        if (root.CardDuel && root.CardDuel.Api && typeof root.CardDuel.Api.getToken === 'function') {
            return root.CardDuel.Api.getToken();
        }
        try {
            return root.localStorage ? root.localStorage.getItem('card_duel_token') : null;
        } catch {
            return null;
        }
    }

    function emit(type, payload) {
        const set = listeners.get(type);
        if (!set) return;
        for (const fn of set) {
            try {
                fn(payload);
            } catch (err) {
                console.error('Erro no listener PvP:', type, err);
            }
        }
    }

    function on(type, handler) {
        if (!listeners.has(type)) {
            listeners.set(type, new Set());
        }
        listeners.get(type).add(handler);
        return () => {
            const set = listeners.get(type);
            if (set) set.delete(handler);
        };
    }

    function stopTimers() {
        if (pingTimer) {
            clearInterval(pingTimer);
            pingTimer = null;
        }
        if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }
    }

    function buildWsUrl() {
        const token = getAuthToken() || '';
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        return `${proto}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
    }

    function isConnected() {
        return Boolean(socket && socket.readyState === WebSocket.OPEN);
    }

    function connect() {
        if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
            return Promise.resolve();
        }

        const token = getAuthToken();
        if (!token) {
            return Promise.reject(new Error('Faça login antes de conectar ao PvP.'));
        }

        return new Promise((resolve, reject) => {
            let settled = false;
            const ws = new WebSocket(buildWsUrl());
            socket = ws;

            ws.addEventListener('open', () => {
                settled = true;
                stopTimers();
                pingTimer = setInterval(() => {
                    send('PING');
                }, 20000);
                emit('WS_OPEN', {});
                resolve();
            });

            ws.addEventListener('message', event => {
                let msg;
                try {
                    msg = JSON.parse(event.data);
                } catch {
                    return;
                }
                if (msg && msg.type) {
                    emit(msg.type, msg);
                }
            });

            ws.addEventListener('close', ev => {
                if (socket === ws) {
                    socket = null;
                }
                stopTimers();
                emit('WS_CLOSE', { code: ev.code, reason: ev.reason });

                if (!settled) {
                    settled = true;
                    reject(new Error(ev.reason || 'Não foi possível conectar ao servidor PvP.'));
                    return;
                }

                if (shouldReconnect && ev.code !== 4001 && ev.code !== 4002) {
                    reconnectTimer = setTimeout(() => {
                        connect().catch(() => {});
                    }, 1800);
                }
            });

            ws.addEventListener('error', () => {
                if (!settled) {
                    settled = true;
                    reject(new Error('Erro na conexão WebSocket com o servidor.'));
                }
            });
        });
    }

    function send(type, payload = {}) {
        if (!isConnected()) return false;
        socket.send(JSON.stringify({ type, ...payload }));
        return true;
    }

    function setAutoReconnect(enabled) {
        shouldReconnect = Boolean(enabled);
        if (!shouldReconnect && reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }
    }

    function disconnect() {
        shouldReconnect = false;
        stopTimers();
        if (socket) {
            const old = socket;
            socket = null;
            try {
                old.close(1000, 'Desconexão solicitada');
            } catch {
                // Ignora
            }
        }
    }

    root.CardDuel.PvpClient = {
        connect,
        send,
        on,
        isConnected,
        setAutoReconnect,
        disconnect
    };
})();

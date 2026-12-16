(function () {
    'use strict';

    const root = typeof window !== 'undefined' ? window : globalThis;
    root.CardDuel = root.CardDuel || {};

    const TOKEN_KEY = 'card_duel_token';

    function getToken() {
        try {
            return localStorage.getItem(TOKEN_KEY);
        } catch {
            return null;
        }
    }

    function setToken(token) {
        try {
            if (token) {
                localStorage.setItem(TOKEN_KEY, token);
            } else {
                localStorage.removeItem(TOKEN_KEY);
            }
        } catch {
            // Ignora indisponibilidade de storage
        }
    }

    async function request(path, options = {}) {
        const headers = Object.assign(
            { 'Content-Type': 'application/json' },
            options.headers || {}
        );

        const token = getToken();
        if (token) {
            headers.Authorization = 'Bearer ' + token;
        }

        const res = await fetch(path, {
            method: options.method || 'GET',
            headers,
            body: options.body !== undefined ? JSON.stringify(options.body) : undefined
        });

        let data = null;
        try {
            data = await res.json();
        } catch {
            data = null;
        }

        if (!res.ok) {
            const err = new Error((data && data.error) || 'Erro na comunicação com o servidor.');
            err.status = res.status;
            throw err;
        }

        return data;
    }

    function register(payload) {
        return request('/api/auth/register', { method: 'POST', body: payload });
    }

    function login(payload) {
        return request('/api/auth/login', { method: 'POST', body: payload });
    }

    function me() {
        return request('/api/auth/me');
    }

    function changePassword(payload) {
        return request('/api/auth/change-password', { method: 'POST', body: payload });
    }

    function getCards(includeUsage = false) {
        return request(includeUsage ? '/api/cards?includeUsage=1' : '/api/cards');
    }

    function createCard(payload) {
        return request('/api/cards', { method: 'POST', body: payload });
    }

    function updateCard(cardId, payload) {
        return request('/api/cards/' + encodeURIComponent(String(cardId)), {
            method: 'PUT',
            body: payload
        });
    }

    function deleteCard(cardId) {
        return request('/api/cards/' + encodeURIComponent(String(cardId)), {
            method: 'DELETE'
        });
    }

    function getCollection() {
        return request('/api/me/collection');
    }

    function saveDeck(items) {
        return request('/api/me/deck', { method: 'PUT', body: { items } });
    }

    function getNpcs() {
        return request('/api/npcs');
    }

    function getDuelSetup(npcId) {
        return request('/api/duels/setup/' + encodeURIComponent(String(npcId)));
    }

    function reportDuelResult(payload) {
        return request('/api/duels/result', { method: 'POST', body: payload });
    }

    root.CardDuel.Api = {
        getToken,
        setToken,
        register,
        login,
        me,
        changePassword,
        getCards,
        createCard,
        updateCard,
        deleteCard,
        getCollection,
        saveDeck,
        getNpcs,
        getDuelSetup,
        reportDuelResult
    };
})();

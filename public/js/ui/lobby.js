(function () {
    'use strict';

    const root = typeof window !== 'undefined' ? window : globalThis;
    root.CardDuel = root.CardDuel || {};

    const TYPE_LABELS = {
        monster: 'Monstro',
        spell: 'Magia',
        equip: 'Magia de Equipamento',
        field: 'Magia de Campo',
        trap: 'Armadilha'
    };

    const RARITY_LABELS = {
        common: 'Comum',
        rare: 'Rara',
        epic: 'Épica'
    };

    let authMode = 'login';
    let currentUser = null;
    let collectionEntries = []; // [{ card, quantity }]
    let draftDeckMap = new Map(); // cardId -> quantity
    let savedDeckSignature = '';
    let deckRules = { minDeckSize: 15, maxDeckSize: 20, maxCopies: 3 };
    let activeFilter = 'all';
    let npcList = [];
    let selectedNpcId = null;
    let callbacks = {};

    function getApi() {
        return root.CardDuel.Api;
    }

    function buildSignature(map) {
        return Array.from(map.entries())
            .filter(([, qty]) => qty > 0)
            .sort((a, b) => a[0] - b[0])
            .map(([id, qty]) => `${id}:${qty}`)
            .join('|');
    }

    function getDraftTotal() {
        let total = 0;
        for (const qty of draftDeckMap.values()) {
            total += qty;
        }
        return total;
    }

    function setAuthMode(mode) {
        authMode = mode === 'register' ? 'register' : 'login';
        document.getElementById('tab-login').classList.toggle('is-active', authMode === 'login');
        document.getElementById('tab-register').classList.toggle('is-active', authMode === 'register');
        document.getElementById('field-display-name').classList.toggle('hidden', authMode === 'login');
        document.getElementById('auth-display-name').required = authMode === 'register';
        document.getElementById('btn-auth-submit').textContent =
            authMode === 'login' ? 'Entrar na Arena' : 'Criar Conta e Começar';
        setAuthError('');
    }

    function setAuthError(msg) {
        const el = document.getElementById('auth-error');
        el.textContent = msg || '';
        el.classList.toggle('hidden', !msg);
    }

    function setDeckFeedback(msg, kind = 'info') {
        const el = document.getElementById('deck-feedback');
        el.textContent = msg || '';
        el.className = 'deck-feedback' + (msg ? ' is-' + kind : ' hidden');
    }

    function renderProfile() {
        if (!currentUser) return;
        document.getElementById('lobby-player-name').textContent = currentUser.displayName;
        document.getElementById('lobby-username').textContent = '@' + currentUser.username;
        document.getElementById('lobby-wins').textContent = String(currentUser.wins || 0);
        document.getElementById('lobby-losses').textContent = String(currentUser.losses || 0);

        const adminBtn = document.getElementById('btn-open-admin-panel');
        if (adminBtn) {
            adminBtn.classList.toggle('hidden', currentUser.role !== 'admin');
        }
        const studioBtn = document.getElementById('btn-open-card-studio');
        if (studioBtn) {
            studioBtn.classList.toggle('hidden', currentUser.role !== 'admin');
        }
    }

    function renderCollection() {
        const grid = document.getElementById('collection-grid');
        grid.innerHTML = '';

        const filtered = collectionEntries.filter(entry =>
            activeFilter === 'all' ? true : entry.card.type === activeFilter
        );

        if (filtered.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'inspector-empty';
            empty.textContent = 'Nenhuma carta nessa categoria ainda.';
            grid.appendChild(empty);
            return;
        }

        const totalDraft = getDraftTotal();

        for (const entry of filtered) {
            const card = entry.card;
            const owned = entry.quantity;
            const inDeck = draftDeckMap.get(card.id) || 0;
            const canAdd =
                inDeck < owned &&
                inDeck < deckRules.maxCopies &&
                totalDraft < deckRules.maxDeckSize;

            const tile = document.createElement('div');
            tile.className = `collection-card card-${card.type}`;

            const top = document.createElement('div');
            top.className = 'collection-card-top';
            const typeBadge = document.createElement('span');
            typeBadge.className = 'card-type-dot';
            typeBadge.textContent = TYPE_LABELS[card.type] || card.type;
            const rarityBadge = document.createElement('span');
            rarityBadge.className = `rarity-pill rarity-${card.rarity || 'common'}`;
            rarityBadge.textContent = RARITY_LABELS[card.rarity] || card.rarity;
            top.appendChild(typeBadge);
            top.appendChild(rarityBadge);

            const body = document.createElement('div');
            body.className = 'collection-card-body';

            if (card.imageUrl) {
                const img = document.createElement('img');
                img.className = 'card-art-mini';
                img.src = card.imageUrl;
                img.alt = card.name;
                body.appendChild(img);
            } else {
                const icon = document.createElement('div');
                icon.className = 'collection-icon';
                icon.textContent = card.icon || '✦';
                body.appendChild(icon);
            }

            const title = document.createElement('div');
            title.className = 'collection-card-name';
            title.textContent = card.name;
            body.appendChild(title);

            if (card.type === 'monster') {
                const cardsApi = root.CardDuel.Cards;
                const elemMeta = cardsApi && cardsApi.getElementMeta
                    ? cardsApi.getElementMeta(card.element)
                    : { code: card.element || 'neutral', label: card.element || 'Neutro', icon: '⚪' };
                const elemPill = document.createElement('div');
                elemPill.className = `element-pill element-${elemMeta.code}`;
                elemPill.textContent = `${elemMeta.icon} ${elemMeta.label}`;
                body.appendChild(elemPill);

                const stats = document.createElement('div');
                stats.className = 'collection-stats';
                stats.innerHTML = `<span class="stat-atk">ATK ${card.atk}</span><span class="stat-def">DEF ${card.def}</span>`;
                body.appendChild(stats);

                const specialText = card.specialEffect && cardsApi && cardsApi.formatSpecialEffect
                    ? cardsApi.formatSpecialEffect(card.specialEffect)
                    : null;
                if (specialText) {
                    const pill = document.createElement('div');
                    pill.className = 'collection-special-pill';
                    pill.textContent = specialText;
                    body.appendChild(pill);
                }
            } else {
                if (card.type === 'field') {
                    const cardsApi = root.CardDuel.Cards;
                    const elemMeta = cardsApi && cardsApi.getElementMeta
                        ? cardsApi.getElementMeta(card.element)
                        : { code: card.element || 'neutral', label: card.element || 'Neutro', icon: '⚪' };
                    const elemPill = document.createElement('div');
                    elemPill.className = `element-pill element-${elemMeta.code}`;
                    elemPill.textContent = `${elemMeta.icon} Campo ${elemMeta.label}`;
                    body.appendChild(elemPill);
                }
                const desc = document.createElement('div');
                desc.className = 'collection-desc';
                desc.textContent = card.desc;
                body.appendChild(desc);
            }

            const footer = document.createElement('div');
            footer.className = 'collection-card-footer';
            const counts = document.createElement('span');
            counts.className = 'copy-counter';
            counts.textContent = `No deck: ${inDeck}/${Math.min(owned, deckRules.maxCopies)} (Possui ${owned})`;

            const controls = document.createElement('div');
            controls.className = 'qty-controls';

            const btnMinus = document.createElement('button');
            btnMinus.type = 'button';
            btnMinus.className = 'btn btn-ghost btn-xs';
            btnMinus.textContent = '−';
            btnMinus.disabled = inDeck <= 0;
            btnMinus.addEventListener('click', () => adjustCard(card.id, -1));

            const btnPlus = document.createElement('button');
            btnPlus.type = 'button';
            btnPlus.className = 'btn btn-primary btn-xs';
            btnPlus.textContent = '+';
            btnPlus.disabled = !canAdd;
            btnPlus.addEventListener('click', () => adjustCard(card.id, 1));

            controls.appendChild(btnMinus);
            controls.appendChild(btnPlus);
            footer.appendChild(counts);
            footer.appendChild(controls);

            tile.appendChild(top);
            tile.appendChild(body);
            tile.appendChild(footer);
            grid.appendChild(tile);
        }
    }

    function renderDeckPanel() {
        const listEl = document.getElementById('deck-list');
        listEl.innerHTML = '';

        const total = getDraftTotal();
        const isSizeValid = total >= deckRules.minDeckSize && total <= deckRules.maxDeckSize;
        const isDirty = buildSignature(draftDeckMap) !== savedDeckSignature;

        const badge = document.getElementById('deck-count-badge');
        badge.textContent = `${total} / ${deckRules.minDeckSize}-${deckRules.maxDeckSize}`;
        badge.classList.toggle('is-valid', isSizeValid);
        badge.classList.toggle('is-invalid', !isSizeValid);

        let monsters = 0;
        let spells = 0;
        let equips = 0;
        let fields = 0;
        let traps = 0;

        const cardById = new Map(collectionEntries.map(e => [e.card.id, e.card]));
        const items = [];
        for (const [cardId, qty] of draftDeckMap.entries()) {
            if (qty <= 0) continue;
            const card = cardById.get(cardId);
            if (!card) continue;
            items.push({ card, qty });
            if (card.type === 'monster') monsters += qty;
            else if (card.type === 'spell') spells += qty;
            else if (card.type === 'equip') equips += qty;
            else if (card.type === 'field') fields += qty;
            else traps += qty;
        }

        items.sort((a, b) => {
            const order = { monster: 1, spell: 2, equip: 3, field: 4, trap: 5 };
            return ((order[a.card.type] ?? 5) - (order[b.card.type] ?? 5)) || (b.card.atk - a.card.atk);
        });

        document.getElementById('deck-breakdown').textContent =
            `Monstros: ${monsters} • Magias: ${spells} • Equips: ${equips} • Campos: ${fields} • Armadilhas: ${traps}`;

        for (const item of items) {
            const li = document.createElement('li');
            li.className = `deck-item deck-item-${item.card.type}`;

            const left = document.createElement('div');
            left.className = 'deck-item-info';
            left.innerHTML = `<span class="deck-item-icon">${item.card.icon}</span><strong>${item.card.name}</strong>`;

            const right = document.createElement('div');
            right.className = 'deck-item-actions';
            const qtyBadge = document.createElement('span');
            qtyBadge.className = 'deck-qty-pill';
            qtyBadge.textContent = `x${item.qty}`;

            const btnRem = document.createElement('button');
            btnRem.type = 'button';
            btnRem.className = 'btn btn-ghost btn-xs';
            btnRem.textContent = '−';
            btnRem.addEventListener('click', () => adjustCard(item.card.id, -1));

            right.appendChild(qtyBadge);
            right.appendChild(btnRem);
            li.appendChild(left);
            li.appendChild(right);
            listEl.appendChild(li);
        }

        const btnSave = document.getElementById('btn-save-deck');
        btnSave.disabled = !isSizeValid || !isDirty;

        const btnStart = document.getElementById('btn-start-duel');
        const selectedNpc = npcList.find(n => n.id === selectedNpcId);
        const isNpcUnlocked = Boolean(selectedNpc && selectedNpc.unlocked !== false);
        const savedValid = savedDeckSignature.length > 0 && !isDirty && isSizeValid;
        btnStart.disabled = !selectedNpcId || !isNpcUnlocked || !isSizeValid;
        if (isDirty) {
            setDeckFeedback('Você tem alterações não salvas no deck. Salve antes de duelar.', 'warn');
            btnStart.disabled = true;
        } else if (!savedValid) {
            setDeckFeedback(
                `Monte entre ${deckRules.minDeckSize} e ${deckRules.maxDeckSize} cartas para duelar.`,
                'error'
            );
        } else {
            setDeckFeedback('Deck pronto para duelo!', 'ok');
        }
    }

    function renderNpcs() {
        const box = document.getElementById('npc-selector-box');
        box.innerHTML = '';

        for (const npc of npcList) {
            const isUnlocked = npc.unlocked !== false;
            const level = npc.level || 1;
            const card = document.createElement('div');
            card.className = 'npc-card' +
                (npc.id === selectedNpcId ? ' is-selected' : '') +
                (isUnlocked ? '' : ' is-locked');

            const winsHtml = npc.winsAgainst > 0
                ? `<span class="npc-wins-tag">🏆 ${npc.winsAgainst} vitória${npc.winsAgainst > 1 ? 's' : ''}</span>`
                : '';

            const subHtml = isUnlocked
                ? `<span>${npc.title} • ${npc.startingLp} PV • Deck: ${npc.deckCount} cartas</span>${winsHtml}`
                : `<span class="npc-lock-note">🔒 ${npc.unlockRequirement || 'Bloqueado'}</span>`;

            card.innerHTML = `
                <div class="avatar">${isUnlocked ? npc.avatar : '🔒'}</div>
                <div class="npc-card-info">
                    <div class="npc-card-header">
                        <strong>${npc.name}</strong>
                        <span class="npc-level-pill level-${level}">Nv. ${level}</span>
                    </div>
                    ${subHtml}
                </div>
            `;

            if (isUnlocked) {
                card.addEventListener('click', () => {
                    selectedNpcId = npc.id;
                    renderNpcs();
                    renderDeckPanel();
                });
            }
            box.appendChild(card);
        }
    }

    function adjustCard(cardId, delta) {
        const entry = collectionEntries.find(e => e.card.id === cardId);
        if (!entry) return;

        const current = draftDeckMap.get(cardId) || 0;
        const next = current + delta;
        const total = getDraftTotal() + delta;

        if (next < 0) return;
        if (next > entry.quantity || next > deckRules.maxCopies) return;
        if (delta > 0 && total > deckRules.maxDeckSize) return;

        if (next === 0) {
            draftDeckMap.delete(cardId);
        } else {
            draftDeckMap.set(cardId, next);
        }

        renderCollection();
        renderDeckPanel();
    }

    async function loadLobbyData() {
        const Api = getApi();
        const [colRes, npcRes] = await Promise.all([Api.getCollection(), Api.getNpcs()]);

        currentUser = colRes.user;
        collectionEntries = colRes.collection || [];
        deckRules = colRes.rules || deckRules;

        draftDeckMap = new Map();
        for (const item of colRes.deck || []) {
            draftDeckMap.set(item.card.id, item.quantity);
        }
        savedDeckSignature = buildSignature(draftDeckMap);

        npcList = npcRes.npcs || [];
        const currentSelected = npcList.find(n => n.id === selectedNpcId && n.unlocked !== false);
        if (!currentSelected && npcList.length > 0) {
            const firstUnlocked = npcList.find(n => n.unlocked !== false) || npcList[0];
            selectedNpcId = firstUnlocked.id;
        }

        renderProfile();
        renderNpcs();
        renderCollection();
        renderDeckPanel();
    }

    async function handleAuthSubmit(event) {
        event.preventDefault();
        setAuthError('');

        const Api = getApi();
        const username = document.getElementById('auth-username').value.trim();
        const displayName = document.getElementById('auth-display-name').value.trim();
        const password = document.getElementById('auth-password').value;

        try {
            const res = authMode === 'register'
                ? await Api.register({ username, displayName, password })
                : await Api.login({ username, password });

            Api.setToken(res.token);
            currentUser = res.user;
            if (callbacks.onAuthenticated) {
                await callbacks.onAuthenticated(currentUser);
            }
        } catch (err) {
            setAuthError(err.message);
        }
    }

    async function handleSaveDeck() {
        const Api = getApi();
        const items = [];
        for (const [cardId, quantity] of draftDeckMap.entries()) {
            if (quantity > 0) {
                items.push({ cardId, quantity });
            }
        }

        try {
            const res = await Api.saveDeck(items);
            draftDeckMap = new Map();
            for (const item of res.deck) {
                draftDeckMap.set(item.card.id, item.quantity);
            }
            savedDeckSignature = buildSignature(draftDeckMap);
            renderCollection();
            renderDeckPanel();
            setDeckFeedback(`Deck salvo com sucesso (${res.totalCards} cartas)!`, 'ok');
        } catch (err) {
            setDeckFeedback(err.message, 'error');
        }
    }

    function init(opts) {
        callbacks = opts || {};

        document.getElementById('tab-login').addEventListener('click', () => setAuthMode('login'));
        document.getElementById('tab-register').addEventListener('click', () => setAuthMode('register'));
        document.getElementById('auth-form').addEventListener('submit', handleAuthSubmit);

        document.getElementById('collection-filters').addEventListener('click', event => {
            const btn = event.target.closest('[data-filter]');
            if (!btn) return;
            activeFilter = btn.dataset.filter;
            document.querySelectorAll('#collection-filters [data-filter]').forEach(el => {
                el.classList.toggle('is-active', el === btn);
            });
            renderCollection();
        });

        document.getElementById('btn-save-deck').addEventListener('click', handleSaveDeck);
        document.getElementById('btn-start-duel').addEventListener('click', () => {
            if (selectedNpcId && callbacks.onStartDuel) {
                callbacks.onStartDuel(selectedNpcId);
            }
        });
        const pvpBtn = document.getElementById('btn-open-pvp-modal');
        if (pvpBtn) {
            pvpBtn.addEventListener('click', () => {
                if (callbacks.onOpenPvpModal) callbacks.onOpenPvpModal();
            });
        }
        document.getElementById('btn-open-card-studio').addEventListener('click', () => {
            if (callbacks.onOpenCardStudio) callbacks.onOpenCardStudio();
        });
        document.getElementById('btn-logout').addEventListener('click', () => {
            if (callbacks.onLogout) callbacks.onLogout();
        });

        setAuthMode('login');
    }

    root.CardDuel.Lobby = {
        init,
        loadLobbyData,
        getCurrentUser: () => currentUser,
        setCurrentUser: user => {
            currentUser = user;
            renderProfile();
        }
    };
})();

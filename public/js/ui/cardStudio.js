(function () {
    'use strict';

    const root = typeof window !== 'undefined' ? window : globalThis;
    root.CardDuel = root.CardDuel || {};

    const TYPE_LABELS = {
        monster: 'Monstro',
        spell: 'Magia',
        trap: 'Armadilha'
    };

    const RARITY_LABELS = {
        common: 'Comum',
        rare: 'Rara',
        epic: 'Épica'
    };

    const EFFECT_OPTIONS = {
        spell: [
            { value: 'buff_atk', label: 'Aumentar ATK de aliado (+ATK)', requiresValue: true, defaultVal: 500 },
            { value: 'heal_lp', label: 'Recuperar PV (+PV)', requiresValue: true, defaultVal: 800 },
            { value: 'damage_lp', label: 'Dano direto nos PV inimigos', requiresValue: true, defaultVal: 600 },
            { value: 'destroy_monster', label: 'Destruir 1 monstro inimigo', requiresValue: false, defaultVal: 0 }
        ],
        trap: [
            { value: 'negate_and_destroy', label: 'Anular ataque e destruir atacante', requiresValue: false, defaultVal: 0 },
            { value: 'negate_attack', label: 'Anular ataque inimigo', requiresValue: false, defaultVal: 0 },
            { value: 'reflect_damage', label: 'Anular ataque e causar dano nos PV', requiresValue: true, defaultVal: 600 },
            { value: 'debuff_attacker', label: 'Reduzir ATK do atacante no combate', requiresValue: true, defaultVal: 600 }
        ]
    };

    let catalogCards = [];
    let typeFilter = 'all';
    let rarityFilter = 'all';
    let searchQuery = '';
    let editingCardId = null;
    let pendingDeleteCard = null;
    let callbacks = {};

    function getApi() {
        return root.CardDuel.Api;
    }

    function setFeedback(msg, kind = 'info') {
        const el = document.getElementById('studio-feedback');
        if (!el) return;
        el.textContent = msg || '';
        el.className = 'studio-feedback' + (msg ? ' is-' + kind : ' hidden');
    }

    function getFormState() {
        const type = document.getElementById('studio-field-type').value;
        const rarity = document.getElementById('studio-field-rarity').value;
        const name = document.getElementById('studio-field-name').value.trim();
        const code = document.getElementById('studio-field-code').value.trim();
        const icon = document.getElementById('studio-field-icon').value.trim() || '✦';
        const imageUrl = document.getElementById('studio-field-image-url').value.trim();
        const description = document.getElementById('studio-field-desc').value.trim();

        const payload = {
            name,
            type,
            rarity,
            icon,
            imageUrl: imageUrl || null,
            description
        };
        if (code) {
            payload.code = code;
        }

        if (type === 'monster') {
            payload.atk = Number(document.getElementById('studio-field-atk').value) || 0;
            payload.def = Number(document.getElementById('studio-field-def').value) || 0;
        } else {
            const effectType = document.getElementById('studio-field-effect-type').value;
            const spec = (EFFECT_OPTIONS[type] || []).find(o => o.value === effectType);
            payload.effectType = effectType;
            payload.effectValue = spec && spec.requiresValue
                ? (Number(document.getElementById('studio-field-effect-value').value) || 0)
                : 0;
        }

        return payload;
    }

    function syncEffectSelect(type, preferredValue = null) {
        const select = document.getElementById('studio-field-effect-type');
        const options = EFFECT_OPTIONS[type] || [];
        select.innerHTML = '';

        for (const opt of options) {
            const node = document.createElement('option');
            node.value = opt.value;
            node.textContent = opt.label;
            select.appendChild(node);
        }

        if (preferredValue && options.some(o => o.value === preferredValue)) {
            select.value = preferredValue;
        }
        syncEffectValueVisibility();
    }

    function syncEffectValueVisibility() {
        const type = document.getElementById('studio-field-type').value;
        const effectType = document.getElementById('studio-field-effect-type').value;
        const spec = (EFFECT_OPTIONS[type] || []).find(o => o.value === effectType);
        const valueBox = document.getElementById('studio-effect-value-field');
        const valueInput = document.getElementById('studio-field-effect-value');
        const showVal = Boolean(spec && spec.requiresValue);

        valueBox.classList.toggle('hidden', !showVal);
        valueInput.required = showVal;
        if (showVal && (!valueInput.value || Number(valueInput.value) <= 0)) {
            valueInput.value = String(spec.defaultVal || 500);
        }
    }

    function syncTypeFields(preferredEffect = null) {
        const type = document.getElementById('studio-field-type').value;
        const isMonster = type === 'monster';

        document.getElementById('studio-monster-fields').classList.toggle('hidden', !isMonster);
        document.getElementById('studio-effect-fields').classList.toggle('hidden', isMonster);
        document.getElementById('studio-field-atk').required = isMonster;
        document.getElementById('studio-field-def').required = isMonster;

        if (!isMonster) {
            syncEffectSelect(type, preferredEffect);
        } else {
            document.getElementById('studio-field-effect-value').required = false;
        }
    }

    function renderPreview() {
        const box = document.getElementById('studio-card-preview');
        if (!box) return;
        const data = getFormState();

        box.innerHTML = '';
        const card = document.createElement('div');
        card.className = `collection-card studio-preview-card card-${data.type}`;

        const top = document.createElement('div');
        top.className = 'collection-card-top';
        const typeDot = document.createElement('span');
        typeDot.className = 'card-type-dot';
        typeDot.textContent = TYPE_LABELS[data.type] || data.type;
        const rarityPill = document.createElement('span');
        rarityPill.className = `rarity-pill rarity-${data.rarity}`;
        rarityPill.textContent = RARITY_LABELS[data.rarity] || data.rarity;
        top.appendChild(typeDot);
        top.appendChild(rarityPill);

        const body = document.createElement('div');
        body.className = 'collection-card-body';

        if (data.imageUrl) {
            const img = document.createElement('img');
            img.className = 'card-art-mini';
            img.src = data.imageUrl;
            img.alt = data.name || 'Prévia';
            body.appendChild(img);
        } else {
            const icon = document.createElement('div');
            icon.className = 'collection-icon';
            icon.textContent = data.icon;
            body.appendChild(icon);
        }

        const title = document.createElement('div');
        title.className = 'collection-card-name';
        title.textContent = data.name || 'Nome da Carta';
        body.appendChild(title);

        if (data.type === 'monster') {
            const stats = document.createElement('div');
            stats.className = 'collection-stats';
            stats.innerHTML = `<span class="stat-atk">ATK ${data.atk}</span><span class="stat-def">DEF ${data.def}</span>`;
            body.appendChild(stats);
        }

        const desc = document.createElement('div');
        desc.className = 'collection-desc';
        desc.textContent = data.description || 'Descrição da carta...';
        body.appendChild(desc);

        card.appendChild(top);
        card.appendChild(body);
        box.appendChild(card);
    }

    function startCreate() {
        editingCardId = null;
        document.getElementById('studio-form-title').textContent = 'Nova Carta';
        document.getElementById('btn-studio-submit').textContent = 'Criar Carta';
        document.getElementById('btn-studio-cancel-edit').classList.add('hidden');

        document.getElementById('studio-field-name').value = '';
        document.getElementById('studio-field-code').value = '';
        document.getElementById('studio-field-type').value = 'monster';
        document.getElementById('studio-field-rarity').value = 'common';
        document.getElementById('studio-field-icon').value = '⚔️';
        document.getElementById('studio-field-atk').value = '1500';
        document.getElementById('studio-field-def').value = '1200';
        document.getElementById('studio-field-effect-value').value = '500';
        document.getElementById('studio-field-image-url').value = '';
        document.getElementById('studio-field-desc').value = '';

        setFeedback('');
        syncTypeFields();
        renderPreview();
        renderCatalog();
    }

    function startEdit(card) {
        editingCardId = card.id;
        document.getElementById('studio-form-title').textContent = 'Editar: ' + card.name;
        document.getElementById('btn-studio-submit').textContent = 'Salvar Alterações';
        document.getElementById('btn-studio-cancel-edit').classList.remove('hidden');

        document.getElementById('studio-field-name').value = card.name || '';
        document.getElementById('studio-field-code').value = card.code || '';
        document.getElementById('studio-field-type').value = card.type || 'monster';
        document.getElementById('studio-field-rarity').value = card.rarity || 'common';
        document.getElementById('studio-field-icon').value = card.icon || '✦';
        document.getElementById('studio-field-atk').value = String(card.atk ?? 0);
        document.getElementById('studio-field-def').value = String(card.def ?? 0);
        document.getElementById('studio-field-image-url').value = card.imageUrl || '';
        document.getElementById('studio-field-desc').value = card.desc || '';

        syncTypeFields(card.effectType || null);
        if (card.type !== 'monster') {
            document.getElementById('studio-field-effect-value').value = String(card.value ?? 0);
        }

        setFeedback('');
        renderPreview();
        renderCatalog();
    }

    function openDeleteModal(card) {
        pendingDeleteCard = card;
        const usage = card.usage || { playerOwnersCount: 0, playerDecksCount: 0 };
        const extra = usage.playerOwnersCount > 0 || usage.playerDecksCount > 0
            ? ` Ela está atualmente na coleção de ${usage.playerOwnersCount} jogador(es) e será removida automaticamente.`
            : '';
        document.getElementById('studio-delete-desc').textContent =
            `Tem certeza que deseja excluir "${card.name}" (${card.code}) do catálogo?${extra}`;
        document.getElementById('studio-delete-modal').classList.remove('hidden');
    }

    function closeDeleteModal() {
        pendingDeleteCard = null;
        const modal = document.getElementById('studio-delete-modal');
        if (modal) modal.classList.add('hidden');
    }

    function renderCatalog() {
        const grid = document.getElementById('studio-cards-grid');
        const badge = document.getElementById('studio-count-badge');
        if (!grid) return;

        const q = searchQuery.trim().toLowerCase();
        const filtered = catalogCards.filter(c => {
            if (typeFilter !== 'all' && c.type !== typeFilter) return false;
            if (rarityFilter !== 'all' && c.rarity !== rarityFilter) return false;
            if (q && !c.name.toLowerCase().includes(q) && !c.code.toLowerCase().includes(q)) return false;
            return true;
        });

        badge.textContent = `${filtered.length} de ${catalogCards.length} cartas`;
        grid.innerHTML = '';

        if (filtered.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'inspector-empty';
            empty.textContent = 'Nenhuma carta encontrada com esses filtros.';
            grid.appendChild(empty);
            return;
        }

        for (const card of filtered) {
            const tile = document.createElement('div');
            tile.className = `collection-card studio-card-tile card-${card.type}` +
                (card.id === editingCardId ? ' is-editing' : '');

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

            const codeEl = document.createElement('div');
            codeEl.className = 'studio-card-code';
            codeEl.textContent = card.code;
            body.appendChild(codeEl);

            if (card.type === 'monster') {
                const stats = document.createElement('div');
                stats.className = 'collection-stats';
                stats.innerHTML = `<span class="stat-atk">ATK ${card.atk}</span><span class="stat-def">DEF ${card.def}</span>`;
                body.appendChild(stats);
            }

            const desc = document.createElement('div');
            desc.className = 'collection-desc';
            desc.textContent = card.desc;
            body.appendChild(desc);

            const npcNames = (card.usage && card.usage.npcNames) || [];
            const isNpcLocked = npcNames.length > 0;

            const footer = document.createElement('div');
            footer.className = 'studio-card-footer';

            if (isNpcLocked) {
                const tag = document.createElement('span');
                tag.className = 'studio-usage-tag';
                tag.title = 'Em uso por: ' + npcNames.join(', ');
                tag.textContent = '🔒 Deck de NPC';
                footer.appendChild(tag);
            } else {
                const tag = document.createElement('span');
                tag.className = 'copy-counter';
                tag.textContent = 'Livre p/ excluir';
                footer.appendChild(tag);
            }

            const actions = document.createElement('div');
            actions.className = 'studio-card-actions';

            const btnEdit = document.createElement('button');
            btnEdit.type = 'button';
            btnEdit.className = 'btn btn-outline btn-xs';
            btnEdit.textContent = 'Editar';
            btnEdit.addEventListener('click', () => startEdit(card));

            const btnDelete = document.createElement('button');
            btnDelete.type = 'button';
            btnDelete.className = 'btn btn-danger btn-xs';
            btnDelete.textContent = 'Excluir';
            btnDelete.disabled = isNpcLocked;
            if (isNpcLocked) {
                btnDelete.title = 'Bloqueada: usada por ' + npcNames.join(', ');
            } else {
                btnDelete.addEventListener('click', () => openDeleteModal(card));
            }

            actions.appendChild(btnEdit);
            actions.appendChild(btnDelete);
            footer.appendChild(actions);

            tile.appendChild(top);
            tile.appendChild(body);
            tile.appendChild(footer);
            grid.appendChild(tile);
        }
    }

    async function loadCards() {
        const res = await getApi().getCards(true);
        catalogCards = res.cards || [];
        renderCatalog();
    }

    async function handleFormSubmit(event) {
        event.preventDefault();
        setFeedback('');

        const payload = getFormState();
        const submitBtn = document.getElementById('btn-studio-submit');
        submitBtn.disabled = true;

        try {
            if (editingCardId) {
                const res = await getApi().updateCard(editingCardId, payload);
                await loadCards();
                if (res && res.card) {
                    startEdit(res.card);
                    setFeedback(`Carta "${res.card.name}" atualizada com sucesso!`, 'ok');
                }
            } else {
                const res = await getApi().createCard(payload);
                await loadCards();
                startCreate();
                setFeedback(`Carta "${res.card.name}" criada no catálogo global!`, 'ok');
            }
        } catch (err) {
            setFeedback(err.message, 'error');
        } finally {
            submitBtn.disabled = false;
        }
    }

    async function handleConfirmDelete() {
        if (!pendingDeleteCard) return;
        const card = pendingDeleteCard;
        const confirmBtn = document.getElementById('btn-confirm-delete-card');
        confirmBtn.disabled = true;

        try {
            await getApi().deleteCard(card.id);
            closeDeleteModal();
            if (editingCardId === card.id) {
                startCreate();
            }
            await loadCards();
            setFeedback(`Carta "${card.name}" excluída do catálogo.`, 'ok');
        } catch (err) {
            closeDeleteModal();
            setFeedback(err.message, 'error');
        } finally {
            confirmBtn.disabled = false;
        }
    }

    function init(opts) {
        callbacks = opts || {};

        document.getElementById('btn-studio-new-card').addEventListener('click', startCreate);
        document.getElementById('btn-studio-cancel-edit').addEventListener('click', startCreate);
        document.getElementById('btn-studio-back-lobby').addEventListener('click', () => {
            closeDeleteModal();
            if (callbacks.onBackToLobby) callbacks.onBackToLobby();
        });

        document.getElementById('studio-search').addEventListener('input', e => {
            searchQuery = e.target.value;
            renderCatalog();
        });

        document.getElementById('studio-type-filters').addEventListener('click', e => {
            const btn = e.target.closest('[data-type]');
            if (!btn) return;
            typeFilter = btn.dataset.type;
            document.querySelectorAll('#studio-type-filters [data-type]').forEach(el => {
                el.classList.toggle('is-active', el === btn);
            });
            renderCatalog();
        });

        document.getElementById('studio-rarity-filter').addEventListener('change', e => {
            rarityFilter = e.target.value;
            renderCatalog();
        });

        document.getElementById('studio-field-type').addEventListener('change', () => {
            syncTypeFields();
            renderPreview();
        });

        document.getElementById('studio-field-effect-type').addEventListener('change', () => {
            syncEffectValueVisibility();
            renderPreview();
        });

        const form = document.getElementById('studio-card-form');
        form.addEventListener('input', renderPreview);
        form.addEventListener('change', renderPreview);
        form.addEventListener('submit', handleFormSubmit);

        document.getElementById('btn-confirm-delete-card').addEventListener('click', handleConfirmDelete);
        document.getElementById('btn-cancel-delete-card').addEventListener('click', closeDeleteModal);

        startCreate();
    }

    root.CardDuel.CardStudio = {
        init,
        open: async () => {
            startCreate();
            await loadCards();
        },
        closeDeleteModal
    };
})();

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

    const EFFECT_OPTIONS = {
        spell: [
            { value: 'heal_lp', label: 'Recuperar PV (+PV)', requiresValue: true, defaultVal: 800, min: 50, max: 3000, step: 50 },
            { value: 'damage_lp', label: 'Dano direto nos PV inimigos', requiresValue: true, defaultVal: 600, min: 50, max: 3000, step: 50 },
            { value: 'destroy_monster', label: 'Destruir 1 monstro inimigo', requiresValue: false, defaultVal: 0 },
            { value: 'destroy_field', label: 'Destruir Magia de Campo ativa', requiresValue: false, defaultVal: 0 }
        ],
        equip: [
            { value: 'buff_atk', label: 'Equipar aliado: Aumentar ATK (+ATK)', requiresValue: true, defaultVal: 500, min: 50, max: 3000, step: 50 },
            { value: 'buff_def', label: 'Equipar aliado: Aumentar DEF (+DEF)', requiresValue: true, defaultVal: 500, min: 50, max: 3000, step: 50 },
            { value: 'extra_attack', label: 'Equipar aliado: Ataques extras por turno (+1 = 2x)', requiresValue: true, defaultVal: 1, min: 1, max: 2, step: 1 }
        ],
        field: [
            { value: 'field_elemental', label: 'Terreno Elemental (+ATK/DEF no elemento e -ATK/DEF no fraco)', requiresValue: true, defaultVal: 300, min: 50, max: 1500, step: 50 }
        ],
        trap: [
            { value: 'negate_and_destroy', label: 'Anular ataque e destruir atacante', requiresValue: false, defaultVal: 0 },
            { value: 'negate_attack', label: 'Anular ataque inimigo', requiresValue: false, defaultVal: 0 },
            { value: 'reflect_damage', label: 'Anular ataque e causar dano nos PV', requiresValue: true, defaultVal: 600, min: 50, max: 3000, step: 50 },
            { value: 'debuff_attacker', label: 'Reduzir ATK do atacante no combate', requiresValue: true, defaultVal: 600, min: 50, max: 3000, step: 50 }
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

    function getCardsApi() {
        return root.CardDuel.Cards;
    }

    function getSpecialMeta() {
        const cardsApi = getCardsApi();
        return (cardsApi && cardsApi.SPECIAL_EFFECT_META) || { triggers: {}, actions: {} };
    }

    function syncSpecialValueField(preferredValue = null) {
        const trigger = document.getElementById('studio-field-special-trigger').value;
        const action = document.getElementById('studio-field-special-action').value;
        const meta = getSpecialMeta();
        const spec = trigger ? meta.actions[action] : null;

        const valBox = document.getElementById('studio-special-value-field');
        const valInput = document.getElementById('studio-field-special-value');
        const valLabel = document.getElementById('studio-special-value-label');
        const showVal = Boolean(spec && spec.requiresValue);

        valBox.classList.toggle('hidden', !showVal);
        valInput.required = showVal;

        if (showVal) {
            valLabel.textContent = spec.valueLabel || 'Valor do Efeito';
            valInput.min = String(spec.min);
            valInput.max = String(spec.max);
            valInput.step = String(spec.step || 1);
            if (preferredValue !== null && preferredValue !== undefined && Number(preferredValue) >= spec.min) {
                valInput.value = String(preferredValue);
            } else {
                const cur = Number(valInput.value);
                if (!Number.isInteger(cur) || cur < spec.min || cur > spec.max) {
                    valInput.value = String(spec.defaultVal || spec.min);
                }
            }
        }
    }

    function syncSpecialTriggerFields(preferredAction = null, preferredValue = null) {
        const triggerSelect = document.getElementById('studio-field-special-trigger');
        const actionBox = document.getElementById('studio-special-action-field');
        const actionSelect = document.getElementById('studio-field-special-action');
        const trigger = triggerSelect ? triggerSelect.value : '';
        const meta = getSpecialMeta();
        const trigSpec = trigger ? meta.triggers[trigger] : null;

        if (!trigSpec) {
            actionBox.classList.add('hidden');
            document.getElementById('studio-special-value-field').classList.add('hidden');
            document.getElementById('studio-field-special-value').required = false;
            actionSelect.innerHTML = '';
            return;
        }

        actionBox.classList.remove('hidden');
        actionSelect.innerHTML = '';
        for (const actionKey of trigSpec.actions) {
            const actSpec = meta.actions[actionKey];
            const opt = document.createElement('option');
            opt.value = actionKey;
            opt.textContent = (actSpec && actSpec.label) || actionKey;
            actionSelect.appendChild(opt);
        }

        if (preferredAction && trigSpec.actions.includes(preferredAction)) {
            actionSelect.value = preferredAction;
        }

        syncSpecialValueField(preferredValue);
    }

    function getFormState() {
        const type = document.getElementById('studio-field-type').value;
        const rarity = document.getElementById('studio-field-rarity').value;
        const name = document.getElementById('studio-field-name').value.trim();
        const code = document.getElementById('studio-field-code').value.trim();
        const icon = document.getElementById('studio-field-icon').value.trim() || '✦';
        const imageUrl = document.getElementById('studio-field-image-url').value.trim();
        const vfxPresetEl = document.getElementById('studio-field-vfx-preset');
        const vfxPreset = vfxPresetEl ? vfxPresetEl.value.trim() : '';
        const description = document.getElementById('studio-field-desc').value.trim();

        const payload = {
            name,
            type,
            rarity,
            icon,
            imageUrl: imageUrl || null,
            vfxPreset: vfxPreset || null,
            description
        };
        if (code) {
            payload.code = code;
        }

        if (type === 'monster') {
            payload.atk = Number(document.getElementById('studio-field-atk').value) || 0;
            payload.def = Number(document.getElementById('studio-field-def').value) || 0;
            payload.element = document.getElementById('studio-field-element').value || 'neutral';

            const specialTrigger = document.getElementById('studio-field-special-trigger').value;
            if (specialTrigger) {
                const specialAction = document.getElementById('studio-field-special-action').value;
                const spec = getSpecialMeta().actions[specialAction];
                payload.specialEffect = {
                    trigger: specialTrigger,
                    action: specialAction,
                    value: spec && spec.requiresValue
                        ? (Number(document.getElementById('studio-field-special-value').value) || 0)
                        : 0
                };
            } else {
                payload.specialEffect = null;
            }
        } else {
            if (type === 'field') {
                payload.element = document.getElementById('studio-field-element').value || 'neutral';
            }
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
        if (showVal) {
            const minVal = Number.isInteger(spec.min) ? spec.min : 1;
            const maxVal = Number.isInteger(spec.max) ? spec.max : 3000;
            const stepVal = Number.isInteger(spec.step) ? spec.step : 50;
            valueInput.min = String(minVal);
            valueInput.max = String(maxVal);
            valueInput.step = String(stepVal);
            const cur = Number(valueInput.value);
            if (!Number.isInteger(cur) || cur < minVal || cur > maxVal) {
                valueInput.value = String(spec.defaultVal || minVal);
            }
        }
    }

    function syncTypeFields(preferredEffect = null) {
        const type = document.getElementById('studio-field-type').value;
        const isMonster = type === 'monster';
        const showElement = isMonster || type === 'field';

        document.getElementById('studio-monster-fields').classList.toggle('hidden', !isMonster);
        document.getElementById('studio-monster-element-field').classList.toggle('hidden', !showElement);
        document.getElementById('studio-monster-special-fields').classList.toggle('hidden', !isMonster);
        document.getElementById('studio-effect-fields').classList.toggle('hidden', isMonster);
        document.getElementById('studio-field-atk').required = isMonster;
        document.getElementById('studio-field-def').required = isMonster;

        if (!isMonster) {
            syncEffectSelect(type, preferredEffect);
            document.getElementById('studio-field-special-value').required = false;
        } else {
            document.getElementById('studio-field-effect-value').required = false;
            syncSpecialValueField();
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
            const elemMeta = getCardsApi().getElementMeta
                ? getCardsApi().getElementMeta(data.element)
                : { code: data.element || 'neutral', label: data.element || 'Neutro', icon: '⚪' };
            const elemPill = document.createElement('div');
            elemPill.className = `element-pill element-${elemMeta.code}`;
            elemPill.textContent = `${elemMeta.icon} ${elemMeta.label}`;
            body.appendChild(elemPill);

            const stats = document.createElement('div');
            stats.className = 'collection-stats';
            stats.innerHTML = `<span class="stat-atk">ATK ${data.atk}</span><span class="stat-def">DEF ${data.def}</span>`;
            body.appendChild(stats);

            const specialText = data.specialEffect && getCardsApi().formatSpecialEffect
                ? getCardsApi().formatSpecialEffect(data.specialEffect)
                : null;
            if (specialText) {
                const pill = document.createElement('div');
                pill.className = 'collection-special-pill';
                pill.textContent = specialText;
                body.appendChild(pill);
            }
        } else if (data.type === 'field') {
            const elemMeta = getCardsApi().getElementMeta
                ? getCardsApi().getElementMeta(data.element)
                : { code: data.element || 'neutral', label: data.element || 'Neutro', icon: '⚪' };
            const elemPill = document.createElement('div');
            elemPill.className = `element-pill element-${elemMeta.code}`;
            elemPill.textContent = `${elemMeta.icon} Campo ${elemMeta.label}`;
            body.appendChild(elemPill);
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
        document.getElementById('studio-field-element').value = 'neutral';
        document.getElementById('studio-field-special-trigger').value = '';
        syncSpecialTriggerFields();
        document.getElementById('studio-field-effect-value').value = '500';
        document.getElementById('studio-field-image-url').value = '';
        const vfxPresetEl = document.getElementById('studio-field-vfx-preset');
        if (vfxPresetEl) vfxPresetEl.value = '';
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
        document.getElementById('studio-field-element').value = card.element || 'neutral';
        document.getElementById('studio-field-image-url').value = card.imageUrl || '';
        const vfxPresetEl = document.getElementById('studio-field-vfx-preset');
        if (vfxPresetEl) vfxPresetEl.value = card.vfxPreset || '';
        document.getElementById('studio-field-desc').value = card.desc || '';

        syncTypeFields(card.effectType || null);
        if (card.type === 'monster') {
            const fx = card.specialEffect;
            document.getElementById('studio-field-special-trigger').value = fx && fx.trigger ? fx.trigger : '';
            syncSpecialTriggerFields(fx ? fx.action : null, fx ? fx.value : null);
        } else {
            document.getElementById('studio-field-special-trigger').value = '';
            syncSpecialTriggerFields();
            document.getElementById('studio-field-effect-value').value = String(card.value ?? 0);
        }

        setFeedback('');
        renderPreview();
        renderCatalog();
    }

    function scrollToEditorOnMobile() {
        if (typeof window === 'undefined' || window.innerWidth > 900) return;
        const editor = document.querySelector('.studio-editor-panel');
        if (editor && typeof editor.scrollIntoView === 'function') {
            editor.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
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
                const elemMeta = getCardsApi().getElementMeta
                    ? getCardsApi().getElementMeta(card.element)
                    : { code: card.element || 'neutral', label: card.element || 'Neutro', icon: '⚪' };
                const elemPill = document.createElement('div');
                elemPill.className = `element-pill element-${elemMeta.code}`;
                elemPill.textContent = `${elemMeta.icon} ${elemMeta.label}`;
                body.appendChild(elemPill);

                const stats = document.createElement('div');
                stats.className = 'collection-stats';
                stats.innerHTML = `<span class="stat-atk">ATK ${card.atk}</span><span class="stat-def">DEF ${card.def}</span>`;
                body.appendChild(stats);

                const specialText = card.specialEffect && getCardsApi().formatSpecialEffect
                    ? getCardsApi().formatSpecialEffect(card.specialEffect)
                    : null;
                if (specialText) {
                    const pill = document.createElement('div');
                    pill.className = 'collection-special-pill';
                    pill.textContent = specialText;
                    body.appendChild(pill);
                }
            } else if (card.type === 'field') {
                const elemMeta = getCardsApi().getElementMeta
                    ? getCardsApi().getElementMeta(card.element)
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
            btnEdit.addEventListener('click', () => {
                startEdit(card);
                scrollToEditorOnMobile();
            });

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
                const grantedQty = res.grantedQuantity || 1;
                setFeedback(
                    `Carta "${res.card.name}" criada e disponibilizada (${grantedQty} cópia) na coleção de todos os jogadores para uso no deck!`,
                    'ok'
                );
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

    let studioVfxOverlay = null;

    function getStudioVfxOverlay() {
        if (typeof document === 'undefined') return null;
        if (!studioVfxOverlay || !studioVfxOverlay.isConnected) {
            studioVfxOverlay = document.createElement('div');
            studioVfxOverlay.className = 'studio-vfx-overlay';
            document.body.appendChild(studioVfxOverlay);
        }
        return studioVfxOverlay;
    }

    function clearStudioVfxOverlay() {
        if (root.CardDuel.VFXEngine && typeof root.CardDuel.VFXEngine.clearAll === 'function') {
            root.CardDuel.VFXEngine.clearAll();
        }
        if (studioVfxOverlay && studioVfxOverlay.isConnected) {
            studioVfxOverlay.remove();
        }
        studioVfxOverlay = null;
    }

    function populateVfxPresetSelect() {
        const select = document.getElementById('studio-field-vfx-preset');
        const engine = root.CardDuel.VFXEngine;
        if (!select || !engine || typeof engine.listPresets !== 'function') return;

        const current = select.value;
        select.innerHTML = '<option value="">Automático (pelo elemento/tipo)</option>';
        const presets = engine.listPresets();
        for (let i = 0; i < presets.length; i++) {
            const opt = document.createElement('option');
            opt.value = presets[i].id;
            opt.textContent = presets[i].label;
            select.appendChild(opt);
        }
        select.value = current;
    }

    function spawnStudioParticles(layer, particles) {
        if (!layer || !Array.isArray(particles) || particles.length === 0) return;
        const canvas = document.createElement('canvas');
        canvas.width = window.innerWidth || 800;
        canvas.height = window.innerHeight || 600;
        canvas.style.position = 'fixed';
        canvas.style.inset = '0';
        canvas.style.pointerEvents = 'none';
        layer.appendChild(canvas);

        const ctx = canvas.getContext('2d');
        if (!ctx) {
            canvas.remove();
            return;
        }
        const items = particles.map(p => ({ ...p }));
        let last = performance.now();

        function tick(now) {
            const dt = Math.min(40, now - last);
            last = now;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            let alive = 0;
            for (let i = 0; i < items.length; i++) {
                const p = items[i];
                p.life -= dt;
                if (p.life <= 0) continue;
                alive++;
                p.x += p.vx * (dt / 16);
                p.y += p.vy * (dt / 16);
                ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
                ctx.fillStyle = p.color || '#38bdf8';
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size || 2.5, 0, Math.PI * 2);
                ctx.fill();
            }
            if (alive > 0 && canvas.isConnected) {
                requestAnimationFrame(tick);
            } else {
                canvas.remove();
            }
        }
        requestAnimationFrame(tick);
    }

    async function handleTestVfx() {
        const engine = root.CardDuel.VFXEngine;
        if (!engine || typeof engine.play !== 'function') return;

        const previewCard = document.querySelector('#studio-card-preview .card') || document.getElementById('studio-card-preview');
        if (!previewCard) return;

        const state = getFormState();
        const trigger = state.type === 'field' ? 'field' : 'attack';
        const layer = getStudioVfxOverlay();
        const btn = document.getElementById('btn-studio-test-vfx');
        if (btn) btn.disabled = true;

        try {
            await engine.play(state.vfxPreset || null, {
                layer,
                sourceEl: previewCard,
                targetEl: previewCard,
                card: { element: state.element || 'neutral', type: state.type, vfxPreset: state.vfxPreset },
                trigger,
                spawnParticles: list => spawnStudioParticles(layer, list)
            });
        } finally {
            if (btn) btn.disabled = false;
        }
    }

    function init(opts) {
        callbacks = opts || {};

        populateVfxPresetSelect();

        const testVfxBtn = document.getElementById('btn-studio-test-vfx');
        if (testVfxBtn) {
            testVfxBtn.addEventListener('click', handleTestVfx);
        }

        document.getElementById('btn-studio-new-card').addEventListener('click', () => {
            startCreate();
            scrollToEditorOnMobile();
        });
        document.getElementById('btn-studio-cancel-edit').addEventListener('click', startCreate);
        document.getElementById('btn-studio-back-lobby').addEventListener('click', () => {
            clearStudioVfxOverlay();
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

        document.getElementById('studio-field-special-trigger').addEventListener('change', () => {
            syncSpecialTriggerFields();
            renderPreview();
        });

        document.getElementById('studio-field-special-action').addEventListener('change', () => {
            syncSpecialValueField();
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

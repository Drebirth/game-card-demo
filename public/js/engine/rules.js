(function () {
    'use strict';

    const root = typeof window !== 'undefined' ? window : globalThis;
    root.CardDuel = root.CardDuel || {};

    const ELEMENT_COMBAT_BONUS = 300;
    const ELEMENT_RECOIL_DAMAGE = 300;
    const ELEMENT_ADVANTAGE_MAP = {
        fire: 'ice',
        ice: 'air',
        air: 'electric',
        electric: 'water',
        water: 'fire'
    };
    const ELEMENT_LABELS = {
        fire: 'Fogo',
        water: 'Água',
        ice: 'Gelo',
        air: 'Ar',
        electric: 'Eletricidade',
        light: 'Luz',
        shadow: 'Sombra',
        neutral: 'Neutro'
    };

    function normalizeElement(raw) {
        if (!raw || typeof raw !== 'string') return 'neutral';
        const code = raw.trim().toLowerCase();
        return ELEMENT_LABELS[code] ? code : 'neutral';
    }

    function getElementMatchup(attackerElement, defenderElement) {
        const a = normalizeElement(attackerElement);
        const d = normalizeElement(defenderElement);

        if (a === 'neutral' || d === 'neutral' || a === d) {
            return { status: 'neutral', atkDelta: 0, recoilDamage: 0 };
        }
        if ((a === 'light' && d === 'shadow') || (a === 'shadow' && d === 'light')) {
            return { status: 'advantage', atkDelta: ELEMENT_COMBAT_BONUS, recoilDamage: 0 };
        }
        if (ELEMENT_ADVANTAGE_MAP[a] === d) {
            return { status: 'advantage', atkDelta: ELEMENT_COMBAT_BONUS, recoilDamage: 0 };
        }
        if (ELEMENT_ADVANTAGE_MAP[d] === a) {
            return { status: 'disadvantage', atkDelta: -ELEMENT_COMBAT_BONUS, recoilDamage: ELEMENT_RECOIL_DAMAGE };
        }
        return { status: 'neutral', atkDelta: 0, recoilDamage: 0 };
    }

    const FIELD_WEAK_TARGET_MAP = {
        fire: 'ice',
        ice: 'air',
        air: 'electric',
        electric: 'water',
        water: 'fire',
        light: 'shadow',
        shadow: 'light'
    };

    function getFieldDebuffValue(fieldElement, buffVal) {
        const el = normalizeElement(fieldElement);
        if (el === 'neutral') return 0;
        return buffVal === 300 ? 200 : Math.max(50, Math.round((buffVal * 2) / 3));
    }

    function getFieldModifierForMonster(state, monster) {
        if (!state || !state.activeField || !state.activeField.card || !monster || monster.type !== 'monster') {
            return { atkDelta: 0, defDelta: 0, status: 'neutral', fieldElement: null };
        }
        const fieldCard = state.activeField.card;
        const fieldElem = normalizeElement(fieldCard.element);
        const monsterElem = normalizeElement(monster.element);
        const buffVal = Number(fieldCard.value) > 0
            ? Number(fieldCard.value)
            : (fieldElem === 'neutral' ? 200 : 300);

        if (monsterElem === fieldElem) {
            return { atkDelta: buffVal, defDelta: buffVal, status: 'buff', fieldElement: fieldElem };
        }

        if (FIELD_WEAK_TARGET_MAP[fieldElem] === monsterElem) {
            const debuffVal = getFieldDebuffValue(fieldElem, buffVal);
            return { atkDelta: -debuffVal, defDelta: -debuffVal, status: 'debuff', fieldElement: fieldElem };
        }

        return { atkDelta: 0, defDelta: 0, status: 'neutral', fieldElement: fieldElem };
    }

    function isEquipCard(card) {
        return Boolean(card && card.type === 'equip');
    }

    function isSpellLikeCard(card) {
        return Boolean(card && (card.type === 'spell' || card.type === 'equip'));
    }

    function isEquipLinkedToMonster(equipCard, ownerKey, slotIndex, monster) {
        if (!equipCard || equipCard.type !== 'equip' || equipCard.faceDown || !equipCard.equippedTo) {
            return false;
        }
        const link = equipCard.equippedTo;
        if (monster && monster.instanceId && link.cardId) {
            return link.cardId === monster.instanceId;
        }
        return link.ownerKey === ownerKey && link.slot === slotIndex;
    }

    function getMonsterSlotInfo(state, monster) {
        if (!state || !state.players || !monster) return null;
        const keys = ['player', 'npc'];
        for (let k = 0; k < keys.length; k++) {
            const ownerKey = keys[k];
            const zone = state.players[ownerKey] && state.players[ownerKey].monsterZone;
            if (!Array.isArray(zone)) continue;
            for (let i = 0; i < zone.length; i++) {
                if (zone[i] === monster || (monster.instanceId && zone[i] && zone[i].instanceId === monster.instanceId)) {
                    return { ownerKey, slot: i };
                }
            }
        }
        return null;
    }

    function getAttachedEquips(state, ownerKey, slotIndex, monster = null) {
        if (!state || !state.players) return [];
        const target = monster || (state.players[ownerKey] && state.players[ownerKey].monsterZone[slotIndex]) || null;
        const attached = [];
        const keys = ['player', 'npc'];
        for (let k = 0; k < keys.length; k++) {
            const eqOwner = keys[k];
            const zone = state.players[eqOwner] && state.players[eqOwner].spellTrapZone;
            if (!Array.isArray(zone)) continue;
            for (let i = 0; i < zone.length; i++) {
                const eqCard = zone[i];
                if (isEquipLinkedToMonster(eqCard, ownerKey, slotIndex, target)) {
                    attached.push({ ownerKey: eqOwner, slot: i, card: eqCard });
                }
            }
        }
        return attached;
    }

    function getEquipModifierForMonster(state, monster) {
        const empty = { atkDelta: 0, defDelta: 0, extraAttacks: 0, equips: [] };
        if (!state || !state.players || !monster || monster.type !== 'monster') return empty;
        const slotInfo = getMonsterSlotInfo(state, monster);
        if (!slotInfo) return empty;
        const attached = getAttachedEquips(state, slotInfo.ownerKey, slotInfo.slot, monster);
        if (attached.length === 0) return empty;

        let atkDelta = 0;
        let defDelta = 0;
        let extraAttacks = 0;
        for (let i = 0; i < attached.length; i++) {
            const eq = attached[i].card;
            const val = Number(eq.value) || 0;
            if (eq.effectType === 'buff_atk') {
                atkDelta += val;
            } else if (eq.effectType === 'buff_def') {
                defDelta += val;
            } else if (eq.effectType === 'extra_attack') {
                extraAttacks += Math.max(1, val);
            }
        }
        return { atkDelta, defDelta, extraAttacks, equips: attached };
    }

    function getMaxAttacksPerTurn(state, monster) {
        return 1 + getEquipModifierForMonster(state, monster).extraAttacks;
    }

    function getEquippedMonster(state, equipCard) {
        if (!state || !state.players || !equipCard || equipCard.type !== 'equip' || equipCard.faceDown || !equipCard.equippedTo) {
            return null;
        }
        const link = equipCard.equippedTo;
        if (link.cardId) {
            const keys = ['player', 'npc'];
            for (let k = 0; k < keys.length; k++) {
                const ok = keys[k];
                const zone = state.players[ok] && state.players[ok].monsterZone;
                if (!Array.isArray(zone)) continue;
                for (let i = 0; i < zone.length; i++) {
                    if (zone[i] && zone[i].instanceId === link.cardId) {
                        return { ownerKey: ok, slot: i, card: zone[i] };
                    }
                }
            }
        }
        if (link.ownerKey && state.players[link.ownerKey] && Number.isInteger(link.slot)) {
            const card = state.players[link.ownerKey].monsterZone[link.slot];
            if (card) {
                return { ownerKey: link.ownerKey, slot: link.slot, card };
            }
        }
        return null;
    }

    function destroyAttachedEquips(state, ownerKey, slotIndex, monster) {
        const attached = getAttachedEquips(state, ownerKey, slotIndex, monster);
        if (attached.length === 0) return [];
        const { addLog } = getStateApi();
        const removed = [];
        for (let i = 0; i < attached.length; i++) {
            const item = attached[i];
            const eqOwner = state.players[item.ownerKey];
            if (!eqOwner) continue;
            eqOwner.spellTrapZone[item.slot] = null;
            item.card.equippedTo = null;
            item.card.faceDown = false;
            eqOwner.graveyard.push(item.card);
            removed.push(item);
            if (typeof addLog === 'function') {
                const monsterName = (monster && monster.name) || 'o monstro equipado';
                addLog(
                    state,
                    `🔗 ${item.card.name} foi enviada ao cemitério pois ${monsterName} deixou o campo.`,
                    'spell'
                );
            }
        }
        return removed;
    }

    function getEffectiveMonsterStats(state, monster) {
        if (!monster) {
            return {
                atk: 0,
                def: 0,
                maxAttacks: 1,
                fieldMod: { atkDelta: 0, defDelta: 0, status: 'neutral', fieldElement: null },
                equipMod: { atkDelta: 0, defDelta: 0, extraAttacks: 0, equips: [] },
                totalMod: { atkDelta: 0, defDelta: 0, status: 'neutral' }
            };
        }
        const fieldMod = getFieldModifierForMonster(state, monster);
        const equipMod = getEquipModifierForMonster(state, monster);
        const totalAtkDelta = fieldMod.atkDelta + equipMod.atkDelta;
        const totalDefDelta = fieldMod.defDelta + equipMod.defDelta;
        const totalStatus = (totalAtkDelta > 0 || totalDefDelta > 0)
            ? 'buff'
            : ((totalAtkDelta < 0 || totalDefDelta < 0) ? 'debuff' : fieldMod.status);
        return {
            atk: Math.max(0, (monster.atk || 0) + totalAtkDelta),
            def: Math.max(0, (monster.def || 0) + totalDefDelta),
            maxAttacks: 1 + equipMod.extraAttacks,
            fieldMod,
            equipMod,
            totalMod: {
                atkDelta: totalAtkDelta,
                defDelta: totalDefDelta,
                status: totalStatus
            }
        };
    }

    function getStateApi() {
        return root.CardDuel.State;
    }

    function actorLabel(playerKey, state) {
        if (state && state.mode === 'p2p') {
            return state.players[playerKey].name;
        }
        return playerKey === 'player' ? 'Você' : state.players.npc.name;
    }

    function findEmptySlot(zone) {
        for (let i = 0; i < zone.length; i++) {
            if (zone[i] === null) return i;
        }
        return -1;
    }

    function getFieldMonsters(state, playerKey) {
        const zone = state.players[playerKey].monsterZone;
        const result = [];
        for (let i = 0; i < zone.length; i++) {
            if (zone[i]) {
                result.push({ slot: i, card: zone[i] });
            }
        }
        return result;
    }

    function hasPassiveEffect(card, action) {
        return Boolean(
            card &&
            card.type === 'monster' &&
            card.specialEffect &&
            card.specialEffect.trigger === 'passive' &&
            card.specialEffect.action === action
        );
    }

    function hasActiveShield(card) {
        return hasPassiveEffect(card, 'shield_once') && !card.shieldUsed;
    }

    function isSpecialEffectMatch(card, trigger) {
        return Boolean(
            card &&
            card.type === 'monster' &&
            card.specialEffect &&
            card.specialEffect.trigger === trigger
        );
    }

    const SPECIAL_ACTION_HANDLERS = {
        draw_cards({ state, ownerKey, owner, value, card }) {
            const toDraw = Math.min(value, (owner.deck || []).length);
            let drawnCount = 0;
            for (let i = 0; i < toDraw; i++) {
                const drawn = owner.deck.shift();
                if (drawn) {
                    owner.hand.push(drawn);
                    drawnCount += 1;
                }
            }
            addLogText(
                state,
                drawnCount > 0
                    ? `✨ ${actorLabel(ownerKey, state)}: ${card.name} ativou seu efeito e comprou ${drawnCount} carta(s)!`
                    : `✨ ${actorLabel(ownerKey, state)}: ${card.name} tentou comprar carta(s), mas o baralho está vazio.`,
                'special'
            );
            return { drawnCount };
        },
        heal_lp({ state, ownerKey, owner, value, card }) {
            owner.lp += value;
            addLogText(
                state,
                `✨ ${actorLabel(ownerKey, state)}: ${card.name} recuperou +${value} PV (${owner.lp} PV).`,
                'special'
            );
            return { amount: value };
        },
        damage_lp({ state, ownerKey, oppKey, opponent, value, card }) {
            opponent.lp = Math.max(0, opponent.lp - value);
            addLogText(
                state,
                `✨ ${actorLabel(ownerKey, state)}: ${card.name} causou ${value} de dano direto em ${actorLabel(oppKey, state)}!`,
                'special'
            );
            return { amount: value, targetOwnerKey: oppKey };
        },
        buff_all_allies_atk({ state, ownerKey, owner, value, card }) {
            const affectedSlots = [];
            for (let i = 0; i < owner.monsterZone.length; i++) {
                const m = owner.monsterZone[i];
                if (m) {
                    m.atk += value;
                    affectedSlots.push(i);
                }
            }
            addLogText(
                state,
                `✨ ${actorLabel(ownerKey, state)}: ${card.name} concedeu +${value} ATK para ${affectedSlots.length} monstro(s) aliado(s)!`,
                'special'
            );
            return { amount: value, affectedSlots };
        },
        debuff_strongest_enemy_atk({ state, ownerKey, oppKey, opponent, value, card }) {
            const targetSlot = findStrongestMonsterSlot(state, oppKey);
            if (targetSlot === null) {
                addLogText(
                    state,
                    `✨ ${actorLabel(ownerKey, state)}: ${card.name} ativou seu efeito, mas não havia monstros inimigos.`,
                    'special'
                );
                return { amount: 0, targetOwnerKey: oppKey, targetSlot: null };
            }
            const target = opponent.monsterZone[targetSlot];
            target.atk = Math.max(0, target.atk - value);
            const targetName = target.faceDown ? 'monstro inimigo oculto' : target.name;
            addLogText(
                state,
                `✨ ${actorLabel(ownerKey, state)}: ${card.name} reduziu o ATK de ${targetName} em ${value} (ATK ${target.atk}).`,
                'special'
            );
            return { amount: value, targetOwnerKey: oppKey, targetSlot, targetCard: { ...target } };
        },
        destroy_strongest_enemy({ state, ownerKey, oppKey, card, events, depth }) {
            const targetSlot = findStrongestMonsterSlot(state, oppKey);
            if (targetSlot === null) {
                addLogText(
                    state,
                    `✨ ${actorLabel(ownerKey, state)}: ${card.name} ativou seu efeito, mas não havia monstros inimigos para destruir.`,
                    'special'
                );
                return { targetOwnerKey: oppKey, targetSlot: null, destroyed: false, shielded: false };
            }
            const dRes = tryDestroyMonster(state, oppKey, targetSlot, events, depth);
            if (dRes.destroyed) {
                addLogText(
                    state,
                    `💥 ${actorLabel(ownerKey, state)}: ${card.name} destruiu ${dRes.card.name}!`,
                    'special'
                );
            }
            return {
                targetOwnerKey: oppKey,
                targetSlot,
                destroyed: dRes.destroyed,
                shielded: dRes.shielded,
                targetCard: { ...dRes.card }
            };
        }
    };

    function addLogText(state, text, category) {
        const { addLog } = getStateApi();
        addLog(state, text, category);
    }

    function executeMonsterSpecialEffect(state, ownerKey, card, trigger, slot, events, depth = 0) {
        if (depth > 4 || state.winner || !card || !card.specialEffect) return;
        const { action, value } = card.specialEffect;
        const handler = SPECIAL_ACTION_HANDLERS[action];
        if (!handler) return;

        const { getOpponentKey } = getStateApi();
        const oppKey = getOpponentKey(ownerKey);
        const owner = state.players[ownerKey];
        const opponent = state.players[oppKey];

        const ev = {
            kind: 'special_effect',
            trigger,
            action,
            value: Number(value) || 0,
            ownerKey,
            slot,
            card: { ...card }
        };
        events.push(ev);

        const res = handler({
            state,
            ownerKey,
            oppKey,
            owner,
            opponent,
            value: Number(value) || 0,
            slot,
            card,
            trigger,
            events,
            depth
        });
        if (res && typeof res === 'object') {
            Object.assign(ev, res);
        }
        checkGameOver(state);
    }

    function tryDestroyMonster(state, ownerKey, slotIndex, events = [], depth = 0) {
        const owner = state.players[ownerKey];
        const card = owner.monsterZone[slotIndex];
        if (!card) return { destroyed: false, shielded: false, card: null };

        if (hasActiveShield(card)) {
            card.shieldUsed = true;
            card.faceDown = false;
            addLogText(state, `🛡️ Escudo de ${card.name} absorveu a destruição!`, 'special');
            events.push({
                kind: 'shield_block',
                ownerKey,
                slot: slotIndex,
                card: { ...card }
            });
            return { destroyed: false, shielded: true, card };
        }

        card.faceDown = false;
        owner.monsterZone[slotIndex] = null;
        owner.graveyard.push(card);
        const destroyedEquips = destroyAttachedEquips(state, ownerKey, slotIndex, card);

        if (isSpecialEffectMatch(card, 'on_destroy') && depth < 4 && !state.winner) {
            executeMonsterSpecialEffect(state, ownerKey, card, 'on_destroy', slotIndex, events, depth + 1);
        }

        return { destroyed: true, shielded: false, card, destroyedEquips };
    }

    function destroyMonster(state, ownerKey, slotIndex) {
        return tryDestroyMonster(state, ownerKey, slotIndex, [], 0).card;
    }

    function getMonsterLevel(card) {
        if (!card || card.type !== 'monster') return null;
        const n = Number(card.level);
        return (n === 2 || n === 3) ? n : 1;
    }

    function getRequiredTributes(card) {
        const lvl = getMonsterLevel(card);
        if (lvl === 3) return 2;
        if (lvl === 2) return 1;
        return 0;
    }

    function isValidTributeMonster(summonCard, tributeCard) {
        if (!summonCard || summonCard.type !== 'monster' || !tributeCard || tributeCard.type !== 'monster') {
            return false;
        }
        const lvl = getMonsterLevel(summonCard);
        if (lvl <= 1) return false;
        if (lvl === 2) return true;
        const tribElem = String(tributeCard.element || 'neutral').toLowerCase();
        const sumElem = String(summonCard.element || 'neutral').toLowerCase();
        return tribElem === 'neutral' || tribElem === sumElem;
    }

    function getEligibleTributeSlots(state, playerKey, summonCard) {
        const zone = state.players[playerKey]?.monsterZone || [];
        const slots = [];
        for (let i = 0; i < zone.length; i++) {
            if (zone[i] && isValidTributeMonster(summonCard, zone[i])) {
                slots.push(i);
            }
        }
        return slots;
    }

    function formatMissingTributeError(card) {
        const lvl = getMonsterLevel(card);
        if (lvl === 2) {
            return 'Requer 1 monstro aliado em campo para sacrifício.';
        }
        if (lvl === 3) {
            const sumElem = String(card.element || 'neutral').toLowerCase();
            if (sumElem === 'neutral') {
                return 'Requer 2 monstros aliados Neutros em campo para sacrifício.';
            }
            const cardsApi = root.CardDuel && root.CardDuel.Cards;
            const elemMeta = cardsApi && cardsApi.getElementMeta
                ? cardsApi.getElementMeta(sumElem)
                : null;
            const elemLabel = elemMeta
                ? `${elemMeta.icon} ${elemMeta.label}`
                : (ELEMENT_LABELS[sumElem] || sumElem);
            return `Requer 2 monstros aliados (${elemLabel} ou ⚪ Neutro) em campo para sacrifício.`;
        }
        return 'Sacrifício inválido.';
    }

    function canSummonMonster(state, playerKey, handIndex, tributeSlots = null) {
        const { PHASES } = getStateApi();
        if (state.winner) return { ok: false, error: 'O duelo já terminou.' };
        if (state.activePlayer !== playerKey) return { ok: false, error: 'Não é o seu turno.' };
        if (state.phase !== PHASES.MAIN) return { ok: false, error: 'Só é possível invocar na Fase Principal.' };

        const player = state.players[playerKey];
        if (player.hasSummonedThisTurn) {
            return { ok: false, error: 'Limite de 1 invocação por turno atingido.' };
        }

        const card = player.hand[handIndex];
        if (!card) return { ok: false, error: 'Carta não encontrada na mão.' };
        if (card.type !== 'monster') return { ok: false, error: 'Apenas monstros podem ser invocados.' };

        const requiredTributes = getRequiredTributes(card);
        if (requiredTributes === 0) {
            const slot = findEmptySlot(player.monsterZone);
            if (slot === -1) return { ok: false, error: 'Campo de monstros cheio (máx. 5).' };
            return { ok: true, slot, card, requiredTributes: 0, eligibleSlots: [] };
        }

        const eligibleSlots = getEligibleTributeSlots(state, playerKey, card);
        if (eligibleSlots.length < requiredTributes) {
            return {
                ok: false,
                error: formatMissingTributeError(card),
                requiredTributes,
                eligibleSlots
            };
        }

        if (Array.isArray(tributeSlots)) {
            const uniqueSlots = [];
            const seen = new Set();
            for (const raw of tributeSlots) {
                const idx = Number(raw);
                if (!Number.isInteger(idx) || seen.has(idx) || !eligibleSlots.includes(idx)) {
                    return {
                        ok: false,
                        error: 'Sacrifício(s) inválido(s) para este monstro.',
                        requiredTributes,
                        eligibleSlots
                    };
                }
                seen.add(idx);
                uniqueSlots.push(idx);
            }
            if (uniqueSlots.length !== requiredTributes) {
                return {
                    ok: false,
                    error: `Selecione exatamente ${requiredTributes} monstro(s) para sacrifício.`,
                    requiredTributes,
                    eligibleSlots
                };
            }
            const emptySlot = findEmptySlot(player.monsterZone);
            const targetSlot = emptySlot !== -1 ? emptySlot : Math.min(...uniqueSlots);
            return {
                ok: true,
                slot: targetSlot,
                card,
                requiredTributes,
                eligibleSlots,
                tributeSlots: uniqueSlots
            };
        }

        const emptySlot = findEmptySlot(player.monsterZone);
        const targetSlot = emptySlot !== -1 ? emptySlot : eligibleSlots[0];
        return {
            ok: true,
            slot: targetSlot,
            card,
            requiredTributes,
            eligibleSlots
        };
    }

    function summonMonster(state, playerKey, handIndex, position = 'ATK', tributeSlots = []) {
        const player = state.players[playerKey];
        const previewCard = player && player.hand ? player.hand[handIndex] : null;
        const required = getRequiredTributes(previewCard);
        const check = required > 0
            ? canSummonMonster(state, playerKey, handIndex, Array.isArray(tributeSlots) ? tributeSlots : [])
            : canSummonMonster(state, playerKey, handIndex);
        if (!check.ok) return check;

        const { addLog } = getStateApi();
        const normalizedPos = position === 'DEF' ? 'DEF' : 'ATK';
        const sacrificedSlots = required > 0 ? [...check.tributeSlots] : [];
        const sacrificedCards = [];
        const destroyedEquips = [];

        for (const tSlot of sacrificedSlots) {
            const tCard = player.monsterZone[tSlot];
            if (!tCard) continue;
            tCard.faceDown = false;
            player.monsterZone[tSlot] = null;
            player.graveyard.push(tCard);
            const eqRemoved = destroyAttachedEquips(state, playerKey, tSlot, tCard);
            sacrificedCards.push({ slot: tSlot, card: tCard });
            for (const eq of eqRemoved) destroyedEquips.push(eq);
        }

        const [card] = player.hand.splice(handIndex, 1);
        const targetSlot = findEmptySlot(player.monsterZone);

        card.position = normalizedPos;
        card.faceDown = normalizedPos === 'DEF';
        card.hasAttacked = false;
        card.attacksUsedThisTurn = 0;
        card.summonedTurn = state.turnNumber;
        card.positionChangedTurn = state.turnNumber;

        player.monsterZone[targetSlot] = card;
        player.hasSummonedThisTurn = true;

        const sacrificePrefix = sacrificedCards.length > 0
            ? `sacrificou ${sacrificedCards.map(s => s.card.name).join(' e ')} e `
            : '';
        const logMsg = normalizedPos === 'DEF'
            ? `${actorLabel(playerKey, state)} ${sacrificePrefix}baixou um monstro em modo Defesa virado para baixo.`
            : `${actorLabel(playerKey, state)} ${sacrificePrefix}invocou ${card.name} (${card.atk}/${card.def}) em modo Ataque.`;
        addLog(
            state,
            logMsg,
            playerKey === 'player' ? 'player' : 'npc'
        );

        const specialEvents = [];
        if (normalizedPos === 'ATK' && isSpecialEffectMatch(card, 'on_summon') && !card.specialEffectTriggered) {
            card.specialEffectTriggered = true;
            executeMonsterSpecialEffect(state, playerKey, card, 'on_summon', targetSlot, specialEvents, 0);
        }
        checkGameOver(state);

        return {
            ok: true,
            slot: targetSlot,
            card,
            sacrificedSlots,
            sacrificedCards,
            destroyedEquips,
            specialEvents
        };
    }

    function canChangePosition(state, playerKey, slotIndex) {
        const { PHASES } = getStateApi();
        if (state.winner) return { ok: false, error: 'O duelo já terminou.' };
        if (state.activePlayer !== playerKey) return { ok: false, error: 'Não é o seu turno.' };
        if (state.phase !== PHASES.MAIN) return { ok: false, error: 'Troca de posição permitida apenas na Fase Principal.' };

        const monster = state.players[playerKey].monsterZone[slotIndex];
        if (!monster) return { ok: false, error: 'Nenhum monstro neste espaço.' };
        if (monster.summonedTurn >= state.turnNumber) {
            return { ok: false, error: 'Não pode mudar de posição no turno em que foi invocado.' };
        }
        if (monster.positionChangedTurn >= state.turnNumber) {
            return { ok: false, error: 'Este monstro já mudou de posição neste turno.' };
        }

        return { ok: true, monster };
    }

    function changeMonsterPosition(state, playerKey, slotIndex, options = {}) {
        const check = canChangePosition(state, playerKey, slotIndex);
        if (!check.ok) return check;

        const { addLog } = getStateApi();
        const monster = check.monster;
        const wasFaceDown = Boolean(monster.faceDown);
        monster.position = monster.position === 'ATK' ? 'DEF' : 'ATK';
        monster.faceDown = monster.position === 'DEF'
            ? Boolean(options && options.forceFaceDown)
            : false;
        monster.positionChangedTurn = state.turnNumber;

        const eff = getEffectiveMonsterStats(state, monster);
        let logMsg;
        if (monster.position === 'ATK') {
            logMsg = wasFaceDown
                ? `${actorLabel(playerKey, state)} revelou ${monster.name} (${eff.atk}/${eff.def}) em modo Ataque.`
                : `${actorLabel(playerKey, state)} mudou ${monster.name} (ATK ${eff.atk}) para modo Ataque.`;
        } else {
            logMsg = monster.faceDown
                ? `${actorLabel(playerKey, state)} colocou um monstro em modo Defesa virado para baixo.`
                : `${actorLabel(playerKey, state)} mudou ${monster.name} (DEF ${eff.def}) para modo Defesa virado para cima.`;
        }
        addLog(
            state,
            logMsg,
            playerKey === 'player' ? 'player' : 'npc'
        );

        const specialEvents = [];
        if (wasFaceDown && !monster.faceDown && isSpecialEffectMatch(monster, 'on_summon') && !monster.specialEffectTriggered) {
            monster.specialEffectTriggered = true;
            executeMonsterSpecialEffect(state, playerKey, monster, 'on_summon', slotIndex, specialEvents, 0);
        }
        checkGameOver(state);

        return { ok: true, monster, specialEvents };
    }

    function canSetSpellOrTrap(state, playerKey, handIndex) {
        const { PHASES } = getStateApi();
        if (state.winner) return { ok: false, error: 'O duelo já terminou.' };
        if (state.activePlayer !== playerKey) return { ok: false, error: 'Não é o seu turno.' };
        if (state.phase !== PHASES.MAIN) return { ok: false, error: 'Só é possível baixar na Fase Principal.' };

        const player = state.players[playerKey];
        const card = player.hand[handIndex];
        if (!card) return { ok: false, error: 'Carta não encontrada na mão.' };
        if (card.type !== 'spell' && card.type !== 'equip' && card.type !== 'trap') {
            return { ok: false, error: 'Apenas Magias, Equipamentos e Armadilhas podem ser baixados nessa zona.' };
        }

        const slot = findEmptySlot(player.spellTrapZone);
        if (slot === -1) return { ok: false, error: 'Zona de Magias/Armadilhas cheia (máx. 5).' };

        return { ok: true, slot, card };
    }

    function setSpellOrTrap(state, playerKey, handIndex) {
        const check = canSetSpellOrTrap(state, playerKey, handIndex);
        if (!check.ok) return check;

        const { addLog } = getStateApi();
        const player = state.players[playerKey];
        const [card] = player.hand.splice(handIndex, 1);

        card.faceDown = true;
        card.setTurn = state.turnNumber;
        player.spellTrapZone[check.slot] = card;

        const msg = playerKey === 'player' && state.mode !== 'p2p'
            ? `Você baixou ${card.name} virada para baixo.`
            : `${actorLabel(playerKey, state)} baixou uma carta virada para baixo.`;
        addLog(state, msg, playerKey === 'player' ? 'player' : 'npc');

        checkGameOver(state);
        return { ok: true, slot: check.slot, card };
    }

    function canActivateSpell(state, playerKey, source, index) {
        const { PHASES, getOpponentKey } = getStateApi();
        if (state.winner) return { ok: false, error: 'O duelo já terminou.' };
        if (state.activePlayer !== playerKey) return { ok: false, error: 'Não é o seu turno.' };
        if (state.phase !== PHASES.MAIN) return { ok: false, error: 'Magias só podem ser ativadas na Fase Principal.' };

        const player = state.players[playerKey];
        const card = source === 'hand' ? player.hand[index] : player.spellTrapZone[index];
        if (!card) return { ok: false, error: 'Carta não encontrada.' };
        if (!isSpellLikeCard(card)) return { ok: false, error: 'Esta carta não é uma Magia.' };

        if (source === 'field' && !card.faceDown) {
            return { ok: false, error: 'Esta Magia de Equipamento já está ativa no campo.' };
        }

        if (source === 'hand' && findEmptySlot(player.spellTrapZone) === -1) {
            return { ok: false, error: 'Zona de Magias/Armadilhas cheia (máx. 5).' };
        }

        const oppKey = getOpponentKey(playerKey);
        if (card.needsTarget === 'ally_monster' && getFieldMonsters(state, playerKey).length === 0) {
            return { ok: false, error: 'Você precisa de pelo menos 1 monstro no campo.' };
        }
        if (card.needsTarget === 'enemy_monster' && getFieldMonsters(state, oppKey).length === 0) {
            return { ok: false, error: 'O oponente não tem monstros no campo.' };
        }
        if (card.effectType === 'destroy_field' && (!state.activeField || !state.activeField.card)) {
            return { ok: false, error: 'Não há nenhuma Magia de Campo ativa na arena.' };
        }

        return { ok: true, card };
    }

    function canActivateFieldSpell(state, playerKey, handIndex) {
        const { PHASES } = getStateApi();
        if (state.winner) return { ok: false, error: 'O duelo já terminou.' };
        if (state.activePlayer !== playerKey) return { ok: false, error: 'Não é o seu turno.' };
        if (state.phase !== PHASES.MAIN) return { ok: false, error: 'Magias de Campo só podem ser ativadas na Fase Principal.' };

        const player = state.players[playerKey];
        const card = player && player.hand ? player.hand[handIndex] : null;
        if (!card) return { ok: false, error: 'Carta não encontrada na mão.' };
        if (card.type !== 'field') return { ok: false, error: 'Esta carta não é uma Magia de Campo.' };

        return { ok: true, card };
    }

    function activateFieldSpell(state, playerKey, handIndex) {
        const check = canActivateFieldSpell(state, playerKey, handIndex);
        if (!check.ok) return check;

        const { addLog } = getStateApi();
        const player = state.players[playerKey];
        const [card] = player.hand.splice(handIndex, 1);
        card.faceDown = false;

        let replacedField = null;
        if (state.activeField && state.activeField.card) {
            const prevOwner = state.players[state.activeField.ownerKey];
            const prevCard = state.activeField.card;
            if (prevOwner && Array.isArray(prevOwner.graveyard)) {
                prevOwner.graveyard.push(prevCard);
            }
            replacedField = {
                card: prevCard,
                ownerKey: state.activeField.ownerKey
            };
        }

        state.activeField = {
            card,
            ownerKey: playerKey
        };
        state.pendingSpellAction = null;

        const label = actorLabel(playerKey, state);
        const elemLabel = ELEMENT_LABELS[normalizeElement(card.element)] || 'Neutro';
        const suffix = replacedField
            ? ` (substituiu "${replacedField.card.name}", que foi ao cemitério)`
            : '';
        addLog(
            state,
            `🌐 ${label} ativou a Magia de Campo ${card.name} [${elemLabel}]${suffix}!`,
            'field'
        );

        return {
            ok: true,
            card,
            ownerKey: playerKey,
            replacedField
        };
    }

    function findPreferredEquipSlot(state, playerKey, targetSlot) {
        const player = state && state.players && state.players[playerKey];
        const zone = player && player.spellTrapZone;
        if (!Array.isArray(zone)) return -1;

        if (Number.isInteger(targetSlot) && targetSlot >= 0 && targetSlot < zone.length) {
            if (zone[targetSlot] === null) return targetSlot;
            for (let d = 1; d < zone.length; d++) {
                const left = targetSlot - d;
                if (left >= 0 && zone[left] === null) return left;
                const right = targetSlot + d;
                if (right < zone.length && zone[right] === null) return right;
            }
        }
        return findEmptySlot(zone);
    }

    function activateSpell(state, playerKey, source, index, targetSlot = null) {
        const check = canActivateSpell(state, playerKey, source, index);
        if (!check.ok) return check;

        const { addLog, getOpponentKey } = getStateApi();
        const player = state.players[playerKey];
        const oppKey = getOpponentKey(playerKey);
        const opponent = state.players[oppKey];
        const card = check.card;

        // Valida alvo antes de consumir a carta
        let targetMonster = null;
        if (card.needsTarget === 'ally_monster') {
            if (targetSlot === null || !player.monsterZone[targetSlot]) {
                return { ok: false, error: 'Selecione um monstro aliado válido.' };
            }
            targetMonster = player.monsterZone[targetSlot];
        } else if (card.needsTarget === 'enemy_monster') {
            if (targetSlot === null || !opponent.monsterZone[targetSlot]) {
                return { ok: false, error: 'Selecione um monstro inimigo válido.' };
            }
            targetMonster = opponent.monsterZone[targetSlot];
        }

        const label = actorLabel(playerKey, state);
        const specialEvents = [];
        let destroyedField = null;

        if (isEquipCard(card)) {
            let equipSlot = index;
            if (source === 'hand') {
                equipSlot = findPreferredEquipSlot(state, playerKey, targetSlot);
                if (equipSlot === -1) {
                    return { ok: false, error: 'Zona de Magias/Armadilhas cheia (máx. 5).' };
                }
                player.hand.splice(index, 1);
                player.spellTrapZone[equipSlot] = card;
            }
            card.faceDown = false;
            card.equippedTo = {
                ownerKey: playerKey,
                slot: targetSlot,
                cardId: targetMonster.instanceId || null
            };

            const updatedEff = getEffectiveMonsterStats(state, targetMonster);
            const used = typeof targetMonster.attacksUsedThisTurn === 'number'
                ? targetMonster.attacksUsedThisTurn
                : (targetMonster.hasAttacked ? 1 : 0);
            targetMonster.hasAttacked = used >= updatedEff.maxAttacks;

            if (card.effectType === 'buff_atk') {
                addLog(
                    state,
                    `🔗 ${label} equipou ${card.name} em ${targetMonster.name}: +${card.value} ATK (ATK ${updatedEff.atk}).`,
                    'spell'
                );
            } else if (card.effectType === 'buff_def') {
                addLog(
                    state,
                    `🔗 ${label} equipou ${card.name} em ${targetMonster.name}: +${card.value} DEF (DEF ${updatedEff.def}).`,
                    'spell'
                );
            } else if (card.effectType === 'extra_attack') {
                addLog(
                    state,
                    `🔗 ${label} equipou ${card.name} em ${targetMonster.name}: pode atacar até ${updatedEff.maxAttacks}x por turno!`,
                    'spell'
                );
            } else {
                addLog(
                    state,
                    `🔗 ${label} equipou ${card.name} em ${targetMonster.name}.`,
                    'spell'
                );
            }

            state.pendingSpellAction = null;
            checkGameOver(state);
            return { ok: true, card, slot: equipSlot, equipped: true, specialEvents, destroyedField: null };
        }

        // Magia instantânea: remove da origem e envia ao cemitério após resolver
        if (source === 'hand') {
            player.hand.splice(index, 1);
        } else {
            player.spellTrapZone[index] = null;
        }
        card.faceDown = false;
        player.graveyard.push(card);

        if (card.effectType === 'buff_atk') {
            targetMonster.atk += card.value;
            addLog(
                state,
                `${label} ativou ${card.name}: ${targetMonster.name} ganhou +${card.value} ATK (ATK ${targetMonster.atk}).`,
                'spell'
            );
        } else if (card.effectType === 'heal_lp') {
            player.lp += card.value;
            addLog(
                state,
                `${label} ativou ${card.name} e recuperou +${card.value} PV (${player.lp} PV).`,
                'spell'
            );
        } else if (card.effectType === 'damage_lp') {
            opponent.lp = Math.max(0, opponent.lp - card.value);
            addLog(
                state,
                `${label} ativou ${card.name}: causou ${card.value} de dano nos PV inimigos!`,
                'spell'
            );
        } else if (card.effectType === 'destroy_monster') {
            const dRes = tryDestroyMonster(state, oppKey, targetSlot, specialEvents, 0);
            if (dRes.shielded) {
                addLog(
                    state,
                    `${label} ativou ${card.name}, mas o escudo de ${dRes.card.name} bloqueou a destruição!`,
                    'spell'
                );
            } else {
                addLog(
                    state,
                    `${label} ativou ${card.name} e destruiu ${dRes.card.name}!`,
                    'spell'
                );
            }
        } else if (card.effectType === 'destroy_field' && state.activeField && state.activeField.card) {
            const oldFieldCard = state.activeField.card;
            const oldFieldOwnerKey = state.activeField.ownerKey;
            const fieldOwner = state.players[oldFieldOwnerKey];
            if (fieldOwner && Array.isArray(fieldOwner.graveyard)) {
                fieldOwner.graveyard.push(oldFieldCard);
            }
            destroyedField = {
                card: oldFieldCard,
                ownerKey: oldFieldOwnerKey
            };
            state.activeField = null;
            addLog(
                state,
                `🌀 ${label} ativou ${card.name} e destruiu a Magia de Campo ${oldFieldCard.name}!`,
                'spell'
            );
        }

        state.pendingSpellAction = null;
        checkGameOver(state);

        return { ok: true, card, specialEvents, destroyedField };
    }

    function canEnterBattlePhase(state, playerKey) {
        const { PHASES } = getStateApi();
        if (state.winner) return { ok: false, error: 'O duelo já terminou.' };
        if (state.activePlayer !== playerKey) return { ok: false, error: 'Não é o seu turno.' };
        if (state.phase !== PHASES.MAIN) return { ok: false, error: 'Já está na Fase de Batalha.' };
        if (state.turnNumber <= 1) {
            return { ok: false, error: 'Não há Fase de Batalha no Turno 1.' };
        }
        return { ok: true };
    }

    function enterBattlePhase(state, playerKey) {
        const check = canEnterBattlePhase(state, playerKey);
        if (!check.ok) return check;

        const { PHASES, addLog } = getStateApi();
        state.phase = PHASES.BATTLE;
        state.pendingSpellAction = null;
        state.selectedAttackerSlot = null;
        if (state.twist) {
            state.twist.available = false;
        }

        addLog(
            state,
            `${actorLabel(playerKey, state)} entrou na Fase de Batalha.`,
            'phase'
        );

        return { ok: true };
    }

    function getReadyTraps(state, defenderKey) {
        const zone = state.players[defenderKey].spellTrapZone;
        const ready = [];
        for (let i = 0; i < zone.length; i++) {
            const card = zone[i];
            if (card && card.type === 'trap' && card.faceDown && card.setTurn < state.turnNumber) {
                ready.push({ slot: i, card });
            }
        }
        return ready;
    }

    function canAttackWith(state, attackerKey, attackerSlot) {
        const { PHASES } = getStateApi();
        if (state.winner) return { ok: false, error: 'O duelo já terminou.' };
        if (state.activePlayer !== attackerKey) return { ok: false, error: 'Não é o seu turno.' };
        if (state.phase !== PHASES.BATTLE) return { ok: false, error: 'Ataques só na Fase de Batalha.' };
        if (state.turnNumber <= 1) return { ok: false, error: 'Não é permitido atacar no Turno 1.' };

        const monster = state.players[attackerKey].monsterZone[attackerSlot];
        if (!monster) return { ok: false, error: 'Nenhum monstro selecionado.' };
        if (monster.position !== 'ATK') return { ok: false, error: 'Monstros em Defesa não podem atacar.' };
        const maxAttacks = getMaxAttacksPerTurn(state, monster);
        const usedAttacks = typeof monster.attacksUsedThisTurn === 'number'
            ? monster.attacksUsedThisTurn
            : (monster.hasAttacked ? 1 : 0);
        if (usedAttacks >= maxAttacks) {
            return {
                ok: false,
                error: maxAttacks > 1
                    ? 'Este monstro já usou todos os ataques neste turno.'
                    : 'Este monstro já atacou neste turno.'
            };
        }

        return { ok: true, monster };
    }

    function resolveAttack(state, attackerKey, attackerSlot, targetSlot = null, activatedTrapSlot = null) {
        const check = canAttackWith(state, attackerKey, attackerSlot);
        if (!check.ok) return check;

        const { getOpponentKey, addLog } = getStateApi();
        const defenderKey = getOpponentKey(attackerKey);
        const attackerOwner = state.players[attackerKey];
        const defenderOwner = state.players[defenderKey];
        const attacker = check.monster;

        const defenderMonsters = getFieldMonsters(state, defenderKey);
        if (targetSlot === null && defenderMonsters.length > 0) {
            return { ok: false, error: 'Você deve atacar os monstros no campo antes de atacar diretamente.' };
        }
        if (targetSlot !== null && !defenderOwner.monsterZone[targetSlot]) {
            return { ok: false, error: 'Monstro alvo não encontrado.' };
        }

        // Consome o ataque deste monstro (considerando bônus de ataques extras por equipamento)
        const maxAttacks = getMaxAttacksPerTurn(state, attacker);
        attacker.attacksUsedThisTurn = (typeof attacker.attacksUsedThisTurn === 'number' ? attacker.attacksUsedThisTurn : (attacker.hasAttacked ? 1 : 0)) + 1;
        attacker.hasAttacked = attacker.attacksUsedThisTurn >= maxAttacks;
        state.selectedAttackerSlot = null;

        const attackerLabel = actorLabel(attackerKey, state);
        const defenderLabel = actorLabel(defenderKey, state);
        const target = targetSlot !== null ? defenderOwner.monsterZone[targetSlot] : null;
        const initialAttackerEff = getEffectiveMonsterStats(state, attacker);
        const initialTargetEff = target ? getEffectiveMonsterStats(state, target) : null;

        let attackLog;
        if (!target) {
            attackLog = `${attackerLabel}: ${attacker.name} (ATK ${initialAttackerEff.atk}) lançou um ataque direto!`;
        } else if (target.faceDown) {
            attackLog = `${attackerLabel}: ${attacker.name} (ATK ${initialAttackerEff.atk}) atacou um monstro em Defesa virado para baixo!`;
        } else {
            attackLog = `${attackerLabel}: ${attacker.name} (ATK ${initialAttackerEff.atk}) atacou ${target.name} (${target.position === 'ATK' ? 'ATK ' + initialTargetEff.atk : 'DEF ' + initialTargetEff.def})!`;
        }
        addLog(state, attackLog, 'combat');

        // Resolução de Armadilha (se ativada pelo defensor)
        const specialEvents = [];
        let activatedTrap = null;
        if (activatedTrapSlot !== null && activatedTrapSlot !== undefined) {
            const trap = defenderOwner.spellTrapZone[activatedTrapSlot];
            if (trap && trap.type === 'trap' && trap.faceDown && trap.setTurn < state.turnNumber) {
                defenderOwner.spellTrapZone[activatedTrapSlot] = null;
                trap.faceDown = false;
                defenderOwner.graveyard.push(trap);
                activatedTrap = trap;

                if (trap.effectType === 'negate_and_destroy') {
                    const dRes = tryDestroyMonster(state, attackerKey, attackerSlot, specialEvents, 0);
                    addLog(
                        state,
                        dRes.shielded
                            ? `Armadilha ativada (${trap.name})! O ataque foi anulado, mas o escudo de ${attacker.name} evitou sua destruição!`
                            : `Armadilha ativada (${trap.name})! O ataque foi anulado e ${attacker.name} foi destruído!`,
                        'trap'
                    );
                    checkGameOver(state);
                    return { ok: true, negated: true, trap, specialEvents };
                }

                if (trap.effectType === 'negate_attack') {
                    addLog(
                        state,
                        `Armadilha ativada (${trap.name})! O ataque de ${attacker.name} foi anulado.`,
                        'trap'
                    );
                    checkGameOver(state);
                    return { ok: true, negated: true, trap, specialEvents };
                }

                if (trap.effectType === 'reflect_damage') {
                    attackerOwner.lp = Math.max(0, attackerOwner.lp - trap.value);
                    addLog(
                        state,
                        `Armadilha ativada (${trap.name})! Ataque anulado e ${attackerLabel} sofreu ${trap.value} de dano.`,
                        'trap'
                    );
                    checkGameOver(state);
                    return { ok: true, negated: true, trap, specialEvents };
                }

                if (trap.effectType === 'debuff_attacker') {
                    attacker.atk = Math.max(0, attacker.atk - trap.value);
                    addLog(
                        state,
                        `Armadilha ativada (${trap.name})! ATK de ${attacker.name} caiu para ${attacker.atk}.`,
                        'trap'
                    );
                }
            }
        }

        // Ataque direto
        if (!target) {
            const directAtk = getEffectiveMonsterStats(state, attacker).atk;
            defenderOwner.lp = Math.max(0, defenderOwner.lp - directAtk);
            addLog(
                state,
                `${defenderLabel} recebeu ${directAtk} de dano direto (${defenderOwner.lp} PV restantes).`,
                'combat'
            );
            checkGameOver(state);
            return { ok: true, negated: false, trap: activatedTrap, direct: true, specialEvents };
        }

        // Revela monstro em Defesa virado para baixo ao entrar em combate
        if (target.faceDown) {
            target.faceDown = false;
            const revealedTargetEff = getEffectiveMonsterStats(state, target);
            addLog(state, `${defenderLabel} revelou ${target.name} (DEF ${revealedTargetEff.def})!`, 'combat');

            if (isSpecialEffectMatch(target, 'on_summon') && !target.specialEffectTriggered) {
                target.specialEffectTriggered = true;
                executeMonsterSpecialEffect(state, defenderKey, target, 'on_summon', targetSlot, specialEvents, 0);
                checkGameOver(state);
                if (
                    state.winner ||
                    attackerOwner.monsterZone[attackerSlot] !== attacker ||
                    defenderOwner.monsterZone[targetSlot] !== target
                ) {
                    return { ok: true, negated: false, trap: activatedTrap, direct: false, specialEvents };
                }
            }
        }

        // Modificador elemental + terreno ativo durante o cálculo do combate
        const attackerEff = getEffectiveMonsterStats(state, attacker);
        const targetEff = getEffectiveMonsterStats(state, target);
        const elemMatchup = getElementMatchup(attacker.element, target.element);
        const effectiveAtk = Math.max(0, attackerEff.atk + elemMatchup.atkDelta);
        const attackerElemName = ELEMENT_LABELS[normalizeElement(attacker.element)];
        const targetElemName = ELEMENT_LABELS[normalizeElement(target.element)];

        if (elemMatchup.status === 'advantage') {
            addLog(
                state,
                `Vantagem elemental (${attackerElemName} > ${targetElemName})! ${attacker.name} ganhou +${elemMatchup.atkDelta} ATK neste combate (ATK ${effectiveAtk}).`,
                'combat'
            );
        } else if (elemMatchup.status === 'disadvantage') {
            attackerOwner.lp = Math.max(0, attackerOwner.lp - elemMatchup.recoilDamage);
            addLog(
                state,
                `Fraqueza elemental (${attackerElemName} < ${targetElemName})! ATK de ${attacker.name} caiu para ${effectiveAtk} e ${attackerLabel} sofreu ${elemMatchup.recoilDamage} PV de recuo elemental.`,
                'combat'
            );
        }

        // Combate ATK vs ATK ou ATK vs DEF
        let defenseRecoil = 0;
        if (target.position === 'ATK') {
            if (effectiveAtk > targetEff.atk) {
                const diff = effectiveAtk - targetEff.atk;
                const dRes = tryDestroyMonster(state, defenderKey, targetSlot, specialEvents, 0);
                defenderOwner.lp = Math.max(0, defenderOwner.lp - diff);
                addLog(
                    state,
                    dRes.shielded
                        ? `${target.name} resistiu à destruição com seu Escudo! ${defenderLabel} sofreu ${diff} de dano.`
                        : `${target.name} foi destruído! ${defenderLabel} sofreu ${diff} de dano.`,
                    'combat'
                );
                if (
                    dRes.destroyed &&
                    !state.winner &&
                    attackerOwner.monsterZone[attackerSlot] === attacker &&
                    isSpecialEffectMatch(attacker, 'on_battle_win')
                ) {
                    executeMonsterSpecialEffect(state, attackerKey, attacker, 'on_battle_win', attackerSlot, specialEvents, 0);
                }
            } else if (effectiveAtk < targetEff.atk) {
                const diff = targetEff.atk - effectiveAtk;
                const aRes = tryDestroyMonster(state, attackerKey, attackerSlot, specialEvents, 0);
                attackerOwner.lp = Math.max(0, attackerOwner.lp - diff);
                addLog(
                    state,
                    aRes.shielded
                        ? `${attacker.name} resistiu à contra-ofensiva com seu Escudo! ${attackerLabel} sofreu ${diff} de dano.`
                        : `${attacker.name} foi destruído na contra-ofensiva! ${attackerLabel} sofreu ${diff} de dano.`,
                    'combat'
                );
                if (
                    aRes.destroyed &&
                    !state.winner &&
                    defenderOwner.monsterZone[targetSlot] === target &&
                    isSpecialEffectMatch(target, 'on_battle_win')
                ) {
                    executeMonsterSpecialEffect(state, defenderKey, target, 'on_battle_win', targetSlot, specialEvents, 0);
                }
            } else {
                const aRes = tryDestroyMonster(state, attackerKey, attackerSlot, specialEvents, 0);
                const dRes = tryDestroyMonster(state, defenderKey, targetSlot, specialEvents, 0);
                if (aRes.destroyed && dRes.destroyed) {
                    addLog(
                        state,
                        `Empate de ATK! ${attacker.name} e ${target.name} foram ambos destruídos.`,
                        'combat'
                    );
                } else {
                    addLog(
                        state,
                        `Empate de ATK! Escudo protegeu ${aRes.shielded && dRes.shielded ? 'ambos os monstros' : (aRes.shielded ? attacker.name : target.name)} da destruição.`,
                        'combat'
                    );
                }
            }
        } else {
            if (effectiveAtk > targetEff.def) {
                const dRes = tryDestroyMonster(state, defenderKey, targetSlot, specialEvents, 0);
                addLog(
                    state,
                    dRes.shielded
                        ? `Escudo de ${target.name} em Defesa evitou sua destruição!`
                        : `${target.name} em Defesa foi destruído (sem dano nos PV).`,
                    'combat'
                );
                if (hasPassiveEffect(attacker, 'piercing') && !state.winner) {
                    const pierceDmg = effectiveAtk - targetEff.def;
                    defenderOwner.lp = Math.max(0, defenderOwner.lp - pierceDmg);
                    addLog(
                        state,
                        `⚡ Dano Perfurante de ${attacker.name}! ${defenderLabel} sofreu ${pierceDmg} de dano.`,
                        'special'
                    );
                    specialEvents.push({
                        kind: 'piercing',
                        ownerKey: attackerKey,
                        targetOwnerKey: defenderKey,
                        slot: attackerSlot,
                        targetSlot,
                        value: pierceDmg,
                        card: { ...attacker }
                    });
                }
                if (
                    dRes.destroyed &&
                    !state.winner &&
                    attackerOwner.monsterZone[attackerSlot] === attacker &&
                    isSpecialEffectMatch(attacker, 'on_battle_win')
                ) {
                    executeMonsterSpecialEffect(state, attackerKey, attacker, 'on_battle_win', attackerSlot, specialEvents, 0);
                }
            } else if (effectiveAtk < targetEff.def) {
                const recoil = targetEff.def - effectiveAtk;
                defenseRecoil = recoil;
                attackerOwner.lp = Math.max(0, attackerOwner.lp - recoil);
                addLog(
                    state,
                    `Defesa impenetrável de ${target.name}! ${attackerLabel} sofreu ${recoil} de dano de recuo.`,
                    'combat'
                );
            } else {
                addLog(
                    state,
                    `Empate contra Defesa (${targetEff.def}): nenhum monstro destruído.`,
                    'combat'
                );
            }
        }

        checkGameOver(state);
        return {
            ok: true,
            negated: false,
            trap: activatedTrap,
            direct: false,
            specialEvents,
            defenseRecoil,
            elemental: {
                ...elemMatchup,
                attackerElement: normalizeElement(attacker.element),
                defenderElement: normalizeElement(target.element),
                effectiveAtk
            }
        };
    }

    function hasUsableFieldSpell(player) {
        return player.spellTrapZone.some(card => card && (card.type === 'spell' || card.type === 'equip') && card.faceDown);
    }

    function drawCard(state, playerKey) {
        if (state.winner) return { ok: false, error: 'O duelo já terminou.' };

        const { addLog } = getStateApi();
        const player = state.players[playerKey];
        if (!player.deck || player.deck.length === 0) {
            addLog(
                state,
                `${actorLabel(playerKey, state)} está sem cartas no baralho para comprar.`,
                'info'
            );
            checkGameOver(state);
            return { ok: false, emptyDeck: true };
        }

        const card = player.deck.shift();
        player.hand.push(card);
        addLog(
            state,
            playerKey === 'player' && state.mode !== 'p2p'
                ? `Você comprou ${card.name}.`
                : `${actorLabel(playerKey, state)} comprou 1 carta.`,
            playerKey === 'player' ? 'player' : 'npc'
        );

        return { ok: true, card };
    }

    function canSideBreakThrough(state, attackerMonsters, defenderMonsters) {
        for (let i = 0; i < attackerMonsters.length; i++) {
            const attacker = attackerMonsters[i].card;
            const effA = getEffectiveMonsterStats(state, attacker);
            for (let j = 0; j < defenderMonsters.length; j++) {
                const defender = defenderMonsters[j].card;
                const effD = getEffectiveMonsterStats(state, defender);
                const matchup = getElementMatchup(attacker.element, defender.element);
                const combatAtk = Math.max(0, effA.atk + matchup.atkDelta);
                if (combatAtk > effD.def) {
                    return true;
                }
                if (defender.position === 'ATK' && combatAtk > effD.atk) {
                    return true;
                }
            }
        }
        return false;
    }

    function isTechnicalStalemate(state) {
        if (!state || state.winner) return false;
        if (state.twist && state.twist.available) return false;

        const player = state.players.player;
        const npc = state.players.npc;
        if (player.deck.length !== 0 || npc.deck.length !== 0) return false;
        if (player.hand.length !== 0 || npc.hand.length !== 0) return false;
        if (hasUsableFieldSpell(player) || hasUsableFieldSpell(npc)) return false;

        const playerMonsters = getFieldMonsters(state, 'player');
        const npcMonsters = getFieldMonsters(state, 'npc');
        if (playerMonsters.length === 0 || npcMonsters.length === 0) return false;

        return (
            !canSideBreakThrough(state, playerMonsters, npcMonsters) &&
            !canSideBreakThrough(state, npcMonsters, playerMonsters)
        );
    }

    function checkGameOver(state) {
        if (state.winner) return state.winner;

        const { addLog } = getStateApi();
        const player = state.players.player;
        const npc = state.players.npc;

        const isP2p = state.mode === 'p2p';

        if (player.lp <= 0 && npc.lp <= 0) {
            state.winner = 'draw';
            state.winReason = 'Empate! Ambos os duelistas ficaram sem PV.';
        } else if (npc.lp <= 0) {
            state.winner = 'player';
            state.winReason = isP2p
                ? `${player.name} zerou os Pontos de Vida de ${npc.name}!`
                : 'Você zerou os Pontos de Vida do oponente!';
        } else if (player.lp <= 0) {
            state.winner = 'npc';
            state.winReason = isP2p
                ? `${npc.name} zerou os Pontos de Vida de ${player.name}!`
                : 'Seus Pontos de Vida chegaram a zero.';
        } else if (isTechnicalStalemate(state)) {
            if (player.lp > npc.lp) {
                state.winner = 'player';
                state.winReason = isP2p
                    ? `Empate técnico! Sem cartas e campo travado — ${player.name} venceu por ter mais PV.`
                    : 'Empate técnico! Sem cartas e campo travado — você venceu por ter mais PV.';
            } else if (npc.lp > player.lp) {
                state.winner = 'npc';
                state.winReason = isP2p
                    ? `Empate técnico! Sem cartas e campo travado — ${npc.name} venceu por ter mais PV.`
                    : `Empate técnico! Sem cartas e campo travado — ${npc.name} venceu por ter mais PV.`;
            } else {
                state.winner = 'draw';
                state.winReason = 'Empate técnico! Sem cartas, campo travado e PV empatados.';
            }
        } else {
            // Encerra se nenhum dos dois tiver cartas úteis nem cartas no baralho
            const noDeckCards = player.deck.length === 0 && npc.deck.length === 0;
            const noHandCards = player.hand.length === 0 && npc.hand.length === 0;
            const noMonsters =
                getFieldMonsters(state, 'player').length === 0 &&
                getFieldMonsters(state, 'npc').length === 0;
            const noSpells = !hasUsableFieldSpell(player) && !hasUsableFieldSpell(npc);

            if (noDeckCards && noHandCards && noMonsters && noSpells) {
                if (player.lp > npc.lp) {
                    state.winner = 'player';
                    state.winReason = isP2p
                        ? `Fim das cartas! ${player.name} venceu por ter mais PV.`
                        : 'Fim das cartas! Você venceu por ter mais PV.';
                } else if (npc.lp > player.lp) {
                    state.winner = 'npc';
                    state.winReason = isP2p
                        ? `Fim das cartas! ${npc.name} venceu por ter mais PV.`
                        : 'Fim das cartas! O NPC venceu por ter mais PV.';
                } else {
                    state.winner = 'draw';
                    state.winReason = 'Fim das cartas com PV empatados!';
                }
            }
        }

        if (state.winner) {
            state.selectedAttackerSlot = null;
            state.pendingSpellAction = null;
            if (state.twist) {
                state.twist.available = false;
            }
            addLog(state, `FIM DE DUELO: ${state.winReason}`, 'gameover');
        }

        return state.winner;
    }

    function endTurn(state) {
        if (state.winner) return { ok: false, error: 'O duelo já terminou.' };

        const { PHASES, getOpponentKey, addLog } = getStateApi();
        state.selectedAttackerSlot = null;
        state.pendingSpellAction = null;

        if (checkGameOver(state)) {
            return { ok: true, gameOver: true };
        }

        state.turnNumber += 1;
        state.activePlayer = getOpponentKey(state.activePlayer);
        state.phase = PHASES.MAIN;

        const nextPlayer = state.players[state.activePlayer];
        nextPlayer.hasSummonedThisTurn = false;
        for (let i = 0; i < nextPlayer.monsterZone.length; i++) {
            if (nextPlayer.monsterZone[i]) {
                nextPlayer.monsterZone[i].hasAttacked = false;
                nextPlayer.monsterZone[i].attacksUsedThisTurn = 0;
            }
        }

        addLog(
            state,
            `Turno ${state.turnNumber} — Vez de ${actorLabel(state.activePlayer, state)}.`,
            'phase'
        );

        if (state.twist && !state.winner) {
            const { TWIST_INTERVAL } = getStateApi();
            state.twist.available = state.turnNumber % (TWIST_INTERVAL || 5) === 0;
        }

        let drawRes = null;
        if (state.useDeckRules && !state.winner) {
            drawRes = drawCard(state, state.activePlayer);
        }

        if (!state.winner) {
            checkGameOver(state);
        }

        return {
            ok: true,
            gameOver: Boolean(state.winner),
            drawnBy: drawRes && drawRes.ok ? state.activePlayer : null,
            drawnCard: drawRes && drawRes.ok ? drawRes.card : null
        };
    }

    function isHandRevealed(state, ownerKey) {
        if (!state || !state.players || !state.players[ownerKey]) return false;
        return (state.players[ownerKey].handRevealedUntilTurn || 0) >= state.turnNumber;
    }

    function getTurnsUntilNextTwist(state) {
        if (!state) return 5;
        if (state.twist && state.twist.available) return 0;
        const { TWIST_INTERVAL } = getStateApi();
        const interval = TWIST_INTERVAL || 5;
        const rem = state.turnNumber % interval;
        return interval - rem;
    }

    function canUseTwist(state, playerKey) {
        const { PHASES } = getStateApi();
        if (!state || !state.twist || state.winner) return false;
        if (state.activePlayer !== playerKey) return false;
        if (state.phase !== PHASES.MAIN) return false;
        if (!state.twist.available) return false;
        if (state.twist.resolvedTurn === state.turnNumber) return false;
        if (state.twist.skippedTurn === state.turnNumber) return false;
        return true;
    }

    function canSelectTwistOption(state, rollerKey, optionId) {
        const { getOpponentKey } = getStateApi();
        const player = state.players[rollerKey];
        const oppKey = getOpponentKey(rollerKey);
        const opponent = state.players[oppKey];

        if (optionId === 'draw_3') {
            if (!player.deck || player.deck.length === 0) {
                return { ok: false, error: 'Seu baralho está vazio.' };
            }
            return { ok: true };
        }
        if (optionId === 'heal_1000') {
            return { ok: true };
        }
        if (optionId === 'destroy_strongest') {
            if (getFieldMonsters(state, oppKey).length === 0) {
                return { ok: false, error: 'O oponente não tem monstros no campo.' };
            }
            return { ok: true };
        }
        if (optionId === 'recover_graveyard') {
            if (!player.graveyard || player.graveyard.length === 0) {
                return { ok: false, error: 'Seu cemitério está vazio.' };
            }
            return { ok: true };
        }
        if (optionId === 'reveal_hand') {
            if (!opponent.hand || opponent.hand.length === 0) {
                return { ok: false, error: 'O oponente não tem cartas na mão.' };
            }
            return { ok: true };
        }

        return { ok: false, error: 'Opção de Reviravolta inválida.' };
    }

    function skipTwist(state, playerKey) {
        if (!canUseTwist(state, playerKey)) {
            return { ok: false, error: 'Reviravolta indisponível neste turno.' };
        }
        const { addLog } = getStateApi();
        state.twist.available = false;
        state.twist.skippedTurn = state.turnNumber;
        addLog(state, `${actorLabel(playerKey, state)} decidiu pular a Reviravolta deste turno.`, 'phase');
        checkGameOver(state);
        return { ok: true };
    }

    function rollTwistDice(fixedRoll = null) {
        if (Number.isInteger(fixedRoll) && fixedRoll >= 1 && fixedRoll <= 10) {
            return fixedRoll;
        }
        return Math.floor(Math.random() * 10) + 1;
    }

    function evaluateTwistRoll(roll, rollerKey) {
        const { getOpponentKey } = getStateApi();
        if (roll === 5) {
            return { outcome: 'cancelled', beneficiary: null };
        }
        if (roll >= 6) {
            return { outcome: 'roller', beneficiary: rollerKey };
        }
        return { outcome: 'opponent', beneficiary: getOpponentKey(rollerKey) };
    }

    function pickBestGraveyardCardIndex(graveyard) {
        if (!graveyard || graveyard.length === 0) return -1;
        let bestIdx = 0;
        let bestScore = -Infinity;
        for (let i = 0; i < graveyard.length; i++) {
            const card = graveyard[i];
            let score = 0;
            if (card.type === 'monster') {
                score = (card.atk || 0) + (card.def || 0) * 0.4;
            } else if (card.type === 'field') {
                score = 1750;
            } else if (card.effectType === 'destroy_monster' || card.effectType === 'negate_and_destroy') {
                score = 2200;
            } else if (card.effectType === 'destroy_field') {
                score = 1600;
            } else if (card.effectType === 'reflect_damage') {
                score = 1800 + (card.value || 0);
            } else {
                score = 1500 + (card.value || 0);
            }
            if (score > bestScore) {
                bestScore = score;
                bestIdx = i;
            }
        }
        return bestIdx;
    }

    function completeTwistGraveyardRecovery(state, beneficiaryKey, graveyardIndex) {
        const { addLog } = getStateApi();
        const owner = state.players[beneficiaryKey];
        if (!owner || !owner.graveyard || graveyardIndex < 0 || graveyardIndex >= owner.graveyard.length) {
            return { ok: false, error: 'Carta não encontrada no cemitério.' };
        }

        const [card] = owner.graveyard.splice(graveyardIndex, 1);
        card.faceDown = false;
        card.hasAttacked = false;
        card.attacksUsedThisTurn = 0;
        card.specialEffectTriggered = false;
        card.shieldUsed = false;
        delete card.position;
        delete card.summonedTurn;
        delete card.positionChangedTurn;
        delete card.setTurn;
        delete card.equippedTo;
        owner.hand.push(card);

        addLog(
            state,
            beneficiaryKey === 'player' && state.mode !== 'p2p'
                ? `🎲 Você resgatou ${card.name} do seu cemitério para a mão!`
                : `🎲 ${actorLabel(beneficiaryKey, state)} resgatou 1 carta do próprio cemitério para a mão.`,
            'twist'
        );

        checkGameOver(state);
        return { ok: true, card };
    }

    function findStrongestMonsterSlot(state, ownerKey) {
        const monsters = getFieldMonsters(state, ownerKey);
        if (monsters.length === 0) return null;

        monsters.sort((a, b) => {
            const effA = getEffectiveMonsterStats(state, a.card);
            const effB = getEffectiveMonsterStats(state, b.card);
            if (effB.atk !== effA.atk) return effB.atk - effA.atk;
            if (effB.def !== effA.def) return effB.def - effA.def;
            return a.slot - b.slot;
        });

        return monsters[0].slot;
    }

    function resolveTwist(state, rollerKey, optionId, opts = {}) {
        if (!canUseTwist(state, rollerKey)) {
            return { ok: false, error: 'Reviravolta não disponível neste turno.' };
        }

        const optionCheck = canSelectTwistOption(state, rollerKey, optionId);
        if (!optionCheck.ok) return optionCheck;

        const { TWIST_OPTIONS, getOpponentKey, addLog } = getStateApi();
        const option = (TWIST_OPTIONS || []).find(o => o.id === optionId);
        if (!option) {
            return { ok: false, error: 'Opção de Reviravolta desconhecida.' };
        }

        state.twist.available = false;
        state.twist.resolvedTurn = state.turnNumber;

        const roll = rollTwistDice(opts.fixedRoll);
        const { outcome, beneficiary } = evaluateTwistRoll(roll, rollerKey);
        const rollerName = actorLabel(rollerKey, state);

        if (outcome === 'cancelled') {
            addLog(
                state,
                `🎲 Reviravolta (${option.title}): ${rollerName} rolou 5 — efeito ANULADO!`,
                'twist'
            );
            checkGameOver(state);
            return {
                ok: true,
                roll,
                outcome,
                beneficiary: null,
                option,
                needsGraveyardChoice: false
            };
        }

        const beneficiaryName = actorLabel(beneficiary, state);
        if (outcome === 'roller') {
            addLog(
                state,
                `🎲 Reviravolta (${option.title}): ${rollerName} rolou ${roll} — vantagem ATIVADA!`,
                'twist'
            );
        } else {
            addLog(
                state,
                `🎲 Reviravolta (${option.title}): ${rollerName} rolou ${roll} — REVERTIDA para ${beneficiaryName}!`,
                'twist'
            );
        }

        const victimKey = getOpponentKey(beneficiary);
        const victimName = actorLabel(victimKey, state);
        const beneficiaryPlayer = state.players[beneficiary];
        const victimPlayer = state.players[victimKey];

        const effectData = {
            drawnCount: 0,
            healedLp: 0,
            destroyedCard: null,
            destroyedSlot: null,
            destroyedOwner: null,
            recoveredCard: null,
            revealedUntilTurn: null
        };
        const specialEvents = [];
        let needsGraveyardChoice = false;

        if (optionId === 'draw_3') {
            const toDraw = Math.min(3, (beneficiaryPlayer.deck || []).length);
            for (let i = 0; i < toDraw; i++) {
                const card = beneficiaryPlayer.deck.shift();
                if (card) {
                    beneficiaryPlayer.hand.push(card);
                    effectData.drawnCount += 1;
                }
            }
            addLog(
                state,
                effectData.drawnCount > 0
                    ? `🃏 ${beneficiaryName} comprou ${effectData.drawnCount} carta(s) extra(s) pela Reviravolta!`
                    : `🃏 ${beneficiaryName} não tinha cartas no baralho para comprar.`,
                'twist'
            );
        } else if (optionId === 'heal_1000') {
            beneficiaryPlayer.lp += 1000;
            effectData.healedLp = 1000;
            addLog(
                state,
                `💚 ${beneficiaryName} recuperou +1000 PV (${beneficiaryPlayer.lp} PV)!`,
                'twist'
            );
        } else if (optionId === 'destroy_strongest') {
            const targetSlot = findStrongestMonsterSlot(state, victimKey);
            if (targetSlot !== null) {
                const dRes = tryDestroyMonster(state, victimKey, targetSlot, specialEvents, 0);
                if (dRes.destroyed) {
                    effectData.destroyedCard = dRes.card;
                    effectData.destroyedSlot = targetSlot;
                    effectData.destroyedOwner = victimKey;
                    addLog(
                        state,
                        `💥 ${dRes.card.name} (ATK ${dRes.card.atk}) de ${victimName} foi destruído pela Reviravolta!`,
                        'twist'
                    );
                } else {
                    addLog(
                        state,
                        `🛡️ ${dRes.card.name} de ${victimName} usou seu Escudo e sobreviveu à Reviravolta!`,
                        'twist'
                    );
                }
                checkGameOver(state);
            } else {
                addLog(
                    state,
                    `💥 ${victimName} não possui monstros em campo para destruir.`,
                    'twist'
                );
            }
        } else if (optionId === 'recover_graveyard') {
            if (!beneficiaryPlayer.graveyard || beneficiaryPlayer.graveyard.length === 0) {
                addLog(
                    state,
                    `🪦 ${beneficiaryName} não possui cartas no cemitério para resgatar.`,
                    'twist'
                );
            } else if ((beneficiary === 'player' || state.mode === 'p2p') && !Number.isInteger(opts.graveyardIndex)) {
                needsGraveyardChoice = true;
            } else {
                const idx = Number.isInteger(opts.graveyardIndex)
                    ? opts.graveyardIndex
                    : pickBestGraveyardCardIndex(beneficiaryPlayer.graveyard);
                const recRes = completeTwistGraveyardRecovery(state, beneficiary, idx);
                if (recRes.ok) {
                    effectData.recoveredCard = recRes.card;
                }
            }
        } else if (optionId === 'reveal_hand') {
            if (!victimPlayer.hand || victimPlayer.hand.length === 0) {
                addLog(
                    state,
                    `👁️ ${victimName} não tem cartas na mão para revelar.`,
                    'twist'
                );
            } else {
                const untilTurn = state.turnNumber + 1;
                victimPlayer.handRevealedUntilTurn = Math.max(victimPlayer.handRevealedUntilTurn || 0, untilTurn);
                effectData.revealedUntilTurn = untilTurn;
                addLog(
                    state,
                    `👁️ A mão de ${victimName} foi revelada até o fim do Turno ${untilTurn}!`,
                    'twist'
                );
            }
        }

        if (!needsGraveyardChoice) {
            checkGameOver(state);
        }

        return {
            ok: true,
            roll,
            outcome,
            beneficiary,
            option,
            needsGraveyardChoice,
            effectData,
            specialEvents
        };
    }

    function canConcedeDuel(state, playerKey) {
        if (!state) return { ok: false, error: 'Nenhum duelo ativo.' };
        if (state.winner) return { ok: false, error: 'O duelo já terminou.' };
        if (state.activePlayer !== playerKey) return { ok: false, error: 'Você só pode desistir no seu turno.' };
        return { ok: true };
    }

    function concedeDuel(state, playerKey) {
        const check = canConcedeDuel(state, playerKey);
        if (!check.ok) return check;

        const { getOpponentKey, addLog } = getStateApi();
        const oppKey = getOpponentKey(playerKey);
        const playerName = (state.players[playerKey] && state.players[playerKey].name) || 'Jogador';
        const oppName = (state.players[oppKey] && state.players[oppKey].name) || 'Oponente';

        state.selectedAttackerSlot = null;
        state.pendingSpellAction = null;
        state.winner = oppKey;
        state.winReason = playerKey === 'player'
            ? `Você desistiu do duelo! Vitória de ${oppName}.`
            : `${playerName} desistiu do duelo! Vitória de ${oppName}.`;
        addLog(state, `FIM DE DUELO: ${state.winReason}`, 'gameover');

        return {
            ok: true,
            winner: state.winner,
            winReason: state.winReason
        };
    }

    root.CardDuel.Rules = {
        getElementMatchup,
        getFieldModifierForMonster,
        isEquipCard,
        isSpellLikeCard,
        isEquipLinkedToMonster,
        getMonsterSlotInfo,
        getAttachedEquips,
        getEquipModifierForMonster,
        getMaxAttacksPerTurn,
        getEquippedMonster,
        destroyAttachedEquips,
        getEffectiveMonsterStats,
        findEmptySlot,
        findPreferredEquipSlot,
        getFieldMonsters,
        hasPassiveEffect,
        hasActiveShield,
        getMonsterLevel,
        getRequiredTributes,
        isValidTributeMonster,
        getEligibleTributeSlots,
        canSummonMonster,
        summonMonster,
        canChangePosition,
        changeMonsterPosition,
        canSetSpellOrTrap,
        setSpellOrTrap,
        canActivateSpell,
        activateSpell,
        canActivateFieldSpell,
        activateFieldSpell,
        canEnterBattlePhase,
        enterBattlePhase,
        getReadyTraps,
        canAttackWith,
        resolveAttack,
        drawCard,
        isTechnicalStalemate,
        checkGameOver,
        canConcedeDuel,
        concedeDuel,
        endTurn,
        isHandRevealed,
        getTurnsUntilNextTwist,
        canUseTwist,
        canSelectTwistOption,
        skipTwist,
        rollTwistDice,
        evaluateTwistRoll,
        pickBestGraveyardCardIndex,
        completeTwistGraveyardRecovery,
        resolveTwist
    };
})();

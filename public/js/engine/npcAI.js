(function () {
    'use strict';

    const root = typeof window !== 'undefined' ? window : globalThis;
    root.CardDuel = root.CardDuel || {};

    function defaultDelay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    function getAiProfile(state) {
        return (state && state.npcProfile && state.npcProfile.aiProfile) || 'balanced';
    }

    function getEffAtk(state, card) {
        const Rules = root.CardDuel.Rules;
        return Rules && Rules.getEffectiveMonsterStats
            ? Rules.getEffectiveMonsterStats(state, card).atk
            : (card.atk || 0);
    }

    function getEffDef(state, card) {
        const Rules = root.CardDuel.Rules;
        return Rules && Rules.getEffectiveMonsterStats
            ? Rules.getEffectiveMonsterStats(state, card).def
            : (card.def || 0);
    }

    function evaluateFieldScore(state, fieldCard) {
        if (!fieldCard || fieldCard.type !== 'field') return 0;
        const Rules = root.CardDuel.Rules;
        if (!Rules || !Rules.getFieldModifierForMonster) return 0;

        const simState = { activeField: { card: fieldCard } };
        let score = 0;

        const npcMonsters = Rules.getFieldMonsters(state, 'npc');
        for (let i = 0; i < npcMonsters.length; i++) {
            const m = npcMonsters[i].card;
            const mod = Rules.getFieldModifierForMonster(simState, m);
            score += m.position === 'DEF' ? mod.defDelta : mod.atkDelta;
        }

        const npcHand = (state.players.npc && state.players.npc.hand) || [];
        for (let i = 0; i < npcHand.length; i++) {
            const c = npcHand[i];
            if (c.type === 'monster') {
                const mod = Rules.getFieldModifierForMonster(simState, c);
                score += Math.round(mod.atkDelta * 0.6);
            }
        }

        const playerMonsters = Rules.getFieldMonsters(state, 'player');
        for (let i = 0; i < playerMonsters.length; i++) {
            const m = playerMonsters[i].card;
            if (m.faceDown) continue;
            const mod = Rules.getFieldModifierForMonster(simState, m);
            score -= m.position === 'DEF' ? mod.defDelta : mod.atkDelta;
        }

        if (Rules.isHandRevealed(state, 'player')) {
            const playerHand = (state.players.player && state.players.player.hand) || [];
            for (let i = 0; i < playerHand.length; i++) {
                const c = playerHand[i];
                if (c.type === 'monster') {
                    const mod = Rules.getFieldModifierForMonster(simState, c);
                    score -= Math.round(mod.atkDelta * 0.4);
                }
            }
        }

        return score;
    }

    function pickBestFieldSpell(state) {
        const Rules = root.CardDuel.Rules;
        const npc = state.players.npc;
        const activeCard = state.activeField && state.activeField.card ? state.activeField.card : null;
        const currentScore = activeCard ? evaluateFieldScore(state, activeCard) : 0;

        let best = null;
        let bestGain = 149;

        for (let i = 0; i < npc.hand.length; i++) {
            const card = npc.hand[i];
            if (card.type !== 'field') continue;
            if (!Rules.canActivateFieldSpell || !Rules.canActivateFieldSpell(state, 'npc', i).ok) continue;
            if (activeCard && (activeCard.element || 'neutral') === (card.element || 'neutral')) continue;

            const gain = evaluateFieldScore(state, card) - currentScore;
            if (gain > bestGain) {
                bestGain = gain;
                best = { handIndex: i, card, gain };
            }
        }

        return best;
    }

    function getHighestPlayerAtk(state) {
        const Rules = root.CardDuel.Rules;
        const playerMonsters = Rules.getFieldMonsters(state, 'player');
        let maxAtk = 0;
        for (let i = 0; i < playerMonsters.length; i++) {
            const m = playerMonsters[i].card;
            if (m.faceDown) continue;
            const effAtk = getEffAtk(state, m);
            if (effAtk > maxAtk) {
                maxAtk = effAtk;
            }
        }
        if (Rules.isHandRevealed(state, 'player')) {
            const hand = state.players.player.hand || [];
            for (let i = 0; i < hand.length; i++) {
                const c = hand[i];
                if (c.type === 'monster') {
                    const effAtk = getEffAtk(state, c);
                    if (effAtk > maxAtk) {
                        maxAtk = effAtk;
                    }
                }
            }
        }
        return maxAtk;
    }

    function chooseNpcTwistAction(state) {
        const Rules = root.CardDuel.Rules;
        const profile = getAiProfile(state);
        const npc = state.players.npc;
        const player = state.players.player;
        const npcMonsters = Rules.getFieldMonsters(state, 'npc');
        const playerMonsters = Rules.getFieldMonsters(state, 'player');

        const npcMaxAtk = npcMonsters.reduce((mx, m) => Math.max(mx, m.card.atk || 0), 0);
        const playerMaxAtk = getHighestPlayerAtk(state);
        const leadThreshold = profile === 'aggressive' ? 2000 : 1500;

        if (
            npc.lp >= player.lp + leadThreshold &&
            npcMonsters.length >= playerMonsters.length &&
            npcMaxAtk >= playerMaxAtk &&
            npc.hand.length >= 3
        ) {
            return null;
        }

        const isOk = id => Rules.canSelectTwistOption(state, 'npc', id).ok;
        const healThreshold = profile === 'tactical' ? 2800 : 2200;

        if (npc.lp <= healThreshold && isOk('heal_1000')) {
            return 'heal_1000';
        }

        const hasThreateningEnemy = playerMonsters.some(m =>
            (m.card.atk || 0) >= 1800 || (!m.card.faceDown && (m.card.def || 0) >= 1900)
        );
        if (isOk('destroy_strongest') && (hasThreateningEnemy || playerMonsters.length > npcMonsters.length)) {
            return 'destroy_strongest';
        }

        const lowHandCount = profile === 'aggressive' ? 3 : 2;
        if (npc.hand.length <= lowHandCount && isOk('draw_3')) {
            return 'draw_3';
        }

        if (isOk('recover_graveyard') && npc.graveyard.some(c => c.type === 'monster' ? c.atk >= 1700 : true)) {
            return 'recover_graveyard';
        }

        if (isOk('reveal_hand') && !Rules.isHandRevealed(state, 'player')) {
            return 'reveal_hand';
        }

        if (isOk('heal_1000')) return 'heal_1000';
        if (isOk('draw_3')) return 'draw_3';
        if (isOk('destroy_strongest')) return 'destroy_strongest';

        return null;
    }

    function hasImmediateOnSummonValue(card, state) {
        if (!card || !card.specialEffect || card.specialEffect.trigger !== 'on_summon') return false;
        const Rules = root.CardDuel.Rules;
        const playerHasMonsters = Rules.getFieldMonsters(state, 'player').length > 0;
        const { action } = card.specialEffect;
        if (action === 'draw_cards' || action === 'heal_lp' || action === 'damage_lp' || action === 'buff_all_allies_atk') {
            return true;
        }
        if ((action === 'destroy_strongest_enemy' || action === 'debuff_strongest_enemy_atk') && playerHasMonsters) {
            return true;
        }
        if (card.effectType === 'destroy_field') {
            return Boolean(
                state.activeField &&
                state.activeField.card &&
                evaluateFieldScore(state, state.activeField.card) < 0
            );
        }
        return false;
    }

    function scoreMonsterSpecialSummon(card, state, npcFieldCount) {
        if (!card || !card.specialEffect) return 0;
        const Rules = root.CardDuel.Rules;
        const playerMonsters = Rules.getFieldMonsters(state, 'player');
        const { trigger, action, value } = card.specialEffect;
        const v = Number(value) || 0;

        if (trigger === 'passive') {
            if (action === 'shield_once') return 320;
            if (action === 'piercing') return 180;
            return 0;
        }

        const mult = trigger === 'on_summon' ? 1 : (trigger === 'on_battle_win' ? 0.6 : 0.45);
        if (action === 'draw_cards') return Math.round(v * 260 * mult);
        if (action === 'heal_lp') return Math.round(v * 0.35 * mult);
        if (action === 'damage_lp') return Math.round(v * 0.55 * mult);
        if (action === 'buff_all_allies_atk') return Math.round(v * (npcFieldCount + 1) * 0.55 * mult);
        if (action === 'destroy_strongest_enemy') return playerMonsters.length > 0 ? Math.round(580 * mult) : 0;
        if (action === 'debuff_strongest_enemy_atk') return playerMonsters.length > 0 ? Math.round(v * 0.45 * mult) : 0;
        return 0;
    }

    function evaluateTributeValue(state, slotIndex) {
        const Rules = root.CardDuel.Rules;
        const m = state.players.npc.monsterZone[slotIndex];
        if (!m) return Infinity;
        const effStat = Math.max(getEffAtk(state, m), getEffDef(state, m));
        const attached = Rules.getAttachedEquips ? Rules.getAttachedEquips(state, 'npc', slotIndex, m) : [];
        const equipPenalty = attached.length > 0 ? 350 * attached.length : 0;
        const specialPenalty = m.specialEffect ? 180 : 0;
        return effStat + equipPenalty + specialPenalty;
    }

    function pickBestMonsterToSummon(state) {
        const Rules = root.CardDuel.Rules;
        const profile = getAiProfile(state);
        const npc = state.players.npc;
        const npcFieldCount = Rules.getFieldMonsters(state, 'npc').length;
        const fieldFull = npcFieldCount >= npc.monsterZone.length;
        const playerMaxAtk = getHighestPlayerAtk(state);

        let maxBuff = 0;
        if (profile === 'aggressive') {
            for (let i = 0; i < npc.hand.length; i++) {
                const c = npc.hand[i];
                if ((c.type === 'spell' || c.type === 'equip') && c.effectType === 'buff_atk' && (c.value || 0) > maxBuff) {
                    maxBuff = c.value;
                }
            }
        }

        const candidates = [];
        for (let i = 0; i < npc.hand.length; i++) {
            const card = npc.hand[i];
            if (!card || card.type !== 'monster') continue;
            const check = Rules.canSummonMonster(state, 'npc', i);
            if (!check.ok) continue;

            const required = check.requiredTributes || 0;
            let chosenTributes = [];
            let sacrificeValue = 0;

            if (required > 0) {
                const ranked = (check.eligibleSlots || [])
                    .map(slot => ({ slot, val: evaluateTributeValue(state, slot) }))
                    .sort((a, b) => a.val - b.val);
                if (ranked.length < required) continue;
                chosenTributes = ranked.slice(0, required).map(x => x.slot);
                sacrificeValue = ranked.slice(0, required).reduce((sum, x) => sum + x.val, 0);
            }

            const specialScore = scoreMonsterSpecialSummon(card, state, Math.max(0, npcFieldCount - required));
            const newValue = Math.max(card.atk, card.def) + specialScore;

            // Evita sacrificar monstros que juntos são mais fortes do que a invocação
            if (required > 0) {
                const minMargin = fieldFull ? 0 : 100;
                if (newValue <= sacrificeValue + minMargin) continue;
            }

            const chooseDefense = () => {
                if (hasImmediateOnSummonValue(card, state)) {
                    if (card.atk >= 1000 || card.atk >= card.def || profile === 'aggressive') {
                        return false;
                    }
                }
                if (profile === 'aggressive' && maxBuff > 0 && card.atk + maxBuff > playerMaxAtk) {
                    return false;
                }
                if (
                    profile === 'tactical' &&
                    card.def >= 2000 &&
                    card.def > card.atk &&
                    (playerMaxAtk >= card.atk || (npcFieldCount === 0 && state.turnNumber <= 2))
                ) {
                    return true;
                }
                if (playerMaxAtk > card.atk && card.def >= playerMaxAtk) return true;
                if (playerMaxAtk > card.atk && card.def > card.atk) return true;
                return false;
            };

            const position = chooseDefense() ? 'DEF' : 'ATK';
            const baseScore = (position === 'DEF' ? card.def : card.atk) + specialScore;
            const netGain = required > 0 ? (baseScore - sacrificeValue) : baseScore;
            const priorityScore = required > 0 ? netGain + 250 : baseScore;

            candidates.push({
                handIndex: i,
                position,
                tributeSlots: chosenTributes,
                priorityScore,
                atk: card.atk
            });
        }

        if (candidates.length === 0) return null;
        candidates.sort((a, b) => {
            if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
            return b.atk - a.atk;
        });

        const best = candidates[0];
        return {
            handIndex: best.handIndex,
            position: best.position,
            tributeSlots: best.tributeSlots
        };
    }

    function findBestTargetForNpcSpell(state, card) {
        const Rules = root.CardDuel.Rules;
        if (card.effectType === 'buff_atk' || card.effectType === 'extra_attack') {
            const npcMonsters = Rules.getFieldMonsters(state, 'npc');
            if (npcMonsters.length === 0) return null;
            npcMonsters.sort((a, b) => {
                const posScoreA = a.card.position === 'ATK' ? 1 : 0;
                const posScoreB = b.card.position === 'ATK' ? 1 : 0;
                if (posScoreB !== posScoreA) return posScoreB - posScoreA;
                return getEffAtk(state, b.card) - getEffAtk(state, a.card);
            });
            return npcMonsters[0].slot;
        }
        if (card.effectType === 'buff_def') {
            const npcMonsters = Rules.getFieldMonsters(state, 'npc');
            if (npcMonsters.length === 0) return null;
            npcMonsters.sort((a, b) => {
                const posScoreA = a.card.position === 'DEF' ? 1 : 0;
                const posScoreB = b.card.position === 'DEF' ? 1 : 0;
                if (posScoreB !== posScoreA) return posScoreB - posScoreA;
                return getEffDef(state, b.card) - getEffDef(state, a.card);
            });
            return npcMonsters[0].slot;
        }
        if (card.effectType === 'destroy_monster') {
            const playerMonsters = Rules.getFieldMonsters(state, 'player');
            if (playerMonsters.length === 0) return null;
            playerMonsters.sort((a, b) => {
                const scoreA = a.card.faceDown
                    ? 1500
                    : (a.card.position === 'ATK' ? getEffAtk(state, a.card) : getEffDef(state, a.card));
                const scoreB = b.card.faceDown
                    ? 1500
                    : (b.card.position === 'ATK' ? getEffAtk(state, b.card) : getEffDef(state, b.card));
                return scoreB - scoreA;
            });
            return playerMonsters[0].slot;
        }
        return null;
    }

    function shouldNpcActivateSpell(state, card) {
        const Rules = root.CardDuel.Rules;
        const profile = getAiProfile(state);
        const npc = state.players.npc;

        if (card.effectType === 'damage_lp') return true;
        if (card.effectType === 'heal_lp') {
            if (profile === 'tactical') {
                return npc.lp <= npc.maxLp - Math.floor((card.value || 800) * 0.6);
            }
            return npc.lp < npc.maxLp || state.turnNumber >= 3;
        }
        if (card.effectType === 'buff_atk') {
            const npcMonsters = Rules.getFieldMonsters(state, 'npc');
            if (npcMonsters.length === 0) return false;
            if (profile === 'aggressive') {
                return npcMonsters.some(m => m.card.position === 'ATK');
            }
            return true;
        }
        if (card.effectType === 'buff_def') {
            const npcMonsters = Rules.getFieldMonsters(state, 'npc');
            if (npcMonsters.length === 0) return false;
            return true;
        }
        if (card.effectType === 'extra_attack') {
            const npcMonsters = Rules.getFieldMonsters(state, 'npc');
            if (npcMonsters.length === 0) return false;
            if (state.turnNumber <= 1 && profile === 'tactical') return false;
            return npcMonsters.some(m => m.card.position === 'ATK');
        }
        if (card.effectType === 'destroy_monster') {
            const playerMonsters = Rules.getFieldMonsters(state, 'player');
            if (playerMonsters.length === 0) return false;
            if (profile === 'tactical') {
                const npcCount = Rules.getFieldMonsters(state, 'npc').length;
                const hasThreat = playerMonsters.some(m =>
                    (m.card.atk || 0) >= 1700 || (!m.card.faceDown && (m.card.def || 0) >= 1900)
                );
                return hasThreat || playerMonsters.length >= 2 || playerMonsters.length > npcCount;
            }
            return true;
        }
        if (card.effectType === 'destroy_field') {
            return Boolean(
                state.activeField &&
                state.activeField.card &&
                evaluateFieldScore(state, state.activeField.card) < 0
            );
        }
        return false;
    }

    function chooseNpcTrapToActivate(state, attackerSlot, targetSlot) {
        const Rules = root.CardDuel.Rules;
        const readyTraps = Rules.getReadyTraps(state, 'npc');
        if (readyTraps.length === 0) return null;

        const profile = getAiProfile(state);
        if (profile === 'balanced') {
            return readyTraps[0].slot;
        }

        const attacker = state.players.player.monsterZone[attackerSlot];
        const target = targetSlot !== null ? state.players.npc.monsterZone[targetSlot] : null;
        if (!attacker) return null;

        if (target) {
            const targetStat = target.position === 'ATK' ? getEffAtk(state, target) : getEffDef(state, target);
            const elemMatchup = Rules.getElementMatchup
                ? Rules.getElementMatchup(attacker.element, target.element)
                : { atkDelta: 0 };
            const effectiveAttackerAtk = Math.max(0, getEffAtk(state, attacker) + (elemMatchup.atkDelta || 0));
            if (effectiveAttackerAtk < targetStat) {
                return null;
            }

            const debuffs = readyTraps
                .filter(t => t.card.effectType === 'debuff_attacker' && effectiveAttackerAtk - (t.card.value || 0) < targetStat)
                .sort((a, b) => (a.card.value || 0) - (b.card.value || 0));
            if (debuffs.length > 0) {
                return debuffs[0].slot;
            }
        }

        const priorityOrder = (target === null || attacker.atk >= 1700)
            ? ['negate_and_destroy', 'reflect_damage', 'negate_attack', 'debuff_attacker']
            : ['reflect_damage', 'negate_attack', 'debuff_attacker', 'negate_and_destroy'];

        for (let i = 0; i < priorityOrder.length; i++) {
            const type = priorityOrder[i];
            const matches = readyTraps
                .filter(t => t.card.effectType === type)
                .sort((a, b) => (b.card.value || 0) - (a.card.value || 0));
            if (matches.length > 0) {
                return matches[0].slot;
            }
        }

        return readyTraps[0].slot;
    }

    function pickNextSpellAction(state) {
        const Rules = root.CardDuel.Rules;
        const npc = state.players.npc;

        for (let i = 0; i < npc.hand.length; i++) {
            const card = npc.hand[i];
            if ((card.type === 'spell' || card.type === 'equip') && Rules.canActivateSpell(state, 'npc', 'hand', i).ok) {
                if (shouldNpcActivateSpell(state, card)) {
                    return { source: 'hand', index: i, card };
                }
            }
        }

        for (let i = 0; i < npc.spellTrapZone.length; i++) {
            const card = npc.spellTrapZone[i];
            if (card && (card.type === 'spell' || card.type === 'equip') && Rules.canActivateSpell(state, 'npc', 'field', i).ok) {
                if (shouldNpcActivateSpell(state, card)) {
                    return { source: 'field', index: i, card };
                }
            }
        }

        return null;
    }

    function pickBestAttack(state, ignorePhase = false) {
        const Rules = root.CardDuel.Rules;
        const npcMonsters = Rules.getFieldMonsters(state, 'npc').filter(m => {
            if (!ignorePhase) {
                return Rules.canAttackWith(state, 'npc', m.slot).ok;
            }
            const maxAtk = Rules.getMaxAttacksPerTurn ? Rules.getMaxAttacksPerTurn(state, m.card) : 1;
            const used = typeof m.card.attacksUsedThisTurn === 'number'
                ? m.card.attacksUsedThisTurn
                : (m.card.hasAttacked ? 1 : 0);
            return m.card.position === 'ATK' && used < maxAtk;
        });
        if (npcMonsters.length === 0) return null;

        const playerMonsters = Rules.getFieldMonsters(state, 'player');

        // Campo vazio: ataque direto com o mais forte primeiro
        if (playerMonsters.length === 0) {
            npcMonsters.sort((a, b) => b.card.atk - a.card.atk);
            return { attackerSlot: npcMonsters[0].slot, targetSlot: null };
        }

        // Procura melhor ataque vantajoso entre todos os atacantes disponíveis
        const profile = getAiProfile(state);
        let bestMove = null;
        let bestScore = -Infinity;

        for (let i = 0; i < npcMonsters.length; i++) {
            const attacker = npcMonsters[i];
            const battleWinBonus =
                attacker.card.specialEffect && attacker.card.specialEffect.trigger === 'on_battle_win'
                    ? 150
                    : 0;
            const hasPiercing = Rules.hasPassiveEffect && Rules.hasPassiveEffect(attacker.card, 'piercing');

            for (let j = 0; j < playerMonsters.length; j++) {
                const target = playerMonsters[j];
                let targetPenalty = 0;
                let elemBonus = 0;
                const attackerEffAtk = getEffAtk(state, attacker.card);
                let effectiveAtk = attackerEffAtk;

                if (!target.card.faceDown) {
                    const matchup = Rules.getElementMatchup
                        ? Rules.getElementMatchup(attacker.card.element, target.card.element)
                        : { status: 'neutral', atkDelta: 0, recoilDamage: 0 };
                    effectiveAtk = Math.max(0, attackerEffAtk + (matchup.atkDelta || 0));
                    if (matchup.recoilDamage > 0) {
                        if (state.players.npc.lp <= matchup.recoilDamage) {
                            continue;
                        }
                        targetPenalty += Math.round(matchup.recoilDamage * 1.2);
                    } else if (matchup.status === 'advantage') {
                        elemBonus += 180;
                    }

                    if (Rules.hasActiveShield && Rules.hasActiveShield(target.card)) {
                        targetPenalty += 350;
                    }
                    if (
                        profile === 'tactical' &&
                        target.card.specialEffect &&
                        target.card.specialEffect.trigger === 'on_destroy' &&
                        ['destroy_strongest_enemy', 'damage_lp', 'draw_cards'].includes(target.card.specialEffect.action)
                    ) {
                        targetPenalty += 220;
                    }
                }

                if (target.card.position === 'ATK') {
                    const targetEffAtk = getEffAtk(state, target.card);
                    if (effectiveAtk > targetEffAtk) {
                        const score = 1000 + (effectiveAtk - targetEffAtk) + targetEffAtk + battleWinBonus + elemBonus - targetPenalty;
                        if (score > bestScore) {
                            bestScore = score;
                            bestMove = { attackerSlot: attacker.slot, targetSlot: target.slot };
                        }
                    } else if (effectiveAtk === targetEffAtk && npcMonsters.length > 1) {
                        const score = 200 + targetEffAtk + elemBonus - targetPenalty;
                        if (score > bestScore) {
                            bestScore = score;
                            bestMove = { attackerSlot: attacker.slot, targetSlot: target.slot };
                        }
                    }
                } else if (target.card.faceDown) {
                    if (attackerEffAtk >= 1500) {
                        const score = 450 + Math.floor(attackerEffAtk * 0.1);
                        if (score > bestScore) {
                            bestScore = score;
                            bestMove = { attackerSlot: attacker.slot, targetSlot: target.slot };
                        }
                    }
                } else {
                    const targetEffDef = getEffDef(state, target.card);
                    if (effectiveAtk > targetEffDef) {
                        const pierceBonus = hasPiercing ? (effectiveAtk - targetEffDef) : 0;
                        const score = 500 + targetEffDef + pierceBonus + battleWinBonus + elemBonus - targetPenalty;
                        if (score > bestScore) {
                            bestScore = score;
                            bestMove = { attackerSlot: attacker.slot, targetSlot: target.slot };
                        }
                    }
                }
            }
        }

        return bestMove;
    }

    /**
     * Executa o turno completo do NPC com pausas curtas para legibilidade na interface.
     */
    async function runNpcTurn(state, callbacks = {}) {
        const Rules = root.CardDuel.Rules;
        const onUpdate = callbacks.onUpdate || function () {};
        const delay = callbacks.delay || defaultDelay;
        const isStale = callbacks.isStale || function () { return false; };
        const onAskPlayerTrap = callbacks.onAskPlayerTrap || null;
        const onAfterSummon = callbacks.onAfterSummon || function () {};
        const onAfterSet = callbacks.onAfterSet || function () {};
        const onBeforeSpell = callbacks.onBeforeSpell || null;
        const onAfterSpell = callbacks.onAfterSpell || function () {};
        const onBeforeField = callbacks.onBeforeField || null;
        const onAfterField = callbacks.onAfterField || function () {};
        const onBeforeAttack = callbacks.onBeforeAttack || null;
        const onAfterAttack = callbacks.onAfterAttack || null;
        const onNpcTwist = callbacks.onNpcTwist || null;
        const onAfterDraw = callbacks.onAfterDraw || null;
        const onSpecialEvents = callbacks.onSpecialEvents || null;

        if (state.winner || state.activePlayer !== 'npc') return;

        state.isBusy = true;
        onUpdate();

        await delay(550);
        if (isStale() || state.winner) return;

        // 0. Reviravolta (se disponível neste turno do NPC)
        if (Rules.canUseTwist(state, 'npc')) {
            const chosenTwist = chooseNpcTwistAction(state);
            if (!chosenTwist) {
                Rules.skipTwist(state, 'npc');
                onUpdate();
                await delay(450);
                if (isStale() || state.winner) return;
            } else if (onNpcTwist) {
                await onNpcTwist(chosenTwist);
                if (isStale() || state.winner) return;
            } else {
                Rules.resolveTwist(state, 'npc', chosenTwist);
                onUpdate();
                await delay(650);
                if (isStale() || state.winner) return;
            }
        }

        // 1. Invocar monstro (até 1 por turno, incluindo sacrifício para Nv. 2/3)
        const summonChoice = pickBestMonsterToSummon(state);
        const summonTributes = summonChoice && Array.isArray(summonChoice.tributeSlots) ? summonChoice.tributeSlots : [];
        if (summonChoice && Rules.canSummonMonster(state, 'npc', summonChoice.handIndex, summonTributes.length > 0 ? summonTributes : null).ok) {
            const summonRes = Rules.summonMonster(state, 'npc', summonChoice.handIndex, summonChoice.position, summonTributes);
            onUpdate();
            if (summonRes.ok) onAfterSummon(summonRes.slot);
            if (summonRes.ok && summonRes.specialEvents && summonRes.specialEvents.length > 0 && onSpecialEvents) {
                await onSpecialEvents(summonRes.specialEvents);
                if (isStale() || state.winner) return;
            }
            await delay(650);
            if (isStale() || state.winner) return;
        }

        // 1.5. Ativar Magia de Campo vantajosa (antes de calcular buffs/combate)
        const fieldChoice = pickBestFieldSpell(state);
        if (fieldChoice && Rules.activateFieldSpell) {
            if (onBeforeField) {
                await onBeforeField(fieldChoice.card);
                if (isStale() || state.winner) return;
            }
            const fieldRes = Rules.activateFieldSpell(state, 'npc', fieldChoice.handIndex);
            onUpdate();
            if (fieldRes.ok) onAfterField(fieldRes.card, fieldRes);
            await delay(650);
            if (isStale() || state.winner) return;
        }

        // 2. Ativar magias vantajosas
        let spellAction = pickNextSpellAction(state);
        let spellGuard = 0;
        while (spellAction && spellGuard < 10) {
            spellGuard += 1;
            const spellCard = spellAction.card;
            const targetSlot = findBestTargetForNpcSpell(state, spellCard);
            const previewSlot = spellAction.source === 'field'
                ? spellAction.index
                : (spellCard.type === 'equip' && Rules.findPreferredEquipSlot
                    ? Rules.findPreferredEquipSlot(state, 'npc', targetSlot)
                    : null);
            if (onBeforeSpell) {
                await onBeforeSpell(spellCard, targetSlot, previewSlot);
                if (isStale() || state.winner) return;
            }
            const spellRes = Rules.activateSpell(state, 'npc', spellAction.source, spellAction.index, targetSlot);
            onUpdate();
            if (!spellRes || !spellRes.ok) {
                break;
            }
            onAfterSpell(spellCard, targetSlot, spellRes);
            if (spellRes.specialEvents && spellRes.specialEvents.length > 0 && onSpecialEvents) {
                await onSpecialEvents(spellRes.specialEvents);
                if (isStale() || state.winner) return;
            }
            await delay(650);
            if (isStale() || state.winner) return;
            spellAction = pickNextSpellAction(state);
        }

        // 3. Mudar monstros em Defesa para Ataque se houver alvo vencível ou campo vazio
        const npcMonsters = Rules.getFieldMonsters(state, 'npc');
        const playerMonsters = Rules.getFieldMonsters(state, 'player');
        for (let i = 0; i < npcMonsters.length; i++) {
            const m = npcMonsters[i];
            if (m.card.position === 'DEF' && Rules.canChangePosition(state, 'npc', m.slot).ok) {
                const mAtk = getEffAtk(state, m.card);
                const canBeatAny = playerMonsters.length === 0 || playerMonsters.some(p => {
                    if (p.card.faceDown) return mAtk >= 1600;
                    return p.card.position === 'ATK'
                        ? mAtk > getEffAtk(state, p.card)
                        : mAtk > getEffDef(state, p.card);
                });
                if (canBeatAny) {
                    const posRes = Rules.changeMonsterPosition(state, 'npc', m.slot);
                    onUpdate();
                    if (posRes.ok && posRes.specialEvents && posRes.specialEvents.length > 0 && onSpecialEvents) {
                        await onSpecialEvents(posRes.specialEvents);
                        if (isStale() || state.winner) return;
                    }
                    await delay(550);
                    if (isStale() || state.winner) return;
                }
            }
        }

        // 4. Baixar Armadilha na zona de Magia/Armadilha
        const npc = state.players.npc;
        for (let i = npc.hand.length - 1; i >= 0; i--) {
            if (npc.hand[i].type === 'trap' && Rules.canSetSpellOrTrap(state, 'npc', i).ok) {
                const setRes = Rules.setSpellOrTrap(state, 'npc', i);
                onUpdate();
                if (setRes.ok) onAfterSet(setRes.slot);
                await delay(550);
                if (isStale() || state.winner) return;
            }
        }

        // 5. Fase de Batalha (a partir do Turno 2, se houver ataque favorável)
        if (Rules.canEnterBattlePhase(state, 'npc').ok && pickBestAttack(state, true)) {
            Rules.enterBattlePhase(state, 'npc');
            onUpdate();
            await delay(550);
            if (isStale() || state.winner) return;

            let move = pickBestAttack(state);
            while (move && !state.winner) {
                const attackerCard = state.players.npc.monsterZone[move.attackerSlot];
                const targetCard = move.targetSlot !== null
                    ? state.players.player.monsterZone[move.targetSlot]
                    : null;

                let chosenTrapSlot = null;
                const readyTraps = Rules.getReadyTraps(state, 'player');
                if (readyTraps.length > 0 && onAskPlayerTrap) {
                    chosenTrapSlot = await onAskPlayerTrap(attackerCard, targetCard, readyTraps);
                    if (isStale() || state.winner) return;
                }

                const trapCard = chosenTrapSlot !== null
                    ? state.players.player.spellTrapZone[chosenTrapSlot]
                    : null;

                if (onBeforeAttack) {
                    await onBeforeAttack(move.attackerSlot, move.targetSlot, trapCard, chosenTrapSlot);
                    if (isStale() || state.winner) return;
                }

                const preSnapshot = {
                    lp: {
                        player: state.players.player.lp,
                        npc: state.players.npc.lp
                    },
                    attackerCard: attackerCard ? { ...attackerCard } : null,
                    targetCard: targetCard ? { ...targetCard } : null,
                    targetWasFaceDown: Boolean(targetCard && targetCard.faceDown),
                    attackerExisted: Boolean(state.players.npc.monsterZone[move.attackerSlot]),
                    targetExisted: move.targetSlot !== null
                        ? Boolean(state.players.player.monsterZone[move.targetSlot])
                        : false
                };

                const atkRes = Rules.resolveAttack(state, 'npc', move.attackerSlot, move.targetSlot, chosenTrapSlot);
                onUpdate();
                if (onAfterAttack) {
                    await onAfterAttack(move.attackerSlot, move.targetSlot, preSnapshot, atkRes);
                    if (isStale() || state.winner) return;
                }
                if (atkRes.ok && atkRes.specialEvents && atkRes.specialEvents.length > 0 && onSpecialEvents) {
                    await onSpecialEvents(atkRes.specialEvents);
                    if (isStale() || state.winner) return;
                }
                await delay(700);
                if (isStale() || state.winner) return;

                move = pickBestAttack(state);
            }
        }

        // 6. Encerrar turno se o duelo não terminou
        if (!state.winner) {
            const endRes = Rules.endTurn(state);
            onUpdate();
            if (endRes && endRes.drawnBy && onAfterDraw && !isStale() && !state.winner) {
                await onAfterDraw(endRes.drawnBy, 1);
                if (isStale()) return;
            }
        }
        state.isBusy = false;
        onUpdate();
    }

    root.CardDuel.NpcAI = {
        runNpcTurn,
        pickBestMonsterToSummon,
        pickBestFieldSpell,
        evaluateFieldScore,
        pickBestAttack,
        chooseNpcTwistAction,
        chooseNpcTrapToActivate
    };
})();

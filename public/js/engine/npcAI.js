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

    function getHighestPlayerAtk(state) {
        const Rules = root.CardDuel.Rules;
        const playerMonsters = Rules.getFieldMonsters(state, 'player');
        let maxAtk = 0;
        for (let i = 0; i < playerMonsters.length; i++) {
            const m = playerMonsters[i].card;
            if (m.faceDown) continue;
            if (m.atk > maxAtk) {
                maxAtk = m.atk;
            }
        }
        if (Rules.isHandRevealed(state, 'player')) {
            const hand = state.players.player.hand || [];
            for (let i = 0; i < hand.length; i++) {
                const c = hand[i];
                if (c.type === 'monster' && c.atk > maxAtk) {
                    maxAtk = c.atk;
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

    function pickBestMonsterToSummon(state) {
        const Rules = root.CardDuel.Rules;
        const profile = getAiProfile(state);
        const npc = state.players.npc;
        const handMonsters = [];
        for (let i = 0; i < npc.hand.length; i++) {
            if (npc.hand[i].type === 'monster') {
                handMonsters.push({ index: i, card: npc.hand[i] });
            }
        }
        if (handMonsters.length === 0) return null;

        const byAtk = handMonsters.slice().sort((a, b) => b.card.atk - a.card.atk);
        const byDef = handMonsters.slice().sort((a, b) => b.card.def - a.card.def);
        const playerMaxAtk = getHighestPlayerAtk(state);
        const npcFieldCount = Rules.getFieldMonsters(state, 'npc').length;

        if (profile === 'aggressive') {
            let maxBuff = 0;
            for (let i = 0; i < npc.hand.length; i++) {
                const c = npc.hand[i];
                if (c.type === 'spell' && c.effectType === 'buff_atk' && (c.value || 0) > maxBuff) {
                    maxBuff = c.value;
                }
            }
            if (maxBuff > 0 && byAtk[0].card.atk + maxBuff > playerMaxAtk) {
                return { handIndex: byAtk[0].index, position: 'ATK' };
            }
        }

        if (
            profile === 'tactical' &&
            byDef[0].card.def >= 2000 &&
            byDef[0].card.def > byDef[0].card.atk &&
            (playerMaxAtk >= byAtk[0].card.atk || (npcFieldCount === 0 && state.turnNumber <= 2))
        ) {
            return { handIndex: byDef[0].index, position: 'DEF' };
        }

        if (playerMaxAtk > byAtk[0].card.atk && byDef[0].card.def >= playerMaxAtk) {
            return { handIndex: byDef[0].index, position: 'DEF' };
        }
        if (playerMaxAtk > byAtk[0].card.atk && byDef[0].card.def > byDef[0].card.atk) {
            return { handIndex: byDef[0].index, position: 'DEF' };
        }

        return { handIndex: byAtk[0].index, position: 'ATK' };
    }

    function findBestTargetForNpcSpell(state, card) {
        const Rules = root.CardDuel.Rules;
        if (card.effectType === 'buff_atk') {
            const npcMonsters = Rules.getFieldMonsters(state, 'npc');
            if (npcMonsters.length === 0) return null;
            npcMonsters.sort((a, b) => {
                const posScoreA = a.card.position === 'ATK' ? 1 : 0;
                const posScoreB = b.card.position === 'ATK' ? 1 : 0;
                if (posScoreB !== posScoreA) return posScoreB - posScoreA;
                return b.card.atk - a.card.atk;
            });
            return npcMonsters[0].slot;
        }
        if (card.effectType === 'destroy_monster') {
            const playerMonsters = Rules.getFieldMonsters(state, 'player');
            if (playerMonsters.length === 0) return null;
            playerMonsters.sort((a, b) => {
                const scoreA = a.card.faceDown ? 1500 : (a.card.position === 'ATK' ? a.card.atk : a.card.def);
                const scoreB = b.card.faceDown ? 1500 : (b.card.position === 'ATK' ? b.card.atk : b.card.def);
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
            const targetStat = target.position === 'ATK' ? target.atk : target.def;
            if (attacker.atk < targetStat) {
                return null;
            }

            const debuffs = readyTraps
                .filter(t => t.card.effectType === 'debuff_attacker' && attacker.atk - (t.card.value || 0) < targetStat)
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
            if (card.type === 'spell' && Rules.canActivateSpell(state, 'npc', 'hand', i).ok) {
                if (shouldNpcActivateSpell(state, card)) {
                    return { source: 'hand', index: i, card };
                }
            }
        }

        for (let i = 0; i < npc.spellTrapZone.length; i++) {
            const card = npc.spellTrapZone[i];
            if (card && card.type === 'spell' && Rules.canActivateSpell(state, 'npc', 'field', i).ok) {
                if (shouldNpcActivateSpell(state, card)) {
                    return { source: 'field', index: i, card };
                }
            }
        }

        return null;
    }

    function pickBestAttack(state, ignorePhase = false) {
        const Rules = root.CardDuel.Rules;
        const npcMonsters = Rules.getFieldMonsters(state, 'npc').filter(m =>
            ignorePhase
                ? (m.card.position === 'ATK' && !m.card.hasAttacked)
                : Rules.canAttackWith(state, 'npc', m.slot).ok
        );
        if (npcMonsters.length === 0) return null;

        const playerMonsters = Rules.getFieldMonsters(state, 'player');

        // Campo vazio: ataque direto com o mais forte primeiro
        if (playerMonsters.length === 0) {
            npcMonsters.sort((a, b) => b.card.atk - a.card.atk);
            return { attackerSlot: npcMonsters[0].slot, targetSlot: null };
        }

        // Procura melhor ataque vantajoso entre todos os atacantes disponíveis
        let bestMove = null;
        let bestScore = -Infinity;

        for (let i = 0; i < npcMonsters.length; i++) {
            const attacker = npcMonsters[i];
            for (let j = 0; j < playerMonsters.length; j++) {
                const target = playerMonsters[j];
                if (target.card.position === 'ATK') {
                    if (attacker.card.atk > target.card.atk) {
                        const score = 1000 + (attacker.card.atk - target.card.atk) + target.card.atk;
                        if (score > bestScore) {
                            bestScore = score;
                            bestMove = { attackerSlot: attacker.slot, targetSlot: target.slot };
                        }
                    } else if (attacker.card.atk === target.card.atk && npcMonsters.length > 1) {
                        const score = 200 + target.card.atk;
                        if (score > bestScore) {
                            bestScore = score;
                            bestMove = { attackerSlot: attacker.slot, targetSlot: target.slot };
                        }
                    }
                } else if (target.card.faceDown) {
                    if (attacker.card.atk >= 1500) {
                        const score = 450 + Math.floor(attacker.card.atk * 0.1);
                        if (score > bestScore) {
                            bestScore = score;
                            bestMove = { attackerSlot: attacker.slot, targetSlot: target.slot };
                        }
                    }
                } else {
                    if (attacker.card.atk > target.card.def) {
                        const score = 500 + target.card.def;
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
        const onBeforeAttack = callbacks.onBeforeAttack || null;
        const onAfterAttack = callbacks.onAfterAttack || null;
        const onNpcTwist = callbacks.onNpcTwist || null;
        const onAfterDraw = callbacks.onAfterDraw || null;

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

        // 1. Invocar monstro (até 1 por turno)
        const summonChoice = pickBestMonsterToSummon(state);
        if (summonChoice && Rules.canSummonMonster(state, 'npc', summonChoice.handIndex).ok) {
            const summonRes = Rules.summonMonster(state, 'npc', summonChoice.handIndex, summonChoice.position);
            onUpdate();
            if (summonRes.ok) onAfterSummon(summonRes.slot);
            await delay(650);
            if (isStale() || state.winner) return;
        }

        // 2. Ativar magias vantajosas
        let spellAction = pickNextSpellAction(state);
        while (spellAction) {
            const spellCard = spellAction.card;
            const targetSlot = findBestTargetForNpcSpell(state, spellCard);
            if (onBeforeSpell) {
                await onBeforeSpell(spellCard, targetSlot);
                if (isStale() || state.winner) return;
            }
            const spellRes = Rules.activateSpell(state, 'npc', spellAction.source, spellAction.index, targetSlot);
            onUpdate();
            if (spellRes.ok) onAfterSpell(spellCard, targetSlot);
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
                const canBeatAny = playerMonsters.length === 0 || playerMonsters.some(p => {
                    if (p.card.faceDown) return m.card.atk >= 1600;
                    return p.card.position === 'ATK' ? m.card.atk > p.card.atk : m.card.atk > p.card.def;
                });
                if (canBeatAny) {
                    Rules.changeMonsterPosition(state, 'npc', m.slot);
                    onUpdate();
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
        pickBestAttack,
        chooseNpcTwistAction,
        chooseNpcTrapToActivate
    };
})();

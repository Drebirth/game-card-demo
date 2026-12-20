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

    function getEquipTargetDisplay(state, equipCard, equipOwner) {
        const Rules = root.CardDuel.Rules;
        if (!state || !equipCard || equipCard.type !== 'equip' || equipCard.faceDown || !equipCard.equippedTo) {
            return null;
        }
        const resolved = Rules && Rules.getEquippedMonster ? Rules.getEquippedMonster(state, equipCard) : null;
        if (!resolved || !resolved.card) return null;
        const hiddenFromPlayer = resolved.ownerKey === 'npc' && resolved.card.faceDown;
        return {
            ownerKey: resolved.ownerKey,
            slot: resolved.slot,
            label: hiddenFromPlayer ? `Monstro M${resolved.slot + 1}` : resolved.card.name,
            hidden: hiddenFromPlayer
        };
    }

    let lastRenderedDuelId = null;
    const lastDeckCounts = { player: null, npc: null };
    const deckDrawTimers = { player: null, npc: null };

    function renderDeckPile(ownerKey, count) {
        const pileEl = document.getElementById(`${ownerKey}-deck-pile`);
        const countEl = document.getElementById(`${ownerKey}-deck-pile-count`);
        const captionEl = document.getElementById(`${ownerKey}-deck-pile-caption`);

        if (countEl) {
            countEl.textContent = String(count);
        }
        if (captionEl) {
            captionEl.textContent = count === 0 ? 'vazio' : (count === 1 ? 'carta' : 'cartas');
        }
        if (!pileEl) return;

        pileEl.title = `Baralho: ${count} carta(s) restante(s)`;
        pileEl.dataset.stack = count === 0 ? '0' : count <= 3 ? '1' : count <= 9 ? '2' : '3';
        pileEl.classList.toggle('is-empty', count === 0);
        pileEl.classList.toggle('is-low', count > 0 && count <= 3);

        const prev = lastDeckCounts[ownerKey];
        if (prev !== null && count < prev) {
            pileEl.classList.remove('is-drawing');
            if (typeof pileEl.offsetWidth === 'number') {
                void pileEl.offsetWidth;
            }
            pileEl.classList.add('is-drawing');
            if (deckDrawTimers[ownerKey]) {
                clearTimeout(deckDrawTimers[ownerKey]);
            }
            deckDrawTimers[ownerKey] = setTimeout(() => {
                pileEl.classList.remove('is-drawing');
                deckDrawTimers[ownerKey] = null;
            }, 360);
        }
        lastDeckCounts[ownerKey] = count;
    }

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = text;
        return node;
    }

    function appendCardFrontContent(targetEl, card, opts, state = null) {
        const cardsApi = root.CardDuel.Cards;
        const Rules = root.CardDuel.Rules;
        const specialMeta = (cardsApi && cardsApi.SPECIAL_EFFECT_META) || null;
        const header = el('div', 'card-header');
        header.appendChild(el('span', 'card-type-dot', TYPE_LABELS[card.type] || card.type));

        if (card.type === 'monster' || card.type === 'field') {
            const badges = el('span', 'card-header-badges');
            const elemMeta = cardsApi && cardsApi.getElementMeta
                ? cardsApi.getElementMeta(card.element)
                : { code: card.element || 'neutral', label: card.element || 'Neutro', icon: '⚪' };
            const elemBadge = el('span', 'card-element-badge element-' + elemMeta.code, elemMeta.icon);
            elemBadge.title = 'Elemento: ' + elemMeta.label;
            badges.appendChild(elemBadge);

            if (card.type === 'monster' && card.specialEffect) {
                const tMeta = specialMeta && specialMeta.triggers[card.specialEffect.trigger];
                const isActiveShield = card.specialEffect.action === 'shield_once' && !card.shieldUsed && opts.location === 'monster';
                const spBadge = el(
                    'span',
                    'card-special-badge' + (isActiveShield ? ' is-shield' : ''),
                    isActiveShield ? '🛡️' : ((tMeta && tMeta.icon) || '✦')
                );
                if (cardsApi && cardsApi.formatSpecialEffect) {
                    spBadge.title = cardsApi.formatSpecialEffect(card.specialEffect, card) || 'Efeito Especial';
                }
                badges.appendChild(spBadge);
            }
            if (card.type === 'monster' && opts.location === 'monster') {
                if (state && Rules && Rules.getEquipModifierForMonster) {
                    const eqMod = Rules.getEquipModifierForMonster(state, card);
                    if (eqMod && eqMod.equips && eqMod.equips.length > 0) {
                        const eqCount = eqMod.equips.length;
                        const eqBadge = el('span', 'card-equip-badge', eqCount > 1 ? `🔗${eqCount}` : '🔗');
                        const names = eqMod.equips.map(e => e.card.name).join(', ');
                        eqBadge.title = `Equipado com: ${names}`;
                        badges.appendChild(eqBadge);
                    }
                }
                const posBadge = el('span', 'card-pos-badge' + (card.position === 'DEF' ? ' is-def' : ''), card.position);
                badges.appendChild(posBadge);
            }
            if (badges.childNodes.length > 0) {
                header.appendChild(badges);
            }
        } else if (card.type === 'equip' && opts.location === 'spellTrap' && !card.faceDown) {
            const badges = el('span', 'card-header-badges');
            const eqBadge = el('span', 'card-equip-badge', '🔗');
            const targetInfo = getEquipTargetDisplay(state, card, opts.owner);
            eqBadge.title = targetInfo ? `Vinculada a: ${targetInfo.label}` : 'Magia de Equipamento ativa';
            badges.appendChild(eqBadge);
            header.appendChild(badges);
        }
        targetEl.appendChild(header);

        if (card.imageUrl) {
            const img = el('img', 'card-art');
            img.src = card.imageUrl;
            img.alt = card.name;
            targetEl.appendChild(img);
        } else {
            targetEl.appendChild(el('div', 'card-icon', card.icon));
        }
        targetEl.appendChild(el('div', 'card-name', card.name));

        if (card.type === 'monster') {
            const showFieldMod = Boolean(state && opts.location === 'monster' && Rules && Rules.getEffectiveMonsterStats);
            const eff = showFieldMod
                ? Rules.getEffectiveMonsterStats(state, card)
                : { atk: card.atk, def: card.def, fieldMod: { status: 'neutral', atkDelta: 0, defDelta: 0 }, totalMod: { status: 'neutral', atkDelta: 0, defDelta: 0 } };
            const totalMod = eff.totalMod || eff.fieldMod || { status: 'neutral', atkDelta: 0, defDelta: 0 };
            const atkStatus = totalMod.atkDelta > 0 ? 'buff' : (totalMod.atkDelta < 0 ? 'debuff' : 'neutral');
            const defStatus = totalMod.defDelta > 0 ? 'buff' : (totalMod.defDelta < 0 ? 'debuff' : 'neutral');
            const atkArrow = atkStatus === 'buff' ? '▲' : (atkStatus === 'debuff' ? '▼' : '');
            const defArrow = defStatus === 'buff' ? '▲' : (defStatus === 'debuff' ? '▼' : '');

            const stats = el('div', 'card-stats');
            const atkSpan = el('span', 'stat-atk' + (atkStatus !== 'neutral' ? ' is-field-' + atkStatus : ''));
            atkSpan.appendChild(el('span', 'stat-prefix', 'ATK '));
            atkSpan.appendChild(document.createTextNode(String(eff.atk) + atkArrow));
            const defSpan = el('span', 'stat-def' + (defStatus !== 'neutral' ? ' is-field-' + defStatus : ''));
            defSpan.appendChild(el('span', 'stat-prefix', 'DEF '));
            defSpan.appendChild(document.createTextNode(String(eff.def) + defArrow));
            stats.appendChild(atkSpan);
            stats.appendChild(defSpan);
            targetEl.appendChild(stats);
        } else if (card.type === 'equip') {
            const targetInfo = opts.location === 'spellTrap' && !card.faceDown
                ? getEquipTargetDisplay(state, card, opts.owner)
                : null;
            if (targetInfo) {
                targetEl.appendChild(el('div', 'card-equip-link-chip', `🔗 ${targetInfo.label}`));
            } else {
                const shortText = cardsApi && cardsApi.formatEquipEffect
                    ? cardsApi.formatEquipEffect(card)
                    : card.desc;
                targetEl.appendChild(el('div', 'card-short-desc', shortText || card.desc));
            }
        } else {
            const shortText = card.type === 'field' && cardsApi && cardsApi.formatFieldEffect
                ? cardsApi.formatFieldEffect(card)
                : card.desc;
            targetEl.appendChild(el('div', 'card-short-desc', shortText || card.desc));
        }
    }

    function applyCardStateClasses(cardEl, opts) {
        if (opts.isSelected) cardEl.classList.add('is-selected');
        if (opts.isTargetable) {
            cardEl.classList.add('is-targetable');
            if (opts.elementMatchup === 'advantage' || opts.elementMatchup === 'disadvantage') {
                cardEl.classList.add('is-elem-' + opts.elementMatchup);
            }
        }
        if (opts.isSpellTarget) cardEl.classList.add('is-spell-target');
        if (opts.isReadyAttacker) cardEl.classList.add('is-ready-attacker');
        if (opts.isExhausted) cardEl.classList.add('is-exhausted');
    }

    function buildCardElement(card, options, state = null) {
        const opts = options || {};
        const cardEl = el('div', 'card');
        cardEl.dataset.owner = opts.owner;
        cardEl.dataset.location = opts.location;
        cardEl.dataset.index = String(opts.index);
        if (card.type === 'monster') {
            cardEl.dataset.position = card.position || 'ATK';
        }
        applyCardStateClasses(cardEl, opts);

        const isDefenseMonster = opts.location === 'monster' && card.position === 'DEF';

        if (isDefenseMonster && card.faceDown) {
            if (opts.owner === 'npc') {
                cardEl.classList.add('card-facedown', 'card-defense-facedown');
                cardEl.appendChild(el('div', 'card-facedown-emblem', '🛡️'));
                cardEl.appendChild(el('div', 'card-facedown-label', 'Defesa'));

                const wrap = el('div', 'card-defense-wrap');
                wrap.appendChild(cardEl);
                return wrap;
            }

            cardEl.classList.add('card-monster', 'card-defense-peek');
            if (card.specialEffect) {
                cardEl.classList.add('card-has-special');
            }

            const frontFace = el('div', 'card-front-face');
            appendCardFrontContent(frontFace, card, opts, state);
            cardEl.appendChild(frontFace);

            const backFace = el('div', 'card-back-face');
            backFace.appendChild(el('div', 'card-facedown-emblem', '🛡️'));
            backFace.appendChild(el('div', 'card-facedown-label', 'Defesa'));
            cardEl.appendChild(backFace);

            const wrap = el('div', 'card-defense-wrap is-peekable');
            wrap.appendChild(cardEl);
            return wrap;
        }

        if (card.faceDown && opts.location !== 'monster') {
            if (opts.owner === 'npc') {
                cardEl.classList.add('card-facedown');
                cardEl.appendChild(el('div', 'card-facedown-emblem', '✦'));
                cardEl.appendChild(el('div', 'card-facedown-label', 'Baixada'));
                return cardEl;
            }

            if (opts.owner === 'player') {
                cardEl.classList.add('card-facedown');
                const downIcon = card.type === 'trap' ? '🔮' : (card.type === 'equip' ? '🔗' : '📜');
                cardEl.appendChild(el('div', 'card-facedown-emblem', downIcon));
                cardEl.appendChild(el('div', 'card-facedown-label', card.name));
                return cardEl;
            }
        }

        cardEl.classList.add('card-' + card.type);
        if (card.type === 'monster' && card.specialEffect) {
            cardEl.classList.add('card-has-special');
        }
        if (card.type === 'equip' && opts.location === 'spellTrap' && !card.faceDown) {
            const targetInfo = getEquipTargetDisplay(state, card, opts.owner);
            if (targetInfo) {
                cardEl.dataset.equipTargetOwner = targetInfo.ownerKey;
                cardEl.dataset.equipTargetSlot = String(targetInfo.slot);
            }
        }
        appendCardFrontContent(cardEl, card, opts, state);

        if (isDefenseMonster) {
            const wrap = el('div', 'card-defense-wrap');
            wrap.appendChild(cardEl);
            return wrap;
        }

        return cardEl;
    }

    function renderZone(containerId, state, ownerKey, zoneKey, emptyLabel) {
        const container = document.getElementById(containerId);
        if (!container) return;

        const Rules = root.CardDuel.Rules;
        const zone = zoneKey === 'monster'
            ? state.players[ownerKey].monsterZone
            : state.players[ownerKey].spellTrapZone;

        const isBattle = state.activePlayer === 'player' && state.phase === 'BATTLE';
        const hasAttackerSelected = state.selectedAttackerSlot !== null;
        const pendingSpell = state.pendingSpellAction;

        container.innerHTML = '';

        if (zoneKey === 'monster' && ownerKey === 'npc') {
            const isDirectReady =
                isBattle &&
                hasAttackerSelected &&
                !state.isBusy &&
                Rules.getFieldMonsters(state, 'npc').length === 0;
            container.classList.toggle('is-direct-target', isDirectReady);
        }

        for (let i = 0; i < zone.length; i++) {
            const slotEl = el('div', 'zone-slot');
            slotEl.dataset.owner = ownerKey;
            slotEl.dataset.location = zoneKey;
            slotEl.dataset.index = String(i);

            const card = zone[i];
            if (!card) {
                const placeholder = el('span', 'slot-placeholder');
                placeholder.appendChild(el('span', 'slot-label-full', emptyLabel));
                placeholder.appendChild(
                    el('span', 'slot-label-short', zoneKey === 'monster' ? 'M' + (i + 1) : 'M/A')
                );
                slotEl.appendChild(placeholder);
            } else {
                slotEl.classList.add('is-occupied');

                const isSelected =
                    ownerKey === 'player' &&
                    zoneKey === 'monster' &&
                    state.selectedAttackerSlot === i;

                const isTargetable =
                    ownerKey === 'npc' &&
                    zoneKey === 'monster' &&
                    isBattle &&
                    hasAttackerSelected &&
                    !state.isBusy;

                const isSpellTarget =
                    Boolean(pendingSpell) &&
                    zoneKey === 'monster' &&
                    ((pendingSpell.card.needsTarget === 'ally_monster' && ownerKey === 'player') ||
                        (pendingSpell.card.needsTarget === 'enemy_monster' && ownerKey === 'npc'));

                const isReadyAttacker =
                    ownerKey === 'player' &&
                    zoneKey === 'monster' &&
                    isBattle &&
                    !state.isBusy &&
                    Rules.canAttackWith(state, 'player', i).ok;

                const isExhausted =
                    zoneKey === 'monster' &&
                    state.phase === 'BATTLE' &&
                    state.activePlayer === ownerKey &&
                    card.hasAttacked;

                let elementMatchup = null;
                if (isTargetable && !card.faceDown) {
                    const selAttacker = state.players.player.monsterZone[state.selectedAttackerSlot];
                    if (selAttacker && Rules.getElementMatchup) {
                        elementMatchup = Rules.getElementMatchup(selAttacker.element, card.element).status;
                    }
                }

                const cardNode = buildCardElement(card, {
                    owner: ownerKey,
                    location: zoneKey,
                    index: i,
                    isSelected,
                    isTargetable,
                    elementMatchup,
                    isSpellTarget,
                    isReadyAttacker,
                    isExhausted
                }, state);
                slotEl.appendChild(cardNode);

                if (zoneKey === 'spellTrap' && card.type === 'equip' && !card.faceDown) {
                    const targetInfo = getEquipTargetDisplay(state, card, ownerKey);
                    if (targetInfo) {
                        slotEl.dataset.equipTargetOwner = targetInfo.ownerKey;
                        slotEl.dataset.equipTargetSlot = String(targetInfo.slot);
                    }
                } else if (zoneKey === 'monster' && Rules && Rules.getEquipModifierForMonster) {
                    const eqMod = Rules.getEquipModifierForMonster(state, card);
                    if (eqMod && eqMod.equips && eqMod.equips.length > 0) {
                        slotEl.dataset.hasEquip = 'true';
                    }
                }

                if (elementMatchup === 'advantage' || elementMatchup === 'disadvantage') {
                    const chip = el(
                        'span',
                        'target-matchup-chip is-' + elementMatchup,
                        elementMatchup === 'advantage' ? '▲ +300' : '▼ -300 / -300 PV'
                    );
                    slotEl.appendChild(chip);
                }
            }

            container.appendChild(slotEl);
        }
    }

    function renderHands(state) {
        const Rules = root.CardDuel.Rules;
        const npcRevealed = Rules.isHandRevealed(state, 'npc');
        const playerRevealed = Rules.isHandRevealed(state, 'player');

        const npcBadge = document.getElementById('npc-hand-revealed-badge');
        if (npcBadge) {
            npcBadge.classList.toggle('hidden', !npcRevealed);
            if (npcRevealed) {
                const left = (state.players.npc.handRevealedUntilTurn - state.turnNumber) + 1;
                npcBadge.textContent = state.mode === 'p2p'
                    ? `👁️ Mão do Oponente revelada (${left}T)`
                    : `👁️ Mão do NPC revelada (${left}T)`;
            }
        }

        const npcHandEl = document.getElementById('npc-hand');
        if (npcHandEl) {
            npcHandEl.innerHTML = '';
            npcHandEl.classList.toggle('is-revealed', npcRevealed);
            const npcHand = state.players.npc.hand;
            for (let i = 0; i < npcHand.length; i++) {
                if (npcRevealed) {
                    const card = npcHand[i];
                    const mini = el('div', 'card npc-revealed-card card-' + card.type);
                    mini.dataset.owner = 'npc';
                    mini.dataset.location = 'hand';
                    mini.dataset.index = String(i);
                    mini.appendChild(el('div', 'npc-rev-icon', card.icon));
                    mini.appendChild(el('div', 'npc-rev-name', card.name));
                    const metaText = card.type === 'monster'
                        ? card.atk + '/' + card.def
                        : (TYPE_LABELS[card.type] || card.type);
                    mini.appendChild(el('div', 'npc-rev-meta', metaText));
                    npcHandEl.appendChild(mini);
                } else {
                    npcHandEl.appendChild(el('div', 'npc-mini-back', '✦'));
                }
            }
        }

        const playerBadge = document.getElementById('player-hand-revealed-badge');
        if (playerBadge) {
            playerBadge.classList.toggle('hidden', !playerRevealed);
            if (playerRevealed) {
                const left = (state.players.player.handRevealedUntilTurn - state.turnNumber) + 1;
                playerBadge.textContent = state.mode === 'p2p'
                    ? `👁️ Mão revelada ao Oponente (${left}T)`
                    : `👁️ Mão revelada ao NPC (${left}T)`;
            }
        }

        const playerHandEl = document.getElementById('player-hand');
        if (playerHandEl) {
            playerHandEl.innerHTML = '';
            playerHandEl.classList.toggle('is-hand-revealed', playerRevealed);
            const hand = state.players.player.hand;
            for (let i = 0; i < hand.length; i++) {
                const cardNode = buildCardElement(hand[i], {
                    owner: 'player',
                    location: 'hand',
                    index: i
                }, state);
                playerHandEl.appendChild(cardNode);
            }
        }
    }

    function renderHuds(state) {
        const npc = state.players.npc;
        const player = state.players.player;

        if (lastRenderedDuelId !== state.duelId) {
            lastRenderedDuelId = state.duelId;
            lastDeckCounts.player = null;
            lastDeckCounts.npc = null;
        }

        const npcDeckLen = (npc.deck || []).length;
        const playerDeckLen = (player.deck || []).length;

        document.getElementById('npc-avatar').textContent = state.npcProfile.avatar;
        document.getElementById('npc-name').textContent = npc.name;
        document.getElementById('npc-title').textContent = state.npcProfile.title;
        const npcLpPct = Math.max(0, Math.min(100, (npc.lp / npc.maxLp) * 100)) + '%';
        document.getElementById('npc-lp-value').textContent = String(npc.lp);
        const npcLpMax = document.getElementById('npc-lp-max');
        if (npcLpMax) npcLpMax.textContent = '/ ' + npc.maxLp + ' PV';
        document.getElementById('npc-lp-bar').style.width = npcLpPct;
        const npcTrail = document.getElementById('npc-lp-trail');
        if (npcTrail) npcTrail.style.width = npcLpPct;
        document.getElementById('npc-hand-count').textContent = String(npc.hand.length);
        document.getElementById('npc-deck-count').textContent = String(npcDeckLen);
        document.getElementById('npc-grave-count').textContent = String(npc.graveyard.length);
        renderDeckPile('npc', npcDeckLen);

        const playerLpPct = Math.max(0, Math.min(100, (player.lp / player.maxLp) * 100)) + '%';
        document.getElementById('player-name').textContent = player.name;
        document.getElementById('player-lp-value').textContent = String(player.lp);
        const playerLpMax = document.getElementById('player-lp-max');
        if (playerLpMax) playerLpMax.textContent = '/ ' + player.maxLp + ' PV';
        document.getElementById('player-lp-bar').style.width = playerLpPct;
        const playerTrail = document.getElementById('player-lp-trail');
        if (playerTrail) playerTrail.style.width = playerLpPct;
        document.getElementById('player-deck-count').textContent = String(playerDeckLen);
        document.getElementById('player-hand-count').textContent = String(player.hand.length);
        document.getElementById('player-grave-count').textContent = String(player.graveyard.length);
        renderDeckPile('player', playerDeckLen);
    }

    function getHintMessage(state) {
        if (state.winner) {
            return state.winReason;
        }
        if (state.mode === 'p2p' && state.pvp) {
            if (!state.pvp.opponentConnected) {
                return 'Oponente desconectou — aguardando reconexão (30s)...';
            }
            if (state.pvp.awaitingTrap) {
                return 'Aguardando decisão de Armadilha do defensor...';
            }
            if (state.pvp.awaitingGraveyard) {
                return 'Aguardando escolha de carta do cemitério na Reviravolta...';
            }
        }
        if (state.isBusy || state.activePlayer !== 'player') {
            return state.mode === 'p2p'
                ? state.players.npc.name + ' está pensando e executando sua jogada...'
                : state.players.npc.name + ' está pensando e executando suas jogadas...';
        }
        if (state.pendingSpellAction) {
            const pendingCard = state.pendingSpellAction.card;
            const kindLabel = pendingCard.type === 'equip' ? 'Equipamento' : 'Magia';
            const targetDesc = pendingCard.needsTarget === 'ally_monster'
                ? 'um monstro seu no campo'
                : 'um monstro inimigo no campo';
            return kindLabel + ' "' + pendingCard.name + '" pronto: clique em ' + targetDesc + '.';
        }
        if (state.phase === 'BATTLE') {
            if (state.selectedAttackerSlot !== null) {
                const attacker = state.players.player.monsterZone[state.selectedAttackerSlot];
                const hasEnemyMonsters = root.CardDuel.Rules.getFieldMonsters(state, 'npc').length > 0;
                return hasEnemyMonsters
                    ? attacker.name + ' selecionado: clique em um monstro inimigo para atacar.'
                    : attacker.name + ' selecionado: campo inimigo vazio! Clique em "Ataque Direto".';
            }
            return 'Fase de Batalha: clique em um monstro seu em modo ATK para atacar ou encerre o turno.';
        }
        if (state.turnNumber === 1) {
            return 'Turno 1: invoque 1 monstro, use Magias ou baixe Armadilhas (sem ataques neste turno).';
        }
        if (root.CardDuel.Rules.canUseTwist(state, 'player')) {
            return '🎲 Reviravolta disponível! Clique em "Reviravolta!" ou jogue normalmente na Fase Principal.';
        }
        return 'Fase Principal: jogue cartas da mão, mude posições ou avance para a Fase de Batalha.';
    }

    function renderControls(state) {
        const Rules = root.CardDuel.Rules;

        document.getElementById('turn-badge').textContent = 'Turno ' + state.turnNumber;
        const phaseBadge = document.getElementById('phase-badge');
        phaseBadge.textContent = state.phase === 'BATTLE' ? 'Fase de Batalha' : 'Fase Principal';
        phaseBadge.classList.toggle('is-battle', state.phase === 'BATTLE');

        const twistBadge = document.getElementById('twist-badge');
        if (twistBadge) {
            const isTwistNow = Boolean(state.twist && state.twist.available);
            twistBadge.classList.toggle('is-active', isTwistNow);
            twistBadge.textContent = isTwistNow
                ? '🎲 Reviravolta AGORA!'
                : '🎲 Reviravolta em ' + Rules.getTurnsUntilNextTwist(state) + 'T';
        }

        const statusPill = document.getElementById('turn-status-pill');
        const isP2p = state.mode === 'p2p';
        const isPlayerTurn = state.activePlayer === 'player';
        statusPill.textContent = isPlayerTurn ? 'SEU TURNO' : (isP2p ? 'TURNO DO OPONENTE' : 'TURNO DO NPC');
        statusPill.classList.toggle('is-player', isPlayerTurn);
        statusPill.classList.toggle('is-npc', !isPlayerTurn);

        const pvpBadge = document.getElementById('pvp-room-badge');
        if (pvpBadge) {
            const showRoom = isP2p && state.pvp && state.pvp.roomCode;
            pvpBadge.classList.toggle('hidden', !showRoom);
            if (showRoom) {
                pvpBadge.textContent = state.pvp.opponentConnected === false
                    ? `🌐 Sala ${state.pvp.roomCode} • Reconectando`
                    : `🌐 Sala ${state.pvp.roomCode}`;
            }
        }

        const btnNewDuel = document.getElementById('btn-new-duel');
        if (btnNewDuel) {
            btnNewDuel.classList.toggle('hidden', isP2p);
        }
        const btnConcede = document.getElementById('btn-concede-duel');
        if (btnConcede) {
            btnConcede.classList.toggle('hidden', !isP2p || Boolean(state.winner));
        }

        document.getElementById('action-hint').textContent = getHintMessage(state);

        const btnTwist = document.getElementById('btn-open-twist');
        const btnBattle = document.getElementById('btn-battle-phase');
        const btnDirect = document.getElementById('btn-direct-attack');
        const btnCancel = document.getElementById('btn-cancel-action');
        const btnEndTurn = document.getElementById('btn-end-turn');

        if (btnTwist) {
            const showTwist = !state.isBusy && Rules.canUseTwist(state, 'player');
            btnTwist.classList.toggle('hidden', !showTwist);
        }

        const canBattle = !state.isBusy && Rules.canEnterBattlePhase(state, 'player').ok;
        btnBattle.disabled = !canBattle;
        btnBattle.classList.toggle('hidden', state.phase === 'BATTLE');

        const canDirect =
            isPlayerTurn &&
            !state.isBusy &&
            !state.winner &&
            state.phase === 'BATTLE' &&
            state.selectedAttackerSlot !== null &&
            Rules.getFieldMonsters(state, 'npc').length === 0;
        btnDirect.classList.toggle('hidden', !canDirect);

        const hasCancelable =
            isPlayerTurn &&
            !state.isBusy &&
            (state.selectedAttackerSlot !== null || state.pendingSpellAction !== null);
        btnCancel.classList.toggle('hidden', !hasCancelable);

        btnEndTurn.disabled = !isPlayerTurn || state.isBusy || Boolean(state.winner);

        const btnMobileConcede = document.getElementById('btn-mobile-concede');
        if (btnMobileConcede) {
            btnMobileConcede.classList.toggle('hidden', Boolean(state.winner));
            btnMobileConcede.disabled = !isPlayerTurn || state.isBusy || Boolean(state.winner);
        }
    }

    function formatInspectorTypeLabel(card) {
        let typeText = TYPE_LABELS[card.type] || card.type;
        if (card.type === 'monster' && card.position) {
            typeText += ' • ' + (card.position === 'ATK' ? 'Ataque' : 'Defesa');
            if (card.position === 'DEF' && card.faceDown) {
                typeText += ' (Oculta)';
            }
        } else if (card.faceDown) {
            typeText += ' • Baixada';
        }
        return typeText;
    }

    function renderInspector(state) {
        const box = document.getElementById('card-inspector');
        const headerTypeBadge = document.getElementById('inspector-type-badge');
        if (!box) return;

        const card = state.inspectedCard;
        if (!card) {
            if (headerTypeBadge) {
                headerTypeBadge.className = 'inspector-type-pill hidden';
                headerTypeBadge.textContent = '';
            }
            box.innerHTML = '<p class="inspector-empty">Passe o mouse ou toque em uma carta revelada (ou em suas cartas em Defesa) para ver seus atributos e efeito.</p>';
            return;
        }

        const typeText = formatInspectorTypeLabel(card);
        if (headerTypeBadge) {
            headerTypeBadge.className = 'inspector-type-pill type-' + card.type;
            headerTypeBadge.textContent = typeText;
        }

        box.innerHTML = '';
        const wrap = el('div', 'inspector-card-box');
        const cardsApi = root.CardDuel.Cards;
        const Rules = root.CardDuel.Rules;

        const banner = el('div', 'inspector-banner is-type-' + card.type);
        if (card.imageUrl) {
            const art = el('img', 'inspector-art');
            art.src = card.imageUrl;
            art.alt = card.name;
            banner.appendChild(art);
        } else {
            banner.appendChild(el('div', 'inspector-icon', card.icon));
        }

        const overlay = el('div', 'inspector-banner-overlay');
        const titleTop = el('div', 'inspector-title-row');
        titleTop.appendChild(el('div', 'inspector-name', card.name));
        titleTop.appendChild(el('span', 'inspector-type-pill type-' + card.type, TYPE_LABELS[card.type] || card.type));

        const sealParts = [];
        if ((card.type === 'monster' || card.type === 'field') && cardsApi && cardsApi.getElementMeta) {
            sealParts.push(cardsApi.getElementMeta(card.element).icon);
        }
        if (card.type === 'monster' && card.specialEffect) {
            sealParts.push(card.specialEffect.action === 'shield_once' && !card.shieldUsed ? '🛡️' : '⚡');
        }
        if (sealParts.length > 0) {
            titleTop.appendChild(el('span', 'inspector-seals', sealParts.join(' ')));
        }

        overlay.appendChild(titleTop);
        overlay.appendChild(el('div', 'inspector-type', typeText));
        banner.appendChild(overlay);
        wrap.appendChild(banner);

        if (card.type === 'monster') {
            const isOnField = Boolean(
                state.players &&
                (state.players.player.monsterZone.includes(card) || state.players.npc.monsterZone.includes(card))
            );
            const eff = isOnField && Rules && Rules.getEffectiveMonsterStats
                ? Rules.getEffectiveMonsterStats(state, card)
                : { atk: card.atk, def: card.def, maxAttacks: 1, fieldMod: { status: 'neutral', atkDelta: 0, defDelta: 0 }, totalMod: { status: 'neutral', atkDelta: 0, defDelta: 0 } };
            const mod = eff.totalMod || eff.fieldMod || { status: 'neutral', atkDelta: 0, defDelta: 0 };
            const atkStatus = mod.atkDelta > 0 ? 'buff' : (mod.atkDelta < 0 ? 'debuff' : 'neutral');
            const defStatus = mod.defDelta > 0 ? 'buff' : (mod.defDelta < 0 ? 'debuff' : 'neutral');

            const stats = el('div', 'inspector-stats');
            const atkBox = el('div', 'inspector-stat-box');
            atkBox.appendChild(el('span', 'inspector-stat-label', 'ATK'));
            atkBox.appendChild(el(
                'strong',
                'stat-atk' + (atkStatus !== 'neutral' ? ' is-field-' + atkStatus : ''),
                mod.atkDelta ? `${eff.atk} (${mod.atkDelta > 0 ? '+' : ''}${mod.atkDelta})` : String(card.atk)
            ));

            const defBox = el('div', 'inspector-stat-box');
            defBox.appendChild(el('span', 'inspector-stat-label', 'DEF'));
            defBox.appendChild(el(
                'strong',
                'stat-def' + (defStatus !== 'neutral' ? ' is-field-' + defStatus : ''),
                mod.defDelta ? `${eff.def} (${mod.defDelta > 0 ? '+' : ''}${mod.defDelta})` : String(card.def)
            ));

            stats.appendChild(atkBox);
            stats.appendChild(defBox);
            wrap.appendChild(stats);
        }

        if (card.type === 'monster') {
            if (cardsApi && cardsApi.getElementMeta) {
                const elemMeta = cardsApi.getElementMeta(card.element);
                let elemDesc = `${elemMeta.icon} Elemento: ${elemMeta.label}`;
                if (elemMeta.code === 'light' || elemMeta.code === 'shadow') {
                    const oppMeta = cardsApi.getElementMeta(elemMeta.strongAgainst[0]);
                    elemDesc += ` • Vantagem ao atacar ${oppMeta.icon} ${oppMeta.label} (+300 ATK)`;
                } else if (elemMeta.strongAgainst.length > 0 && elemMeta.weakAgainst.length > 0) {
                    const strongMeta = cardsApi.getElementMeta(elemMeta.strongAgainst[0]);
                    const weakMeta = cardsApi.getElementMeta(elemMeta.weakAgainst[0]);
                    elemDesc += ` • Forte vs ${strongMeta.icon} ${strongMeta.label} • Fraco vs ${weakMeta.icon} ${weakMeta.label}`;
                } else {
                    elemDesc += ' • Sem vantagens/fraquezas';
                }
                wrap.appendChild(el('div', 'inspector-element-box element-' + elemMeta.code, elemDesc));
            }
            if (card.specialEffect && cardsApi && cardsApi.formatSpecialEffect) {
                const specialText = cardsApi.formatSpecialEffect(card.specialEffect, card);
                if (specialText) {
                    wrap.appendChild(el('div', 'inspector-special-box', specialText));
                }
            }
            if (Rules && Rules.getEquipModifierForMonster) {
                const eqMod = Rules.getEquipModifierForMonster(state, card);
                if (eqMod && eqMod.equips && eqMod.equips.length > 0) {
                    const summaryParts = eqMod.equips.map(e => {
                        const ef = cardsApi && cardsApi.formatEquipEffect ? cardsApi.formatEquipEffect(e.card) : e.card.desc;
                        return `${e.card.name} (${ef})`;
                    });
                    const atkSuffix = eqMod.extraAttacks > 0 ? ` • ⚔️ Ataques/turno: ${1 + eqMod.extraAttacks}` : '';
                    wrap.appendChild(el('div', 'inspector-equip-box', `🔗 Equipado com: ${summaryParts.join(', ')}${atkSuffix}`));
                }
            }
        } else if (card.type === 'equip') {
            const efText = cardsApi && cardsApi.formatEquipEffect ? cardsApi.formatEquipEffect(card) : card.desc;
            const targetInfo = getEquipTargetDisplay(state, card);
            const linkText = targetInfo ? ` • Vinculada a: ${targetInfo.label}` : '';
            wrap.appendChild(el('div', 'inspector-equip-box', `🔗 ${efText}${linkText}`));
        } else if (card.type === 'field') {
            if (cardsApi && cardsApi.getElementMeta) {
                const elemMeta = cardsApi.getElementMeta(card.element);
                const summary = cardsApi.formatFieldEffect ? cardsApi.formatFieldEffect(card) : card.desc;
                wrap.appendChild(el('div', 'inspector-element-box element-' + elemMeta.code, `${summary}`));
            }
        }

        wrap.appendChild(el('p', 'inspector-desc', card.desc));
        box.appendChild(wrap);
    }

    function renderLog(state) {
        const logEl = document.getElementById('duel-log');
        if (!logEl) return;

        logEl.innerHTML = '';
        for (let i = 0; i < state.logs.length; i++) {
            const entry = state.logs[i];
            const li = el('li', 'log-item log-' + entry.category);
            li.appendChild(el('span', 'log-turn', '[T' + entry.turn + ']'));
            li.appendChild(document.createTextNode(entry.text));
            logEl.appendChild(li);
        }
        logEl.scrollTop = logEl.scrollHeight;
    }

    function renderGameOver(state) {
        const modal = document.getElementById('gameover-modal');
        if (!modal) return;

        if (!state.winner) {
            modal.classList.add('hidden');
            const rewardEl = document.getElementById('gameover-reward');
            if (rewardEl) {
                rewardEl.innerHTML = '';
                rewardEl.classList.add('hidden');
            }
            return;
        }

        const titleEl = document.getElementById('gameover-title');
        if (state.winner === 'player') {
            titleEl.textContent = 'Vitória na Arena!';
        } else if (state.winner === 'npc') {
            titleEl.textContent = 'Derrota!';
        } else {
            titleEl.textContent = 'Empate!';
        }

        document.getElementById('gameover-reason').textContent = state.winReason;
        const isP2p = state.mode === 'p2p';
        const oppStatLabel = isP2p ? 'PV do Oponente' : 'PV do NPC';
        document.getElementById('gameover-stats').innerHTML =
            '<span>Seus PV: <strong>' + state.players.player.lp + '</strong></span>' +
            '<span>' + oppStatLabel + ': <strong>' + state.players.npc.lp + '</strong></span>' +
            '<span>Turnos: <strong>' + state.turnNumber + '</strong></span>';

        const playAgainBtn = document.getElementById('btn-play-again');
        if (playAgainBtn) {
            if (isP2p && state.pvp) {
                if (state.pvp.rematchRequestedByMe) {
                    playAgainBtn.textContent = 'Aguardando Revanche...';
                    playAgainBtn.disabled = true;
                } else if (state.pvp.rematchRequestedByOpponent) {
                    playAgainBtn.textContent = 'Aceitar Revanche!';
                    playAgainBtn.disabled = false;
                } else {
                    playAgainBtn.textContent = 'Pedir Revanche';
                    playAgainBtn.disabled = false;
                }
            } else {
                playAgainBtn.textContent = 'Jogar Novamente';
                playAgainBtn.disabled = false;
            }
        }

        modal.classList.remove('hidden');
    }

    function renderFieldZone(state) {
        const boardEl = document.querySelector('.arena-board-surface');
        const fieldEl = document.getElementById('arena-field-slot');
        const cardsApi = root.CardDuel.Cards;
        const Rules = root.CardDuel.Rules;
        const elemCodes = (cardsApi && cardsApi.ELEMENT_CODES) || ['neutral', 'fire', 'water', 'ice', 'air', 'electric', 'light', 'shadow'];

        if (boardEl) {
            for (let i = 0; i < elemCodes.length; i++) {
                boardEl.classList.remove('field-theme-' + elemCodes[i]);
            }
        }

        if (!fieldEl) return;
        fieldEl.innerHTML = '';

        const active = state && state.activeField && state.activeField.card ? state.activeField : null;
        if (!active) {
            fieldEl.className = 'arena-field-slot is-empty';
            fieldEl.dataset.location = 'field';
            fieldEl.dataset.fieldOwner = 'player';
            fieldEl.appendChild(el('span', 'field-slot-empty-text', '🌐 Terreno Neutro • Nenhuma Magia de Campo ativa'));
            if (root.CardDuel.FieldBackdrop && typeof root.CardDuel.FieldBackdrop.sync === 'function') {
                root.CardDuel.FieldBackdrop.sync(state);
            }
            return;
        }

        const card = active.card;
        const elemMeta = cardsApi && cardsApi.getElementMeta
            ? cardsApi.getElementMeta(card.element)
            : { code: card.element || 'neutral', label: card.element || 'Neutro', icon: '⚪' };
        const ownerLabel = active.ownerKey === 'player'
            ? 'Seu Campo'
            : (state.mode === 'p2p' ? state.players.npc.name : 'Campo do NPC');
        const summary = cardsApi && cardsApi.formatFieldEffect ? cardsApi.formatFieldEffect(card) : card.desc;

        if (boardEl) {
            boardEl.classList.add('field-theme-' + elemMeta.code);
        }

        fieldEl.className = `arena-field-slot is-active element-${elemMeta.code}`;
        fieldEl.dataset.location = 'field';
        fieldEl.dataset.fieldOwner = active.ownerKey === 'npc' ? 'npc' : 'player';

        if (card.imageUrl) {
            const art = el('img', 'field-slot-art');
            art.src = card.imageUrl;
            art.alt = card.name;
            fieldEl.appendChild(art);
        } else {
            fieldEl.appendChild(el('span', 'field-slot-icon', card.icon || elemMeta.icon || '🌐'));
        }

        const info = el('div', 'field-slot-info');
        info.appendChild(el('div', 'field-slot-title', card.name));
        info.appendChild(el('div', 'field-slot-meta', `${elemMeta.icon} ${elemMeta.label} • ${ownerLabel} • ${summary}`));
        fieldEl.appendChild(info);

        fieldEl.appendChild(el('span', 'field-slot-badge', 'ATIVA'));

        if (root.CardDuel.FieldBackdrop && typeof root.CardDuel.FieldBackdrop.sync === 'function') {
            root.CardDuel.FieldBackdrop.sync(state);
        }
    }

    const RARITY_LABELS = {
        common: 'Comum',
        rare: 'Rara',
        epic: 'Épica',
        legendary: 'Lendária'
    };

    function buildCardSpotlightContent(card, state = null, options = {}) {
        const opts = options || {};
        const wrap = el('div', 'spotlight-card is-type-' + card.type + (opts.compact ? ' is-compact' : ''));
        const cardsApi = root.CardDuel.Cards;
        const Rules = root.CardDuel.Rules;

        const elemMeta = (card.type === 'monster' || card.type === 'field') && cardsApi && cardsApi.getElementMeta
            ? cardsApi.getElementMeta(card.element)
            : null;
        if (elemMeta) {
            wrap.classList.add('element-' + elemMeta.code);
        }

        const topRow = el('div', 'spotlight-top-row');
        topRow.appendChild(el('span', 'spotlight-type-pill type-' + card.type, formatInspectorTypeLabel(card)));

        if (card.rarity && RARITY_LABELS[card.rarity]) {
            topRow.appendChild(el('span', 'spotlight-rarity-pill rarity-' + card.rarity, RARITY_LABELS[card.rarity]));
        }
        if (opts.contextLabel) {
            topRow.appendChild(el('span', 'spotlight-context-pill', opts.contextLabel));
        }
        wrap.appendChild(topRow);

        const artWrap = el('div', 'spotlight-art-wrap');
        if (card.imageUrl) {
            const art = el('img', 'spotlight-art');
            art.src = card.imageUrl;
            art.alt = card.name;
            artWrap.appendChild(art);
        } else {
            artWrap.appendChild(el('div', 'spotlight-icon', card.icon || '✦'));
        }

        const artOverlay = el('div', 'spotlight-art-overlay');
        const titleRow = el('div', 'spotlight-title-row');
        titleRow.appendChild(el('h3', 'spotlight-name', card.name));

        const seals = [];
        if (elemMeta) seals.push(elemMeta.icon);
        if (card.type === 'monster' && card.specialEffect) {
            seals.push(card.specialEffect.action === 'shield_once' && !card.shieldUsed ? '🛡️' : '⚡');
        }
        if (seals.length > 0) {
            titleRow.appendChild(el('span', 'spotlight-seals', seals.join(' ')));
        }
        artOverlay.appendChild(titleRow);
        artWrap.appendChild(artOverlay);
        wrap.appendChild(artWrap);

        if (card.type === 'monster') {
            const eff = (state && Rules && Rules.getEffectiveMonsterStats)
                ? Rules.getEffectiveMonsterStats(state, card)
                : { atk: card.atk, def: card.def, maxAttacks: 1, fieldMod: { status: 'neutral', atkDelta: 0, defDelta: 0 }, totalMod: { status: 'neutral', atkDelta: 0, defDelta: 0 } };
            const mod = eff.totalMod || eff.fieldMod || { status: 'neutral', atkDelta: 0, defDelta: 0 };
            const atkStatus = mod.atkDelta > 0 ? 'buff' : (mod.atkDelta < 0 ? 'debuff' : 'neutral');
            const defStatus = mod.defDelta > 0 ? 'buff' : (mod.defDelta < 0 ? 'debuff' : 'neutral');
            const atkArrow = atkStatus === 'buff' ? ' ▲' : (atkStatus === 'debuff' ? ' ▼' : '');
            const defArrow = defStatus === 'buff' ? ' ▲' : (defStatus === 'debuff' ? ' ▼' : '');

            const stats = el('div', 'spotlight-stats');
            const atkBox = el('div', 'spotlight-stat-box');
            atkBox.appendChild(el('span', 'spotlight-stat-label', 'ATK'));
            atkBox.appendChild(el(
                'strong',
                'stat-atk' + (atkStatus !== 'neutral' ? ' is-field-' + atkStatus : ''),
                mod.atkDelta ? `${eff.atk}${atkArrow} (${mod.atkDelta > 0 ? '+' : ''}${mod.atkDelta})` : String(card.atk)
            ));

            const defBox = el('div', 'spotlight-stat-box');
            defBox.appendChild(el('span', 'spotlight-stat-label', 'DEF'));
            defBox.appendChild(el(
                'strong',
                'stat-def' + (defStatus !== 'neutral' ? ' is-field-' + defStatus : ''),
                mod.defDelta ? `${eff.def}${defArrow} (${mod.defDelta > 0 ? '+' : ''}${mod.defDelta})` : String(card.def)
            ));

            stats.appendChild(atkBox);
            stats.appendChild(defBox);
            wrap.appendChild(stats);
        }

        if (card.type === 'monster' && elemMeta) {
            let elemText = `${elemMeta.icon} Elemento: ${elemMeta.label}`;
            if (elemMeta.strongAgainst && elemMeta.strongAgainst.length > 0) {
                if (elemMeta.weakAgainst && elemMeta.weakAgainst.length > 0 && elemMeta.strongAgainst[0] === elemMeta.weakAgainst[0]) {
                    const oppMeta = cardsApi.getElementMeta(elemMeta.strongAgainst[0]);
                    elemText += ` • Forte/Fraco vs ${oppMeta.icon} ${oppMeta.label}`;
                } else {
                    const strongMeta = cardsApi.getElementMeta(elemMeta.strongAgainst[0]);
                    const weakMeta = cardsApi.getElementMeta(elemMeta.weakAgainst[0]);
                    elemText += ` • Forte vs ${strongMeta.icon} ${strongMeta.label} • Fraco vs ${weakMeta.icon} ${weakMeta.label}`;
                }
            }
            wrap.appendChild(el('div', 'spotlight-element-box element-' + elemMeta.code, elemText));
        } else if (card.type === 'equip') {
            const efText = cardsApi && cardsApi.formatEquipEffect ? cardsApi.formatEquipEffect(card) : card.desc;
            const targetInfo = getEquipTargetDisplay(state, card);
            const linkText = targetInfo ? ` • Vinculada a: ${targetInfo.label}` : '';
            wrap.appendChild(el('div', 'spotlight-equip-box', `🔗 ${efText}${linkText}`));
        } else if (card.type === 'field' && elemMeta) {
            const summary = cardsApi.formatFieldEffect ? cardsApi.formatFieldEffect(card) : card.desc;
            wrap.appendChild(el('div', 'spotlight-element-box element-' + elemMeta.code, `${elemMeta.icon} ${elemMeta.label} • ${summary}`));
        }

        if (card.type === 'monster' && Rules && Rules.getEquipModifierForMonster && state) {
            const eqMod = Rules.getEquipModifierForMonster(state, card);
            if (eqMod && eqMod.equips && eqMod.equips.length > 0) {
                const summaryParts = eqMod.equips.map(e => {
                    const ef = cardsApi && cardsApi.formatEquipEffect ? cardsApi.formatEquipEffect(e.card) : e.card.desc;
                    return `${e.card.name} (${ef})`;
                });
                const atkSuffix = eqMod.extraAttacks > 0 ? ` • ⚔️ Ataques/turno: ${1 + eqMod.extraAttacks}` : '';
                wrap.appendChild(el('div', 'spotlight-equip-box', `🔗 Equipado com: ${summaryParts.join(', ')}${atkSuffix}`));
            }
        }

        if (card.type === 'monster' && card.specialEffect && cardsApi && cardsApi.formatSpecialEffect) {
            const spText = cardsApi.formatSpecialEffect(card.specialEffect, card);
            if (spText) {
                const isShieldUsed = card.specialEffect.action === 'shield_once' && card.shieldUsed;
                wrap.appendChild(el('div', 'spotlight-special-box', `✨ ${spText}${isShieldUsed ? ' (consumido)' : ''}`));
            }
        }

        if (!opts.hideDesc && card.desc) {
            wrap.appendChild(el('p', 'spotlight-desc', card.desc));
        }

        return wrap;
    }

    function render(state) {
        renderHuds(state);
        renderHands(state);
        renderFieldZone(state);
        renderZone('npc-spell-zone', state, 'npc', 'spellTrap', 'M/A');
        renderZone('npc-monster-zone', state, 'npc', 'monster', 'Monstro');
        renderZone('player-monster-zone', state, 'player', 'monster', 'Monstro');
        renderZone('player-spell-zone', state, 'player', 'spellTrap', 'M/A');
        renderControls(state);
        renderInspector(state);
        renderLog(state);
        renderGameOver(state);
        const VFX = root.CardDuel.VFX;
        if (VFX && typeof VFX.syncFieldHolograms === 'function') {
            VFX.syncFieldHolograms(state);
        }
    }

    root.CardDuel.Renderer = {
        render,
        renderInspector,
        buildCardSpotlightContent
    };
})();

function cloneCard(card) {
    if (!card) return null;
    return JSON.parse(JSON.stringify(card));
}

function mapKeyForViewer(key, viewerKey) {
    if (!key) return key;
    if (key === 'draw') return 'draw';
    return key === viewerKey ? 'player' : 'npc';
}

function remapCardForViewer(card, viewerKey) {
    if (!card) return null;
    const cloned = cloneCard(card);
    if (cloned && cloned.equippedTo && cloned.equippedTo.ownerKey) {
        cloned.equippedTo.ownerKey = mapKeyForViewer(cloned.equippedTo.ownerKey, viewerKey);
    }
    return cloned;
}

function sanitizeCardForOpponent(card, location, viewerKey = null) {
    if (!card) return null;
    if (card.faceDown) {
        if (location === 'monster') {
            return {
                hidden: true,
                type: 'monster',
                position: card.position || 'DEF',
                faceDown: true
            };
        }
        return {
            hidden: true,
            faceDown: true
        };
    }
    return viewerKey ? remapCardForViewer(card, viewerKey) : cloneCard(card);
}

function mapSpecialEventsForViewer(events, viewerKey) {
    if (!Array.isArray(events)) return [];
    return events.map(ev => ({
        ...cloneCard(ev),
        ownerKey: ev.ownerKey ? mapKeyForViewer(ev.ownerKey, viewerKey) : ev.ownerKey,
        targetOwnerKey: ev.targetOwnerKey ? mapKeyForViewer(ev.targetOwnerKey, viewerKey) : ev.targetOwnerKey
    }));
}

export function buildPlayerView(state, viewerKey, Rules, meta = {}) {
    const oppKey = viewerKey === 'player' ? 'npc' : 'player';
    const viewerPlayer = state.players[viewerKey];
    const oppPlayer = state.players[oppKey];
    const handRevealed = Boolean(Rules && Rules.isHandRevealed && Rules.isHandRevealed(state, oppKey));

    const oppUser = meta.opponentUser || {};
    const pvpProfile = {
        id: oppUser.id || null,
        name: oppPlayer.name,
        title: oppUser.username ? `Oponente PvP • @${oppUser.username}` : 'Oponente PvP',
        avatar: '⚔️',
        startingLp: oppPlayer.maxLp || 4000,
        level: 1
    };

    return {
        duelId: state.duelId,
        mode: 'p2p',
        turnNumber: state.turnNumber,
        activePlayer: mapKeyForViewer(state.activePlayer, viewerKey),
        phase: state.phase,
        winner: mapKeyForViewer(state.winner, viewerKey),
        winReason: state.winReason,
        isBusy: false,
        useDeckRules: state.useDeckRules,
        npcId: null,
        resultReported: true,
        selectedAttackerSlot: null,
        pendingSpellAction: null,
        inspectedCard: null,
        activeField: state.activeField && state.activeField.card
            ? {
                card: cloneCard(state.activeField.card),
                ownerKey: mapKeyForViewer(state.activeField.ownerKey, viewerKey)
            }
            : null,
        twist: {
            available: Boolean(state.twist && state.twist.available),
            resolvedTurn: state.twist ? state.twist.resolvedTurn : 0,
            skippedTurn: state.twist ? state.twist.skippedTurn : 0
        },
        npcProfile: pvpProfile,
        players: {
            player: {
                name: viewerPlayer.name,
                lp: viewerPlayer.lp,
                maxLp: viewerPlayer.maxLp,
                hand: (viewerPlayer.hand || []).map(cloneCard),
                deck: Array.from({ length: (viewerPlayer.deck || []).length }, () => ({ hidden: true })),
                monsterZone: (viewerPlayer.monsterZone || []).map(cloneCard),
                spellTrapZone: (viewerPlayer.spellTrapZone || []).map(c => remapCardForViewer(c, viewerKey)),
                graveyard: (viewerPlayer.graveyard || []).map(cloneCard),
                hasSummonedThisTurn: Boolean(viewerPlayer.hasSummonedThisTurn),
                handRevealedUntilTurn: viewerPlayer.handRevealedUntilTurn || 0
            },
            npc: {
                name: oppPlayer.name,
                lp: oppPlayer.lp,
                maxLp: oppPlayer.maxLp,
                hand: handRevealed
                    ? (oppPlayer.hand || []).map(cloneCard)
                    : Array.from({ length: (oppPlayer.hand || []).length }, () => ({ hidden: true })),
                deck: Array.from({ length: (oppPlayer.deck || []).length }, () => ({ hidden: true })),
                monsterZone: (oppPlayer.monsterZone || []).map(c => sanitizeCardForOpponent(c, 'monster', viewerKey)),
                spellTrapZone: (oppPlayer.spellTrapZone || []).map(c => sanitizeCardForOpponent(c, 'spellTrap', viewerKey)),
                graveyard: (oppPlayer.graveyard || []).map(cloneCard),
                hasSummonedThisTurn: Boolean(oppPlayer.hasSummonedThisTurn),
                handRevealedUntilTurn: oppPlayer.handRevealedUntilTurn || 0
            }
        },
        logs: (state.logs || []).map(entry => ({
            turn: entry.turn,
            text: entry.text,
            category: (entry.category === 'player' || entry.category === 'npc')
                ? mapKeyForViewer(entry.category, viewerKey)
                : entry.category
        })),
        pvp: {
            roomCode: meta.roomCode || null,
            mySeat: viewerKey,
            opponentConnected: meta.opponentConnected !== false,
            awaitingTrap: Boolean(meta.awaitingTrap),
            awaitingGraveyard: Boolean(meta.awaitingGraveyard),
            rematchRequestedByMe: Boolean(meta.rematchRequestedByMe),
            rematchRequestedByOpponent: Boolean(meta.rematchRequestedByOpponent),
            turnTimer: meta.turnTimer || null
        }
    };
}

export function createPvpSession({
    roomCode,
    seatA,
    seatB,
    engine,
    onSend,
    trapTimeoutMs = 20000,
    graveyardTimeoutMs = 20000,
    turnTimeoutMs = 60000,
    maxConsecutiveTimeouts = 3,
    reconnectTimeoutMs = 30000
}) {
    const { State, Rules } = engine;
    const seats = {
        player: { ...seatA, connected: true },
        npc: { ...seatB, connected: true }
    };

    let state = null;
    let nextStartingSeat = 'player';
    let pendingTrap = null;
    let pendingGraveyard = null;
    let rematchRequested = { player: false, npc: false };
    let consecutiveTimeouts = { player: 0, npc: 0 };
    let turnTimer = {
        timer: null,
        durationMs: turnTimeoutMs,
        remainingMs: turnTimeoutMs,
        expiresAt: null,
        paused: false,
        pauseReason: null,
        turnNumber: 0,
        seatKey: null
    };
    const reconnectTimers = { player: null, npc: null };

    function clearPendingTrap() {
        if (pendingTrap && pendingTrap.timer) {
            clearTimeout(pendingTrap.timer);
        }
        pendingTrap = null;
    }

    function clearPendingGraveyard() {
        if (pendingGraveyard && pendingGraveyard.timer) {
            clearTimeout(pendingGraveyard.timer);
        }
        pendingGraveyard = null;
    }

    function clearTurnTimer() {
        if (turnTimer.timer) {
            clearTimeout(turnTimer.timer);
            turnTimer.timer = null;
        }
        turnTimer.expiresAt = null;
        turnTimer.paused = false;
        turnTimer.pauseReason = null;
    }

    function getTurnTimerMeta(viewerKey) {
        if (!state || state.winner) return null;
        const oppKey = viewerKey === 'player' ? 'npc' : 'player';
        const remainingMs = turnTimer.paused
            ? Math.max(0, turnTimer.remainingMs || 0)
            : Math.max(0, (turnTimer.expiresAt || Date.now()) - Date.now());
        return {
            durationMs: turnTimer.durationMs,
            remainingMs,
            paused: Boolean(turnTimer.paused),
            pauseReason: turnTimer.pauseReason || null,
            activeSeat: mapKeyForViewer(state.activePlayer, viewerKey),
            consecutiveTimeouts: {
                player: consecutiveTimeouts[viewerKey] || 0,
                npc: consecutiveTimeouts[oppKey] || 0
            },
            maxConsecutiveTimeouts
        };
    }

    function handleTurnTimeout(expectedTurn, expectedSeat) {
        if (
            !state ||
            state.winner ||
            state.turnNumber !== expectedTurn ||
            state.activePlayer !== expectedSeat ||
            pendingTrap ||
            pendingGraveyard
        ) {
            return;
        }
        turnTimer.timer = null;
        turnTimer.expiresAt = null;

        consecutiveTimeouts[expectedSeat] = (consecutiveTimeouts[expectedSeat] || 0) + 1;
        const count = consecutiveTimeouts[expectedSeat];
        const oppKey = expectedSeat === 'player' ? 'npc' : 'player';
        const timedOutName = seats[expectedSeat].user.displayName;

        if (count >= maxConsecutiveTimeouts) {
            state.winner = oppKey;
            state.winReason = `Vitória por W.O.! ${timedOutName} excedeu o tempo de jogada por ${maxConsecutiveTimeouts} turnos consecutivos.`;
            State.addLog(
                state,
                `⏱️ Tempo esgotado (${count}/${maxConsecutiveTimeouts})! ${state.winReason}`,
                'gameover'
            );
            checkMatchFinishedCleanup();
            syncAll();
            for (const viewerKey of ['player', 'npc']) {
                sendToSeat(viewerKey, 'TURN_TIMEOUT', {
                    seat: mapKeyForViewer(expectedSeat, viewerKey),
                    consecutiveTimeouts: count,
                    maxConsecutiveTimeouts,
                    forfeit: true
                });
            }
            return;
        }

        State.addLog(
            state,
            `⏱️ Tempo esgotado! Turno de ${timedOutName} encerrado automaticamente (${count}/${maxConsecutiveTimeouts}).`,
            'phase'
        );
        const res = Rules.endTurn(state);
        checkMatchFinishedCleanup();
        if (!state.winner) {
            startTurnTimer(turnTimeoutMs);
        }
        syncAll();

        for (const viewerKey of ['player', 'npc']) {
            sendToSeat(viewerKey, 'TURN_TIMEOUT', {
                seat: mapKeyForViewer(expectedSeat, viewerKey),
                consecutiveTimeouts: count,
                maxConsecutiveTimeouts,
                forfeit: false
            });
        }

        if (res.ok && res.drawnBy && !state.winner) {
            broadcastVfx(viewerKey => ({
                kind: 'DRAW',
                ownerKey: mapKeyForViewer(res.drawnBy, viewerKey),
                count: 1
            }));
        }

        if (!state.winner && Rules.canUseTwist(state, state.activePlayer)) {
            sendToSeat(state.activePlayer, 'TWIST_PROMPT', {});
        }
    }

    function startTurnTimer(durationMs = turnTimeoutMs) {
        clearTurnTimer();
        if (!state || state.winner) return;
        const safeDuration = Math.max(50, Number(durationMs) || turnTimeoutMs);
        turnTimer.durationMs = turnTimeoutMs;
        turnTimer.remainingMs = safeDuration;
        turnTimer.expiresAt = Date.now() + safeDuration;
        turnTimer.paused = false;
        turnTimer.pauseReason = null;
        turnTimer.turnNumber = state.turnNumber;
        turnTimer.seatKey = state.activePlayer;

        const expectedTurn = state.turnNumber;
        const expectedSeat = state.activePlayer;
        turnTimer.timer = setTimeout(() => {
            handleTurnTimeout(expectedTurn, expectedSeat);
        }, safeDuration);
    }

    function pauseTurnTimer(reason) {
        if (!state || state.winner || turnTimer.paused || !turnTimer.timer) return;
        clearTimeout(turnTimer.timer);
        turnTimer.timer = null;
        turnTimer.remainingMs = Math.max(50, (turnTimer.expiresAt || Date.now()) - Date.now());
        turnTimer.expiresAt = null;
        turnTimer.paused = true;
        turnTimer.pauseReason = reason;
    }

    function resumeTurnTimer() {
        if (!state || state.winner || !turnTimer.paused || pendingTrap || pendingGraveyard) return;
        const rem = Math.max(50, turnTimer.remainingMs || turnTimeoutMs);
        turnTimer.paused = false;
        turnTimer.pauseReason = null;
        turnTimer.remainingMs = rem;
        turnTimer.expiresAt = Date.now() + rem;
        turnTimer.turnNumber = state.turnNumber;
        turnTimer.seatKey = state.activePlayer;

        const expectedTurn = state.turnNumber;
        const expectedSeat = state.activePlayer;
        turnTimer.timer = setTimeout(() => {
            handleTurnTimeout(expectedTurn, expectedSeat);
        }, rem);
    }

    function clearReconnectTimer(seatKey) {
        if (reconnectTimers[seatKey]) {
            clearTimeout(reconnectTimers[seatKey]);
            reconnectTimers[seatKey] = null;
        }
    }

    function sendToSeat(seatKey, type, payload = {}) {
        if (typeof onSend === 'function') {
            onSend(seatKey, { type, ...payload });
        }
    }

    function buildViewForSeat(seatKey) {
        const oppKey = seatKey === 'player' ? 'npc' : 'player';
        return buildPlayerView(state, seatKey, Rules, {
            roomCode,
            opponentUser: seats[oppKey].user,
            opponentConnected: seats[oppKey].connected,
            awaitingTrap: Boolean(pendingTrap),
            awaitingGraveyard: Boolean(pendingGraveyard),
            rematchRequestedByMe: rematchRequested[seatKey],
            rematchRequestedByOpponent: rematchRequested[oppKey],
            turnTimer: getTurnTimerMeta(seatKey)
        });
    }

    function syncAll() {
        if (!state) return;
        sendToSeat('player', 'STATE_SYNC', { state: buildViewForSeat('player') });
        sendToSeat('npc', 'STATE_SYNC', { state: buildViewForSeat('npc') });
    }

    function broadcastVfx(builder) {
        for (const seatKey of ['player', 'npc']) {
            const event = builder(seatKey);
            if (event) {
                sendToSeat(seatKey, 'VFX_EVENT', { event });
            }
        }
    }

    function checkMatchFinishedCleanup() {
        if (state && state.winner) {
            clearPendingTrap();
            clearPendingGraveyard();
            clearTurnTimer();
        }
    }

    function startMatch(forcedStartSeat = null) {
        clearPendingTrap();
        clearPendingGraveyard();
        clearTurnTimer();
        rematchRequested = { player: false, npc: false };
        consecutiveTimeouts = { player: 0, npc: 0 };

        const starter = forcedStartSeat || nextStartingSeat;
        nextStartingSeat = starter === 'player' ? 'npc' : 'player';

        state = State.createInitialState({
            mode: 'p2p',
            startingPlayer: starter,
            playerName: seats.player.user.displayName,
            playerDeck: seats.player.deck,
            npcProfile: {
                id: seats.npc.user.id,
                name: seats.npc.user.displayName,
                title: `Oponente PvP • @${seats.npc.user.username}`,
                avatar: '⚔️',
                startingLp: 4000,
                level: 1
            },
            npcDeck: seats.npc.deck
        });

        startTurnTimer(turnTimeoutMs);
        sendToSeat('player', 'MATCH_START', { state: buildViewForSeat('player') });
        sendToSeat('npc', 'MATCH_START', { state: buildViewForSeat('npc') });
        broadcastVfx(() => ({ kind: 'OPENING_DEAL' }));
    }

    function buildTrapPromptPayload(trapContext) {
        return {
            attackerCard: cloneCard(trapContext.attackerCard),
            targetCard: trapContext.targetCard ? cloneCard(trapContext.targetCard) : null,
            readyTraps: trapContext.readyTraps.map(entry => ({
                slot: entry.slot,
                card: cloneCard(entry.card)
            })),
            timeoutMs: Math.max(1000, trapContext.expiresAt - Date.now())
        };
    }

    function finalizePendingAttack(chosenTrapSlot = null) {
        if (!pendingTrap || !state) return;
        const {
            attackerKey,
            attackerSlot,
            targetSlot,
            defenderKey,
            preSnapshot
        } = pendingTrap;
        clearPendingTrap();

        let validTrapSlot = null;
        if (Number.isInteger(chosenTrapSlot)) {
            const ready = Rules.getReadyTraps(state, defenderKey);
            if (ready.some(t => t.slot === chosenTrapSlot)) {
                validTrapSlot = chosenTrapSlot;
            }
        }

        const trapCard = validTrapSlot !== null
            ? cloneCard(state.players[defenderKey].spellTrapZone[validTrapSlot])
            : null;

        const atkRes = Rules.resolveAttack(state, attackerKey, attackerSlot, targetSlot, validTrapSlot);
        checkMatchFinishedCleanup();
        if (!state.winner) {
            resumeTurnTimer();
        }
        syncAll();

        if (atkRes.ok) {
            broadcastVfx(viewerKey => ({
                kind: 'ATTACK',
                attackerOwner: mapKeyForViewer(attackerKey, viewerKey),
                attackerSlot,
                targetSlot,
                trapCard,
                trapSlot: validTrapSlot,
                preSnapshot: {
                    lp: {
                        player: viewerKey === 'player' ? preSnapshot.lp.player : preSnapshot.lp.npc,
                        npc: viewerKey === 'player' ? preSnapshot.lp.npc : preSnapshot.lp.player
                    },
                    attackerCard: cloneCard(preSnapshot.attackerCard),
                    targetCard: cloneCard(preSnapshot.targetCard),
                    targetWasFaceDown: preSnapshot.targetWasFaceDown,
                    attackerExisted: preSnapshot.attackerExisted,
                    targetExisted: preSnapshot.targetExisted
                },
                result: {
                    ...atkRes,
                    trap: cloneCard(atkRes.trap),
                    specialEvents: mapSpecialEventsForViewer(atkRes.specialEvents, viewerKey)
                }
            }));
        }
    }

    function finalizePendingGraveyard(chosenIdx = null, timedOut = false) {
        if (!pendingGraveyard || !state) return;
        const { beneficiaryKey, twistResult } = pendingGraveyard;
        clearPendingGraveyard();

        const graveyard = (state.players[beneficiaryKey] && state.players[beneficiaryKey].graveyard) || [];
        let idx = Number.isInteger(chosenIdx) ? chosenIdx : -1;
        if (idx < 0 || idx >= graveyard.length) {
            idx = Rules.pickBestGraveyardCardIndex
                ? Rules.pickBestGraveyardCardIndex(graveyard)
                : 0;
        }

        if (timedOut) {
            State.addLog(
                state,
                `⏱️ Tempo do cemitério esgotado — ${seats[beneficiaryKey].user.displayName} resgatou uma carta automaticamente.`,
                'twist'
            );
        }
        if (graveyard.length > 0 && idx >= 0) {
            Rules.completeTwistGraveyardRecovery(state, beneficiaryKey, idx);
        }
        checkMatchFinishedCleanup();
        if (!state.winner) {
            resumeTurnTimer();
        }
        syncAll();
        broadcastVfx(viewerKey => ({
            kind: 'TWIST',
            result: {
                ...twistResult,
                beneficiary: mapKeyForViewer(twistResult.beneficiary, viewerKey),
                effectData: twistResult.effectData ? {
                    ...twistResult.effectData,
                    recoveredCard: null,
                    destroyedOwner: mapKeyForViewer(twistResult.effectData.destroyedOwner, viewerKey)
                } : undefined
            }
        }));
    }

    function handleAction(seatKey, msg) {
        if (!state || !msg || typeof msg.type !== 'string') return;
        const type = msg.type;
        const oppKey = seatKey === 'player' ? 'npc' : 'player';

        if (type === 'CONCEDE') {
            if (state.winner) return;
            state.winner = oppKey;
            state.winReason = `${seats[seatKey].user.displayName} rendeu-se! Vitória de ${seats[oppKey].user.displayName}.`;
            State.addLog(state, `FIM DE DUELO: ${state.winReason}`, 'gameover');
            checkMatchFinishedCleanup();
            syncAll();
            return;
        }

        if (type === 'REMATCH_REQUEST') {
            if (!state.winner) {
                sendToSeat(seatKey, 'ERROR', { error: 'A revanche só fica disponível após o fim do duelo.' });
                return;
            }
            rematchRequested[seatKey] = true;
            if (rematchRequested.player && rematchRequested.npc) {
                startMatch();
            } else {
                syncAll();
            }
            return;
        }

        if (state.winner) {
            sendToSeat(seatKey, 'ERROR', { error: 'O duelo já terminou.' });
            return;
        }

        if (type === 'TRAP_DECISION') {
            if (!pendingTrap || pendingTrap.defenderKey !== seatKey) {
                sendToSeat(seatKey, 'ERROR', { error: 'Nenhuma armadilha aguardando decisão.' });
                return;
            }
            const slot = Number.isInteger(msg.slot) ? msg.slot : null;
            finalizePendingAttack(slot);
            return;
        }

        if (pendingTrap) {
            sendToSeat(seatKey, 'ERROR', { error: 'Aguardando decisão de Armadilha do defensor.' });
            return;
        }

        if (type === 'TWIST_GRAVEYARD_PICK') {
            if (!pendingGraveyard || pendingGraveyard.beneficiaryKey !== seatKey) {
                sendToSeat(seatKey, 'ERROR', { error: 'Nenhuma seleção de cemitério pendente.' });
                return;
            }
            const idx = Number(msg.graveyardIndex);
            const graveyard = (state.players[seatKey] && state.players[seatKey].graveyard) || [];
            if (!Number.isInteger(idx) || idx < 0 || idx >= graveyard.length) {
                sendToSeat(seatKey, 'ERROR', { error: 'Carta não encontrada no cemitério.' });
                return;
            }
            consecutiveTimeouts[seatKey] = 0;
            finalizePendingGraveyard(idx, false);
            return;
        }

        if (pendingGraveyard) {
            sendToSeat(seatKey, 'ERROR', { error: 'Aguardando seleção do cemitério na Reviravolta.' });
            return;
        }

        if (state.activePlayer !== seatKey) {
            sendToSeat(seatKey, 'ERROR', { error: 'Aguarde o turno do oponente.' });
            return;
        }

        if (type === 'SUMMON') {
            const tributeSlots = Array.isArray(msg.tributeSlots)
                ? msg.tributeSlots.map(Number)
                : [];
            const res = Rules.summonMonster(state, seatKey, Number(msg.handIndex), msg.position, tributeSlots);
            if (!res.ok) {
                sendToSeat(seatKey, 'ERROR', { error: res.error });
                return;
            }
            consecutiveTimeouts[seatKey] = 0;
            checkMatchFinishedCleanup();
            syncAll();
            broadcastVfx(viewerKey => ({
                kind: 'SUMMON',
                ownerKey: mapKeyForViewer(seatKey, viewerKey),
                slot: res.slot,
                tributeSlots: res.sacrificedSlots || [],
                specialEvents: mapSpecialEventsForViewer(res.specialEvents, viewerKey)
            }));
            return;
        }

        if (type === 'CHANGE_POSITION') {
            const res = Rules.changeMonsterPosition(state, seatKey, Number(msg.slotIndex));
            if (!res.ok) {
                sendToSeat(seatKey, 'ERROR', { error: res.error });
                return;
            }
            consecutiveTimeouts[seatKey] = 0;
            checkMatchFinishedCleanup();
            syncAll();
            if (res.specialEvents && res.specialEvents.length > 0) {
                broadcastVfx(viewerKey => ({
                    kind: 'SPECIAL_EVENTS',
                    specialEvents: mapSpecialEventsForViewer(res.specialEvents, viewerKey)
                }));
            }
            return;
        }

        if (type === 'SET_SPELL_TRAP') {
            const res = Rules.setSpellOrTrap(state, seatKey, Number(msg.handIndex));
            if (!res.ok) {
                sendToSeat(seatKey, 'ERROR', { error: res.error });
                return;
            }
            consecutiveTimeouts[seatKey] = 0;
            checkMatchFinishedCleanup();
            syncAll();
            broadcastVfx(viewerKey => ({
                kind: 'SET',
                ownerKey: mapKeyForViewer(seatKey, viewerKey),
                slot: res.slot
            }));
            return;
        }

        if (type === 'ACTIVATE_SPELL') {
            const source = msg.source === 'field' ? 'field' : 'hand';
            const index = Number(msg.index);
            const targetSlot = msg.targetSlot === null || msg.targetSlot === undefined ? null : Number(msg.targetSlot);
            const playerObj = state.players[seatKey];
            const cardBefore = source === 'hand' ? playerObj.hand[index] : playerObj.spellTrapZone[index];
            const spellSnapshot = cloneCard(cardBefore);

            const res = Rules.activateSpell(state, seatKey, source, index, targetSlot);
            if (!res.ok) {
                sendToSeat(seatKey, 'ERROR', { error: res.error });
                return;
            }
            consecutiveTimeouts[seatKey] = 0;
            checkMatchFinishedCleanup();
            syncAll();
            broadcastVfx(viewerKey => ({
                kind: 'SPELL',
                casterKey: mapKeyForViewer(seatKey, viewerKey),
                card: spellSnapshot,
                source,
                slot: res.slot !== undefined ? res.slot : (source === 'field' ? index : null),
                targetSlot,
                equipped: Boolean(res.equipped),
                destroyedField: res.destroyedField
                    ? {
                        card: cloneCard(res.destroyedField.card),
                        ownerKey: mapKeyForViewer(res.destroyedField.ownerKey, viewerKey)
                    }
                    : null,
                specialEvents: mapSpecialEventsForViewer(res.specialEvents, viewerKey)
            }));
            return;
        }

        if (type === 'ACTIVATE_FIELD') {
            const handIndex = Number(msg.handIndex);
            const res = Rules.activateFieldSpell(state, seatKey, handIndex);
            if (!res.ok) {
                sendToSeat(seatKey, 'ERROR', { error: res.error });
                return;
            }
            consecutiveTimeouts[seatKey] = 0;
            syncAll();
            broadcastVfx(viewerKey => ({
                kind: 'FIELD',
                casterKey: mapKeyForViewer(seatKey, viewerKey),
                card: cloneCard(res.card),
                replacedField: res.replacedField
                    ? {
                        card: cloneCard(res.replacedField.card),
                        ownerKey: mapKeyForViewer(res.replacedField.ownerKey, viewerKey)
                    }
                    : null
            }));
            return;
        }

        if (type === 'ENTER_BATTLE') {
            const res = Rules.enterBattlePhase(state, seatKey);
            if (!res.ok) {
                sendToSeat(seatKey, 'ERROR', { error: res.error });
                return;
            }
            consecutiveTimeouts[seatKey] = 0;
            syncAll();
            return;
        }

        if (type === 'DECLARE_ATTACK') {
            const attackerSlot = Number(msg.attackerSlot);
            const targetSlot = msg.targetSlot === null || msg.targetSlot === undefined ? null : Number(msg.targetSlot);

            const atkCheck = Rules.canAttackWith(state, seatKey, attackerSlot);
            if (!atkCheck.ok) {
                sendToSeat(seatKey, 'ERROR', { error: atkCheck.error });
                return;
            }

            const defMonsters = Rules.getFieldMonsters(state, oppKey);
            if (targetSlot === null && defMonsters.length > 0) {
                sendToSeat(seatKey, 'ERROR', { error: 'Você deve atacar os monstros no campo antes de atacar diretamente.' });
                return;
            }
            if (targetSlot !== null && !state.players[oppKey].monsterZone[targetSlot]) {
                sendToSeat(seatKey, 'ERROR', { error: 'Monstro alvo não encontrado.' });
                return;
            }

            const attackerCard = state.players[seatKey].monsterZone[attackerSlot];
            const targetCard = targetSlot !== null ? state.players[oppKey].monsterZone[targetSlot] : null;
            const effAttacker = attackerCard && Rules.getEffectiveMonsterStats
                ? Rules.getEffectiveMonsterStats(state, attackerCard)
                : null;
            const attackerSnapshot = cloneCard(attackerCard);
            if (attackerSnapshot && effAttacker) {
                attackerSnapshot.effectiveAtk = effAttacker.atk;
                attackerSnapshot.effectiveDef = effAttacker.def;
            }
            const preSnapshot = {
                lp: {
                    player: state.players.player.lp,
                    npc: state.players.npc.lp
                },
                attackerCard: attackerSnapshot,
                targetCard: cloneCard(targetCard),
                targetWasFaceDown: Boolean(targetCard && targetCard.faceDown),
                attackerExisted: Boolean(attackerCard),
                targetExisted: Boolean(targetCard)
            };

            const readyTraps = Rules.getReadyTraps(state, oppKey);
            if (readyTraps.length > 0) {
                consecutiveTimeouts[seatKey] = 0;
                pauseTurnTimer('trap');
                const expiresAt = Date.now() + trapTimeoutMs;
                pendingTrap = {
                    attackerKey: seatKey,
                    defenderKey: oppKey,
                    attackerSlot,
                    targetSlot,
                    attackerCard: cloneCard(attackerCard),
                    targetCard: cloneCard(targetCard),
                    readyTraps,
                    preSnapshot,
                    expiresAt,
                    timer: setTimeout(() => {
                        finalizePendingAttack(null);
                    }, trapTimeoutMs)
                };
                syncAll();
                sendToSeat(oppKey, 'TRAP_PROMPT', buildTrapPromptPayload(pendingTrap));
                return;
            }

            consecutiveTimeouts[seatKey] = 0;
            pendingTrap = {
                attackerKey: seatKey,
                defenderKey: oppKey,
                attackerSlot,
                targetSlot,
                preSnapshot,
                timer: null
            };
            finalizePendingAttack(null);
            return;
        }

        if (type === 'END_TURN') {
            const res = Rules.endTurn(state);
            if (!res.ok) {
                sendToSeat(seatKey, 'ERROR', { error: res.error });
                return;
            }
            consecutiveTimeouts[seatKey] = 0;
            checkMatchFinishedCleanup();
            if (!state.winner) {
                startTurnTimer(turnTimeoutMs);
            }
            syncAll();

            if (res.drawnBy && !state.winner) {
                broadcastVfx(viewerKey => ({
                    kind: 'DRAW',
                    ownerKey: mapKeyForViewer(res.drawnBy, viewerKey),
                    count: 1
                }));
            }

            if (!state.winner && Rules.canUseTwist(state, state.activePlayer)) {
                sendToSeat(state.activePlayer, 'TWIST_PROMPT', {});
            }
            return;
        }

        if (type === 'TWIST_SKIP') {
            const res = Rules.skipTwist(state, seatKey);
            if (!res.ok) {
                sendToSeat(seatKey, 'ERROR', { error: res.error });
                return;
            }
            consecutiveTimeouts[seatKey] = 0;
            checkMatchFinishedCleanup();
            syncAll();
            return;
        }

        if (type === 'TWIST_SELECT') {
            const res = Rules.resolveTwist(state, seatKey, String(msg.optionId || ''));
            if (!res.ok) {
                sendToSeat(seatKey, 'ERROR', { error: res.error });
                return;
            }
            consecutiveTimeouts[seatKey] = 0;
            checkMatchFinishedCleanup();

            if (res.needsGraveyardChoice && res.beneficiary) {
                pauseTurnTimer('graveyard');
                const expiresAt = Date.now() + graveyardTimeoutMs;
                pendingGraveyard = {
                    beneficiaryKey: res.beneficiary,
                    expiresAt,
                    timer: setTimeout(() => {
                        finalizePendingGraveyard(null, true);
                    }, graveyardTimeoutMs),
                    twistResult: {
                        ok: true,
                        roll: res.roll,
                        outcome: res.outcome,
                        beneficiary: res.beneficiary,
                        option: res.option,
                        effectData: res.effectData
                    }
                };
            }

            syncAll();

            broadcastVfx(viewerKey => ({
                kind: 'TWIST',
                result: {
                    ok: true,
                    roll: res.roll,
                    outcome: res.outcome,
                    beneficiary: mapKeyForViewer(res.beneficiary, viewerKey),
                    roller: mapKeyForViewer(seatKey, viewerKey),
                    option: res.option,
                    needsGraveyardChoice: res.needsGraveyardChoice && res.beneficiary === viewerKey,
                    effectData: res.effectData ? {
                        ...res.effectData,
                        recoveredCard: null,
                        destroyedCard: cloneCard(res.effectData.destroyedCard),
                        destroyedOwner: mapKeyForViewer(res.effectData.destroyedOwner, viewerKey)
                    } : undefined,
                    specialEvents: mapSpecialEventsForViewer(res.specialEvents, viewerKey)
                }
            }));

            if (res.needsGraveyardChoice && res.beneficiary && pendingGraveyard) {
                sendToSeat(res.beneficiary, 'GRAVEYARD_PROMPT', {
                    graveyard: (state.players[res.beneficiary].graveyard || []).map(cloneCard),
                    timeoutMs: Math.max(1000, pendingGraveyard.expiresAt - Date.now())
                });
            }
        }
    }

    function handleDisconnect(seatKey) {
        if (!seats[seatKey]) return;
        seats[seatKey].connected = false;
        syncAll();

        if (!state || state.winner) return;

        clearReconnectTimer(seatKey);
        const oppKey = seatKey === 'player' ? 'npc' : 'player';
        reconnectTimers[seatKey] = setTimeout(() => {
            reconnectTimers[seatKey] = null;
            if (!state || state.winner || seats[seatKey].connected) return;
            state.winner = oppKey;
            state.winReason = `Vitória por W.O.! ${seats[seatKey].user.displayName} desconectou e não retornou a tempo.`;
            State.addLog(state, `FIM DE DUELO: ${state.winReason}`, 'gameover');
            checkMatchFinishedCleanup();
            syncAll();
        }, reconnectTimeoutMs);
    }

    function handleReconnect(seatKey) {
        if (!seats[seatKey] || !state) return;
        clearReconnectTimer(seatKey);
        seats[seatKey].connected = true;

        sendToSeat(seatKey, 'ROOM_REJOINED', { state: buildViewForSeat(seatKey) });
        const oppKey = seatKey === 'player' ? 'npc' : 'player';
        sendToSeat(oppKey, 'STATE_SYNC', { state: buildViewForSeat(oppKey) });

        if (pendingTrap && pendingTrap.defenderKey === seatKey) {
            sendToSeat(seatKey, 'TRAP_PROMPT', buildTrapPromptPayload(pendingTrap));
        }
        if (pendingGraveyard && pendingGraveyard.beneficiaryKey === seatKey) {
            sendToSeat(seatKey, 'GRAVEYARD_PROMPT', {
                graveyard: (state.players[seatKey].graveyard || []).map(cloneCard),
                timeoutMs: Math.max(1000, (pendingGraveyard.expiresAt || Date.now()) - Date.now())
            });
        }
    }

    function getState() {
        return state;
    }

    function getSeatForUserId(userId) {
        if (seats.player.user.id === userId) return 'player';
        if (seats.npc.user.id === userId) return 'npc';
        return null;
    }

    function destroy() {
        clearPendingTrap();
        clearPendingGraveyard();
        clearTurnTimer();
        clearReconnectTimer('player');
        clearReconnectTimer('npc');
    }

    return {
        roomCode,
        startMatch,
        handleAction,
        handleDisconnect,
        handleReconnect,
        getState,
        getSeatForUserId,
        destroy
    };
}

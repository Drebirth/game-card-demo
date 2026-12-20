(function () {
    'use strict';

    const root = typeof window !== 'undefined' ? window : globalThis;
    root.CardDuel = root.CardDuel || {};

    let state = null;
    let duelGeneration = 0;
    let pendingTrapResolver = null;
    let pendingTwistContinueResolver = null;
    let pendingGraveyardResolver = null;
    let activeNpcId = null;
    let outcomeStingerPlayed = false;
    let trapCountdownTimer = null;
    let pvpEventsBound = false;
    let pvpVfxChain = Promise.resolve();
    let duelHistoryLockArmed = false;
    let navigationLockListenersBound = false;

    const PVP_ACTIVE_KEY = 'card_duel_pvp_active';

    function getApis() {
        return {
            Api: root.CardDuel.Api,
            State: root.CardDuel.State,
            Rules: root.CardDuel.Rules,
            NpcAI: root.CardDuel.NpcAI,
            Renderer: root.CardDuel.Renderer,
            Lobby: root.CardDuel.Lobby,
            CardStudio: root.CardDuel.CardStudio,
            PvpClient: root.CardDuel.PvpClient,
            FieldBackdrop: root.CardDuel.FieldBackdrop,
            VFX: root.CardDuel.VFX,
            SFX: root.CardDuel.SFX,
            BGM: root.CardDuel.BGM
        };
    }

    function isP2pMode() {
        return Boolean(state && state.mode === 'p2p');
    }

    function isArenaBridgeMode() {
        return (
            typeof window !== 'undefined' &&
            (window.location.pathname === '/arena' || window.location.pathname === '/arena.html')
        );
    }

    function setPvpActiveFlag(active) {
        try {
            if (typeof sessionStorage !== 'undefined') {
                if (active) sessionStorage.setItem(PVP_ACTIVE_KEY, '1');
                else sessionStorage.removeItem(PVP_ACTIVE_KEY);
            }
        } catch {
            // Ignora indisponibilidade de storage
        }
    }

    function hasPvpActiveFlag() {
        try {
            return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(PVP_ACTIVE_KEY) === '1';
        } catch {
            return false;
        }
    }

    function syncArenaUtilityButtons() {
        const { VFX, SFX, BGM } = getApis();
        const speedBtn = document.getElementById('btn-toggle-speed');
        if (speedBtn && VFX) {
            const mult = VFX.getSpeedMultiplier ? VFX.getSpeedMultiplier() : 1;
            speedBtn.textContent = `⚡ ${mult}x`;
            speedBtn.classList.toggle('is-fast', mult === 2);
        }
        const soundBtn = document.getElementById('btn-toggle-sound');
        if (soundBtn && SFX) {
            const muted = SFX.isMuted ? SFX.isMuted() : false;
            soundBtn.textContent = muted ? '🔇' : '🔊';
            soundBtn.classList.toggle('is-muted', muted);
        }
        const bgmBtn = document.getElementById('btn-toggle-bgm');
        if (bgmBtn && BGM) {
            const bgmMuted = BGM.isMuted ? BGM.isMuted() : false;
            bgmBtn.textContent = bgmMuted ? '🎵✕' : '🎵';
            bgmBtn.classList.toggle('is-muted', bgmMuted);
        }
        const bgmSlider = document.getElementById('bgm-volume-slider');
        if (bgmSlider && BGM) {
            bgmSlider.value = String(Math.round((BGM.getVolume ? BGM.getVolume() : 0.35) * 100));
        }
    }

    function syncBattleMusicState() {
        const { BGM } = getApis();
        if (!state || !BGM) return;
        if (state.winner) {
            if (!outcomeStingerPlayed) {
                outcomeStingerPlayed = true;
                BGM.playOutcomeStinger(state.winner);
            }
            return;
        }
        const isCritical = state.players.player.lp <= 1200 || state.players.npc.lp <= 1200;
        BGM.setCritical(isCritical);
    }

    async function playSpecialEventsSequence(events, isStale) {
        if (!state || !Array.isArray(events) || events.length === 0) return;
        const { Renderer, VFX } = getApis();
        Renderer.render(state);
        syncBattleMusicState();
        if (VFX && VFX.playSpecialEvents) {
            await VFX.playSpecialEvents(events, state, isStale);
        }
        if (!isStale()) {
            Renderer.render(state);
            syncBattleMusicState();
        }
    }

    function showView(viewId) {
        const views = ['view-auth', 'view-lobby', 'view-cards-studio', 'view-arena'];
        for (let i = 0; i < views.length; i++) {
            const el = document.getElementById(views[i]);
            if (el) {
                el.classList.toggle('hidden', views[i] !== viewId);
            }
        }
        if (viewId !== 'view-arena') {
            const { VFX, FieldBackdrop } = getApis();
            if (VFX && typeof VFX.clearFieldHolograms === 'function') {
                VFX.clearFieldHolograms();
            }
            if (FieldBackdrop && typeof FieldBackdrop.clear === 'function') {
                FieldBackdrop.clear();
            }
        }
        syncDuelNavigationLock();
    }

    function isArenaViewVisible() {
        const arenaView = document.getElementById('view-arena');
        return Boolean(arenaView && arenaView.classList && !arenaView.classList.contains('hidden'));
    }

    function isDuelNavigationLocked() {
        return Boolean(isArenaViewVisible() && state && !state.winner);
    }

    function canPlayerConcedeNow() {
        return Boolean(state && !state.winner && !state.isBusy && state.activePlayer === 'player');
    }

    function hasBlockingDuelModalOpen() {
        const ids = ['trap-modal', 'twist-modal', 'graveyard-modal'];
        for (let i = 0; i < ids.length; i++) {
            const el = document.getElementById(ids[i]);
            if (el && el.classList && !el.classList.contains('hidden')) {
                return true;
            }
        }
        return false;
    }

    function syncDuelNavigationLock() {
        if (typeof window === 'undefined' || !window.history) return;
        if (isDuelNavigationLocked()) {
            if (!duelHistoryLockArmed) {
                duelHistoryLockArmed = true;
                try {
                    window.history.pushState({ cardDuelLock: true }, '', window.location.href);
                } catch {
                    // Ignora restrições de histórico do ambiente
                }
            }
            return;
        }

        if (duelHistoryLockArmed) {
            duelHistoryLockArmed = false;
            if (window.history.state && window.history.state.cardDuelLock) {
                try {
                    window.history.replaceState({ cardDuelLock: false }, '', window.location.href);
                } catch {
                    // Ignora restrições de histórico do ambiente
                }
            }
        }
    }

    async function executeConcedeDuel() {
        if (!canPlayerConcedeNow()) return;
        if (isP2pMode()) {
            getApis().PvpClient.send('CONCEDE');
            return;
        }

        const { Rules, Renderer } = getApis();
        const res = Rules.concedeDuel(state, 'player');
        if (!res || !res.ok) return;

        syncDuelNavigationLock();
        Renderer.render(state);
        await syncDuelOutcomeIfNeeded();
    }

    function openConcedeConfirmModal() {
        if (!canPlayerConcedeNow()) return;
        const subtitle = isP2pMode()
            ? 'Você se renderá e a vitória será concedida ao seu oponente.'
            : 'O duelo será encerrado como derrota e registrado no seu histórico.';

        openActionModal(
            '🏳️ Desistir do Duelo?',
            subtitle,
            [
                {
                    label: 'Confirmar Desistência',
                    className: 'btn-danger',
                    onClick: () => {
                        executeConcedeDuel();
                    }
                },
                {
                    label: 'Continuar Duelando',
                    className: 'btn-outline',
                    onClick: () => {}
                }
            ]
        );
    }

    function bindDuelNavigationLockListeners() {
        if (navigationLockListenersBound || typeof window === 'undefined') return;
        navigationLockListenersBound = true;

        window.addEventListener('popstate', () => {
            if (!isDuelNavigationLocked()) {
                duelHistoryLockArmed = false;
                return;
            }
            duelHistoryLockArmed = true;
            try {
                window.history.pushState({ cardDuelLock: true }, '', window.location.href);
            } catch {
                // Ignora restrições de histórico do ambiente
            }
            if (canPlayerConcedeNow() && !hasBlockingDuelModalOpen()) {
                openConcedeConfirmModal();
            } else {
                const hintEl = document.getElementById('action-hint');
                if (hintEl) {
                    hintEl.textContent = 'Aguarde seu turno para poder desistir do duelo.';
                }
            }
        });

        window.addEventListener('beforeunload', event => {
            if (!isDuelNavigationLocked()) return;
            event.preventDefault();
            event.returnValue = '';
        });
    }

    async function syncDuelOutcomeIfNeeded() {
        syncBattleMusicState();
        syncDuelNavigationLock();
        if (!state || !state.winner || state.resultReported || !state.npcId) return;
        const { Api, Lobby } = getApis();
        if (!Api || !Api.getToken()) return;

        state.resultReported = true;
        try {
            const res = await Api.reportDuelResult({
                npcId: state.npcId,
                outcome: state.winner,
                turns: state.turnNumber,
                playerLp: state.players.player.lp,
                npcLp: state.players.npc.lp
            });

            if (res && res.user && Lobby) {
                Lobby.setCurrentUser(res.user);
            }

            const rewardBox = document.getElementById('gameover-reward');
            if (rewardBox && res && (res.rewardCard || res.unlockedNpc)) {
                rewardBox.innerHTML = '';

                if (res.rewardCard) {
                    const card = res.rewardCard;
                    const cardSection = document.createElement('div');
                    cardSection.innerHTML =
                        '<div class="reward-heading">NOVA CARTA CONQUISTADA!</div>' +
                        '<div class="reward-card-row">' +
                        '<span class="reward-icon">' + (card.icon || '✦') + '</span>' +
                        '<div><strong>' + card.name + '</strong>' +
                        '<div class="reward-desc">' + card.desc + '</div></div>' +
                        '</div>';
                    rewardBox.appendChild(cardSection);
                }

                if (res.unlockedNpc) {
                    const npc = res.unlockedNpc;
                    const unlockSection = document.createElement('div');
                    unlockSection.className = 'unlock-banner';
                    unlockSection.innerHTML =
                        '<div class="reward-heading">🔓 NOVO DUELISTA DESBLOQUEADO!</div>' +
                        '<div class="reward-card-row">' +
                        '<span class="reward-icon">' + (npc.avatar || '🤖') + '</span>' +
                        '<div><strong>' + npc.name + ' (Nv. ' + npc.level + ')</strong>' +
                        '<div class="reward-desc">' + npc.title + ' agora está disponível no Lobby!</div></div>' +
                        '</div>';
                    rewardBox.appendChild(unlockSection);
                }

                rewardBox.classList.remove('hidden');
            }
        } catch (err) {
            console.error('Falha ao registrar resultado do duelo:', err);
        }
    }

    function closeCardSpotlight() {
        const overlay = document.getElementById('card-spotlight');
        if (overlay) {
            overlay.classList.add('hidden');
        }
    }

    function openCardSpotlight(card, options = {}) {
        if (!card) return;
        const overlay = document.getElementById('card-spotlight');
        const body = document.getElementById('card-spotlight-body');
        const { Renderer } = getApis();
        if (!overlay || !body || !Renderer || !Renderer.buildCardSpotlightContent) return;

        body.innerHTML = '';
        body.appendChild(Renderer.buildCardSpotlightContent(card, state, options));
        overlay.classList.remove('hidden');
    }

    function closeActionModal() {
        document.getElementById('action-modal').classList.add('hidden');
        const preview = document.getElementById('action-modal-card-preview');
        if (preview) {
            preview.innerHTML = '';
            preview.classList.add('hidden');
        }
    }

    function openActionModal(title, subtitle, buttons, cardForPreview = null) {
        closeCardSpotlight();
        const modal = document.getElementById('action-modal');
        document.getElementById('action-modal-title').textContent = title;
        document.getElementById('action-modal-subtitle').textContent = subtitle || '';

        const preview = document.getElementById('action-modal-card-preview');
        const { Renderer } = getApis();
        if (preview) {
            preview.innerHTML = '';
            if (cardForPreview && Renderer && Renderer.buildCardSpotlightContent) {
                preview.appendChild(Renderer.buildCardSpotlightContent(cardForPreview, state, {
                    compact: true,
                    hideDesc: true
                }));
                preview.classList.remove('hidden');
            } else {
                preview.classList.add('hidden');
            }
        }

        const actionsBox = document.getElementById('action-modal-buttons');
        actionsBox.innerHTML = '';

        for (let i = 0; i < buttons.length; i++) {
            const cfg = buttons[i];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn ' + (cfg.className || 'btn-primary');
            btn.textContent = cfg.label;
            btn.disabled = Boolean(cfg.disabled);
            btn.addEventListener('click', () => {
                closeActionModal();
                cfg.onClick();
            });
            actionsBox.appendChild(btn);
        }

        modal.classList.remove('hidden');
    }

    function closeTrapModal(chosenSlot) {
        if (trapCountdownTimer) {
            clearInterval(trapCountdownTimer);
            trapCountdownTimer = null;
        }
        const timerEl = document.getElementById('trap-modal-timer');
        if (timerEl) timerEl.classList.add('hidden');
        const modal = document.getElementById('trap-modal');
        modal.classList.add('hidden');
        if (pendingTrapResolver) {
            const resolve = pendingTrapResolver;
            pendingTrapResolver = null;
            resolve(chosenSlot);
        }
    }

    function askPlayerTrap(attackerCard, targetCard, readyTraps, timeoutMs = null) {
        return new Promise(resolve => {
            pendingTrapResolver = resolve;
            if (trapCountdownTimer) {
                clearInterval(trapCountdownTimer);
                trapCountdownTimer = null;
            }

            const descEl = document.getElementById('trap-modal-desc');
            const optionsEl = document.getElementById('trap-modal-options');
            const timerEl = document.getElementById('trap-modal-timer');

            descEl.textContent = targetCard
                ? attackerCard.name + ' (ATK ' + attackerCard.atk + ') está atacando seu ' + targetCard.name + '! Deseja ativar uma Armadilha?'
                : attackerCard.name + ' (ATK ' + attackerCard.atk + ') está realizando um ataque direto! Deseja ativar uma Armadilha?';

            optionsEl.innerHTML = '';
            for (let i = 0; i < readyTraps.length; i++) {
                const entry = readyTraps[i];
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'btn btn-combat';
                btn.textContent = 'Ativar ' + entry.card.name + ' (' + entry.card.desc + ')';
                btn.addEventListener('click', () => closeTrapModal(entry.slot));
                optionsEl.appendChild(btn);
            }

            if (timerEl) {
                if (timeoutMs && timeoutMs > 0) {
                    const deadline = Date.now() + timeoutMs;
                    const updateTimer = () => {
                        const secs = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
                        timerEl.textContent = `Tempo restante: ${secs}s`;
                        if (secs <= 0 && trapCountdownTimer) {
                            clearInterval(trapCountdownTimer);
                            trapCountdownTimer = null;
                            closeTrapModal(null);
                        }
                    };
                    timerEl.classList.remove('hidden');
                    updateTimer();
                    trapCountdownTimer = setInterval(updateTimer, 500);
                } else {
                    timerEl.classList.add('hidden');
                }
            }

            document.getElementById('trap-modal').classList.remove('hidden');
        });
    }

    function closeTwistModal() {
        const modal = document.getElementById('twist-modal');
        if (modal) modal.classList.add('hidden');
        if (pendingTwistContinueResolver) {
            const resolve = pendingTwistContinueResolver;
            pendingTwistContinueResolver = null;
            resolve();
        }
    }

    function closeGraveyardModal(chosenIndex = null) {
        const modal = document.getElementById('graveyard-modal');
        if (modal) modal.classList.add('hidden');
        if (pendingGraveyardResolver) {
            const resolve = pendingGraveyardResolver;
            pendingGraveyardResolver = null;
            resolve(chosenIndex);
        }
    }

    function askPlayerGraveyardCard(graveyard) {
        return new Promise(resolve => {
            pendingGraveyardResolver = resolve;
            const list = document.getElementById('graveyard-picker-list');
            list.innerHTML = '';

            for (let i = 0; i < graveyard.length; i++) {
                const card = graveyard[i];
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'graveyard-pick-card card-' + card.type;

                const icon = document.createElement('span');
                icon.className = 'graveyard-pick-icon';
                icon.textContent = card.icon || '✦';

                const info = document.createElement('div');
                info.className = 'graveyard-pick-info';
                const title = document.createElement('strong');
                title.textContent = card.name;
                const sub = document.createElement('span');
                sub.textContent = card.type === 'monster'
                    ? `ATK ${card.atk} / DEF ${card.def}`
                    : card.desc;
                info.appendChild(title);
                info.appendChild(sub);

                btn.appendChild(icon);
                btn.appendChild(info);
                btn.addEventListener('click', () => closeGraveyardModal(i));
                list.appendChild(btn);
            }

            document.getElementById('graveyard-modal').classList.remove('hidden');
        });
    }

    function openPlayerTwistModal() {
        const { State, Rules, Renderer } = getApis();
        if (!state || !Rules.canUseTwist(state, 'player')) return;

        const modal = document.getElementById('twist-modal');
        const optionsStage = document.getElementById('twist-options-stage');
        const diceStage = document.getElementById('twist-dice-stage');
        const list = document.getElementById('twist-options-list');

        document.getElementById('twist-modal-title').textContent = '🎲 Reviravolta — Sua Escolha!';
        document.getElementById('twist-modal-subtitle').textContent =
            'Escolha uma opção e role o dado d10 (6–10 ativa • 5 anula • 1–4 reverte ao NPC).';

        optionsStage.classList.remove('hidden');
        diceStage.classList.add('hidden');
        list.innerHTML = '';

        const options = State.TWIST_OPTIONS || [];
        for (let i = 0; i < options.length; i++) {
            const opt = options[i];
            const check = Rules.canSelectTwistOption(state, 'player', opt.id);

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'twist-option-btn';
            btn.disabled = !check.ok;

            const icon = document.createElement('span');
            icon.className = 'twist-option-icon';
            icon.textContent = opt.icon;

            const text = document.createElement('div');
            text.className = 'twist-option-text';
            const title = document.createElement('strong');
            title.textContent = `${opt.number}. ${opt.title}`;
            const desc = document.createElement('span');
            desc.textContent = check.ok ? opt.desc : `${opt.desc} (${check.error})`;
            text.appendChild(title);
            text.appendChild(desc);

            btn.appendChild(icon);
            btn.appendChild(text);
            btn.addEventListener('click', () => {
                if (isP2pMode()) {
                    closeTwistModal();
                    getApis().PvpClient.send('TWIST_SELECT', { optionId: opt.id });
                    return;
                }
                runTwistSequence('player', opt.id);
            });
            list.appendChild(btn);
        }

        Renderer.render(state);
        modal.classList.remove('hidden');
    }

    function waitForTwistContinue(autoMs) {
        return new Promise(resolve => {
            let timer = null;
            const finish = () => {
                if (timer) clearTimeout(timer);
                pendingTwistContinueResolver = null;
                resolve();
            };
            pendingTwistContinueResolver = finish;
            timer = setTimeout(finish, autoMs);
        });
    }

    async function showTwistDiceResultModal(result, rollerKey, isStale) {
        const { VFX } = getApis();
        const modal = document.getElementById('twist-modal');
        const optionsStage = document.getElementById('twist-options-stage');
        const diceStage = document.getElementById('twist-dice-stage');
        const chosenLabel = document.getElementById('twist-chosen-label');
        const dieBox = document.getElementById('twist-die-box');
        const dieValue = document.getElementById('twist-die-value');
        const resultText = document.getElementById('twist-result-text');
        const resultDetail = document.getElementById('twist-result-detail');
        const continueBtn = document.getElementById('btn-twist-continue');

        const oppLabel = state && state.mode === 'p2p' ? state.players.npc.name : 'NPC';
        document.getElementById('twist-modal-title').textContent = rollerKey === 'player'
            ? '🎲 Sua Reviravolta!'
            : `🎲 Reviravolta de ${state.players.npc.name}!`;
        document.getElementById('twist-modal-subtitle').textContent =
            '6–10 ativa para quem rolou • 5 anula • 1–4 reverte para o oponente.';

        optionsStage.classList.add('hidden');
        diceStage.classList.remove('hidden');
        continueBtn.classList.add('hidden');

        chosenLabel.textContent = `${result.option.icon} ${result.option.title}`;
        dieBox.className = 'twist-die-box is-rolling';
        resultText.textContent = 'Rolando dado d10...';
        resultText.className = 'twist-result-text';
        resultDetail.textContent = '';

        modal.classList.remove('hidden');

        const rollStart = Date.now();
        while (Date.now() - rollStart < 850) {
            if (isStale()) return;
            dieValue.textContent = String(Math.floor(Math.random() * 10) + 1);
            await VFX.wait(75);
        }
        if (isStale()) return;

        dieValue.textContent = String(result.roll);
        dieBox.classList.remove('is-rolling');

        if (result.outcome === 'cancelled') {
            dieBox.classList.add('is-cancelled');
            resultText.textContent = 'Dado 5 — Reviravolta ANULADA!';
            resultText.classList.add('is-cancelled');
            resultDetail.textContent = 'Ninguém recebeu a vantagem neste turno.';
        } else if (result.outcome === 'roller') {
            dieBox.classList.add('is-success');
            resultText.textContent = rollerKey === 'player'
                ? `Dado ${result.roll} — Vantagem ATIVADA!`
                : `Dado ${result.roll} — ${oppLabel} ativou a vantagem!`;
            resultText.classList.add('is-success');
            resultDetail.textContent = result.option.desc;
        } else {
            dieBox.classList.add('is-reversed');
            resultText.textContent = result.beneficiary === 'player'
                ? `Dado ${result.roll} — REVERTIDA para você!`
                : `Dado ${result.roll} — REVERTIDA para ${oppLabel}!`;
            resultText.classList.add('is-reversed');
            resultDetail.textContent = `A vantagem "${result.option.title}" foi para o oponente!`;
        }

        continueBtn.classList.remove('hidden');
        await waitForTwistContinue(2200);
        if (isStale()) return;

        closeTwistModal();
    }

    async function runTwistSequence(rollerKey, optionId) {
        const { Rules, Renderer, VFX } = getApis();
        if (!state) return;

        const capturedGen = duelGeneration;
        const isStale = () => capturedGen !== duelGeneration;
        const manageBusy = rollerKey === 'player';

        if (manageBusy) {
            state.isBusy = true;
            Renderer.render(state);
        }

        try {
            const result = Rules.resolveTwist(state, rollerKey, optionId);
            if (!result.ok) {
                closeTwistModal();
                return;
            }

            await showTwistDiceResultModal(result, rollerKey, isStale);
            if (isStale()) return;

            if (
                result.effectData &&
                result.effectData.destroyedOwner &&
                result.effectData.destroyedSlot !== null &&
                VFX.cacheDestroySnapshot
            ) {
                VFX.cacheDestroySnapshot(
                    result.effectData.destroyedOwner,
                    result.effectData.destroyedSlot,
                    result.effectData.destroyedCard
                );
            }

            Renderer.render(state);
            syncBattleMusicState();
            VFX.playTwistEffect(result, state);

            if (result.option && result.option.id === 'draw_3' && result.effectData && result.effectData.drawnCount > 0) {
                await VFX.playDrawAnimation(result.beneficiary, result.effectData.drawnCount, isStale);
                if (isStale()) return;
            }

            if (result.specialEvents && result.specialEvents.length > 0) {
                await playSpecialEventsSequence(result.specialEvents, isStale);
                if (isStale()) return;
            }

            if (result.needsGraveyardChoice && state.players.player.graveyard.length > 0) {
                const pickedIdx = await askPlayerGraveyardCard(state.players.player.graveyard);
                if (isStale()) return;
                if (Number.isInteger(pickedIdx)) {
                    Rules.completeTwistGraveyardRecovery(state, 'player', pickedIdx);
                    Renderer.render(state);
                    VFX.playTwistEffect(result, state);
                }
            }

            await VFX.wait(280);
            await syncDuelOutcomeIfNeeded();
        } finally {
            if (manageBusy && !isStale()) {
                state.isBusy = false;
                Renderer.render(state);
            }
        }
    }

    function handleHandCardClick(handIndex) {
        const { Rules, Renderer, VFX } = getApis();
        const card = state.players.player.hand[handIndex];
        if (!card) return;

        if (card.type === 'monster') {
            const check = Rules.canSummonMonster(state, 'player', handIndex);
            openActionModal(
                card.name,
                check.ok ? card.desc : check.error,
                [
                    {
                        label: 'Invocar em Ataque (ATK ' + card.atk + ')',
                        className: 'btn-combat',
                        disabled: !check.ok,
                        onClick: async () => {
                            if (isP2pMode()) {
                                getApis().PvpClient.send('SUMMON', { handIndex, position: 'ATK' });
                                return;
                            }
                            const capturedGen = duelGeneration;
                            const isStale = () => capturedGen !== duelGeneration;
                            const res = Rules.summonMonster(state, 'player', handIndex, 'ATK');
                            Renderer.render(state);
                            if (!res.ok) return;
                            VFX.playSummonEffect('player', res.slot);
                            if (res.specialEvents && res.specialEvents.length > 0) {
                                state.isBusy = true;
                                Renderer.render(state);
                                try {
                                    await playSpecialEventsSequence(res.specialEvents, isStale);
                                    if (!isStale()) {
                                        await syncDuelOutcomeIfNeeded();
                                    }
                                } finally {
                                    if (!isStale()) {
                                        state.isBusy = false;
                                        Renderer.render(state);
                                    }
                                }
                            }
                        }
                    },
                    {
                        label: 'Invocar em Defesa (DEF ' + card.def + ')',
                        className: 'btn-primary',
                        disabled: !check.ok,
                        onClick: () => {
                            if (isP2pMode()) {
                                getApis().PvpClient.send('SUMMON', { handIndex, position: 'DEF' });
                                return;
                            }
                            const res = Rules.summonMonster(state, 'player', handIndex, 'DEF');
                            if (res.ok && state.inspectedCard === res.card) {
                                state.inspectedCard = null;
                            }
                            Renderer.render(state);
                            if (res.ok) VFX.playSummonEffect('player', res.slot);
                        }
                    }
                ],
                card
            );
            return;
        }

        if (card.type === 'spell' || card.type === 'equip') {
            const actCheck = Rules.canActivateSpell(state, 'player', 'hand', handIndex);
            const setCheck = Rules.canSetSpellOrTrap(state, 'player', handIndex);
            const subtitle = actCheck.ok ? card.desc : actCheck.error;
            const isEquip = card.type === 'equip';

            openActionModal(card.name, subtitle, [
                {
                    label: isEquip ? 'Equipar em Monstro' : 'Ativar Magia Agora',
                    className: 'btn-primary',
                    disabled: !actCheck.ok,
                    onClick: () => {
                        if (card.needsTarget) {
                            state.pendingSpellAction = { source: 'hand', index: handIndex, card };
                            state.inspectedCard = card;
                            closeCardSpotlight();
                            Renderer.render(state);
                        } else {
                            executePlayerSpell('hand', handIndex, null);
                        }
                    }
                },
                {
                    label: 'Baixar Virada para Baixo',
                    className: 'btn-outline',
                    disabled: !setCheck.ok,
                    onClick: () => {
                        if (isP2pMode()) {
                            getApis().PvpClient.send('SET_SPELL_TRAP', { handIndex });
                            return;
                        }
                        const res = Rules.setSpellOrTrap(state, 'player', handIndex);
                        Renderer.render(state);
                        if (res.ok) VFX.playSetEffect('player', res.slot);
                    }
                }
            ], card);
            return;
        }

        if (card.type === 'field') {
            const fieldCheck = Rules.canActivateFieldSpell(state, 'player', handIndex);
            const activeField = state.activeField && state.activeField.card ? state.activeField.card : null;
            const replaceNote = activeField
                ? ` (Substituirá "${activeField.name}", enviando-a ao cemitério.)`
                : '';
            openActionModal(
                card.name,
                fieldCheck.ok ? card.desc + replaceNote : fieldCheck.error,
                [
                    {
                        label: activeField ? 'Substituir Magia de Campo' : 'Ativar Magia de Campo',
                        className: 'btn-primary',
                        disabled: !fieldCheck.ok,
                        onClick: () => executePlayerFieldSpell(handIndex)
                    }
                ],
                card
            );
            return;
        }

        if (card.type === 'trap') {
            const setCheck = Rules.canSetSpellOrTrap(state, 'player', handIndex);
            const trapOppLabel = isP2pMode() ? 'o oponente' : 'o NPC';
            openActionModal(
                card.name,
                setCheck.ok ? card.desc + ` (Ativável quando ${trapOppLabel} atacar nos próximos turnos.)` : setCheck.error,
                [
                    {
                        label: 'Baixar Armadilha',
                        className: 'btn-primary',
                        disabled: !setCheck.ok,
                        onClick: () => {
                            if (isP2pMode()) {
                                getApis().PvpClient.send('SET_SPELL_TRAP', { handIndex });
                                return;
                            }
                            const res = Rules.setSpellOrTrap(state, 'player', handIndex);
                            Renderer.render(state);
                            if (res.ok) VFX.playSetEffect('player', res.slot);
                        }
                    }
                ],
                card
            );
        }
    }

    function handlePlayerMonsterClick(slotIndex) {
        const { Rules, Renderer } = getApis();
        const monster = state.players.player.monsterZone[slotIndex];
        if (!monster) return;

        if (state.phase === 'MAIN') {
            const check = Rules.canChangePosition(state, 'player', slotIndex);
            const nextPos = monster.position === 'ATK' ? 'Defesa' : 'Ataque';
            openActionModal(
                monster.name,
                check.ok ? 'Posição atual: ' + monster.position + '. Deseja alterar?' : check.error,
                [
                    {
                        label: 'Mudar para ' + nextPos,
                        className: 'btn-primary',
                        disabled: !check.ok,
                        onClick: async () => {
                            if (isP2pMode()) {
                                getApis().PvpClient.send('CHANGE_POSITION', { slotIndex });
                                return;
                            }
                            const capturedGen = duelGeneration;
                            const isStale = () => capturedGen !== duelGeneration;
                            const res = Rules.changeMonsterPosition(state, 'player', slotIndex);
                            if (isHiddenDefenseMonster(monster) && state.inspectedCard === monster) {
                                state.inspectedCard = null;
                            }
                            Renderer.render(state);
                            if (res.ok && res.specialEvents && res.specialEvents.length > 0) {
                                state.isBusy = true;
                                Renderer.render(state);
                                try {
                                    await playSpecialEventsSequence(res.specialEvents, isStale);
                                    if (!isStale()) {
                                        await syncDuelOutcomeIfNeeded();
                                    }
                                } finally {
                                    if (!isStale()) {
                                        state.isBusy = false;
                                        Renderer.render(state);
                                    }
                                }
                            }
                        }
                    }
                ],
                monster
            );
            return;
        }

        if (state.phase === 'BATTLE') {
            if (state.selectedAttackerSlot === slotIndex) {
                state.selectedAttackerSlot = null;
                Renderer.render(state);
                return;
            }
            const atkCheck = Rules.canAttackWith(state, 'player', slotIndex);
            if (atkCheck.ok) {
                state.selectedAttackerSlot = slotIndex;
                Renderer.render(state);
            }
        }
    }

    function handlePlayerSpellTrapClick(slotIndex) {
        const { Rules, Renderer } = getApis();
        const card = state.players.player.spellTrapZone[slotIndex];
        if (!card) return;

        if (card.type === 'equip' && !card.faceDown) {
            return;
        }

        if (card.type === 'trap') {
            const readyText = card.setTurn < state.turnNumber
                ? 'Armadilha pronta! Será oferecida automaticamente se o NPC atacar.'
                : 'Baixada neste turno. Ficará pronta a partir do próximo turno.';
            openActionModal(card.name, card.desc + ' — ' + readyText, [], card);
            return;
        }

        const actCheck = Rules.canActivateSpell(state, 'player', 'field', slotIndex);
        const isEquip = card.type === 'equip';
        openActionModal(
            card.name,
            actCheck.ok ? card.desc : actCheck.error,
            [
                {
                    label: isEquip ? 'Equipar em Monstro' : 'Ativar Magia',
                    className: 'btn-primary',
                    disabled: !actCheck.ok,
                    onClick: () => {
                        if (card.needsTarget) {
                            state.pendingSpellAction = { source: 'field', index: slotIndex, card };
                            state.inspectedCard = card;
                            closeCardSpotlight();
                            Renderer.render(state);
                        } else {
                            executePlayerSpell('field', slotIndex, null);
                        }
                    }
                }
            ],
            card
        );
    }

    function executePlayerFieldSpell(handIndex) {
        const { Rules, Renderer, VFX, PvpClient } = getApis();
        if (!state) return;

        if (isP2pMode()) {
            state.pendingSpellAction = null;
            Renderer.render(state);
            PvpClient.send('ACTIVATE_FIELD', { handIndex });
            return;
        }

        const res = Rules.activateFieldSpell(state, 'player', handIndex);
        Renderer.render(state);
        if (res.ok && VFX && VFX.playFieldActivate) {
            VFX.playFieldActivate('player', res.card, res.replacedField);
        }
    }

    async function executePlayerSpell(source, index, targetSlot) {
        const { Rules, Renderer, VFX, PvpClient } = getApis();
        const card = source === 'hand'
            ? state.players.player.hand[index]
            : state.players.player.spellTrapZone[index];
        if (!card) return;

        if (isP2pMode()) {
            state.pendingSpellAction = null;
            Renderer.render(state);
            PvpClient.send('ACTIVATE_SPELL', { source, index, targetSlot });
            return;
        }

        const capturedGen = duelGeneration;
        const isStale = () => capturedGen !== duelGeneration;
        const previewSlot = source === 'field'
            ? index
            : (card.type === 'equip' && Rules.findPreferredEquipSlot
                ? Rules.findPreferredEquipSlot(state, 'player', targetSlot)
                : null);

        try {
            state.isBusy = true;
            state.pendingSpellAction = null;
            Renderer.render(state);

            await VFX.playSpellBefore('player', card, targetSlot, isStale, state, previewSlot);
            if (isStale()) return;

            const res = Rules.activateSpell(state, 'player', source, index, targetSlot);
            Renderer.render(state);
            syncBattleMusicState();
            if (res.ok) {
                VFX.playSpellAfter('player', card, targetSlot, state, { destroyedField: res.destroyedField });
                if (res.specialEvents && res.specialEvents.length > 0) {
                    await playSpecialEventsSequence(res.specialEvents, isStale);
                    if (isStale()) return;
                }
            }
            await VFX.wait(280);
            await syncDuelOutcomeIfNeeded();
        } finally {
            if (!isStale()) {
                state.isBusy = false;
                Renderer.render(state);
            }
        }
    }

    async function executePlayerAttack(targetSlot) {
        const { Rules, NpcAI, Renderer, VFX, PvpClient } = getApis();
        if (state.selectedAttackerSlot === null) return;

        const attackerSlot = state.selectedAttackerSlot;
        if (isP2pMode()) {
            state.selectedAttackerSlot = null;
            Renderer.render(state);
            PvpClient.send('DECLARE_ATTACK', { attackerSlot, targetSlot });
            return;
        }
        const attackerCard = state.players.player.monsterZone[attackerSlot];
        const targetCard = targetSlot !== null ? state.players.npc.monsterZone[targetSlot] : null;
        const readyNpcTraps = Rules.getReadyTraps(state, 'npc');
        const npcTrapSlot = NpcAI && NpcAI.chooseNpcTrapToActivate
            ? NpcAI.chooseNpcTrapToActivate(state, attackerSlot, targetSlot)
            : (readyNpcTraps.length > 0 ? readyNpcTraps[0].slot : null);
        const trapCard = npcTrapSlot !== null ? state.players.npc.spellTrapZone[npcTrapSlot] : null;

        const capturedGen = duelGeneration;
        const isStale = () => capturedGen !== duelGeneration;

        state.isBusy = true;
        state.selectedAttackerSlot = null;
        Renderer.render(state);

        try {
            await VFX.playAttackBefore('player', attackerSlot, targetSlot, trapCard, npcTrapSlot, isStale, state);
            if (isStale()) return;

            const preSnapshot = {
                lp: {
                    player: state.players.player.lp,
                    npc: state.players.npc.lp
                },
                attackerCard: attackerCard ? { ...attackerCard } : null,
                targetCard: targetCard ? { ...targetCard } : null,
                targetWasFaceDown: Boolean(targetCard && targetCard.faceDown),
                attackerExisted: Boolean(state.players.player.monsterZone[attackerSlot]),
                targetExisted: targetSlot !== null
                    ? Boolean(state.players.npc.monsterZone[targetSlot])
                    : false
            };

            const res = Rules.resolveAttack(state, 'player', attackerSlot, targetSlot, npcTrapSlot);
            Renderer.render(state);
            syncBattleMusicState();
            await VFX.playAttackAfter('player', attackerSlot, targetSlot, preSnapshot, res, state);
            if (res.ok && res.specialEvents && res.specialEvents.length > 0) {
                await playSpecialEventsSequence(res.specialEvents, isStale);
                if (isStale()) return;
            }
            await VFX.wait(260);
            await syncDuelOutcomeIfNeeded();
        } finally {
            if (!isStale()) {
                state.isBusy = false;
                Renderer.render(state);
            }
        }
    }

    function handleArenaClick(event) {
        if (!state || state.winner || state.isBusy || state.activePlayer !== 'player') return;

        const { Rules, Renderer } = getApis();
        const cardEl = event.target.closest('.card');
        const fieldSlotEl = event.target.closest('#arena-field-slot');
        const slotEl = event.target.closest('.zone-slot');
        const targetNode = cardEl || fieldSlotEl || slotEl;

        if (targetNode) {
            const owner = targetNode.dataset.owner;
            const location = targetNode.dataset.location;
            const index = Number(targetNode.dataset.index);

            // Seleção de alvo para Magia pendente
            if (state.pendingSpellAction) {
                const pending = state.pendingSpellAction;
                if (pending.card.needsTarget === 'ally_monster' && owner === 'player' && location === 'monster') {
                    if (state.players.player.monsterZone[index]) {
                        executePlayerSpell(pending.source, pending.index, index);
                    }
                    return;
                }
                if (pending.card.needsTarget === 'enemy_monster' && owner === 'npc' && location === 'monster') {
                    if (state.players.npc.monsterZone[index]) {
                        executePlayerSpell(pending.source, pending.index, index);
                    }
                    return;
                }
                return;
            }

            if (location === 'hand' && owner === 'player' && cardEl) {
                handleHandCardClick(index);
                return;
            }

            if (location === 'monster' && owner === 'player' && cardEl) {
                handlePlayerMonsterClick(index);
                return;
            }

            if (location === 'spellTrap' && owner === 'player' && cardEl) {
                handlePlayerSpellTrapClick(index);
                return;
            }

            if (
                location === 'monster' &&
                owner === 'npc' &&
                state.phase === 'BATTLE' &&
                state.selectedAttackerSlot !== null
            ) {
                if (state.players.npc.monsterZone[index]) {
                    executePlayerAttack(index);
                } else if (Rules.getFieldMonsters(state, 'npc').length === 0) {
                    executePlayerAttack(null);
                }
                return;
            }
        }

        const directZone = event.target.closest('#npc-monster-zone.is-direct-target');
        if (directZone && state.phase === 'BATTLE' && state.selectedAttackerSlot !== null) {
            executePlayerAttack(null);
        }
    }

    function isHiddenDefenseMonster(card) {
        return Boolean(card && card.type === 'monster' && card.position === 'DEF' && card.faceDown);
    }

    function getCardFromNode(node) {
        if (!state || !node) return null;
        if (node.dataset && node.dataset.location === 'field') {
            const card = state.activeField && state.activeField.card ? state.activeField.card : null;
            return card ? { owner: state.activeField.ownerKey, location: 'field', index: 0, card } : null;
        }
        const owner = node.dataset.owner;
        const location = node.dataset.location;
        const index = Number(node.dataset.index);
        if (!owner || !location || !Number.isInteger(index) || !state.players[owner]) {
            return null;
        }

        let card = null;
        if (location === 'hand') {
            card = state.players[owner].hand[index] || null;
        } else if (location === 'monster') {
            card = state.players[owner].monsterZone[index] || null;
        } else if (location === 'spellTrap') {
            card = state.players[owner].spellTrapZone[index] || null;
        }

        return card ? { owner, location, index, card } : null;
    }

    function clearEquipLinkHighlight() {
        if (typeof document === 'undefined') return;
        document.querySelectorAll('.zone-slot.is-equip-linked-hover').forEach(el => {
            el.classList.remove('is-equip-linked-hover');
        });
    }

    function highlightEquipLinkForResolved(resolved) {
        clearEquipLinkHighlight();
        if (!state || !resolved || typeof document === 'undefined') return;
        const { Rules } = getApis();
        const { owner, location, index, card } = resolved;

        if (location === 'spellTrap' && card.type === 'equip' && !card.faceDown) {
            const target = Rules && Rules.getEquippedMonster ? Rules.getEquippedMonster(state, card) : null;
            if (!target) return;
            const eqSlot = document.querySelector(`#${owner}-spell-zone .zone-slot[data-index="${index}"]`);
            const mSlot = document.querySelector(`#${target.ownerKey}-monster-zone .zone-slot[data-index="${target.slot}"]`);
            if (eqSlot) eqSlot.classList.add('is-equip-linked-hover');
            if (mSlot) mSlot.classList.add('is-equip-linked-hover');
        } else if (location === 'monster' && Rules && Rules.getAttachedEquips) {
            const attached = Rules.getAttachedEquips(state, owner, index, card);
            if (!attached || attached.length === 0) return;
            const mSlot = document.querySelector(`#${owner}-monster-zone .zone-slot[data-index="${index}"]`);
            if (mSlot) mSlot.classList.add('is-equip-linked-hover');
            for (let i = 0; i < attached.length; i++) {
                const eqSlot = document.querySelector(`#${attached[i].ownerKey}-spell-zone .zone-slot[data-index="${attached[i].slot}"]`);
                if (eqSlot) eqSlot.classList.add('is-equip-linked-hover');
            }
        }
    }

    function handleHover(event) {
        if (!state) return;
        // Durante seleção de alvo de magia/equipamento, bloqueia hover de informação
        // para manter o Inspetor fixo na magia sendo conjurada.
        if (state.pendingSpellAction) {
            clearEquipLinkHighlight();
            return;
        }
        const targetNode =
            event.target.closest('.card') ||
            event.target.closest('#arena-field-slot.is-active') ||
            event.target.closest('.zone-slot.is-occupied');
        const resolved = getCardFromNode(targetNode);
        if (!resolved) {
            clearEquipLinkHighlight();
            return;
        }

        const { owner, location, card } = resolved;
        if (owner === 'npc') {
            if (location === 'hand' && !getApis().Rules.isHandRevealed(state, 'npc')) {
                clearEquipLinkHighlight();
                return;
            }
            if (card.faceDown) {
                clearEquipLinkHighlight();
                if (isHiddenDefenseMonster(state.inspectedCard)) {
                    state.inspectedCard = null;
                    getApis().Renderer.renderInspector(state);
                }
                return;
            }
        }

        highlightEquipLinkForResolved(resolved);

        if (state.inspectedCard !== card) {
            state.inspectedCard = card;
            getApis().Renderer.renderInspector(state);
        }
    }

    function handleMouseOut(event) {
        const fromSlot = event.target.closest('.zone-slot');
        if (fromSlot && (!event.relatedTarget || !fromSlot.contains(event.relatedTarget))) {
            clearEquipLinkHighlight();
        }
        if (!state || !isHiddenDefenseMonster(state.inspectedCard)) return;
        if (!fromSlot) return;
        if (event.relatedTarget && fromSlot.contains(event.relatedTarget)) return;

        state.inspectedCard = null;
        getApis().Renderer.renderInspector(state);
    }

    function inspectCardFromTap(event) {
        if (!state) return;
        const targetNode =
            event.target.closest('.card') ||
            event.target.closest('#arena-field-slot.is-active') ||
            event.target.closest('.zone-slot.is-occupied');
        const resolved = getCardFromNode(targetNode);
        if (!resolved) {
            if (isHiddenDefenseMonster(state.inspectedCard)) {
                state.inspectedCard = null;
                getApis().Renderer.renderInspector(state);
            }
            return;
        }

        const { owner, location, card } = resolved;
        if (owner === 'npc') {
            if (location === 'hand' && !getApis().Rules.isHandRevealed(state, 'npc')) {
                return;
            }
            if (card.faceDown) {
                return;
            }
        }

        if (isHiddenDefenseMonster(card)) {
            return;
        }

        if (state.inspectedCard !== card) {
            state.inspectedCard = card;
            getApis().Renderer.renderInspector(state);
        }
    }

    function setArenaMobileTab(tabName) {
        const isLog = tabName === 'log';
        const inspectorBtn = document.getElementById('btn-tab-inspector');
        const logBtn = document.getElementById('btn-tab-log');
        const inspectorPanel = document.querySelector('.inspector-panel');
        const logPanel = document.querySelector('.log-panel');

        if (inspectorBtn) {
            inspectorBtn.classList.toggle('is-active', !isLog);
            inspectorBtn.setAttribute('aria-selected', String(!isLog));
        }
        if (logBtn) {
            logBtn.classList.toggle('is-active', isLog);
            logBtn.setAttribute('aria-selected', String(isLog));
        }
        if (inspectorPanel) {
            inspectorPanel.classList.toggle('is-mobile-tab-active', !isLog);
        }
        if (logPanel) {
            logPanel.classList.toggle('is-mobile-tab-active', isLog);
        }
    }

    async function runOpeningDealAnimation() {
        const { Renderer, VFX } = getApis();
        if (!state) return;
        const capturedGen = duelGeneration;
        const isStale = () => capturedGen !== duelGeneration;
        state.isBusy = true;
        Renderer.render(state);
        try {
            await VFX.playOpeningDeal(isStale);
        } finally {
            if (!isStale()) {
                state.isBusy = false;
                Renderer.render(state);
            }
        }
    }

    async function handleEndTurn() {
        if (!state || state.winner || state.isBusy || state.activePlayer !== 'player') return;
        const { Rules, NpcAI, Renderer, VFX, PvpClient } = getApis();
        if (isP2pMode()) {
            PvpClient.send('END_TURN');
            return;
        }
        const capturedGen = duelGeneration;
        const isStale = () => capturedGen !== duelGeneration;

        const endRes = Rules.endTurn(state);
        if (endRes && endRes.drawnBy && !state.winner) {
            state.isBusy = true;
            Renderer.render(state);
            await VFX.playDrawAnimation(endRes.drawnBy, 1, isStale);
            if (isStale()) return;
        } else {
            Renderer.render(state);
        }

        if (state.winner) {
            state.isBusy = false;
            Renderer.render(state);
            await syncDuelOutcomeIfNeeded();
            return;
        }

        if (!state.winner && state.activePlayer === 'npc') {
            await NpcAI.runNpcTurn(state, {
                onUpdate: () => {
                    if (!isStale()) {
                        Renderer.render(state);
                        syncBattleMusicState();
                    }
                },
                onAskPlayerTrap: askPlayerTrap,
                onAfterSummon: slot => {
                    if (!isStale()) VFX.playSummonEffect('npc', slot);
                },
                onAfterSet: slot => {
                    if (!isStale()) VFX.playSetEffect('npc', slot);
                },
                onBeforeSpell: (spellCard, targetSlot, sourceSlot = null) =>
                    VFX.playSpellBefore('npc', spellCard, targetSlot, isStale, state, sourceSlot),
                onAfterSpell: (spellCard, targetSlot, spellRes) => {
                    if (!isStale()) VFX.playSpellAfter('npc', spellCard, targetSlot, state, { destroyedField: spellRes && spellRes.destroyedField });
                },
                onAfterField: (fieldCard, fieldRes) => {
                    if (!isStale() && VFX.playFieldActivate) {
                        VFX.playFieldActivate('npc', fieldCard, fieldRes && fieldRes.replacedField);
                    }
                },
                onBeforeAttack: (attackerSlot, targetSlot, trapCard, trapSlot) =>
                    VFX.playAttackBefore('npc', attackerSlot, targetSlot, trapCard, trapSlot, isStale, state),
                onAfterAttack: (attackerSlot, targetSlot, preSnapshot, res) =>
                    VFX.playAttackAfter('npc', attackerSlot, targetSlot, preSnapshot, res, state),
                onNpcTwist: optionId => runTwistSequence('npc', optionId),
                onAfterDraw: (ownerKey, count) => VFX.playDrawAnimation(ownerKey, count, isStale),
                onSpecialEvents: events => playSpecialEventsSequence(events, isStale),
                delay: ms => VFX.wait(ms),
                isStale
            });
            if (!isStale()) {
                await syncDuelOutcomeIfNeeded();
                if (!state.winner && state.activePlayer === 'player' && Rules.canUseTwist(state, 'player')) {
                    openPlayerTwistModal();
                }
            }
        } else if (!isStale()) {
            state.isBusy = false;
            Renderer.render(state);
        }
    }

    async function startDuelFromServer(npcId) {
        const { Api, State, VFX, BGM } = getApis();
        activeNpcId = npcId;
        duelGeneration += 1;
        outcomeStingerPlayed = false;
        closeActionModal();
        closeTrapModal(null);
        closeTwistModal();
        closeGraveyardModal(null);
        document.getElementById('gameover-modal').classList.add('hidden');
        VFX.clearAll();

        const setup = await Api.getDuelSetup(npcId);
        showView('view-arena');
        state = State.createInitialState({
            playerName: setup.player.displayName,
            playerDeck: setup.player.deck,
            npcProfile: setup.npc,
            npcDeck: setup.npc.deck
        });
        syncDuelNavigationLock();
        if (BGM) {
            BGM.startBattle({ level: setup.npc.level || 1, critical: false });
        }
        await runOpeningDealAnimation();
    }

    async function startNewDuel() {
        if (activeNpcId) {
            try {
                await startDuelFromServer(activeNpcId);
                return;
            } catch (err) {
                console.error('Erro ao reiniciar duelo pelo servidor:', err);
            }
        }

        duelGeneration += 1;
        outcomeStingerPlayed = false;
        closeActionModal();
        closeTrapModal(null);
        closeTwistModal();
        closeGraveyardModal(null);
        document.getElementById('gameover-modal').classList.add('hidden');

        const { State, VFX, BGM } = getApis();
        VFX.clearAll();
        state = State.createInitialState();
        syncDuelNavigationLock();
        if (BGM) {
            BGM.startBattle({ level: 1, critical: false });
        }
        await runOpeningDealAnimation();
    }

    async function returnToLobby() {
        const wasP2p = isP2pMode();
        const { PvpClient, VFX, BGM, Lobby } = getApis();

        duelGeneration += 1;
        setPvpActiveFlag(false);
        if (wasP2p && PvpClient) {
            PvpClient.setAutoReconnect(false);
            PvpClient.send('LEAVE_ROOM');
            PvpClient.disconnect();
        }

        closeActionModal();
        closeTrapModal(null);
        closeTwistModal();
        closeGraveyardModal(null);
        document.getElementById('gameover-modal').classList.add('hidden');
        VFX.clearAll();
        if (BGM) {
            BGM.stop(true);
        }
        state = null;

        if (isArenaBridgeMode()) {
            syncDuelNavigationLock();
            window.location.assign('/lobby');
            return;
        }

        showView('view-lobby');
        await Lobby.loadLobbyData();
    }

    function setPvpModalFeedback(msg = '') {
        const el = document.getElementById('pvp-modal-feedback');
        if (!el) return;
        el.textContent = msg;
        el.classList.toggle('hidden', !msg);
    }

    function setPvpStage(stage) {
        document.getElementById('pvp-idle-stage').classList.toggle('hidden', stage !== 'idle');
        document.getElementById('pvp-waiting-room-stage').classList.toggle('hidden', stage !== 'room');
        document.getElementById('pvp-waiting-queue-stage').classList.toggle('hidden', stage !== 'queue');
    }

    function closePvpModal() {
        const modal = document.getElementById('pvp-modal');
        if (modal) modal.classList.add('hidden');
        setPvpModalFeedback('');
        setPvpStage('idle');
    }

    async function openPvpModal() {
        const { PvpClient } = getApis();
        bindPvpClientEvents();
        setPvpModalFeedback('');
        setPvpStage('idle');
        document.getElementById('pvp-modal').classList.remove('hidden');
        try {
            await PvpClient.connect();
        } catch (err) {
            setPvpModalFeedback(err.message);
        }
    }

    async function handlePvpVfxEvent(event) {
        if (!event || !state) return;
        const { Renderer, VFX } = getApis();
        const capturedGen = duelGeneration;
        const isStale = () => capturedGen !== duelGeneration;

        state.isBusy = true;
        Renderer.render(state);
        try {
            if (event.kind === 'OPENING_DEAL') {
                await VFX.playOpeningDeal(isStale);
            } else if (event.kind === 'DRAW') {
                await VFX.playDrawAnimation(event.ownerKey, event.count || 1, isStale);
            } else if (event.kind === 'SUMMON') {
                VFX.playSummonEffect(event.ownerKey, event.slot);
                if (event.specialEvents && event.specialEvents.length > 0) {
                    await playSpecialEventsSequence(event.specialEvents, isStale);
                }
            } else if (event.kind === 'SET') {
                VFX.playSetEffect(event.ownerKey, event.slot);
            } else if (event.kind === 'SPELL') {
                await VFX.playSpellBefore(
                    event.casterKey,
                    event.card,
                    event.targetSlot,
                    isStale,
                    state,
                    event.source === 'field' && event.slot !== undefined ? event.slot : (event.slot !== undefined ? event.slot : null)
                );
                if (isStale()) return;
                VFX.playSpellAfter(event.casterKey, event.card, event.targetSlot, state, { destroyedField: event.destroyedField });
                if (event.specialEvents && event.specialEvents.length > 0) {
                    await playSpecialEventsSequence(event.specialEvents, isStale);
                }
            } else if (event.kind === 'FIELD' && event.card) {
                if (VFX.playFieldActivate) {
                    VFX.playFieldActivate(event.casterKey, event.card, event.replacedField);
                }
            } else if (event.kind === 'ATTACK') {
                await VFX.playAttackBefore(
                    event.attackerOwner,
                    event.attackerSlot,
                    event.targetSlot,
                    event.trapCard,
                    event.trapSlot,
                    isStale,
                    state,
                    event.preSnapshot && event.preSnapshot.attackerCard ? event.preSnapshot.attackerCard : null
                );
                if (isStale()) return;
                await VFX.playAttackAfter(
                    event.attackerOwner,
                    event.attackerSlot,
                    event.targetSlot,
                    event.preSnapshot,
                    event.result,
                    state
                );
                if (event.result && event.result.specialEvents && event.result.specialEvents.length > 0) {
                    await playSpecialEventsSequence(event.result.specialEvents, isStale);
                }
            } else if (event.kind === 'TWIST' && event.result) {
                const r = event.result;
                await showTwistDiceResultModal(r, r.roller || r.beneficiary || 'player', isStale);
                if (isStale()) return;
                Renderer.render(state);
                syncBattleMusicState();
                VFX.playTwistEffect(r, state);
                if (r.option && r.option.id === 'draw_3' && r.effectData && r.effectData.drawnCount > 0) {
                    await VFX.playDrawAnimation(r.beneficiary, r.effectData.drawnCount, isStale);
                }
                if (r.specialEvents && r.specialEvents.length > 0) {
                    await playSpecialEventsSequence(r.specialEvents, isStale);
                }
            } else if (event.kind === 'SPECIAL_EVENTS' && event.specialEvents) {
                await playSpecialEventsSequence(event.specialEvents, isStale);
            }
        } finally {
            if (!isStale() && state) {
                state.isBusy = false;
                Renderer.render(state);
                syncBattleMusicState();
            }
        }
    }

    function applyPvpStateSync(incomingState) {
        if (!incomingState) return;
        const { Renderer } = getApis();
        const prevAttacker = state ? state.selectedAttackerSlot : null;
        const prevPendingSpell = state ? state.pendingSpellAction : null;
        const prevBusy = state ? state.isBusy : false;
        const samePlayerTurn = Boolean(
            state &&
            state.duelId === incomingState.duelId &&
            incomingState.activePlayer === 'player' &&
            !incomingState.winner &&
            state.phase === incomingState.phase
        );

        state = incomingState;
        state.isBusy = prevBusy;
        if (samePlayerTurn) {
            if (prevAttacker !== null && state.players.player.monsterZone[prevAttacker]) {
                state.selectedAttackerSlot = prevAttacker;
            }
            state.pendingSpellAction = prevPendingSpell;
        }
        Renderer.render(state);
        syncBattleMusicState();
        syncDuelNavigationLock();
    }

    function bindPvpClientEvents() {
        const { PvpClient, VFX, BGM } = getApis();
        if (!PvpClient || pvpEventsBound) return;
        pvpEventsBound = true;

        PvpClient.on('ROOM_CREATED', msg => {
            document.getElementById('pvp-room-code-display').textContent = msg.code || '------';
            setPvpModalFeedback('');
            setPvpStage('room');
        });

        PvpClient.on('ROOM_CLOSED', () => {
            setPvpActiveFlag(false);
            setPvpStage('idle');
        });

        PvpClient.on('QUEUE_WAITING', () => {
            setPvpModalFeedback('');
            setPvpStage('queue');
        });

        PvpClient.on('QUEUE_LEFT', () => {
            setPvpStage('idle');
        });

        const enterPvpArena = msg => {
            activeNpcId = null;
            duelGeneration += 1;
            outcomeStingerPlayed = false;
            setPvpActiveFlag(true);
            PvpClient.setAutoReconnect(true);
            closePvpModal();
            closeActionModal();
            closeTrapModal(null);
            closeTwistModal();
            closeGraveyardModal(null);
            document.getElementById('gameover-modal').classList.add('hidden');
            VFX.clearAll();
            showView('view-arena');
            state = msg.state;
            getApis().Renderer.render(state);
            syncDuelNavigationLock();
            if (BGM) {
                BGM.startBattle({ level: 2, critical: false });
            }
            syncBattleMusicState();
        };

        PvpClient.on('MATCH_START', enterPvpArena);
        PvpClient.on('ROOM_REJOINED', enterPvpArena);

        PvpClient.on('STATE_SYNC', msg => {
            if (!msg || !msg.state) return;
            applyPvpStateSync(msg.state);
        });

        PvpClient.on('VFX_EVENT', msg => {
            if (!msg || !msg.event) return;
            pvpVfxChain = pvpVfxChain.then(() => handlePvpVfxEvent(msg.event)).catch(() => {});
        });

        PvpClient.on('TRAP_PROMPT', msg => {
            const gen = duelGeneration;
            pvpVfxChain = pvpVfxChain.then(async () => {
                if (gen !== duelGeneration || !state || state.mode !== 'p2p') return;
                const chosen = await askPlayerTrap(
                    msg.attackerCard,
                    msg.targetCard,
                    msg.readyTraps || [],
                    msg.timeoutMs || 20000
                );
                if (gen === duelGeneration) {
                    PvpClient.send('TRAP_DECISION', { slot: chosen });
                }
            });
        });

        PvpClient.on('TWIST_PROMPT', () => {
            const gen = duelGeneration;
            pvpVfxChain = pvpVfxChain.then(() => {
                if (gen !== duelGeneration || !state || state.mode !== 'p2p') return;
                if (getApis().Rules.canUseTwist(state, 'player')) {
                    openPlayerTwistModal();
                }
            });
        });

        PvpClient.on('GRAVEYARD_PROMPT', msg => {
            const gen = duelGeneration;
            pvpVfxChain = pvpVfxChain.then(async () => {
                if (gen !== duelGeneration || !state || state.mode !== 'p2p') return;
                const list = (msg && msg.graveyard) || state.players.player.graveyard || [];
                const picked = await askPlayerGraveyardCard(list);
                if (gen === duelGeneration && Number.isInteger(picked)) {
                    PvpClient.send('TWIST_GRAVEYARD_PICK', { graveyardIndex: picked });
                }
            });
        });

        PvpClient.on('ERROR', msg => {
            const errText = (msg && msg.error) || 'Erro na partida PvP.';
            const pvpModal = document.getElementById('pvp-modal');
            if (pvpModal && !pvpModal.classList.contains('hidden')) {
                setPvpModalFeedback(errText);
                return;
            }
            const hint = document.getElementById('action-hint');
            if (hint) {
                hint.textContent = '⚠️ ' + errText;
            }
        });
    }

    function openChangePasswordModal() {
        const modal = document.getElementById('change-password-modal');
        if (!modal) return;
        document.getElementById('change-pw-current').value = '';
        document.getElementById('change-pw-new').value = '';
        document.getElementById('change-pw-confirm').value = '';
        const errEl = document.getElementById('change-pw-error');
        errEl.textContent = '';
        errEl.classList.add('hidden');
        modal.classList.remove('hidden');
    }

    function closeChangePasswordModal() {
        const modal = document.getElementById('change-password-modal');
        if (modal) modal.classList.add('hidden');
    }

    async function proceedAfterAuth(user) {
        const { Lobby } = getApis();
        if (user && user.mustChangePassword) {
            openChangePasswordModal();
            return;
        }
        closeChangePasswordModal();

        if (isArenaBridgeMode()) {
            const params = new URLSearchParams(window.location.search);
            const viewParam = params.get('view');
            const npcIdParam = Number(params.get('npcId'));
            const modeParam = params.get('mode');

            if (viewParam === 'studio' && user && user.role === 'admin') {
                showView('view-cards-studio');
                await getApis().CardStudio.open();
                return;
            }

            if (Number.isInteger(npcIdParam) && npcIdParam > 0) {
                try {
                    await startDuelFromServer(npcIdParam);
                    return;
                } catch (err) {
                    console.error('Falha ao iniciar duelo direto via /arena:', err);
                    window.location.assign('/lobby');
                    return;
                }
            }

            if (modeParam === 'pvp') {
                showView('view-lobby');
                await Lobby.loadLobbyData();
                if (hasPvpActiveFlag()) {
                    const { PvpClient } = getApis();
                    if (PvpClient) {
                        bindPvpClientEvents();
                        PvpClient.connect().catch(() => {
                            setPvpActiveFlag(false);
                        });
                    }
                    return;
                }
                await openPvpModal();
                return;
            }
        }

        showView('view-lobby');
        await Lobby.loadLobbyData();

        if (hasPvpActiveFlag()) {
            const { PvpClient } = getApis();
            if (PvpClient) {
                bindPvpClientEvents();
                PvpClient.connect().catch(() => {
                    setPvpActiveFlag(false);
                });
            }
        }
    }

    async function init() {
        const { Api, Lobby, CardStudio } = getApis();
        bindDuelNavigationLockListeners();

        const arena = document.querySelector('.arena-column');
        arena.addEventListener('click', event => {
            const wasPendingSpell = Boolean(state && state.pendingSpellAction);
            if (!wasPendingSpell) {
                inspectCardFromTap(event);
            }
            const beforeActionHidden = document.getElementById('action-modal').classList.contains('hidden');
            const clickedBattleTarget =
                state &&
                state.phase === 'BATTLE' &&
                state.activePlayer === 'player' &&
                state.selectedAttackerSlot !== null &&
                event.target.closest('#npc-monster-zone');
            const resolved = getCardFromNode(
                event.target.closest('.card') ||
                event.target.closest('#arena-field-slot.is-active') ||
                event.target.closest('.zone-slot.is-occupied')
            );

            handleArenaClick(event);

            const afterActionHidden = document.getElementById('action-modal').classList.contains('hidden');
            if (resolved && beforeActionHidden && afterActionHidden && !clickedBattleTarget && !wasPendingSpell && !state.pendingSpellAction) {
                const { owner, location, card } = resolved;
                const isBattleOwnSelection =
                    state.phase === 'BATTLE' &&
                    state.activePlayer === 'player' &&
                    owner === 'player' &&
                    location === 'monster';
                const canRevealNpc =
                    owner !== 'npc' ||
                    (!card.faceDown && (location !== 'hand' || getApis().Rules.isHandRevealed(state, 'npc')));

                if (canRevealNpc && !isBattleOwnSelection) {
                    const contextLabel = location === 'field'
                        ? (owner === 'player' ? 'Seu Campo' : 'Campo do Oponente')
                        : (owner === 'player' ? 'Sua Carta' : 'Oponente');
                    openCardSpotlight(card, { contextLabel });
                }
            }
        });
        arena.addEventListener('mouseover', handleHover);
        arena.addEventListener('mouseout', handleMouseOut);

        const inspectorBox = document.getElementById('card-inspector');
        if (inspectorBox) {
            inspectorBox.addEventListener('click', event => {
                if (!event.target.closest('.inspector-banner')) return;
                if (state && state.inspectedCard) {
                    openCardSpotlight(state.inspectedCard);
                }
            });
        }

        const spotlight = document.getElementById('card-spotlight');
        if (spotlight) {
            spotlight.addEventListener('click', event => {
                if (event.target === spotlight) closeCardSpotlight();
            });
        }
        const closeSpotlightBtn = document.getElementById('btn-close-spotlight');
        if (closeSpotlightBtn) {
            closeSpotlightBtn.addEventListener('click', closeCardSpotlight);
        }
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                closeCardSpotlight();
            }
        });

        const mobileTabs = document.getElementById('arena-mobile-tabs');
        if (mobileTabs) {
            mobileTabs.addEventListener('click', event => {
                const btn = event.target.closest('[data-mobile-tab]');
                if (!btn) return;
                setArenaMobileTab(btn.dataset.mobileTab);
            });
        }

        document.getElementById('btn-new-duel').addEventListener('click', startNewDuel);
        document.getElementById('btn-toggle-speed').addEventListener('click', () => {
            getApis().VFX.toggleSpeed();
            syncArenaUtilityButtons();
        });
        document.getElementById('btn-toggle-sound').addEventListener('click', () => {
            if (getApis().SFX) {
                getApis().SFX.toggleMute();
            }
            syncArenaUtilityButtons();
        });
        document.getElementById('btn-toggle-bgm').addEventListener('click', () => {
            if (getApis().BGM) {
                getApis().BGM.toggleMute();
                getApis().BGM.unlock();
            }
            syncArenaUtilityButtons();
        });
        document.getElementById('bgm-volume-slider').addEventListener('input', event => {
            const BGM = getApis().BGM;
            if (!BGM) return;
            const nextVol = Number(event.target.value) / 100;
            BGM.setVolume(nextVol);
            if (nextVol > 0 && BGM.isMuted()) {
                BGM.setMuted(false);
            }
            BGM.unlock();
            syncArenaUtilityButtons();
        });
        document.getElementById('view-arena').addEventListener('pointerdown', () => {
            if (getApis().BGM) getApis().BGM.unlock();
        });
        syncArenaUtilityButtons();
        document.getElementById('btn-play-again').addEventListener('click', () => {
            if (isP2pMode()) {
                getApis().PvpClient.send('REMATCH_REQUEST');
                return;
            }
            startNewDuel();
        });
        document.getElementById('btn-concede-duel').addEventListener('click', () => {
            if (isP2pMode()) {
                getApis().PvpClient.send('CONCEDE');
            }
        });
        const btnMobileConcede = document.getElementById('btn-mobile-concede');
        if (btnMobileConcede) {
            btnMobileConcede.addEventListener('click', openConcedeConfirmModal);
        }
        document.getElementById('btn-back-lobby').addEventListener('click', returnToLobby);
        document.getElementById('btn-gameover-lobby').addEventListener('click', returnToLobby);

        document.getElementById('btn-battle-phase').addEventListener('click', () => {
            if (!state || state.isBusy) return;
            if (isP2pMode()) {
                getApis().PvpClient.send('ENTER_BATTLE');
                return;
            }
            const { Rules, Renderer } = getApis();
            Rules.enterBattlePhase(state, 'player');
            Renderer.render(state);
        });

        document.getElementById('btn-direct-attack').addEventListener('click', () => {
            if (!state || state.isBusy) return;
            executePlayerAttack(null);
        });

        document.getElementById('btn-cancel-action').addEventListener('click', () => {
            if (!state) return;
            state.selectedAttackerSlot = null;
            state.pendingSpellAction = null;
            getApis().Renderer.render(state);
        });

        document.getElementById('btn-end-turn').addEventListener('click', handleEndTurn);
        document.getElementById('btn-close-action-modal').addEventListener('click', closeActionModal);
        document.getElementById('btn-skip-trap').addEventListener('click', () => closeTrapModal(null));

        document.getElementById('btn-open-twist').addEventListener('click', openPlayerTwistModal);
        document.getElementById('btn-twist-minimize').addEventListener('click', () => closeTwistModal());
        document.getElementById('btn-twist-skip').addEventListener('click', () => {
            if (!state) return;
            if (isP2pMode()) {
                closeTwistModal();
                getApis().PvpClient.send('TWIST_SKIP');
                return;
            }
            const { Rules, Renderer } = getApis();
            Rules.skipTwist(state, 'player');
            closeTwistModal();
            Renderer.render(state);
        });
        document.getElementById('btn-twist-continue').addEventListener('click', () => closeTwistModal());

        document.getElementById('btn-pvp-create-room').addEventListener('click', () => {
            setPvpModalFeedback('');
            getApis().PvpClient.send('CREATE_ROOM');
        });
        document.getElementById('btn-pvp-join-queue').addEventListener('click', () => {
            setPvpModalFeedback('');
            getApis().PvpClient.send('QUEUE_JOIN');
        });
        document.getElementById('pvp-join-form').addEventListener('submit', e => {
            e.preventDefault();
            setPvpModalFeedback('');
            const code = document.getElementById('pvp-join-code').value.trim().toUpperCase();
            if (!code) return;
            getApis().PvpClient.send('JOIN_ROOM', { code });
        });
        document.getElementById('btn-pvp-copy-code').addEventListener('click', async () => {
            const code = document.getElementById('pvp-room-code-display').textContent.trim();
            if (!code) return;
            try {
                await navigator.clipboard.writeText(code);
                const btn = document.getElementById('btn-pvp-copy-code');
                btn.textContent = '✓ Copiado!';
                setTimeout(() => { btn.textContent = 'Copiar Código'; }, 1500);
            } catch {
                // Ignora indisponibilidade de clipboard
            }
        });
        document.getElementById('btn-pvp-cancel-wait').addEventListener('click', () => {
            getApis().PvpClient.send('LEAVE_ROOM');
            setPvpStage('idle');
        });
        document.getElementById('btn-pvp-leave-queue').addEventListener('click', () => {
            getApis().PvpClient.send('QUEUE_LEAVE');
            setPvpStage('idle');
        });
        document.getElementById('btn-pvp-close').addEventListener('click', () => {
            if (!isP2pMode()) {
                getApis().PvpClient.send('LEAVE_ROOM');
                getApis().PvpClient.send('QUEUE_LEAVE');
            }
            closePvpModal();
            if (
                !isP2pMode() &&
                isArenaBridgeMode() &&
                new URLSearchParams(window.location.search).get('mode') === 'pvp'
            ) {
                window.location.assign('/lobby');
            }
        });

        CardStudio.init({
            onBackToLobby: async () => {
                if (isArenaBridgeMode()) {
                    window.location.assign('/lobby');
                    return;
                }
                showView('view-lobby');
                await Lobby.loadLobbyData();
            }
        });

        document.getElementById('change-password-form').addEventListener('submit', async event => {
            event.preventDefault();
            const errEl = document.getElementById('change-pw-error');
            const submitBtn = document.getElementById('btn-change-pw-submit');
            errEl.textContent = '';
            errEl.classList.add('hidden');

            const currentPassword = document.getElementById('change-pw-current').value;
            const newPassword = document.getElementById('change-pw-new').value;
            const confirmPassword = document.getElementById('change-pw-confirm').value;

            if (newPassword !== confirmPassword) {
                errEl.textContent = 'A confirmação não confere com a nova senha.';
                errEl.classList.remove('hidden');
                return;
            }

            submitBtn.disabled = true;
            try {
                const res = await Api.changePassword({ currentPassword, newPassword });
                Api.setToken(res.token);
                Lobby.setCurrentUser(res.user);
                closeChangePasswordModal();
                showView('view-lobby');
                await Lobby.loadLobbyData();
            } catch (err) {
                errEl.textContent = err.message;
                errEl.classList.remove('hidden');
            } finally {
                submitBtn.disabled = false;
            }
        });

        document.getElementById('btn-change-pw-logout').addEventListener('click', () => {
            closeChangePasswordModal();
            Api.setToken(null);
            activeNpcId = null;
            state = null;
            showView('view-auth');
        });

        Lobby.init({
            onAuthenticated: async user => {
                await proceedAfterAuth(user);
            },
            onOpenCardStudio: async () => {
                const user = Lobby.getCurrentUser ? Lobby.getCurrentUser() : null;
                if (!user || user.role !== 'admin') return;
                showView('view-cards-studio');
                await CardStudio.open();
            },
            onStartDuel: async npcId => {
                await startDuelFromServer(npcId);
            },
            onOpenPvpModal: async () => {
                await openPvpModal();
            },
            onLogout: () => {
                setPvpActiveFlag(false);
                if (getApis().PvpClient) {
                    getApis().PvpClient.disconnect();
                }
                closePvpModal();
                closeChangePasswordModal();
                Api.setToken(null);
                CardStudio.closeDeleteModal();
                if (getApis().BGM) getApis().BGM.stop(false);
                activeNpcId = null;
                state = null;
                showView('view-auth');
            }
        });

        if (Api.getToken()) {
            try {
                const meRes = await Api.me();
                const user = meRes && meRes.user;
                if (user) {
                    Lobby.setCurrentUser(user);
                    await proceedAfterAuth(user);
                    return;
                }
            } catch {
                Api.setToken(null);
            }
        }

        if (isArenaBridgeMode()) {
            window.location.replace('/login');
            return;
        }
        showView('view-auth');
    }

    document.addEventListener('DOMContentLoaded', init);
})();

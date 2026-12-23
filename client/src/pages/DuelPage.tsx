import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArenaTopbar } from '../components/Duel/ArenaTopbar';
import { Battlefield } from '../components/Duel/Battlefield';
import { ControlBar } from '../components/Duel/ControlBar';
import {
    DuelModals,
    type ActionModalState,
    type GraveyardPromptState,
    type TrapPromptState,
    type TwistModalState
} from '../components/Duel/DuelModals';
import { DuelistHud } from '../components/Duel/DuelistHud';
import { SidebarPanels } from '../components/Duel/SidebarPanels';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { loadDuelRuntime, mountDuelStylesheets } from '../services/duelEngineLoader';
import {
    consumePendingMatchState,
    getPvpActiveFlag,
    setPvpActiveFlag
} from '../services/pvpSessionStore';
import type {
    CardDuelRuntime,
    DuelCard,
    DuelOwner,
    DuelResultResponse,
    DuelState,
    ReadyTrapEntry,
    TwistResult
} from '../types/duel';

function isHiddenDefenseMonster(card: DuelCard | null | undefined): boolean {
    return Boolean(card && card.type === 'monster' && card.position === 'DEF' && card.faceDown);
}

function getHandCardKey(card: DuelCard, idx: number): string {
    return card.instanceId || `${card.id}-${idx}`;
}

export default function DuelPage() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { setUser } = useAuth();

    const npcIdParam = Number(searchParams.get('npcId'));
    const isPvpRoute = searchParams.get('mode') === 'pvp';

    const runtimeRef = useRef<CardDuelRuntime | null>(null);
    const stateRef = useRef<DuelState | null>(null);
    const duelGenRef = useRef(0);
    const outcomeStingerPlayedRef = useRef(false);
    const lockArmedRef = useRef(false);
    const pvpVfxChainRef = useRef<Promise<void>>(Promise.resolve());
    const trapResolverRef = useRef<((slot: number | null) => void) | null>(null);
    const graveyardResolverRef = useRef<((idx: number | null) => void) | null>(null);
    const twistContinueResolverRef = useRef<(() => void) | null>(null);

    const [ready, setReady] = useState(false);
    const [loadError, setLoadError] = useState('');
    const [tick, setTick] = useState(0);

    const [speed, setSpeed] = useState(1);
    const [sfxEnabled, setSfxEnabled] = useState(true);
    const [bgmEnabled, setBgmEnabled] = useState(true);
    const [bgmVolume, setBgmVolume] = useState(35);
    const [mobileTab, setMobileTab] = useState<'inspector' | 'log'>('inspector');
    const [focusedHandCardId, setFocusedHandCardId] = useState<string | null>(null);
    const [hintOverride, setHintOverride] = useState<string | null>(null);

    const [actionModal, setActionModal] = useState<ActionModalState | null>(null);
    const [trapPrompt, setTrapPrompt] = useState<TrapPromptState | null>(null);
    const [twistModal, setTwistModal] = useState<TwistModalState | null>(null);
    const [graveyardPrompt, setGraveyardPrompt] = useState<GraveyardPromptState | null>(null);
    const [spotlightCard, setSpotlightCard] = useState<DuelCard | null>(null);
    const [rewardInfo, setRewardInfo] = useState<DuelResultResponse | null>(null);

    useEffect(() => {
        if (!spotlightCard) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setSpotlightCard(null);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [spotlightCard]);

    const commit = useCallback((sync = false) => {
        if (sync) {
            try {
                flushSync(() => setTick(t => t + 1));
                return;
            } catch {
                // Fallback seguro caso esteja dentro de render/effect
            }
        }
        setTick(t => t + 1);
    }, []);

    const isNavigationLocked = useCallback(() => {
        const s = stateRef.current;
        return Boolean(s && !s.winner);
    }, []);

    const syncNavigationLock = useCallback(() => {
        if (typeof window === 'undefined' || !window.history) return;
        if (isNavigationLocked()) {
            if (!lockArmedRef.current) {
                lockArmedRef.current = true;
                try {
                    window.history.pushState({ cardDuelLock: true }, '', window.location.href);
                } catch {
                    // Ignora restrições do ambiente
                }
            }
            return;
        }
        if (lockArmedRef.current) {
            lockArmedRef.current = false;
            if (window.history.state && (window.history.state as { cardDuelLock?: boolean }).cardDuelLock) {
                try {
                    window.history.replaceState({ cardDuelLock: false }, '', window.location.href);
                } catch {
                    // Ignora restrições do ambiente
                }
            }
        }
    }, [isNavigationLocked]);

    const syncBattleMusicState = useCallback(() => {
        const rt = runtimeRef.current;
        const s = stateRef.current;
        if (!rt?.BGM || !s) return;
        if (s.winner) {
            if (!outcomeStingerPlayedRef.current) {
                outcomeStingerPlayedRef.current = true;
                rt.BGM.playOutcomeStinger?.(s.winner);
            }
            return;
        }
        const minLp = Math.min(s.players.player.lp, s.players.npc.lp);
        rt.BGM.setCriticalMode?.(minLp <= 1200);
    }, []);

    const syncDuelOutcomeIfNeeded = useCallback(async () => {
        syncBattleMusicState();
        syncNavigationLock();
        const s = stateRef.current;
        if (!s || !s.winner || s.resultReported || !s.npcId) return;
        if (!api.getToken()) return;

        s.resultReported = true;
        try {
            const res = await api.reportDuelResult({
                npcId: s.npcId,
                outcome: s.winner,
                turns: s.turnNumber,
                playerLp: s.players.player.lp,
                npcLp: s.players.npc.lp
            });
            if (res?.user) setUser(res.user);
            if (res?.rewardCard || res?.unlockedNpc) {
                setRewardInfo(res);
            }
        } catch (err) {
            console.error('Falha ao registrar resultado do duelo:', err);
        }
    }, [setUser, syncBattleMusicState, syncNavigationLock]);

    const resolveTrap = useCallback((slot: number | null) => {
        setTrapPrompt(null);
        const fn = trapResolverRef.current;
        trapResolverRef.current = null;
        if (fn) fn(slot);
    }, []);

    const resolveGraveyard = useCallback((idx: number | null) => {
        setGraveyardPrompt(null);
        const fn = graveyardResolverRef.current;
        graveyardResolverRef.current = null;
        if (fn) fn(idx);
    }, []);

    const askPlayerTrap = useCallback(
        (
            attackerCard: DuelCard,
            targetCard: DuelCard | null,
            readyTraps: ReadyTrapEntry[],
            timeoutMs: number | null = null
        ): Promise<number | null> => {
            return new Promise(resolve => {
                trapResolverRef.current = resolve;
                setTrapPrompt({
                    attackerCard,
                    targetCard,
                    readyTraps,
                    deadlineMs: timeoutMs && timeoutMs > 0 ? Date.now() + timeoutMs : null,
                    resolve
                });
            });
        },
        []
    );

    const askPlayerGraveyardCard = useCallback(
        (cards: DuelCard[], timeoutMs: number | null = null): Promise<number | null> => {
            return new Promise(resolve => {
                graveyardResolverRef.current = resolve;
                setGraveyardPrompt({
                    cards,
                    deadlineMs: timeoutMs && timeoutMs > 0 ? Date.now() + timeoutMs : null,
                    resolve
                });
            });
        },
        []
    );

    const closeAllModals = useCallback(() => {
        setActionModal(null);
        setSpotlightCard(null);
        setTwistModal(null);
        resolveTrap(null);
        resolveGraveyard(null);
        if (twistContinueResolverRef.current) {
            const fn = twistContinueResolverRef.current;
            twistContinueResolverRef.current = null;
            fn();
        }
    }, [resolveTrap, resolveGraveyard]);

    const waitForTwistContinue = useCallback((autoMs: number): Promise<void> => {
        return new Promise(resolve => {
            let timer: number | null = null;
            const finish = () => {
                if (timer !== null) window.clearTimeout(timer);
                twistContinueResolverRef.current = null;
                resolve();
            };
            twistContinueResolverRef.current = finish;
            timer = window.setTimeout(finish, autoMs);
        });
    }, []);

    const showTwistDiceResult = useCallback(
        async (result: TwistResult, rollerKey: DuelOwner, isStale: () => boolean) => {
            const rt = runtimeRef.current;
            const s = stateRef.current;
            if (!rt || !s) return;

            const title =
                rollerKey === 'player'
                    ? '🎲 Sua Reviravolta!'
                    : `🎲 Reviravolta de ${s.players.npc.name}!`;
            const subtitle = '6–10 ativa para quem rolou • 5 anula • 1–4 reverte para o oponente.';

            setTwistModal({
                mode: 'dice',
                title,
                subtitle,
                diceResult: result,
                rollerKey,
                isRolling: true,
                rollingValue: Math.floor(Math.random() * 10) + 1,
                showContinue: false
            });

            const start = Date.now();
            while (Date.now() - start < 850) {
                if (isStale()) return;
                setTwistModal(prev =>
                    prev ? { ...prev, rollingValue: Math.floor(Math.random() * 10) + 1 } : null
                );
                await rt.VFX.wait(75);
            }
            if (isStale()) return;

            setTwistModal({
                mode: 'dice',
                title,
                subtitle,
                diceResult: result,
                rollerKey,
                isRolling: false,
                showContinue: true
            });

            await waitForTwistContinue(2200);
            if (!isStale()) setTwistModal(null);
        },
        [waitForTwistContinue]
    );

    const playSpecialEventsSequence = useCallback(
        async (events: Array<Record<string, unknown>> | undefined, isStale: () => boolean) => {
            const rt = runtimeRef.current;
            const s = stateRef.current;
            if (!rt || !s || !events || events.length === 0) return;
            await rt.VFX.playSpecialEvents(events, s, isStale);
            if (!isStale()) {
                commit(true);
                syncBattleMusicState();
            }
        },
        [commit, syncBattleMusicState]
    );

    const runTwistSequence = useCallback(
        async (rollerKey: DuelOwner, optionId: string) => {
            const rt = runtimeRef.current;
            const s = stateRef.current;
            if (!rt || !s) return;

            const gen = duelGenRef.current;
            const isStale = () => gen !== duelGenRef.current;
            const manageBusy = rollerKey === 'player';

            if (manageBusy) {
                s.isBusy = true;
                commit(true);
            }

            try {
                const result = rt.Rules.resolveTwist(s, rollerKey, optionId);
                if (!result.ok) {
                    setTwistModal(null);
                    return;
                }

                await showTwistDiceResult(result, rollerKey, isStale);
                if (isStale()) return;

                if (
                    result.effectData?.destroyedOwner &&
                    result.effectData.destroyedSlot !== null &&
                    result.effectData.destroyedSlot !== undefined &&
                    rt.VFX.cacheDestroySnapshot
                ) {
                    rt.VFX.cacheDestroySnapshot(
                        result.effectData.destroyedOwner,
                        result.effectData.destroyedSlot,
                        result.effectData.destroyedCard
                    );
                }

                commit(true);
                syncBattleMusicState();
                rt.VFX.playTwistEffect(result, s);

                if (
                    result.option?.id === 'draw_3' &&
                    result.effectData?.drawnCount &&
                    result.effectData.drawnCount > 0
                ) {
                    await rt.VFX.playDrawAnimation(
                        result.beneficiary || rollerKey,
                        result.effectData.drawnCount,
                        isStale
                    );
                    if (isStale()) return;
                }

                if (result.specialEvents && result.specialEvents.length > 0) {
                    await playSpecialEventsSequence(result.specialEvents, isStale);
                    if (isStale()) return;
                }

                if (result.needsGraveyardChoice && s.players.player.graveyard.length > 0) {
                    const pickedIdx = await askPlayerGraveyardCard(s.players.player.graveyard);
                    if (isStale()) return;
                    if (Number.isInteger(pickedIdx)) {
                        rt.Rules.completeTwistGraveyardRecovery(s, 'player', pickedIdx as number);
                        commit(true);
                        rt.VFX.playTwistEffect(result, s);
                    }
                }

                await rt.VFX.wait(280);
                await syncDuelOutcomeIfNeeded();
            } finally {
                if (manageBusy && !isStale() && stateRef.current) {
                    stateRef.current.isBusy = false;
                    commit();
                }
            }
        },
        [
            askPlayerGraveyardCard,
            commit,
            playSpecialEventsSequence,
            showTwistDiceResult,
            syncBattleMusicState,
            syncDuelOutcomeIfNeeded
        ]
    );

    const openPlayerTwistModal = useCallback(() => {
        const rt = runtimeRef.current;
        const s = stateRef.current;
        if (!rt || !s || !rt.Rules.canUseTwist(s, 'player')) return;

        const options = (rt.State.TWIST_OPTIONS || []).map(opt => {
            const check = rt.Rules.canSelectTwistOption(s, 'player', opt.id);
            return { option: opt, ok: check.ok, error: check.error };
        });

        setTwistModal({
            mode: 'choose',
            title: '🎲 Reviravolta — Sua Escolha!',
            subtitle:
                'Escolha uma opção e role o dado d10 (6–10 ativa • 5 anula • 1–4 reverte ao oponente).',
            options
        });
    }, []);

    const canPlayerConcedeNow = useCallback(() => {
        const s = stateRef.current;
        return Boolean(s && !s.winner && !s.isBusy && s.activePlayer === 'player');
    }, []);

    const executeConcedeDuel = useCallback(async () => {
        const rt = runtimeRef.current;
        const s = stateRef.current;
        if (!rt || !s || !canPlayerConcedeNow()) return;

        if (s.mode === 'p2p') {
            rt.PvpClient.send('CONCEDE');
            return;
        }

        const res = rt.Rules.concedeDuel(s, 'player');
        if (!res.ok) return;
        syncNavigationLock();
        commit(true);
        await syncDuelOutcomeIfNeeded();
    }, [canPlayerConcedeNow, commit, syncDuelOutcomeIfNeeded, syncNavigationLock]);

    const openConcedeConfirmModal = useCallback(() => {
        const s = stateRef.current;
        if (!s || !canPlayerConcedeNow()) return;
        setSpotlightCard(null);
        setActionModal({
            title: '🏳️ Desistir do Duelo?',
            subtitle:
                s.mode === 'p2p'
                    ? 'Você se renderá e a vitória será concedida ao seu oponente.'
                    : 'O duelo será encerrado como derrota e registrado no seu histórico.',
            card: null,
            buttons: [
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
        });
    }, [canPlayerConcedeNow, executeConcedeDuel]);

    const runOpeningDealAnimation = useCallback(async () => {
        const rt = runtimeRef.current;
        const s = stateRef.current;
        if (!rt || !s) return;
        const gen = duelGenRef.current;
        const isStale = () => gen !== duelGenRef.current;
        s.isBusy = true;
        commit(true);
        try {
            await rt.VFX.playOpeningDeal(isStale);
        } finally {
            if (!isStale() && stateRef.current) {
                stateRef.current.isBusy = false;
                commit();
            }
        }
    }, [commit]);

    const startPveDuel = useCallback(
        async (npcId: number) => {
            const rt = runtimeRef.current;
            if (!rt) return;

            duelGenRef.current += 1;
            outcomeStingerPlayedRef.current = false;
            setRewardInfo(null);
            setHintOverride(null);
            closeAllModals();
            rt.VFX.clearAll();
            rt.FieldBackdrop?.clear();

            const setup = await api.getDuelSetup(npcId);
            const nextState = rt.State.createInitialState({
                playerName: setup.player.displayName,
                playerDeck: setup.player.deck,
                npcProfile: setup.npc,
                npcDeck: setup.npc.deck
            });
            stateRef.current = nextState;
            setReady(true);
            commit(true);
            syncNavigationLock();

            rt.BGM?.startBattle?.({ level: setup.npc.level || 1, critical: false });
            await runOpeningDealAnimation();
        },
        [closeAllModals, commit, runOpeningDealAnimation, syncNavigationLock]
    );

    const handlePvpVfxEvent = useCallback(
        async (event: Record<string, unknown>) => {
            const rt = runtimeRef.current;
            const s = stateRef.current;
            if (!rt || !s || !event) return;
            const gen = duelGenRef.current;
            const isStale = () => gen !== duelGenRef.current;

            s.isBusy = true;
            commit(true);
            try {
                const kind = String(event.kind || '');
                if (kind === 'OPENING_DEAL') {
                    await rt.VFX.playOpeningDeal(isStale);
                } else if (kind === 'DRAW') {
                    await rt.VFX.playDrawAnimation(
                        event.ownerKey as DuelOwner,
                        Number(event.count) || 1,
                        isStale
                    );
                } else if (kind === 'SUMMON') {
                    rt.VFX.playSummonEffect(event.ownerKey as DuelOwner, Number(event.slot));
                    if (Array.isArray(event.specialEvents) && event.specialEvents.length > 0) {
                        await playSpecialEventsSequence(
                            event.specialEvents as Array<Record<string, unknown>>,
                            isStale
                        );
                    }
                } else if (kind === 'SET') {
                    rt.VFX.playSetEffect(event.ownerKey as DuelOwner, Number(event.slot));
                } else if (kind === 'SPELL') {
                    await rt.VFX.playSpellBefore(
                        event.casterKey as DuelOwner,
                        event.card as DuelCard,
                        event.targetSlot !== undefined ? (event.targetSlot as number | null) : null,
                        isStale,
                        s,
                        event.slot !== undefined ? Number(event.slot) : null
                    );
                    if (isStale()) return;
                    rt.VFX.playSpellAfter(
                        event.casterKey as DuelOwner,
                        event.card as DuelCard,
                        event.targetSlot !== undefined ? (event.targetSlot as number | null) : null,
                        s,
                        { destroyedField: event.destroyedField }
                    );
                    if (Array.isArray(event.specialEvents) && event.specialEvents.length > 0) {
                        await playSpecialEventsSequence(
                            event.specialEvents as Array<Record<string, unknown>>,
                            isStale
                        );
                    }
                } else if (kind === 'FIELD' && event.card) {
                    rt.VFX.playFieldActivate(
                        event.casterKey as DuelOwner,
                        event.card as DuelCard,
                        event.replacedField as DuelState['activeField']
                    );
                } else if (kind === 'ATTACK') {
                    const preSnap = (event.preSnapshot || {}) as Record<string, unknown>;
                    await rt.VFX.playAttackBefore(
                        event.attackerOwner as DuelOwner,
                        Number(event.attackerSlot),
                        event.targetSlot !== undefined ? (event.targetSlot as number | null) : null,
                        (event.trapCard as DuelCard) || null,
                        event.trapSlot !== undefined ? (event.trapSlot as number | null) : null,
                        isStale,
                        s,
                        (preSnap.attackerCard as DuelCard) || null
                    );
                    if (isStale()) return;
                    const atkRes = (event.result || {}) as Record<string, unknown>;
                    await rt.VFX.playAttackAfter(
                        event.attackerOwner as DuelOwner,
                        Number(event.attackerSlot),
                        event.targetSlot !== undefined ? (event.targetSlot as number | null) : null,
                        preSnap,
                        atkRes,
                        s
                    );
                    if (Array.isArray(atkRes.specialEvents) && atkRes.specialEvents.length > 0) {
                        await playSpecialEventsSequence(
                            atkRes.specialEvents as Array<Record<string, unknown>>,
                            isStale
                        );
                    }
                } else if (kind === 'TWIST' && event.result) {
                    const r = event.result as TwistResult;
                    await showTwistDiceResult(r, r.roller || r.beneficiary || 'player', isStale);
                    if (isStale()) return;
                    commit(true);
                    syncBattleMusicState();
                    rt.VFX.playTwistEffect(r, s);
                    if (r.option?.id === 'draw_3' && r.effectData?.drawnCount && r.effectData.drawnCount > 0) {
                        await rt.VFX.playDrawAnimation(
                            r.beneficiary || 'player',
                            r.effectData.drawnCount,
                            isStale
                        );
                    }
                    if (r.specialEvents && r.specialEvents.length > 0) {
                        await playSpecialEventsSequence(r.specialEvents, isStale);
                    }
                } else if (kind === 'SPECIAL_EVENTS' && Array.isArray(event.specialEvents)) {
                    await playSpecialEventsSequence(
                        event.specialEvents as Array<Record<string, unknown>>,
                        isStale
                    );
                }
            } finally {
                if (!isStale() && stateRef.current) {
                    stateRef.current.isBusy = false;
                    commit();
                    syncBattleMusicState();
                }
            }
        },
        [commit, playSpecialEventsSequence, showTwistDiceResult, syncBattleMusicState]
    );

    const handleBackLobby = useCallback(() => {
        const rt = runtimeRef.current;
        const s = stateRef.current;
        duelGenRef.current += 1;
        setPvpActiveFlag(false);
        if (s?.mode === 'p2p' && rt) {
            rt.PvpClient.setAutoReconnect(false);
            rt.PvpClient.send('LEAVE_ROOM');
            rt.PvpClient.disconnect();
        }
        closeAllModals();
        rt?.VFX.clearAll();
        rt?.FieldBackdrop?.clear();
        rt?.BGM?.stop?.(true);
        stateRef.current = null;
        syncNavigationLock();
        navigate('/lobby');
    }, [closeAllModals, navigate, syncNavigationLock]);

    // Mount: carrega CSS da Arena, scripts do engine e inicializa duelo PvE ou PvP
    useEffect(() => {
        let cancelled = false;
        const styleHandle = mountDuelStylesheets();
        const unsubs: Array<() => void> = [];

        (async () => {
            try {
                const [rt] = await Promise.all([loadDuelRuntime(), styleHandle.ready]);
                if (cancelled) return;
                runtimeRef.current = rt;

                setSpeed(rt.VFX.getSpeedMultiplier());
                if (rt.SFX?.isEnabled) setSfxEnabled(rt.SFX.isEnabled());
                if (rt.BGM?.isEnabled) setBgmEnabled(rt.BGM.isEnabled());
                if (rt.BGM?.getVolume) setBgmVolume(Math.round(rt.BGM.getVolume() * 100));

                if (isPvpRoute) {
                    const applyMatchStart = (nextState: DuelState) => {
                        duelGenRef.current += 1;
                        outcomeStingerPlayedRef.current = false;
                        setRewardInfo(null);
                        setHintOverride(null);
                        closeAllModals();
                        rt.VFX.clearAll();
                        rt.FieldBackdrop?.clear();
                        stateRef.current = nextState;
                        setReady(true);
                        commit(true);
                        syncNavigationLock();
                        rt.BGM?.startBattle?.({ level: 2, critical: false });
                        syncBattleMusicState();
                    };

                    unsubs.push(
                        rt.PvpClient.on('MATCH_START', msg => {
                            if (cancelled || !msg.state) return;
                            setPvpActiveFlag(true);
                            rt.PvpClient.setAutoReconnect(true);
                            applyMatchStart(msg.state as DuelState);
                        }),
                        rt.PvpClient.on('ROOM_REJOINED', msg => {
                            if (cancelled || !msg.state) return;
                            setPvpActiveFlag(true);
                            rt.PvpClient.setAutoReconnect(true);
                            applyMatchStart(msg.state as DuelState);
                        }),
                        rt.PvpClient.on('STATE_SYNC', msg => {
                            if (cancelled || !msg.state) return;
                            const incoming = msg.state as DuelState;
                            const cur = stateRef.current;
                            const keepSel =
                                cur &&
                                cur.duelId === incoming.duelId &&
                                incoming.activePlayer === 'player' &&
                                !incoming.winner &&
                                cur.phase === incoming.phase;
                            const prevAttacker = cur ? cur.selectedAttackerSlot : null;
                            const prevPending = cur ? cur.pendingSpellAction : null;
                            const prevBusy = cur ? cur.isBusy : false;
                            const prevInspected = cur ? cur.inspectedCard : null;

                            incoming.isBusy = prevBusy;
                            incoming.inspectedCard = prevInspected;
                            if (keepSel) {
                                if (
                                    prevAttacker !== null &&
                                    incoming.players.player.monsterZone[prevAttacker]
                                ) {
                                    incoming.selectedAttackerSlot = prevAttacker;
                                }
                                incoming.pendingSpellAction = prevPending;
                            }
                            stateRef.current = incoming;
                            if (!incoming.pvp?.awaitingTrap && trapResolverRef.current) {
                                trapResolverRef.current = null;
                                setTrapPrompt(null);
                            }
                            if (!incoming.pvp?.awaitingGraveyard && graveyardResolverRef.current) {
                                graveyardResolverRef.current = null;
                                setGraveyardPrompt(null);
                            }
                            commit();
                            syncBattleMusicState();
                            syncNavigationLock();
                        }),
                        rt.PvpClient.on('VFX_EVENT', msg => {
                            if (cancelled || !msg.event) return;
                            pvpVfxChainRef.current = pvpVfxChainRef.current
                                .then(() => handlePvpVfxEvent(msg.event as Record<string, unknown>))
                                .catch(() => {});
                        }),
                        rt.PvpClient.on('TRAP_PROMPT', msg => {
                            const gen = duelGenRef.current;
                            pvpVfxChainRef.current = pvpVfxChainRef.current.then(async () => {
                                if (cancelled || gen !== duelGenRef.current || stateRef.current?.mode !== 'p2p') return;
                                const chosen = await askPlayerTrap(
                                    msg.attackerCard as DuelCard,
                                    (msg.targetCard as DuelCard) || null,
                                    (msg.readyTraps as ReadyTrapEntry[]) || [],
                                    Number(msg.timeoutMs) || 20000
                                );
                                if (!cancelled && gen === duelGenRef.current) {
                                    rt.PvpClient.send('TRAP_DECISION', { slot: chosen });
                                }
                            });
                        }),
                        rt.PvpClient.on('TWIST_PROMPT', () => {
                            const gen = duelGenRef.current;
                            pvpVfxChainRef.current = pvpVfxChainRef.current.then(() => {
                                if (cancelled || gen !== duelGenRef.current || !stateRef.current) return;
                                if (rt.Rules.canUseTwist(stateRef.current, 'player')) {
                                    openPlayerTwistModal();
                                }
                            });
                        }),
                        rt.PvpClient.on('GRAVEYARD_PROMPT', msg => {
                            const gen = duelGenRef.current;
                            pvpVfxChainRef.current = pvpVfxChainRef.current.then(async () => {
                                if (cancelled || gen !== duelGenRef.current || !stateRef.current) return;
                                const list =
                                    (msg.graveyard as DuelCard[]) ||
                                    stateRef.current.players.player.graveyard ||
                                    [];
                                const picked = await askPlayerGraveyardCard(
                                    list,
                                    Number(msg.timeoutMs) || 20000
                                );
                                if (!cancelled && gen === duelGenRef.current && Number.isInteger(picked)) {
                                    rt.PvpClient.send('TWIST_GRAVEYARD_PICK', { graveyardIndex: picked });
                                }
                            });
                        }),
                        rt.PvpClient.on('TURN_TIMEOUT', msg => {
                            if (cancelled) return;
                            setActionModal(null);
                            setTwistModal(null);
                            rt.SFX?.playTurnTimeout?.();
                            const seat = msg.seat as DuelOwner | undefined;
                            const forfeit = Boolean(msg.forfeit);
                            const count = Number(msg.consecutiveTimeouts) || 1;
                            const max = Number(msg.maxConsecutiveTimeouts) || 3;
                            if (forfeit) {
                                setHintOverride(
                                    seat === 'player'
                                        ? `⏱️ Você estourou o tempo ${max} vezes seguidas (W.O.).`
                                        : `⏱️ O oponente estourou o tempo ${max} vezes seguidas — vitória por W.O.!`
                                );
                                return;
                            }
                            setHintOverride(
                                seat === 'player'
                                    ? `⏱️ Seu tempo acabou! Vez passada automaticamente (${count}/${max}).`
                                    : `⏱️ Tempo do oponente esgotado! Sua vez (${count}/${max}).`
                            );
                            window.setTimeout(() => setHintOverride(null), 3200);
                        }),
                        rt.PvpClient.on('ERROR', msg => {
                            if (cancelled) return;
                            const errText = typeof msg.error === 'string' ? msg.error : 'Erro na partida PvP.';
                            setHintOverride(`⚠️ ${errText}`);
                        })
                    );

                    const pending = consumePendingMatchState();
                    if (pending) {
                        applyMatchStart(pending);
                    } else if (getPvpActiveFlag()) {
                        await rt.PvpClient.connect();
                    } else {
                        navigate('/lobby', { replace: true });
                    }
                    return;
                }

                if (Number.isInteger(npcIdParam) && npcIdParam > 0) {
                    await startPveDuel(npcIdParam);
                } else {
                    navigate('/lobby', { replace: true });
                }
            } catch (err) {
                if (!cancelled) {
                    setLoadError(
                        err instanceof Error ? err.message : 'Erro ao iniciar a Arena de Duelo.'
                    );
                }
            }
        })();

        return () => {
            cancelled = true;
            duelGenRef.current += 1;
            for (const unsub of unsubs) unsub();
            const rt = runtimeRef.current;
            rt?.VFX.clearAll();
            rt?.FieldBackdrop?.clear();
            rt?.BGM?.stop?.(true);
            stateRef.current = null;
            if (lockArmedRef.current && typeof window !== 'undefined' && window.history.state?.cardDuelLock) {
                lockArmedRef.current = false;
                try {
                    window.history.replaceState({ cardDuelLock: false }, '', window.location.href);
                } catch {
                    // Ignora
                }
            }
            styleHandle.unmount();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Sincroniza hologramas 3D persistentes e cenário dinâmico após cada atualização de estado
    useEffect(() => {
        const rt = runtimeRef.current;
        const s = stateRef.current;
        if (!ready || !rt || !s) return;
        rt.VFX.syncFieldHolograms(s);
        rt.FieldBackdrop?.sync(s);
    }, [ready, tick]);

    // Trava de navegação: popstate + beforeunload
    useEffect(() => {
        const onPopState = () => {
            if (!isNavigationLocked()) {
                lockArmedRef.current = false;
                return;
            }
            lockArmedRef.current = true;
            try {
                window.history.pushState({ cardDuelLock: true }, '', window.location.href);
            } catch {
                // Ignora
            }
            const hasBlocking = Boolean(trapPrompt || twistModal || graveyardPrompt);
            if (canPlayerConcedeNow() && !hasBlocking) {
                openConcedeConfirmModal();
            } else {
                setHintOverride('Aguarde seu turno para poder desistir do duelo.');
                window.setTimeout(() => setHintOverride(null), 2600);
            }
        };

        const onBeforeUnload = (event: BeforeUnloadEvent) => {
            if (!isNavigationLocked()) return;
            event.preventDefault();
            event.returnValue = '';
        };

        window.addEventListener('popstate', onPopState);
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => {
            window.removeEventListener('popstate', onPopState);
            window.removeEventListener('beforeunload', onBeforeUnload);
        };
    }, [canPlayerConcedeNow, graveyardPrompt, isNavigationLocked, openConcedeConfirmModal, trapPrompt, twistModal]);

    // --- Handlers de Gameplay ---
    const executePlayerFieldSpell = useCallback(
        (handIndex: number) => {
            const rt = runtimeRef.current;
            const s = stateRef.current;
            if (!rt || !s) return;
            if (s.mode === 'p2p') {
                s.pendingSpellAction = null;
                commit();
                rt.PvpClient.send('ACTIVATE_FIELD', { handIndex });
                return;
            }
            const res = rt.Rules.activateFieldSpell(s, 'player', handIndex);
            commit(true);
            if (res.ok && res.card) {
                rt.VFX.playFieldActivate('player', res.card, res.replacedField);
            }
        },
        [commit]
    );

    const executePlayerSpell = useCallback(
        async (source: 'hand' | 'field', index: number, targetSlot: number | null) => {
            const rt = runtimeRef.current;
            const s = stateRef.current;
            if (!rt || !s) return;
            const card =
                source === 'hand' ? s.players.player.hand[index] : s.players.player.spellTrapZone[index];
            if (!card) return;

            if (s.mode === 'p2p') {
                s.pendingSpellAction = null;
                commit();
                rt.PvpClient.send('ACTIVATE_SPELL', { source, index, targetSlot });
                return;
            }

            const gen = duelGenRef.current;
            const isStale = () => gen !== duelGenRef.current;
            const previewSlot =
                source === 'field'
                    ? index
                    : card.type === 'equip' && rt.Rules.findPreferredEquipSlot
                      ? rt.Rules.findPreferredEquipSlot(s, 'player', targetSlot)
                      : null;

            try {
                s.isBusy = true;
                s.pendingSpellAction = null;
                commit(true);
                await rt.VFX.playSpellBefore('player', card, targetSlot, isStale, s, previewSlot);
                if (isStale()) return;

                const res = rt.Rules.activateSpell(s, 'player', source, index, targetSlot);
                commit(true);
                syncBattleMusicState();
                if (res.ok) {
                    rt.VFX.playSpellAfter('player', card, targetSlot, s, {
                        destroyedField: res.destroyedField
                    });
                    if (res.specialEvents && res.specialEvents.length > 0) {
                        await playSpecialEventsSequence(res.specialEvents, isStale);
                        if (isStale()) return;
                    }
                }
                await rt.VFX.wait(280);
                await syncDuelOutcomeIfNeeded();
            } finally {
                if (!isStale() && stateRef.current) {
                    stateRef.current.isBusy = false;
                    commit();
                }
            }
        },
        [commit, playSpecialEventsSequence, syncBattleMusicState, syncDuelOutcomeIfNeeded]
    );

    const executePlayerAttack = useCallback(
        async (targetSlot: number | null) => {
            const rt = runtimeRef.current;
            const s = stateRef.current;
            if (!rt || !s || s.selectedAttackerSlot === null) return;

            const attackerSlot = s.selectedAttackerSlot;
            if (s.mode === 'p2p') {
                s.selectedAttackerSlot = null;
                commit();
                rt.PvpClient.send('DECLARE_ATTACK', { attackerSlot, targetSlot });
                return;
            }

            const attackerCard = s.players.player.monsterZone[attackerSlot];
            const targetCard = targetSlot !== null ? s.players.npc.monsterZone[targetSlot] : null;
            const readyTraps = rt.Rules.getReadyTraps(s, 'npc');
            const npcTrapSlot = rt.NpcAI.chooseNpcTrapToActivate
                ? rt.NpcAI.chooseNpcTrapToActivate(s, attackerSlot, targetSlot)
                : readyTraps.length > 0
                  ? readyTraps[0].slot
                  : null;
            const trapCard = npcTrapSlot !== null ? s.players.npc.spellTrapZone[npcTrapSlot] : null;

            const gen = duelGenRef.current;
            const isStale = () => gen !== duelGenRef.current;

            s.isBusy = true;
            s.selectedAttackerSlot = null;
            commit(true);

            try {
                await rt.VFX.playAttackBefore(
                    'player',
                    attackerSlot,
                    targetSlot,
                    trapCard,
                    npcTrapSlot,
                    isStale,
                    s
                );
                if (isStale()) return;

                const preSnapshot = {
                    lp: { player: s.players.player.lp, npc: s.players.npc.lp },
                    attackerCard: attackerCard ? { ...attackerCard } : null,
                    targetCard: targetCard ? { ...targetCard } : null,
                    targetWasFaceDown: Boolean(targetCard?.faceDown),
                    attackerExisted: Boolean(s.players.player.monsterZone[attackerSlot]),
                    targetExisted:
                        targetSlot !== null ? Boolean(s.players.npc.monsterZone[targetSlot]) : false
                };

                const res = rt.Rules.resolveAttack(s, 'player', attackerSlot, targetSlot, npcTrapSlot);
                commit(true);
                syncBattleMusicState();
                await rt.VFX.playAttackAfter(
                    'player',
                    attackerSlot,
                    targetSlot,
                    preSnapshot,
                    res as unknown as Record<string, unknown>,
                    s
                );
                if (res.ok && res.specialEvents && res.specialEvents.length > 0) {
                    await playSpecialEventsSequence(res.specialEvents, isStale);
                    if (isStale()) return;
                }
                await rt.VFX.wait(260);
                await syncDuelOutcomeIfNeeded();
            } finally {
                if (!isStale() && stateRef.current) {
                    stateRef.current.isBusy = false;
                    commit();
                }
            }
        },
        [commit, playSpecialEventsSequence, syncBattleMusicState, syncDuelOutcomeIfNeeded]
    );

    const executePlayerSummon = useCallback(
        async (handIndex: number, position: 'ATK' | 'DEF', tributeSlots: number[] = []) => {
            const rt = runtimeRef.current;
            const s = stateRef.current;
            if (!rt || !s) return;
            if (s.mode === 'p2p') {
                rt.PvpClient.send('SUMMON', { handIndex, position, tributeSlots });
                return;
            }
            const gen = duelGenRef.current;
            const isStale = () => gen !== duelGenRef.current;
            const res = rt.Rules.summonMonster(s, 'player', handIndex, position, tributeSlots);
            if (position === 'DEF' && res.ok && s.inspectedCard === res.card) {
                s.inspectedCard = null;
            }
            commit(true);
            if (!res.ok) return;
            rt.VFX.playSummonEffect('player', Number(res.slot));
            if (position === 'ATK' && res.specialEvents && res.specialEvents.length > 0) {
                s.isBusy = true;
                commit(true);
                try {
                    await playSpecialEventsSequence(res.specialEvents, isStale);
                    if (!isStale()) await syncDuelOutcomeIfNeeded();
                } finally {
                    if (!isStale() && stateRef.current) {
                        stateRef.current.isBusy = false;
                        commit();
                    }
                }
            }
        },
        [commit, playSpecialEventsSequence, syncDuelOutcomeIfNeeded]
    );

    const handleHandCardClick = useCallback(
        (handIndex: number) => {
            const rt = runtimeRef.current;
            const s = stateRef.current;
            if (!rt || !s) return;
            const card = s.players.player.hand[handIndex];
            if (!card) return;

            if (card.type === 'monster') {
                const check = rt.Rules.canSummonMonster(s, 'player', handIndex);
                const requiredTributes = rt.Rules.getRequiredTributes
                    ? rt.Rules.getRequiredTributes(card)
                    : 0;
                const levelRule = rt.Cards.formatMonsterLevelRule
                    ? rt.Cards.formatMonsterLevelRule(card)
                    : '';
                const tribSuffix =
                    requiredTributes > 0
                        ? ` • ${requiredTributes} Sacrifício${requiredTributes > 1 ? 's' : ''}`
                        : '';
                const startTributeSelection = (pos: 'ATK' | 'DEF') => {
                    s.pendingSpellAction = null;
                    s.selectedAttackerSlot = null;
                    s.pendingTributeSummon = {
                        handIndex,
                        position: pos,
                        card,
                        requiredCount: requiredTributes,
                        eligibleSlots: check.eligibleSlots || [],
                        selectedSlots: []
                    };
                    s.inspectedCard = card;
                    setSpotlightCard(null);
                    commit();
                };

                setSpotlightCard(null);
                setActionModal({
                    title: card.name,
                    subtitle: check.ok
                        ? (levelRule ? `${levelRule} — ${card.desc}` : card.desc)
                        : check.error || '',
                    card,
                    buttons: [
                        {
                            label: `Invocar em Ataque (ATK ${card.atk})${tribSuffix}`,
                            className: 'btn-combat',
                            disabled: !check.ok,
                            onClick: () => {
                                if (requiredTributes > 0) {
                                    startTributeSelection('ATK');
                                    return;
                                }
                                executePlayerSummon(handIndex, 'ATK', []);
                            }
                        },
                        {
                            label: `Invocar em Defesa (DEF ${card.def})${tribSuffix}`,
                            className: 'btn-primary',
                            disabled: !check.ok,
                            onClick: () => {
                                if (requiredTributes > 0) {
                                    startTributeSelection('DEF');
                                    return;
                                }
                                executePlayerSummon(handIndex, 'DEF', []);
                            }
                        }
                    ]
                });
                return;
            }

            if (card.type === 'spell' || card.type === 'equip') {
                const actCheck = rt.Rules.canActivateSpell(s, 'player', 'hand', handIndex);
                const setCheck = rt.Rules.canSetSpellOrTrap(s, 'player', handIndex);
                setSpotlightCard(null);
                setActionModal({
                    title: card.name,
                    subtitle: actCheck.ok ? card.desc : actCheck.error || '',
                    card,
                    buttons: [
                        {
                            label: card.type === 'equip' ? 'Equipar em Monstro' : 'Ativar Magia Agora',
                            className: 'btn-primary',
                            disabled: !actCheck.ok,
                            onClick: () => {
                                if (card.needsTarget) {
                                    s.pendingSpellAction = { source: 'hand', index: handIndex, card };
                                    s.inspectedCard = card;
                                    setSpotlightCard(null);
                                    commit();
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
                                if (s.mode === 'p2p') {
                                    rt.PvpClient.send('SET_SPELL_TRAP', { handIndex });
                                    return;
                                }
                                const res = rt.Rules.setSpellOrTrap(s, 'player', handIndex);
                                commit(true);
                                if (res.ok) rt.VFX.playSetEffect('player', Number(res.slot));
                            }
                        }
                    ]
                });
                return;
            }

            if (card.type === 'field') {
                const fieldCheck = rt.Rules.canActivateFieldSpell(s, 'player', handIndex);
                const active = s.activeField?.card || null;
                const replaceNote = active
                    ? ` (Substituirá "${active.name}", enviando-a ao cemitério.)`
                    : '';
                setSpotlightCard(null);
                setActionModal({
                    title: card.name,
                    subtitle: fieldCheck.ok ? card.desc + replaceNote : fieldCheck.error || '',
                    card,
                    buttons: [
                        {
                            label: active ? 'Substituir Magia de Campo' : 'Ativar Magia de Campo',
                            className: 'btn-primary',
                            disabled: !fieldCheck.ok,
                            onClick: () => executePlayerFieldSpell(handIndex)
                        }
                    ]
                });
                return;
            }

            if (card.type === 'trap') {
                const setCheck = rt.Rules.canSetSpellOrTrap(s, 'player', handIndex);
                const oppLabel = s.mode === 'p2p' ? 'o oponente' : 'o NPC';
                setSpotlightCard(null);
                setActionModal({
                    title: card.name,
                    subtitle: setCheck.ok
                        ? `${card.desc} (Ativável quando ${oppLabel} atacar nos próximos turnos.)`
                        : setCheck.error || '',
                    card,
                    buttons: [
                        {
                            label: 'Baixar Armadilha',
                            className: 'btn-primary',
                            disabled: !setCheck.ok,
                            onClick: () => {
                                if (s.mode === 'p2p') {
                                    rt.PvpClient.send('SET_SPELL_TRAP', { handIndex });
                                    return;
                                }
                                const res = rt.Rules.setSpellOrTrap(s, 'player', handIndex);
                                commit(true);
                                if (res.ok) rt.VFX.playSetEffect('player', Number(res.slot));
                            }
                        }
                    ]
                });
            }
        },
        [commit, executePlayerFieldSpell, executePlayerSpell, playSpecialEventsSequence, syncDuelOutcomeIfNeeded]
    );

    const handlePlayerMonsterClick = useCallback(
        (slotIndex: number) => {
            const rt = runtimeRef.current;
            const s = stateRef.current;
            if (!rt || !s) return;
            const monster = s.players.player.monsterZone[slotIndex];
            if (!monster) return;

            if (s.phase === 'MAIN') {
                const check = rt.Rules.canChangePosition(s, 'player', slotIndex);
                const nextPos = monster.position === 'ATK' ? 'Defesa' : 'Ataque';
                setSpotlightCard(null);
                setActionModal({
                    title: monster.name,
                    subtitle: check.ok
                        ? `Posição atual: ${monster.position}. Deseja alterar?`
                        : check.error || '',
                    card: monster,
                    buttons: [
                        {
                            label: `Mudar para ${nextPos}`,
                            className: 'btn-primary',
                            disabled: !check.ok,
                            onClick: async () => {
                                if (s.mode === 'p2p') {
                                    rt.PvpClient.send('CHANGE_POSITION', { slotIndex });
                                    return;
                                }
                                const gen = duelGenRef.current;
                                const isStale = () => gen !== duelGenRef.current;
                                const res = rt.Rules.changeMonsterPosition(s, 'player', slotIndex);
                                if (isHiddenDefenseMonster(monster) && s.inspectedCard === monster) {
                                    s.inspectedCard = null;
                                }
                                commit(true);
                                if (res.ok && res.specialEvents && res.specialEvents.length > 0) {
                                    s.isBusy = true;
                                    commit(true);
                                    try {
                                        await playSpecialEventsSequence(res.specialEvents, isStale);
                                        if (!isStale()) await syncDuelOutcomeIfNeeded();
                                    } finally {
                                        if (!isStale() && stateRef.current) {
                                            stateRef.current.isBusy = false;
                                            commit();
                                        }
                                    }
                                }
                            }
                        }
                    ]
                });
                return;
            }

            if (s.phase === 'BATTLE') {
                if (s.selectedAttackerSlot === slotIndex) {
                    s.selectedAttackerSlot = null;
                    commit();
                    return;
                }
                if (rt.Rules.canAttackWith(s, 'player', slotIndex).ok) {
                    s.selectedAttackerSlot = slotIndex;
                    commit();
                    return;
                }
                setSpotlightCard(monster);
            }
        },
        [commit, playSpecialEventsSequence, syncDuelOutcomeIfNeeded]
    );

    const handlePlayerSpellTrapClick = useCallback(
        (slotIndex: number) => {
            const rt = runtimeRef.current;
            const s = stateRef.current;
            if (!rt || !s) return;
            const card = s.players.player.spellTrapZone[slotIndex];
            if (!card || (card.type === 'equip' && !card.faceDown)) return;

            if (card.type === 'trap') {
                const readyText =
                    (card.setTurn ?? 0) < s.turnNumber
                        ? 'Armadilha pronta! Será oferecida automaticamente se o oponente atacar.'
                        : 'Baixada neste turno. Ficará pronta a partir do próximo turno.';
                setSpotlightCard(null);
                setActionModal({
                    title: card.name,
                    subtitle: `${card.desc} — ${readyText}`,
                    card,
                    buttons: []
                });
                return;
            }

            const actCheck = rt.Rules.canActivateSpell(s, 'player', 'field', slotIndex);
            setSpotlightCard(null);
            setActionModal({
                title: card.name,
                subtitle: actCheck.ok ? card.desc : actCheck.error || '',
                card,
                buttons: [
                    {
                        label: card.type === 'equip' ? 'Equipar em Monstro' : 'Ativar Magia',
                        className: 'btn-primary',
                        disabled: !actCheck.ok,
                        onClick: () => {
                            if (card.needsTarget) {
                                s.pendingSpellAction = { source: 'field', index: slotIndex, card };
                                s.inspectedCard = card;
                                setSpotlightCard(null);
                                commit();
                            } else {
                                executePlayerSpell('field', slotIndex, null);
                            }
                        }
                    }
                ]
            });
        },
        [commit, executePlayerSpell]
    );

    const getCardFromNode = useCallback((node: Element | null) => {
        const s = stateRef.current;
        if (!s || !node) return null;
        const el = node as HTMLElement;
        if (el.dataset?.location === 'field') {
            const card = s.activeField?.card || null;
            return card ? { owner: s.activeField!.ownerKey, location: 'field', index: 0, card } : null;
        }
        const owner = el.dataset?.owner as DuelOwner | undefined;
        const location = el.dataset?.location;
        const index = Number(el.dataset?.index);
        if (!owner || !location || !Number.isInteger(index) || !s.players[owner]) return null;

        let card: DuelCard | null = null;
        if (location === 'hand') card = s.players[owner].hand[index] || null;
        else if (location === 'monster') card = s.players[owner].monsterZone[index] || null;
        else if (location === 'spellTrap') card = s.players[owner].spellTrapZone[index] || null;
        return card ? { owner, location, index, card } : null;
    }, []);

    const clearEquipHighlight = useCallback(() => {
        document.querySelectorAll('.zone-slot.is-equip-linked-hover').forEach(el => {
            el.classList.remove('is-equip-linked-hover');
        });
    }, []);

    const canOpenSpotlightFor = useCallback(
        (
            resolved: { owner: DuelOwner; location: string; index: number; card: DuelCard } | null,
            s: DuelState,
            rt: CardDuelRuntime
        ) => {
            if (!resolved || !resolved.card) return false;
            if (resolved.owner === 'npc') {
                if (resolved.location === 'hand') {
                    return rt.Rules.isHandRevealed(s, 'npc') && !resolved.card.faceDown;
                }
                return !resolved.card.faceDown;
            }
            return true;
        },
        []
    );

    const handleArenaClick = useCallback(
        (event: React.MouseEvent<HTMLElement>) => {
            const rt = runtimeRef.current;
            const s = stateRef.current;
            if (!rt || !s) return;
            const target = event.target as HTMLElement;
            const wasPendingSpell = Boolean(s.pendingSpellAction);
            const wasPendingTribute = Boolean(s.pendingTributeSummon);
            const isTargeting = wasPendingSpell || wasPendingTribute;

            const infoNode =
                target.closest('.card') ||
                target.closest('#arena-field-slot.is-active') ||
                target.closest('.zone-slot.is-occupied');
            const resolvedInfo = getCardFromNode(infoNode);

            // Toque para inspecionar (funciona mesmo fora do turno em cartas visíveis)
            if (!isTargeting && resolvedInfo) {
                const allowed =
                    resolvedInfo.owner === 'player'
                        ? !isHiddenDefenseMonster(resolvedInfo.card)
                        : resolvedInfo.location === 'hand'
                          ? rt.Rules.isHandRevealed(s, 'npc') && !resolvedInfo.card.faceDown
                          : !resolvedInfo.card.faceDown;
                if (allowed && s.inspectedCard !== resolvedInfo.card) {
                    s.inspectedCard = resolvedInfo.card;
                    commit();
                }
            }

            const cardEl = target.closest('.card');
            const fieldSlotEl = target.closest('#arena-field-slot');
            const slotEl = target.closest('.zone-slot');
            const node = (cardEl || fieldSlotEl || slotEl) as HTMLElement | null;
            const isMobileViewport =
                typeof window !== 'undefined' &&
                window.matchMedia('(max-width: 900px)').matches;

            // No mobile, tocar no dock da mão apenas troca a Carta em Foco (mesmo fora do turno)
            if (
                !isTargeting &&
                isMobileViewport &&
                node &&
                cardEl &&
                node.dataset.location === 'hand' &&
                node.dataset.owner === 'player'
            ) {
                const handIdx = Number(node.dataset.index);
                const tappedCard = s.players.player.hand[handIdx];
                if (tappedCard) {
                    setFocusedHandCardId(getHandCardKey(tappedCard, handIdx));
                    s.inspectedCard = tappedCard;
                    commit();
                }
                return;
            }

            // Fora do turno ativo / fim de duelo / ocupado: abre Spotlight em cartas reveladas
            if (s.winner || s.isBusy || s.activePlayer !== 'player') {
                if (!isTargeting && canOpenSpotlightFor(resolvedInfo, s, rt)) {
                    setSpotlightCard(resolvedInfo!.card);
                }
                return;
            }

            if (node) {
                const owner = node.dataset.owner as DuelOwner | undefined;
                const location = node.dataset.location;
                const index = Number(node.dataset.index);

                if (wasPendingTribute && s.pendingTributeSummon) {
                    const pending = s.pendingTributeSummon;
                    if (
                        owner === 'player' &&
                        location === 'monster' &&
                        pending.eligibleSlots.includes(index)
                    ) {
                        const already = pending.selectedSlots.indexOf(index);
                        if (already !== -1) {
                            pending.selectedSlots.splice(already, 1);
                            commit();
                            return;
                        }
                        pending.selectedSlots.push(index);
                        if (pending.selectedSlots.length >= pending.requiredCount) {
                            const chosenSlots = [...pending.selectedSlots];
                            const { handIndex, position } = pending;
                            s.pendingTributeSummon = null;
                            executePlayerSummon(handIndex, position, chosenSlots);
                            return;
                        }
                        commit();
                    }
                    return;
                }

                if (wasPendingSpell && s.pendingSpellAction) {
                    const pending = s.pendingSpellAction;
                    if (
                        pending.card.needsTarget === 'ally_monster' &&
                        owner === 'player' &&
                        location === 'monster' &&
                        s.players.player.monsterZone[index]
                    ) {
                        executePlayerSpell(pending.source, pending.index, index);
                    } else if (
                        pending.card.needsTarget === 'enemy_monster' &&
                        owner === 'npc' &&
                        location === 'monster' &&
                        s.players.npc.monsterZone[index]
                    ) {
                        executePlayerSpell(pending.source, pending.index, index);
                    }
                    return;
                }

                if (location === 'field' && s.activeField?.card) {
                    setSpotlightCard(s.activeField.card);
                    return;
                }
                if (location === 'hand' && owner === 'player' && cardEl) {
                    handleHandCardClick(index);
                    return;
                }
                if (location === 'hand' && owner === 'npc' && cardEl) {
                    if (canOpenSpotlightFor(resolvedInfo, s, rt)) {
                        setSpotlightCard(resolvedInfo!.card);
                    }
                    return;
                }
                if (location === 'monster' && owner === 'player' && cardEl) {
                    handlePlayerMonsterClick(index);
                    return;
                }
                if (location === 'spellTrap' && owner === 'player' && cardEl) {
                    const ownSpell = s.players.player.spellTrapZone[index];
                    if (ownSpell && ownSpell.type === 'equip' && !ownSpell.faceDown) {
                        setSpotlightCard(ownSpell);
                        return;
                    }
                    handlePlayerSpellTrapClick(index);
                    return;
                }
                if (location === 'spellTrap' && owner === 'npc' && cardEl) {
                    const npcSpell = s.players.npc.spellTrapZone[index];
                    if (npcSpell && !npcSpell.faceDown) {
                        setSpotlightCard(npcSpell);
                    }
                    return;
                }
                if (location === 'monster' && owner === 'npc') {
                    if (s.phase === 'BATTLE' && s.selectedAttackerSlot !== null) {
                        if (s.players.npc.monsterZone[index]) {
                            executePlayerAttack(index);
                        } else if (rt.Rules.getFieldMonsters(s, 'npc').length === 0) {
                            executePlayerAttack(null);
                        }
                        return;
                    }
                    const npcMonster = s.players.npc.monsterZone[index];
                    if (npcMonster && !npcMonster.faceDown) {
                        setSpotlightCard(npcMonster);
                    }
                    return;
                }
            }

            if (
                target.closest('#npc-monster-zone.is-direct-target') &&
                s.phase === 'BATTLE' &&
                s.selectedAttackerSlot !== null
            ) {
                executePlayerAttack(null);
            }
        },
        [
            canOpenSpotlightFor,
            commit,
            executePlayerAttack,
            executePlayerSpell,
            executePlayerSummon,
            getCardFromNode,
            handleHandCardClick,
            handlePlayerMonsterClick,
            handlePlayerSpellTrapClick
        ]
    );

    const handleArenaMouseOver = useCallback(
        (event: React.MouseEvent<HTMLElement>) => {
            const rt = runtimeRef.current;
            const s = stateRef.current;
            if (!rt || !s || s.pendingSpellAction || s.pendingTributeSummon) {
                clearEquipHighlight();
                return;
            }
            const target = event.target as HTMLElement;
            const node =
                target.closest('.card') ||
                target.closest('#arena-field-slot.is-active') ||
                target.closest('.zone-slot.is-occupied');
            const resolved = getCardFromNode(node);
            if (!resolved) {
                clearEquipHighlight();
                return;
            }
            if (resolved.owner === 'npc') {
                if (resolved.location === 'hand' && !rt.Rules.isHandRevealed(s, 'npc')) {
                    clearEquipHighlight();
                    return;
                }
                if (resolved.card.faceDown) {
                    clearEquipHighlight();
                    return;
                }
            }

            clearEquipHighlight();
            if (resolved.location === 'spellTrap' && resolved.card.type === 'equip' && !resolved.card.faceDown) {
                const targetM = rt.Rules.getEquippedMonster(s, resolved.card);
                if (targetM) {
                    document
                        .querySelector(`#${resolved.owner}-spell-zone .zone-slot[data-index="${resolved.index}"]`)
                        ?.classList.add('is-equip-linked-hover');
                    document
                        .querySelector(`#${targetM.ownerKey}-monster-zone .zone-slot[data-index="${targetM.slot}"]`)
                        ?.classList.add('is-equip-linked-hover');
                }
            } else if (resolved.location === 'monster') {
                const attached = rt.Rules.getAttachedEquips(s, resolved.owner, resolved.index, resolved.card);
                if (attached.length > 0) {
                    document
                        .querySelector(`#${resolved.owner}-monster-zone .zone-slot[data-index="${resolved.index}"]`)
                        ?.classList.add('is-equip-linked-hover');
                    for (const eq of attached) {
                        document
                            .querySelector(`#${eq.ownerKey}-spell-zone .zone-slot[data-index="${eq.slot}"]`)
                            ?.classList.add('is-equip-linked-hover');
                    }
                }
            }

            if (s.inspectedCard !== resolved.card) {
                s.inspectedCard = resolved.card;
                commit();
            }
        },
        [clearEquipHighlight, commit, getCardFromNode]
    );

    const handleArenaMouseOut = useCallback(
        (event: React.MouseEvent<HTMLElement>) => {
            const target = event.target as HTMLElement;
            const fromSlot = target.closest('.zone-slot');
            const related = event.relatedTarget as Node | null;
            if (fromSlot && (!related || !fromSlot.contains(related))) {
                clearEquipHighlight();
            }
            const s = stateRef.current;
            if (!s || !isHiddenDefenseMonster(s.inspectedCard)) return;
            if (!fromSlot || (related && fromSlot.contains(related))) return;
            s.inspectedCard = null;
            commit();
        },
        [clearEquipHighlight, commit]
    );

    const handleEndTurn = useCallback(async () => {
        const rt = runtimeRef.current;
        const s = stateRef.current;
        if (!rt || !s || s.winner || s.isBusy || s.activePlayer !== 'player') return;
        if (s.mode === 'p2p') {
            rt.PvpClient.send('END_TURN');
            return;
        }

        const gen = duelGenRef.current;
        const isStale = () => gen !== duelGenRef.current;
        const endRes = rt.Rules.endTurn(s);

        if (endRes?.drawnBy && !s.winner) {
            s.isBusy = true;
            commit(true);
            await rt.VFX.playDrawAnimation(endRes.drawnBy, 1, isStale);
            if (isStale()) return;
        } else {
            commit(true);
        }

        if (s.winner) {
            s.isBusy = false;
            commit();
            await syncDuelOutcomeIfNeeded();
            return;
        }

        const nextActive = s.activePlayer as DuelOwner;
        if (nextActive === 'npc') {
            await rt.NpcAI.runNpcTurn(s, {
                onUpdate: () => {
                    if (!isStale()) {
                        commit(true);
                        syncBattleMusicState();
                    }
                },
                onAskPlayerTrap: askPlayerTrap,
                onAfterSummon: (slot: number) => {
                    if (!isStale()) rt.VFX.playSummonEffect('npc', slot);
                },
                onAfterSet: (slot: number) => {
                    if (!isStale()) rt.VFX.playSetEffect('npc', slot);
                },
                onBeforeSpell: (spellCard: DuelCard, targetSlot: number | null, sourceSlot: number | null = null) =>
                    rt.VFX.playSpellBefore('npc', spellCard, targetSlot, isStale, s, sourceSlot),
                onAfterSpell: (spellCard: DuelCard, targetSlot: number | null, spellRes: { destroyedField?: unknown }) => {
                    if (!isStale()) {
                        rt.VFX.playSpellAfter('npc', spellCard, targetSlot, s, {
                            destroyedField: spellRes?.destroyedField
                        });
                    }
                },
                onAfterField: (fieldCard: DuelCard, fieldRes: { replacedField?: DuelState['activeField'] }) => {
                    if (!isStale()) {
                        rt.VFX.playFieldActivate('npc', fieldCard, fieldRes?.replacedField);
                    }
                },
                onBeforeAttack: (
                    attackerSlot: number,
                    targetSlot: number | null,
                    trapCard: DuelCard | null,
                    trapSlot: number | null
                ) => rt.VFX.playAttackBefore('npc', attackerSlot, targetSlot, trapCard, trapSlot, isStale, s),
                onAfterAttack: (
                    attackerSlot: number,
                    targetSlot: number | null,
                    preSnapshot: Record<string, unknown>,
                    res: Record<string, unknown>
                ) => rt.VFX.playAttackAfter('npc', attackerSlot, targetSlot, preSnapshot, res, s),
                onNpcTwist: (optionId: string) => runTwistSequence('npc', optionId),
                onAfterDraw: (ownerKey: DuelOwner, count: number) =>
                    rt.VFX.playDrawAnimation(ownerKey, count, isStale),
                onSpecialEvents: (events: Array<Record<string, unknown>>) =>
                    playSpecialEventsSequence(events, isStale),
                delay: (ms: number) => rt.VFX.wait(ms),
                isStale
            });
            if (!isStale()) {
                await syncDuelOutcomeIfNeeded();
                if (!s.winner && s.activePlayer === 'player' && rt.Rules.canUseTwist(s, 'player')) {
                    openPlayerTwistModal();
                }
            }
        } else if (!isStale()) {
            s.isBusy = false;
            commit();
        }
    }, [
        askPlayerTrap,
        commit,
        openPlayerTwistModal,
        playSpecialEventsSequence,
        runTwistSequence,
        syncBattleMusicState,
        syncDuelOutcomeIfNeeded
    ]);

    if (loadError) {
        return (
            <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
                <div className="neon-panel max-w-md p-6">
                    <h1 className="mb-2 text-lg font-bold text-danger">Falha ao abrir a Arena</h1>
                    <p className="mb-4 text-sm text-on-surface-muted">{loadError}</p>
                    <button
                        type="button"
                        onClick={() => navigate('/lobby')}
                        className="rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-ground"
                    >
                        Voltar ao Lobby
                    </button>
                </div>
            </div>
        );
    }

    const rt = runtimeRef.current;
    const s = stateRef.current;

    if (!ready || !rt || !s) {
        return (
            <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4">
                <span className="h-9 w-9 animate-spin rounded-full border-2 border-outline border-t-primary-bright" />
                <p className="font-mono text-xs text-on-surface-muted">
                    {isPvpRoute ? 'Sincronizando partida PvP...' : 'Preparando Arena Neon...'}
                </p>
            </div>
        );
    }

    return (
        <>
            <div id="view-arena" className="app-shell">
                <ArenaTopbar
                    state={s}
                    runtime={rt}
                    speed={speed}
                    sfxEnabled={sfxEnabled}
                    bgmEnabled={bgmEnabled}
                    bgmVolume={bgmVolume}
                    onToggleSpeed={() => setSpeed(rt.VFX.toggleSpeed())}
                    onToggleSound={() => {
                        if (rt.SFX?.toggle) setSfxEnabled(rt.SFX.toggle());
                    }}
                    onToggleBgm={() => {
                        if (rt.BGM?.toggle) setBgmEnabled(rt.BGM.toggle());
                    }}
                    onBgmVolumeChange={val => {
                        setBgmVolume(val);
                        rt.BGM?.setVolume?.(val / 100);
                    }}
                    onNewDuel={() => {
                        if (npcIdParam > 0) startPveDuel(npcIdParam);
                    }}
                    onConcede={() => {
                        if (s.mode === 'p2p') rt.PvpClient.send('CONCEDE');
                    }}
                    onBackLobby={handleBackLobby}
                />

                <main className="main-layout">
                    <section
                        className="arena-column"
                        aria-label="Mesa de Duelo"
                        onClick={handleArenaClick}
                        onMouseOver={handleArenaMouseOver}
                        onMouseOut={handleArenaMouseOut}
                    >
                        <DuelistHud side="npc" state={s} runtime={rt} />
                        <Battlefield state={s} runtime={rt} />
                        <ControlBar
                            state={s}
                            runtime={rt}
                            hintOverride={hintOverride}
                            onOpenTwist={openPlayerTwistModal}
                            onBattlePhase={() => {
                                if (s.isBusy) return;
                                s.pendingTributeSummon = null;
                                if (s.mode === 'p2p') {
                                    rt.PvpClient.send('ENTER_BATTLE');
                                    return;
                                }
                                rt.Rules.enterBattlePhase(s, 'player');
                                commit();
                            }}
                            onDirectAttack={() => {
                                if (!s.isBusy) executePlayerAttack(null);
                            }}
                            onCancelAction={() => {
                                s.selectedAttackerSlot = null;
                                s.pendingSpellAction = null;
                                s.pendingTributeSummon = null;
                                commit();
                            }}
                            onEndTurn={handleEndTurn}
                            onMobileConcede={openConcedeConfirmModal}
                        />
                        <DuelistHud
                            side="player"
                            state={s}
                            runtime={rt}
                            focusedHandIndex={
                                s.players.player.hand.length === 0
                                    ? -1
                                    : Math.max(
                                          0,
                                          focusedHandCardId
                                              ? s.players.player.hand.findIndex(
                                                    (c, idx) =>
                                                        getHandCardKey(c, idx) === focusedHandCardId
                                                )
                                              : 0
                                      )
                            }
                            onPlayHandCard={handleHandCardClick}
                            onOpenSpotlight={card => setSpotlightCard(card)}
                        />
                    </section>

                    <SidebarPanels
                        state={s}
                        runtime={rt}
                        mobileTab={mobileTab}
                        onChangeMobileTab={setMobileTab}
                        onOpenSpotlight={card => setSpotlightCard(card)}
                    />
                </main>
            </div>

            <div id="vfx-layer" className="vfx-layer" aria-hidden="true" />

            <DuelModals
                state={s}
                runtime={rt}
                actionModal={actionModal}
                onCloseActionModal={() => setActionModal(null)}
                trapPrompt={trapPrompt}
                onResolveTrap={resolveTrap}
                twistModal={twistModal}
                onSelectTwistOption={optionId => {
                    if (s.mode === 'p2p') {
                        setTwistModal(null);
                        rt.PvpClient.send('TWIST_SELECT', { optionId });
                        return;
                    }
                    runTwistSequence('player', optionId);
                }}
                onSkipTwist={() => {
                    if (s.mode === 'p2p') {
                        setTwistModal(null);
                        rt.PvpClient.send('TWIST_SKIP');
                        return;
                    }
                    rt.Rules.skipTwist(s, 'player');
                    setTwistModal(null);
                    commit();
                }}
                onMinimizeTwist={() => setTwistModal(null)}
                onContinueTwist={() => {
                    if (twistContinueResolverRef.current) {
                        const fn = twistContinueResolverRef.current;
                        twistContinueResolverRef.current = null;
                        fn();
                    } else {
                        setTwistModal(null);
                    }
                }}
                graveyardPrompt={graveyardPrompt}
                onResolveGraveyard={resolveGraveyard}
                spotlightCard={spotlightCard}
                onCloseSpotlight={() => setSpotlightCard(null)}
                rewardInfo={rewardInfo}
                onPlayAgain={() => {
                    if (s.mode === 'p2p') {
                        rt.PvpClient.send('REMATCH_REQUEST');
                        return;
                    }
                    if (npcIdParam > 0) startPveDuel(npcIdParam);
                }}
                onBackLobby={handleBackLobby}
            />
        </>
    );
}

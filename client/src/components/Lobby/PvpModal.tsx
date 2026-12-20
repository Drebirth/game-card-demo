import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, Check, Globe, Plus, Search, Swords, X } from 'lucide-react';
import { loadDuelRuntime } from '../../services/duelEngineLoader';
import { setPendingMatchState, setPvpActiveFlag } from '../../services/pvpSessionStore';
import type { CardDuelRuntime, DuelState } from '../../types/duel';

interface PvpModalProps {
    open: boolean;
    onClose: () => void;
}

type PvpStage = 'idle' | 'room' | 'queue';

export function PvpModal({ open, onClose }: PvpModalProps) {
    const navigate = useNavigate();
    const runtimeRef = useRef<CardDuelRuntime | null>(null);
    const enteredMatchRef = useRef(false);

    const [stage, setStage] = useState<PvpStage>('idle');
    const [roomCode, setRoomCode] = useState('------');
    const [joinCode, setJoinCode] = useState('');
    const [feedback, setFeedback] = useState('');
    const [connecting, setConnecting] = useState(false);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!open) return;
        let cancelled = false;
        enteredMatchRef.current = false;
        setStage('idle');
        setRoomCode('------');
        setFeedback('');
        setConnecting(true);

        const unsubscribers: Array<() => void> = [];

        (async () => {
            try {
                const rt = await loadDuelRuntime();
                if (cancelled) return;
                runtimeRef.current = rt;

                const onEnterMatch = (msg: Record<string, unknown>) => {
                    if (cancelled) return;
                    const matchState = msg.state as DuelState | undefined;
                    if (!matchState) return;
                    enteredMatchRef.current = true;
                    setPendingMatchState(matchState);
                    setPvpActiveFlag(true);
                    rt.PvpClient.setAutoReconnect(true);
                    navigate('/duel?mode=pvp');
                };

                unsubscribers.push(
                    rt.PvpClient.on('ROOM_CREATED', msg => {
                        if (cancelled) return;
                        setRoomCode(typeof msg.code === 'string' ? msg.code : '------');
                        setFeedback('');
                        setStage('room');
                    }),
                    rt.PvpClient.on('ROOM_CLOSED', () => {
                        if (cancelled) return;
                        setPvpActiveFlag(false);
                        setStage('idle');
                    }),
                    rt.PvpClient.on('QUEUE_WAITING', () => {
                        if (cancelled) return;
                        setFeedback('');
                        setStage('queue');
                    }),
                    rt.PvpClient.on('QUEUE_LEFT', () => {
                        if (cancelled) return;
                        setStage('idle');
                    }),
                    rt.PvpClient.on('MATCH_START', onEnterMatch),
                    rt.PvpClient.on('ROOM_REJOINED', onEnterMatch),
                    rt.PvpClient.on('ERROR', msg => {
                        if (cancelled) return;
                        setFeedback(typeof msg.error === 'string' ? msg.error : 'Erro no servidor PvP.');
                    })
                );

                await rt.PvpClient.connect();
            } catch (err) {
                if (!cancelled) {
                    setFeedback(
                        err instanceof Error ? err.message : 'Não foi possível conectar ao PvP.'
                    );
                }
            } finally {
                if (!cancelled) setConnecting(false);
            }
        })();

        return () => {
            cancelled = true;
            for (const unsub of unsubscribers) unsub();
        };
    }, [open, navigate]);

    if (!open) return null;

    function handleCreateRoom() {
        setFeedback('');
        runtimeRef.current?.PvpClient.send('CREATE_ROOM');
    }

    function handleJoinQueue() {
        setFeedback('');
        runtimeRef.current?.PvpClient.send('QUEUE_JOIN');
    }

    function handleJoinRoom(event: FormEvent) {
        event.preventDefault();
        const code = joinCode.trim().toUpperCase();
        if (!code) return;
        setFeedback('');
        runtimeRef.current?.PvpClient.send('JOIN_ROOM', { code });
    }

    function handleCancelRoom() {
        runtimeRef.current?.PvpClient.send('LEAVE_ROOM');
        setStage('idle');
    }

    function handleLeaveQueue() {
        runtimeRef.current?.PvpClient.send('QUEUE_LEAVE');
        setStage('idle');
    }

    function handleClose() {
        if (!enteredMatchRef.current && runtimeRef.current) {
            runtimeRef.current.PvpClient.send('LEAVE_ROOM');
            runtimeRef.current.PvpClient.send('QUEUE_LEAVE');
        }
        onClose();
    }

    async function handleCopyCode() {
        if (!roomCode || roomCode === '------') return;
        try {
            await navigator.clipboard.writeText(roomCode);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
        } catch {
            setFeedback('Copie manualmente o código exibido acima.');
        }
    }

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-ground/85 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pvp-modal-title"
            onClick={e => {
                if (e.target === e.currentTarget) handleClose();
            }}
        >
            <div className="neon-panel w-full max-w-md border-primary/45 p-5 sm:p-6">
                <div className="mb-4 flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-primary/45 bg-primary-container/80 text-primary-bright">
                            <Globe className="h-4 w-4" />
                        </span>
                        <div>
                            <h2 id="pvp-modal-title" className="text-base font-bold text-on-surface">
                                Duelo PvP Online (1v1)
                            </h2>
                            <p className="text-xs text-on-surface-muted">
                                Salas privadas ou matchmaking em tempo real via WebSocket.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        aria-label="Fechar"
                        onClick={handleClose}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-outline bg-surface-slot text-on-surface-muted hover:text-on-surface"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {connecting && (
                    <div className="mb-3 flex items-center gap-2 rounded-lg border border-primary/35 bg-primary-container/35 px-3 py-2 font-mono text-xs text-primary-bright">
                        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary-bright/30 border-t-primary-bright" />
                        Conectando ao servidor PvP...
                    </div>
                )}

                {stage === 'idle' && (
                    <div className="space-y-3">
                        <button
                            type="button"
                            disabled={connecting}
                            onClick={handleCreateRoom}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-deep to-primary py-3 text-sm font-bold text-ground transition hover:brightness-110 disabled:opacity-50"
                        >
                            <Plus className="h-4 w-4" />
                            Criar Sala Privada
                        </button>

                        <button
                            type="button"
                            disabled={connecting}
                            onClick={handleJoinQueue}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-secondary-deep to-secondary py-3 text-sm font-bold text-ground transition hover:brightness-110 disabled:opacity-50"
                        >
                            <Swords className="h-4 w-4" />
                            Buscar Partida Aleatória
                        </button>

                        <form onSubmit={handleJoinRoom} className="flex gap-2 pt-1">
                            <input
                                type="text"
                                required
                                maxLength={8}
                                placeholder="Código da sala (ex: A7K9P2)"
                                value={joinCode}
                                onChange={e => setJoinCode(e.target.value.toUpperCase())}
                                className="flex-1 rounded-xl border border-outline bg-surface-slot px-3 py-2.5 font-mono text-base uppercase text-on-surface outline-none focus:border-primary-bright sm:text-sm"
                            />
                            <button
                                type="submit"
                                disabled={connecting}
                                className="rounded-xl border border-primary/50 bg-primary-container/60 px-4 py-2.5 text-sm font-bold text-primary-bright transition hover:bg-primary-container disabled:opacity-50"
                            >
                                Entrar
                            </button>
                        </form>
                    </div>
                )}

                {stage === 'room' && (
                    <div className="space-y-4 text-center">
                        <div className="rounded-xl border border-primary/45 bg-surface-slot p-4">
                            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-on-surface-muted">
                                Código da Sala
                            </p>
                            <p className="mb-3 font-mono text-3xl font-extrabold tracking-widest text-primary-bright">
                                {roomCode}
                            </p>
                            <button
                                type="button"
                                onClick={handleCopyCode}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-outline bg-surface px-3 py-1.5 text-xs font-semibold text-on-surface hover:border-primary/60"
                            >
                                {copied ? (
                                    <>
                                        <Check className="h-3.5 w-3.5 text-success" />
                                        Copiado!
                                    </>
                                ) : (
                                    <>
                                        <Copy className="h-3.5 w-3.5" />
                                        Copiar Código
                                    </>
                                )}
                            </button>
                        </div>
                        <p className="text-xs text-on-surface-muted">
                            ⏳ Aguardando outro duelista entrar na sala...
                        </p>
                        <button
                            type="button"
                            onClick={handleCancelRoom}
                            className="w-full rounded-xl border border-outline bg-surface-slot py-2.5 text-sm font-semibold text-on-surface-muted hover:text-on-surface"
                        >
                            Cancelar Sala
                        </button>
                    </div>
                )}

                {stage === 'queue' && (
                    <div className="space-y-4 py-3 text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-secondary/50 bg-secondary-container/40 text-secondary">
                            <Search className="h-5 w-5 animate-pulse" />
                        </div>
                        <p className="text-sm font-medium text-on-surface">
                            Procurando adversário online com deck válido...
                        </p>
                        <button
                            type="button"
                            onClick={handleLeaveQueue}
                            className="w-full rounded-xl border border-outline bg-surface-slot py-2.5 text-sm font-semibold text-on-surface-muted hover:text-on-surface"
                        >
                            Sair da Fila
                        </button>
                    </div>
                )}

                {feedback && (
                    <div className="mt-3 rounded-lg border border-danger/50 bg-red-950/60 px-3 py-2 text-xs text-red-200">
                        {feedback}
                    </div>
                )}
            </div>
        </div>
    );
}

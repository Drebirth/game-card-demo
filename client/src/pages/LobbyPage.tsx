import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Globe, Layers, Lock, Package, Swords, Trophy } from 'lucide-react';
import { AppShell } from '../components/Layout/AppShell';
import { PackOpenModal } from '../components/Lobby/PackOpenModal';
import { PvpModal } from '../components/Lobby/PvpModal';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { loadDuelRuntime } from '../services/duelEngineLoader';
import {
    getPvpActiveFlag,
    setPendingMatchState,
    setPvpActiveFlag
} from '../services/pvpSessionStore';
import type { DuelState } from '../types/duel';
import type {
    DeckEntry,
    DeckRules,
    NpcProfile,
    OpenPackResponse,
    PlayerDeckSlot,
    PlayerPackEntry
} from '../types/game';

const DEFAULT_RULES: DeckRules = {
    minDeckSize: 20,
    maxDeckSize: 30,
    maxDecksPerUser: 3,
    maxCopies: 3,
    maxCopiesByRarity: { common: 3, rare: 2, epic: 1 },
    minMonsters: 8,
    maxFieldSpells: 2
};

export default function LobbyPage() {
    const navigate = useNavigate();
    const { user, setUser } = useAuth();
    const [deck, setDeck] = useState<DeckEntry[]>([]);
    const [decks, setDecks] = useState<PlayerDeckSlot[]>([]);
    const [activeDeckId, setActiveDeckId] = useState<number | null>(null);
    const [rules, setRules] = useState<DeckRules>(DEFAULT_RULES);
    const [myPacks, setMyPacks] = useState<PlayerPackEntry[]>([]);
    const [openingPackId, setOpeningPackId] = useState<number | null>(null);
    const [openedPackResult, setOpenedPackResult] = useState<OpenPackResponse | null>(null);
    const [switchingDeck, setSwitchingDeck] = useState(false);
    const [npcs, setNpcs] = useState<NpcProfile[]>([]);
    const [selectedNpcId, setSelectedNpcId] = useState<number | null>(null);
    const [pvpOpen, setPvpOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const loadData = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [colRes, npcRes, packsRes] = await Promise.all([
                api.getCollection(),
                api.getNpcs(),
                api.getMyPacks().catch(() => ({ packs: [] }))
            ]);
            setUser(colRes.user);
            setDeck(colRes.deck || []);
            setDecks(colRes.decks || []);
            setActiveDeckId(colRes.activeDeckId ?? null);
            setRules(colRes.rules || DEFAULT_RULES);
            setMyPacks(packsRes.packs || []);
            const list = npcRes.npcs || [];
            setNpcs(list);
            setSelectedNpcId(prev => {
                if (prev && list.some(n => n.id === prev && n.unlocked !== false)) return prev;
                const first = list.find(n => n.unlocked !== false) || list[0];
                return first ? first.id : null;
            });
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao carregar dados do lobby.');
        } finally {
            setLoading(false);
        }
    }, [setUser]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    // Se houver partida PvP ativa na sessão, tenta reconectar automaticamente
    useEffect(() => {
        if (!getPvpActiveFlag()) return;
        let cancelled = false;
        let unsub: (() => void) | null = null;
        (async () => {
            try {
                const rt = await loadDuelRuntime();
                if (cancelled) return;
                unsub = rt.PvpClient.on('ROOM_REJOINED', msg => {
                    if (cancelled || !msg.state) return;
                    setPendingMatchState(msg.state as DuelState);
                    rt.PvpClient.setAutoReconnect(true);
                    navigate('/duel?mode=pvp');
                });
                await rt.PvpClient.connect();
            } catch {
                setPvpActiveFlag(false);
            }
        })();
        return () => {
            cancelled = true;
            if (unsub) unsub();
        };
    }, [navigate]);

    const summary = useMemo(() => {
        let total = 0;
        let monsters = 0;
        let spells = 0;
        let equips = 0;
        let fields = 0;
        let traps = 0;
        for (const item of deck) {
            total += item.quantity;
            if (item.card.type === 'monster') monsters += item.quantity;
            else if (item.card.type === 'spell') spells += item.quantity;
            else if (item.card.type === 'equip') equips += item.quantity;
            else if (item.card.type === 'field') fields += item.quantity;
            else traps += item.quantity;
        }
        return { total, monsters, spells, equips, fields, traps };
    }, [deck]);

    const activeDeckSlot = decks.find(d => d.id === activeDeckId) || null;
    const isDeckValid = activeDeckSlot
        ? activeDeckSlot.validation.ok
        : summary.total >= rules.minDeckSize &&
          summary.total <= rules.maxDeckSize &&
          summary.monsters >= rules.minMonsters &&
          summary.fields <= rules.maxFieldSpells;
    const deckErrors = activeDeckSlot?.validation.errors || [];
    const selectedNpc = npcs.find(n => n.id === selectedNpcId) || null;
    const canStartPve = Boolean(isDeckValid && selectedNpc && selectedNpc.unlocked !== false);

    async function handleQuickSwitchDeck(deckId: number) {
        if (switchingDeck || deckId === activeDeckId) return;
        setSwitchingDeck(true);
        setError('');
        try {
            const res = await api.activateDeck(deckId);
            setDecks(res.decks || []);
            setActiveDeckId(res.activeDeckId);
            setDeck(res.deck?.cards || []);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao trocar deck ativo.');
        } finally {
            setSwitchingDeck(false);
        }
    }

    async function handleOpenPack(packId: number) {
        if (openingPackId !== null) return;
        setOpeningPackId(packId);
        setError('');
        try {
            const res = await api.openPack(packId);
            setOpenedPackResult(res);
            await loadData();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao abrir pacote.');
        } finally {
            setOpeningPackId(null);
        }
    }

    function startPveDuel() {
        if (!canStartPve || !selectedNpc) return;
        navigate(`/duel?npcId=${encodeURIComponent(String(selectedNpc.id))}`);
    }

    function startPvpDuel() {
        if (!isDeckValid) return;
        setPvpOpen(true);
    }

    return (
        <AppShell deckCountLabel={`${summary.total}`}>
            <div className="space-y-4">
                {/* Resumo do Jogador no Mobile */}
                {user && (
                    <section className="neon-panel flex items-center justify-between gap-3 px-4 py-3 sm:hidden">
                        <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-on-surface">
                                {user.displayName}
                            </p>
                            <p className="font-mono text-[11px] text-on-surface-muted">
                                @{user.username}
                            </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 font-mono text-xs tabular-nums">
                            <span className="rounded-full border border-success/40 bg-emerald-950/60 px-2.5 py-0.5 text-success">
                                {user.wins}V
                            </span>
                            <span className="rounded-full border border-danger/40 bg-red-950/60 px-2.5 py-0.5 text-danger">
                                {user.losses}D
                            </span>
                        </div>
                    </section>
                )}

                {error && (
                    <div className="rounded-xl border border-danger/50 bg-red-950/50 px-4 py-3 text-sm text-red-200">
                        {error}
                    </div>
                )}

                {!loading && !isDeckValid && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/50 bg-secondary-container/40 px-4 py-3">
                        <p className="text-xs font-medium text-warning sm:text-sm">
                            {deckErrors[0] ||
                                `Seu deck salvo possui ${summary.total} cartas. Monte entre ${rules.minDeckSize} e ${rules.maxDeckSize} (${rules.minMonsters}+ monstros, máx. ${rules.maxFieldSpells} campos) para duelar.`}
                        </p>
                        <Link
                            to="/deck"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-3 py-1.5 text-xs font-bold text-ground"
                        >
                            Ajustar Deck
                            <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                    </div>
                )}

                {myPacks.length > 0 && (
                    <section className="neon-panel border-secondary/40 p-4 shadow-[0_0_24px_rgba(245,158,11,0.08)]">
                        <div className="mb-3 flex items-center justify-between gap-2">
                            <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-on-surface">
                                <Package className="h-4 w-4 text-warning" />
                                Pacotes Disponíveis
                            </h2>
                            <span className="rounded-full border border-secondary/40 bg-secondary-container/50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-warning">
                                {myPacks.reduce((s, p) => s + p.quantity, 0)} fechado(s)
                            </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                            {myPacks.map(({ pack, quantity }) => (
                                <div
                                    key={pack.id}
                                    className="flex items-center justify-between gap-3 rounded-xl border border-outline-subtle bg-surface-slot p-3"
                                >
                                    <div className="flex min-w-0 items-center gap-2.5">
                                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-secondary/40 bg-ground text-xl">
                                            {pack.icon}
                                        </span>
                                        <div className="min-w-0">
                                            <strong className="block truncate text-xs text-on-surface sm:text-sm">
                                                {pack.name}
                                            </strong>
                                            <span className="font-mono text-[10px] text-on-surface-muted">
                                                x{quantity} • {pack.cardsPerPack} carta(s)/abertura
                                            </span>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        disabled={openingPackId !== null}
                                        onClick={() => handleOpenPack(pack.id)}
                                        className="shrink-0 rounded-lg bg-gradient-to-r from-secondary-deep to-secondary px-3 py-1.5 text-xs font-bold text-ground transition hover:brightness-110 disabled:opacity-45"
                                    >
                                        {openingPackId === pack.id ? '...' : 'Abrir'}
                                    </button>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    {/* Coluna Esquerda: PvP + Resumo do Deck */}
                    <div className="space-y-4 lg:col-span-5">
                        <section className="neon-panel border-primary/40 p-4 sm:p-5 shadow-[0_0_24px_rgba(6,182,212,0.08)]">
                            <div className="mb-2 flex items-center justify-between gap-2">
                                <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-on-surface">
                                    <Globe className="h-4 w-4 text-primary-bright" />
                                    Duelo PvP Online (1v1)
                                </h2>
                                <span className="rounded-full border border-primary/40 bg-primary-container/80 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-primary-bright">
                                    WebSocket
                                </span>
                            </div>
                            <p className="mb-4 text-xs leading-relaxed text-on-surface-muted sm:text-sm">
                                Desafie outro jogador com seu deck salvo em salas privadas ou fila
                                aleatória.
                            </p>
                            <button
                                type="button"
                                disabled={!isDeckValid || loading}
                                onClick={startPvpDuel}
                                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-deep to-primary py-3 text-sm font-bold text-ground shadow-[0_0_18px_rgba(6,182,212,0.28)] transition hover:brightness-110 disabled:opacity-45"
                            >
                                <Swords className="h-4 w-4" />
                                Jogar PvP Online
                            </button>
                        </section>

                        <section className="neon-panel p-4 sm:p-5">
                            <div className="mb-3 flex items-center justify-between gap-2">
                                <h2 className="flex items-center gap-2 truncate text-sm font-bold uppercase tracking-wider text-on-surface">
                                    <Layers className="h-4 w-4 shrink-0 text-warning" />
                                    <span className="truncate">{activeDeckSlot?.name || 'Meu Deck Ativo'}</span>
                                </h2>
                                <span
                                    className={`shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums ${
                                        isDeckValid
                                            ? 'border-success/50 bg-emerald-950/60 text-success'
                                            : 'border-danger/50 bg-red-950/60 text-red-300'
                                    }`}
                                >
                                    {summary.total} / {rules.minDeckSize}-{rules.maxDeckSize}
                                </span>
                            </div>

                            {decks.length > 1 && (
                                <div className="mb-3 flex flex-wrap gap-1.5">
                                    {decks.map(slot => (
                                        <button
                                            key={slot.id}
                                            type="button"
                                            disabled={switchingDeck}
                                            onClick={() => handleQuickSwitchDeck(slot.id)}
                                            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                                                slot.id === activeDeckId
                                                    ? 'border-primary bg-primary-container/80 text-primary-bright'
                                                    : 'border-outline bg-surface-slot text-on-surface-muted hover:text-on-surface'
                                            }`}
                                        >
                                            {slot.name} ({slot.totalCards})
                                        </button>
                                    ))}
                                </div>
                            )}

                            <div className="mb-4 grid grid-cols-5 gap-1.5 text-center font-mono text-[10px] sm:text-[11px]">
                                <div className="rounded-lg border border-outline-subtle bg-surface-slot py-2">
                                    <div className="text-warning font-bold text-sm">{summary.monsters}</div>
                                    <div className="text-on-surface-muted">Mon</div>
                                </div>
                                <div className="rounded-lg border border-outline-subtle bg-surface-slot py-2">
                                    <div className="text-primary-bright font-bold text-sm">{summary.spells}</div>
                                    <div className="text-on-surface-muted">Mag</div>
                                </div>
                                <div className="rounded-lg border border-outline-subtle bg-surface-slot py-2">
                                    <div className="text-teal-300 font-bold text-sm">{summary.equips}</div>
                                    <div className="text-on-surface-muted">Eqp</div>
                                </div>
                                <div className="rounded-lg border border-outline-subtle bg-surface-slot py-2">
                                    <div className="text-sky-300 font-bold text-sm">{summary.fields}</div>
                                    <div className="text-on-surface-muted">Cmp</div>
                                </div>
                                <div className="rounded-lg border border-outline-subtle bg-surface-slot py-2">
                                    <div className="text-fuchsia-300 font-bold text-sm">{summary.traps}</div>
                                    <div className="text-on-surface-muted">Arm</div>
                                </div>
                            </div>

                            {deck.length > 0 && (
                                <div className="mb-4 flex flex-wrap gap-1.5">
                                    {deck.slice(0, 6).map(item => (
                                        <span
                                            key={item.card.id}
                                            className="inline-flex items-center gap-1 rounded-md border border-outline-subtle bg-surface-slot px-2 py-1 text-[11px] text-on-surface"
                                        >
                                            <span>{item.card.icon}</span>
                                            <span className="max-w-[110px] truncate">{item.card.name}</span>
                                            <span className="font-mono text-[10px] text-on-surface-muted">
                                                x{item.quantity}
                                            </span>
                                        </span>
                                    ))}
                                    {deck.length > 6 && (
                                        <span className="rounded-md border border-outline-subtle bg-surface-slot px-2 py-1 font-mono text-[11px] text-on-surface-muted">
                                            +{deck.length - 6} cartas
                                        </span>
                                    )}
                                </div>
                            )}

                            <Link
                                to="/deck"
                                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-primary/50 bg-primary-container/50 py-2.5 text-sm font-bold text-primary-bright transition hover:bg-primary-container/80"
                            >
                                Editar Coleção e Deck
                                <ArrowRight className="h-4 w-4" />
                            </Link>
                        </section>
                    </div>

                    {/* Coluna Direita: Seleção de Oponente NPC */}
                    <section className="neon-panel p-4 sm:p-5 lg:col-span-7">
                        <div className="mb-3 flex items-center justify-between gap-2">
                            <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-on-surface">
                                <Trophy className="h-4 w-4 text-secondary" />
                                Oponente NPC (Campanha)
                            </h2>
                            <span className="font-mono text-[11px] text-on-surface-muted">
                                {npcs.filter(n => n.unlocked !== false).length}/{npcs.length} liberados
                            </span>
                        </div>

                        {loading ? (
                            <div className="space-y-2.5">
                                {[1, 2, 3].map(n => (
                                    <div
                                        key={n}
                                        className="h-20 animate-pulse rounded-xl border border-outline-subtle bg-surface-slot"
                                    />
                                ))}
                            </div>
                        ) : (
                            <div className="mb-4 space-y-2.5">
                                {npcs.map(npc => {
                                    const unlocked = npc.unlocked !== false;
                                    const isSelected = npc.id === selectedNpcId;
                                    return (
                                        <button
                                            key={npc.id}
                                            type="button"
                                            disabled={!unlocked}
                                            onClick={() => setSelectedNpcId(npc.id)}
                                            className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition sm:p-3.5 ${
                                                !unlocked
                                                    ? 'cursor-not-allowed border-outline-subtle bg-surface-slot/50 opacity-65'
                                                    : isSelected
                                                      ? 'border-secondary bg-secondary-container/35 shadow-[0_0_16px_rgba(245,158,11,0.16)]'
                                                      : 'border-outline-subtle bg-surface-slot hover:border-outline'
                                            }`}
                                        >
                                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-outline bg-ground text-2xl">
                                                {unlocked ? npc.avatar : <Lock className="h-4 w-4 text-on-surface-muted" />}
                                            </div>

                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-2">
                                                    <span className="truncate text-sm font-bold text-on-surface">
                                                        {npc.name}
                                                    </span>
                                                    <span className="shrink-0 rounded-full border border-outline bg-surface-elevated px-2 py-0.5 font-mono text-[10px] font-semibold text-warning">
                                                        Nv. {npc.level}
                                                    </span>
                                                </div>

                                                {unlocked ? (
                                                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-on-surface-muted">
                                                        <span>{npc.title}</span>
                                                        <span>•</span>
                                                        <span className="font-mono">{npc.startingLp} PV</span>
                                                        <span>•</span>
                                                        <span className="font-mono">{npc.deckCount} cartas</span>
                                                        {npc.winsAgainst > 0 && (
                                                            <span className="rounded-full border border-success/40 bg-emerald-950/60 px-1.5 py-0.5 font-mono text-[10px] text-success">
                                                                {npc.winsAgainst} vitória
                                                                {npc.winsAgainst > 1 ? 's' : ''}
                                                            </span>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <p className="mt-0.5 text-xs text-on-surface-muted">
                                                        {npc.unlockRequirement || 'Vença o duelista anterior para desbloquear.'}
                                                    </p>
                                                )}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        <button
                            type="button"
                            disabled={!canStartPve || loading}
                            onClick={startPveDuel}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-secondary-deep to-secondary py-3 text-sm font-bold text-ground shadow-[0_0_18px_rgba(245,158,11,0.28)] transition hover:brightness-110 disabled:opacity-45"
                        >
                            <Swords className="h-4 w-4" />
                            {selectedNpc ? `Duelar contra ${selectedNpc.name}` : 'Duelar Agora'}
                        </button>
                    </section>
                </div>
            </div>

            <PvpModal open={pvpOpen} onClose={() => setPvpOpen(false)} />
            <PackOpenModal result={openedPackResult} onClose={() => setOpenedPackResult(null)} />
        </AppShell>
    );
}

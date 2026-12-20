import { useCallback, useEffect, useMemo, useState } from 'react';
import { Minus, RotateCcw, Save, Search, X } from 'lucide-react';
import { AppShell } from '../components/Layout/AppShell';
import { CardTile } from '../components/Cards/CardTile';
import { FILTER_OPTIONS, TYPE_SORT_ORDER } from '../constants/cardsMeta';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import type { Card, CardType, CollectionEntry, DeckRules } from '../types/game';

function buildSignature(map: Map<number, number>): string {
    return Array.from(map.entries())
        .filter(([, qty]) => qty > 0)
        .sort((a, b) => a[0] - b[0])
        .map(([id, qty]) => `${id}:${qty}`)
        .join('|');
}

export default function DeckBuilderPage() {
    const { setUser } = useAuth();
    const [collection, setCollection] = useState<CollectionEntry[]>([]);
    const [draftMap, setDraftMap] = useState<Map<number, number>>(new Map());
    const [savedMap, setSavedMap] = useState<Map<number, number>>(new Map());
    const [savedSignature, setSavedSignature] = useState('');
    const [rules, setRules] = useState<DeckRules>({ minDeckSize: 15, maxDeckSize: 20, maxCopies: 3 });

    const [activeFilter, setActiveFilter] = useState<'all' | CardType>('all');
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState<{ text: string; kind: 'ok' | 'warn' | 'error' } | null>(null);
    const [sheetOpen, setSheetOpen] = useState(false);

    const loadCollection = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.getCollection();
            setUser(res.user);
            setCollection(res.collection || []);
            setRules(res.rules || { minDeckSize: 15, maxDeckSize: 20, maxCopies: 3 });

            const nextMap = new Map<number, number>();
            for (const item of res.deck || []) {
                nextMap.set(item.card.id, item.quantity);
            }
            setDraftMap(nextMap);
            setSavedMap(new Map(nextMap));
            setSavedSignature(buildSignature(nextMap));
            setFeedback(null);
        } catch (err) {
            setFeedback({
                text: err instanceof Error ? err.message : 'Erro ao carregar coleção.',
                kind: 'error'
            });
        } finally {
            setLoading(false);
        }
    }, [setUser]);

    useEffect(() => {
        loadCollection();
    }, [loadCollection]);

    const cardById = useMemo(() => {
        const m = new Map<number, Card>();
        for (const entry of collection) {
            m.set(entry.card.id, entry.card);
        }
        return m;
    }, [collection]);

    const filteredCollection = useMemo(() => {
        const q = search.trim().toLowerCase();
        return collection.filter(entry => {
            if (activeFilter !== 'all' && entry.card.type !== activeFilter) return false;
            if (q && !entry.card.name.toLowerCase().includes(q) && !entry.card.code.toLowerCase().includes(q)) {
                return false;
            }
            return true;
        });
    }, [collection, activeFilter, search]);

    const deckStats = useMemo(() => {
        let total = 0;
        let monsters = 0;
        let spells = 0;
        let equips = 0;
        let fields = 0;
        let traps = 0;
        const items: Array<{ card: Card; qty: number }> = [];

        for (const [cardId, qty] of draftMap.entries()) {
            if (qty <= 0) continue;
            const card = cardById.get(cardId);
            if (!card) continue;
            total += qty;
            items.push({ card, qty });
            if (card.type === 'monster') monsters += qty;
            else if (card.type === 'spell') spells += qty;
            else if (card.type === 'equip') equips += qty;
            else if (card.type === 'field') fields += qty;
            else traps += qty;
        }

        items.sort((a, b) => {
            const typeDiff = (TYPE_SORT_ORDER[a.card.type] ?? 9) - (TYPE_SORT_ORDER[b.card.type] ?? 9);
            if (typeDiff !== 0) return typeDiff;
            return b.card.atk - a.card.atk || a.card.name.localeCompare(b.card.name, 'pt-BR');
        });

        return { total, monsters, spells, equips, fields, traps, items };
    }, [draftMap, cardById]);

    const isSizeValid = deckStats.total >= rules.minDeckSize && deckStats.total <= rules.maxDeckSize;
    const isDirty = buildSignature(draftMap) !== savedSignature;

    const adjustCard = useCallback(
        (cardId: number, delta: number) => {
            const entry = collection.find(e => e.card.id === cardId);
            if (!entry) return;

            setDraftMap(prev => {
                const current = prev.get(cardId) || 0;
                const nextQty = current + delta;
                let total = 0;
                for (const qty of prev.values()) total += qty;

                if (nextQty < 0) return prev;
                if (nextQty > entry.quantity || nextQty > rules.maxCopies) return prev;
                if (delta > 0 && total + delta > rules.maxDeckSize) return prev;

                const next = new Map(prev);
                if (nextQty === 0) next.delete(cardId);
                else next.set(cardId, nextQty);
                return next;
            });
            setFeedback(null);
        },
        [collection, rules.maxCopies, rules.maxDeckSize]
    );

    function handleDiscard() {
        setDraftMap(new Map(savedMap));
        setFeedback({ text: 'Alterações descartadas.', kind: 'warn' });
    }

    async function handleSave() {
        if (!isSizeValid || !isDirty || saving) return;
        const items = Array.from(draftMap.entries())
            .filter(([, quantity]) => quantity > 0)
            .map(([cardId, quantity]) => ({ cardId, quantity }));

        setSaving(true);
        setFeedback(null);
        try {
            const res = await api.saveDeck(items);
            const persisted = new Map<number, number>();
            for (const entry of res.deck || []) {
                persisted.set(entry.card.id, entry.quantity);
            }
            setDraftMap(persisted);
            setSavedMap(new Map(persisted));
            setSavedSignature(buildSignature(persisted));
            setFeedback({
                text: `Deck salvo com sucesso (${res.totalCards} cartas)!`,
                kind: 'ok'
            });
        } catch (err) {
            setFeedback({
                text: err instanceof Error ? err.message : 'Erro ao salvar deck.',
                kind: 'error'
            });
        } finally {
            setSaving(false);
        }
    }

    const deckListContent = (
        <>
            <p className="mb-3 font-mono text-[11px] text-on-surface-muted">
                Mon: <strong className="text-warning">{deckStats.monsters}</strong> • Mag:{' '}
                <strong className="text-primary-bright">{deckStats.spells}</strong> • Eqp:{' '}
                <strong className="text-teal-300">{deckStats.equips}</strong> • Cmp:{' '}
                <strong className="text-sky-300">{deckStats.fields}</strong> • Arm:{' '}
                <strong className="text-fuchsia-300">{deckStats.traps}</strong>
            </p>

            {deckStats.items.length === 0 ? (
                <p className="rounded-lg border border-dashed border-outline px-3 py-6 text-center text-xs text-on-surface-muted">
                    Nenhuma carta adicionada ainda. Use o botão + na coleção.
                </p>
            ) : (
                <ul className="max-h-[380px] space-y-1.5 overflow-y-auto pr-1">
                    {deckStats.items.map(({ card, qty }) => (
                        <li
                            key={card.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-outline-subtle bg-surface-slot px-2.5 py-2"
                        >
                            <div className="flex min-w-0 items-center gap-2">
                                <span className="shrink-0 text-sm">{card.icon || '✦'}</span>
                                <span className="truncate text-xs font-semibold text-on-surface">
                                    {card.name}
                                </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                                <span className="rounded-full border border-outline bg-surface-elevated px-2 py-0.5 font-mono text-[11px] font-bold text-primary-bright">
                                    x{qty}
                                </span>
                                <button
                                    type="button"
                                    aria-label={`Remover uma cópia de ${card.name}`}
                                    onClick={() => adjustCard(card.id, -1)}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-outline bg-surface text-on-surface transition hover:border-danger/60"
                                >
                                    <Minus className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            {feedback && (
                <div
                    className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                        feedback.kind === 'ok'
                            ? 'border-success/50 bg-emerald-950/60 text-success'
                            : feedback.kind === 'warn'
                              ? 'border-warning/50 bg-secondary-container/50 text-warning'
                              : 'border-danger/50 bg-red-950/60 text-red-200'
                    }`}
                >
                    {feedback.text}
                </div>
            )}

            {!isSizeValid && (
                <p className="mt-2 text-[11px] text-red-300">
                    Monte entre {rules.minDeckSize} e {rules.maxDeckSize} cartas para salvar.
                </p>
            )}

            <div className="mt-3 flex items-center gap-2">
                {isDirty && (
                    <button
                        type="button"
                        onClick={handleDiscard}
                        className="inline-flex items-center justify-center rounded-xl border border-outline bg-surface-slot px-3 py-2.5 text-xs font-semibold text-on-surface-muted transition hover:text-on-surface"
                        title="Descartar alterações"
                    >
                        <RotateCcw className="h-4 w-4" />
                    </button>
                )}
                <button
                    type="button"
                    disabled={!isSizeValid || !isDirty || saving}
                    onClick={handleSave}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-deep to-primary py-2.5 text-sm font-bold text-ground transition hover:brightness-110 disabled:opacity-45"
                >
                    <Save className="h-4 w-4" />
                    {saving ? 'Salvando...' : 'Salvar Deck'}
                </button>
            </div>
        </>
    );

    return (
        <AppShell deckCountLabel={`${deckStats.total}`}>
            {/* Padding extra no mobile para não cobrir conteúdo com a barra fixa + bottom nav */}
            <div className="pb-20 lg:pb-0">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <h1 className="text-lg font-extrabold text-on-surface sm:text-xl">
                            Construtor de Deck
                        </h1>
                        <p className="text-xs text-on-surface-muted sm:text-sm">
                            Monte entre {rules.minDeckSize} e {rules.maxDeckSize} cartas (máx.{' '}
                            {rules.maxCopies} cópias por carta).
                        </p>
                    </div>

                    <div className="relative w-full sm:w-72">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-muted" />
                        <input
                            type="search"
                            placeholder="Buscar carta por nome..."
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            className="w-full rounded-xl border border-outline bg-surface px-9 py-2 text-base text-on-surface outline-none transition placeholder:text-on-surface-muted/60 focus:border-primary-bright sm:text-sm"
                        />
                    </div>
                </div>

                {/* Filtros deslizáveis */}
                <div className="scrollbar-none mb-4 flex items-center gap-1.5 overflow-x-auto pb-1">
                    {FILTER_OPTIONS.map(opt => (
                        <button
                            key={opt.value}
                            type="button"
                            onClick={() => setActiveFilter(opt.value)}
                            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                                activeFilter === opt.value
                                    ? 'border-primary bg-primary text-ground'
                                    : 'border-outline bg-surface-slot text-on-surface-muted hover:text-on-surface'
                            }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    {/* Coleção */}
                    <section className="lg:col-span-8">
                        {loading ? (
                            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                                {Array.from({ length: 8 }).map((_, i) => (
                                    <div
                                        key={i}
                                        className="h-56 animate-pulse rounded-xl border border-outline-subtle bg-surface-slot"
                                    />
                                ))}
                            </div>
                        ) : filteredCollection.length === 0 ? (
                            <div className="neon-panel px-4 py-10 text-center text-sm text-on-surface-muted">
                                Nenhuma carta encontrada com os filtros atuais.
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                                {filteredCollection.map(entry => (
                                    <CardTile
                                        key={entry.card.id}
                                        card={entry.card}
                                        owned={entry.quantity}
                                        inDeck={draftMap.get(entry.card.id) || 0}
                                        rules={rules}
                                        totalDraft={deckStats.total}
                                        onAdjust={adjustCard}
                                    />
                                ))}
                            </div>
                        )}
                    </section>

                    {/* Painel lateral fixo no Desktop */}
                    <aside className="hidden lg:col-span-4 lg:block">
                        <div className="neon-panel sticky top-20 p-4">
                            <div className="mb-2 flex items-center justify-between gap-2">
                                <h2 className="text-sm font-bold uppercase tracking-wider text-on-surface">
                                    Meu Deck Ativo
                                </h2>
                                <span
                                    className={`rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums ${
                                        isSizeValid
                                            ? 'border-success/50 bg-emerald-950/60 text-success'
                                            : 'border-danger/50 bg-red-950/60 text-red-300'
                                    }`}
                                >
                                    {deckStats.total} / {rules.minDeckSize}-{rules.maxDeckSize}
                                </span>
                            </div>
                            {deckListContent}
                        </div>
                    </aside>
                </div>
            </div>

            {/* Barra fixa inferior no Mobile (acima da Bottom Navigation) */}
            <div className="fixed inset-x-0 bottom-[60px] z-30 border-t border-outline bg-surface/95 px-3 py-2.5 backdrop-blur-md lg:hidden">
                <div className="mx-auto flex max-w-2xl items-center justify-between gap-2">
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                            <span
                                className={`font-mono text-xs font-bold tabular-nums ${
                                    isSizeValid ? 'text-success' : 'text-red-300'
                                }`}
                            >
                                {deckStats.total} / {rules.minDeckSize}-{rules.maxDeckSize}
                            </span>
                            {isDirty && (
                                <span className="rounded-full bg-secondary-container px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                                    Não salvo
                                </span>
                            )}
                        </div>
                        <p className="truncate font-mono text-[10px] text-on-surface-muted">
                            {feedback
                                ? feedback.text
                                : `M:${deckStats.monsters} Mg:${deckStats.spells} Eq:${deckStats.equips} C:${deckStats.fields} A:${deckStats.traps}`}
                        </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setSheetOpen(true)}
                            className="rounded-lg border border-outline bg-surface-slot px-3 py-2 text-xs font-semibold text-on-surface"
                        >
                            Lista
                        </button>
                        <button
                            type="button"
                            disabled={!isSizeValid || !isDirty || saving}
                            onClick={handleSave}
                            className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-primary-deep to-primary px-3.5 py-2 text-xs font-bold text-ground disabled:opacity-45"
                        >
                            <Save className="h-3.5 w-3.5" />
                            {saving ? '...' : 'Salvar'}
                        </button>
                    </div>
                </div>
            </div>

            {/* Sheet Mobile com a Lista do Deck */}
            {sheetOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-end bg-ground/80 backdrop-blur-sm lg:hidden"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Lista do meu deck"
                    onClick={e => {
                        if (e.target === e.currentTarget) setSheetOpen(false);
                    }}
                >
                    <div className="neon-panel safe-pb w-full rounded-b-none p-4">
                        <div className="mb-3 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <h2 className="text-sm font-bold text-on-surface">
                                    Meu Deck Ativo
                                </h2>
                                <span
                                    className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                                        isSizeValid
                                            ? 'border-success/50 bg-emerald-950/60 text-success'
                                            : 'border-danger/50 bg-red-950/60 text-red-300'
                                    }`}
                                >
                                    {deckStats.total} / {rules.minDeckSize}-{rules.maxDeckSize}
                                </span>
                            </div>
                            <button
                                type="button"
                                aria-label="Fechar lista"
                                onClick={() => setSheetOpen(false)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-outline bg-surface-slot text-on-surface"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        {deckListContent}
                    </div>
                </div>
            )}
        </AppShell>
    );
}

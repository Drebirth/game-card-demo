import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Gift, Package, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { RARITY_CLASSES, RARITY_LABELS, TYPE_LABELS } from '../../constants/cardsMeta';
import { api } from '../../services/api';
import type { Card, CardPack, CardPackPayload, User } from '../../types/game';

interface PackManagerPanelProps {
    cards: Card[];
}

interface DraftPackItem {
    cardId: number;
    weight: number;
}

export function PackManagerPanel({ cards }: PackManagerPanelProps) {
    const [packs, setPacks] = useState<CardPack[]>([]);
    const [users, setUsers] = useState<User[]>([]);
    const [loading, setLoading] = useState(true);
    const [feedback, setFeedback] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null);

    const [editingId, setEditingId] = useState<number | null>(null);
    const [name, setName] = useState('');
    const [code, setCode] = useState('');
    const [icon, setIcon] = useState('📦');
    const [description, setDescription] = useState('');
    const [cardsPerPack, setCardsPerPack] = useState(3);
    const [isActive, setIsActive] = useState(true);
    const [items, setItems] = useState<DraftPackItem[]>([]);
    const [cardSearch, setCardSearch] = useState('');
    const [saving, setSaving] = useState(false);

    const [grantPackTarget, setGrantPackTarget] = useState<CardPack | null>(null);
    const [grantToAll, setGrantToAll] = useState(false);
    const [grantUserId, setGrantUserId] = useState<number | ''>('');
    const [grantQty, setGrantQty] = useState(1);
    const [granting, setGranting] = useState(false);

    const cardById = useMemo(() => new Map(cards.map(c => [c.id, c])), [cards]);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const [packsRes, usersRes] = await Promise.all([
                api.getAdminPacks(),
                api.getAdminUsers().catch(() => ({ users: [] }))
            ]);
            setPacks(packsRes.packs || []);
            setUsers(usersRes.users || []);
        } catch (err) {
            setFeedback({
                text: err instanceof Error ? err.message : 'Erro ao carregar pacotes.',
                kind: 'error'
            });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const totalWeight = useMemo(
        () => items.reduce((sum, item) => sum + Math.max(0, Number(item.weight) || 0), 0),
        [items]
    );

    const availableCards = useMemo(() => {
        const selectedIds = new Set(items.map(i => i.cardId));
        const q = cardSearch.trim().toLowerCase();
        return cards
            .filter(c => !selectedIds.has(c.id))
            .filter(c => !q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q))
            .slice(0, 20);
    }, [cards, items, cardSearch]);

    function resetForm() {
        setEditingId(null);
        setName('');
        setCode('');
        setIcon('📦');
        setDescription('');
        setCardsPerPack(3);
        setIsActive(true);
        setItems([]);
        setCardSearch('');
        setFeedback(null);
    }

    function startEdit(pack: CardPack) {
        setEditingId(pack.id);
        setName(pack.name);
        setCode(pack.code);
        setIcon(pack.icon || '📦');
        setDescription(pack.description);
        setCardsPerPack(pack.cardsPerPack);
        setIsActive(pack.isActive);
        setItems(pack.items.map(i => ({ cardId: i.cardId, weight: i.weight })));
        setFeedback(null);
    }

    function addCardToPack(cardId: number) {
        setItems(prev => (prev.some(i => i.cardId === cardId) ? prev : [...prev, { cardId, weight: 100 }]));
    }

    function updateItemWeight(cardId: number, weight: number) {
        setItems(prev =>
            prev.map(i => (i.cardId === cardId ? { ...i, weight: Math.max(0, Math.round(weight || 0)) } : i))
        );
    }

    function removeItem(cardId: number) {
        setItems(prev => prev.filter(i => i.cardId !== cardId));
    }

    async function handleSave(event: FormEvent) {
        event.preventDefault();
        setFeedback(null);
        if (items.length === 0) {
            setFeedback({ text: 'Adicione pelo menos 1 carta ao pacote.', kind: 'error' });
            return;
        }
        const invalidWeight = items.some(i => !Number.isInteger(i.weight) || i.weight < 1 || i.weight > 10000);
        if (invalidWeight) {
            setFeedback({ text: 'Todos os pesos devem ser inteiros entre 1 e 10000.', kind: 'error' });
            return;
        }

        const payload: CardPackPayload = {
            name: name.trim(),
            ...(code.trim() ? { code: code.trim().toLowerCase() } : {}),
            description: description.trim(),
            icon: icon.trim() || '📦',
            cardsPerPack: Math.max(1, Math.min(10, Math.round(Number(cardsPerPack) || 3))),
            isActive,
            items
        };

        setSaving(true);
        try {
            if (editingId !== null) {
                const res = await api.updatePack(editingId, payload);
                setFeedback({ text: `Pacote "${res.pack.name}" atualizado!`, kind: 'ok' });
            } else {
                const res = await api.createPack(payload);
                setFeedback({ text: `Pacote "${res.pack.name}" criado!`, kind: 'ok' });
                resetForm();
            }
            await loadData();
        } catch (err) {
            setFeedback({
                text: err instanceof Error ? err.message : 'Erro ao salvar pacote.',
                kind: 'error'
            });
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete(pack: CardPack) {
        setFeedback(null);
        try {
            await api.deletePack(pack.id);
            if (editingId === pack.id) resetForm();
            await loadData();
            setFeedback({ text: `Pacote "${pack.name}" removido.`, kind: 'ok' });
        } catch (err) {
            setFeedback({
                text: err instanceof Error ? err.message : 'Erro ao excluir pacote.',
                kind: 'error'
            });
        }
    }

    async function handleGrantSubmit(event: FormEvent) {
        event.preventDefault();
        if (!grantPackTarget || granting) return;
        setGranting(true);
        setFeedback(null);
        try {
            const res = await api.grantPack(grantPackTarget.id, {
                grantToAll,
                userId: grantToAll ? null : Number(grantUserId),
                quantity: Math.max(1, Math.min(50, Math.round(Number(grantQty) || 1)))
            });
            setFeedback({
                text: `Enviado(s) ${res.quantity} pacote(s) "${grantPackTarget.name}" para ${res.grantedUsersCount} jogador(es)!`,
                kind: 'ok'
            });
            setGrantPackTarget(null);
        } catch (err) {
            setFeedback({
                text: err instanceof Error ? err.message : 'Erro ao conceder pacote.',
                kind: 'error'
            });
        } finally {
            setGranting(false);
        }
    }

    return (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Lista de Pacotes */}
            <section className="neon-panel p-4 lg:col-span-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-on-surface">
                        <Package className="h-4 w-4 text-primary-bright" />
                        Pacotes Cadastrados ({packs.length})
                    </h2>
                    <button
                        type="button"
                        onClick={resetForm}
                        className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-primary-container/50 px-2.5 py-1 text-xs font-semibold text-primary-bright"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        Novo
                    </button>
                </div>

                {loading ? (
                    <div className="space-y-2">
                        {[1, 2].map(n => (
                            <div
                                key={n}
                                className="h-20 animate-pulse rounded-xl border border-outline-subtle bg-surface-slot"
                            />
                        ))}
                    </div>
                ) : packs.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-outline px-4 py-8 text-center text-xs text-on-surface-muted">
                        Nenhum pacote criado ainda. Use o formulário ao lado para montar seu primeiro booster.
                    </p>
                ) : (
                    <div className="space-y-2.5">
                        {packs.map(pack => (
                            <div
                                key={pack.id}
                                className={`rounded-xl border p-3 transition ${
                                    editingId === pack.id
                                        ? 'border-primary bg-primary-container/30'
                                        : 'border-outline-subtle bg-surface-slot'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex min-w-0 items-center gap-2.5">
                                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-outline bg-ground text-xl">
                                            {pack.icon}
                                        </span>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-1.5">
                                                <strong className="truncate text-sm text-on-surface">
                                                    {pack.name}
                                                </strong>
                                                {!pack.isActive && (
                                                    <span className="rounded-full border border-outline bg-surface px-1.5 py-0.5 text-[9px] uppercase text-on-surface-muted">
                                                        Inativo
                                                    </span>
                                                )}
                                            </div>
                                            <p className="truncate text-[11px] text-on-surface-muted">
                                                {pack.cardsPerPack} carta(s)/abertura • {pack.items.length} no pool
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                <p className="mt-2 line-clamp-2 text-xs text-on-surface-muted">
                                    {pack.description}
                                </p>

                                <div className="mt-3 flex flex-wrap gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => startEdit(pack)}
                                        className="inline-flex items-center gap-1 rounded-lg border border-outline bg-surface px-2.5 py-1 text-[11px] font-semibold text-on-surface hover:border-primary"
                                    >
                                        <Pencil className="h-3 w-3" />
                                        Editar
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setGrantPackTarget(pack);
                                            setGrantToAll(false);
                                            setGrantUserId(users[0]?.id ?? '');
                                            setGrantQty(1);
                                        }}
                                        className="inline-flex items-center gap-1 rounded-lg border border-secondary/50 bg-secondary-container/40 px-2.5 py-1 text-[11px] font-semibold text-warning hover:border-secondary"
                                    >
                                        <Gift className="h-3 w-3" />
                                        Conceder
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleDelete(pack)}
                                        className="inline-flex items-center gap-1 rounded-lg border border-danger/40 bg-red-950/40 px-2.5 py-1 text-[11px] font-semibold text-red-200 hover:border-danger"
                                    >
                                        <Trash2 className="h-3 w-3" />
                                        Excluir
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            {/* Editor de Pacote + Tabela de Probabilidades */}
            <section className="neon-panel p-4 lg:col-span-7">
                <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-on-surface">
                    {editingId !== null ? 'Editar Pacote' : 'Novo Pacote de Cartas'}
                </h2>

                <form onSubmit={handleSave} className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                        <label className="space-y-1 sm:col-span-6">
                            <span className="text-xs font-medium text-on-surface-muted">Nome</span>
                            <input
                                type="text"
                                required
                                minLength={2}
                                maxLength={50}
                                placeholder="ex: Booster Relâmpago"
                                value={name}
                                onChange={e => setName(e.target.value)}
                                className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2 text-sm text-on-surface outline-none focus:border-primary-bright"
                            />
                        </label>
                        <label className="space-y-1 sm:col-span-3">
                            <span className="text-xs font-medium text-on-surface-muted">Ícone</span>
                            <input
                                type="text"
                                maxLength={8}
                                value={icon}
                                onChange={e => setIcon(e.target.value)}
                                className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2 text-center text-sm text-on-surface outline-none focus:border-primary-bright"
                            />
                        </label>
                        <label className="space-y-1 sm:col-span-3">
                            <span className="text-xs font-medium text-on-surface-muted">Cartas/Pacote</span>
                            <input
                                type="number"
                                min={1}
                                max={10}
                                value={cardsPerPack}
                                onChange={e => setCardsPerPack(Number(e.target.value))}
                                className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2 font-mono text-sm text-on-surface outline-none focus:border-primary-bright"
                            />
                        </label>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                        <label className="space-y-1 sm:col-span-5">
                            <span className="text-xs font-medium text-on-surface-muted">Código (opcional)</span>
                            <input
                                type="text"
                                placeholder="auto-gerado"
                                value={code}
                                onChange={e => setCode(e.target.value)}
                                className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2 font-mono text-xs text-on-surface outline-none focus:border-primary-bright"
                            />
                        </label>
                        <label className="flex items-center gap-2 pt-5 text-xs font-medium text-on-surface sm:col-span-7">
                            <input
                                type="checkbox"
                                checked={isActive}
                                onChange={e => setIsActive(e.target.checked)}
                                className="h-4 w-4 rounded accent-cyan-400"
                            />
                            Pacote ativo (visível para abertura pelos jogadores)
                        </label>
                    </div>

                    <label className="block space-y-1">
                        <span className="text-xs font-medium text-on-surface-muted">Descrição</span>
                        <textarea
                            required
                            rows={2}
                            minLength={2}
                            maxLength={180}
                            placeholder="Descreva as cartas e foco deste pacote"
                            value={description}
                            onChange={e => setDescription(e.target.value)}
                            className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2 text-sm text-on-surface outline-none focus:border-primary-bright"
                        />
                    </label>

                    {/* Tabela de probabilidades */}
                    <div className="rounded-xl border border-outline-subtle bg-ground/60 p-3">
                        <div className="mb-2 flex items-center justify-between gap-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-on-surface">
                                Pool & Probabilidades ({items.length} carta{items.length === 1 ? '' : 's'})
                            </span>
                            <span className="font-mono text-[11px] text-primary-bright">
                                Peso total: {totalWeight}
                            </span>
                        </div>

                        {items.length === 0 ? (
                            <p className="py-3 text-center text-xs text-on-surface-muted">
                                Pesquise e adicione cartas abaixo para configurar a probabilidade de cada uma.
                            </p>
                        ) : (
                            <div className="mb-3 max-h-56 space-y-1.5 overflow-y-auto pr-1">
                                {items.map(item => {
                                    const card = cardById.get(item.cardId);
                                    const pct = totalWeight > 0 ? ((item.weight / totalWeight) * 100).toFixed(2) : '0.00';
                                    return (
                                        <div
                                            key={item.cardId}
                                            className="flex flex-wrap items-center gap-2 rounded-lg border border-outline-subtle bg-surface-slot px-2.5 py-1.5"
                                        >
                                            <span className="text-sm">{card?.icon || '✦'}</span>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="truncate text-xs font-semibold text-on-surface">
                                                        {card?.name || `#${item.cardId}`}
                                                    </span>
                                                    {card && (
                                                        <span
                                                            className={`rounded-full border px-1.5 py-0.5 text-[9px] uppercase ${
                                                                RARITY_CLASSES[card.rarity] || RARITY_CLASSES.common
                                                            }`}
                                                        >
                                                            {RARITY_LABELS[card.rarity] || card.rarity}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-ground">
                                                    <div
                                                        className="h-full bg-gradient-to-r from-primary-deep to-primary"
                                                        style={{ width: `${Math.min(100, Number(pct))}%` }}
                                                    />
                                                </div>
                                            </div>
                                            <label className="flex items-center gap-1 font-mono text-[10px] text-on-surface-muted">
                                                Peso
                                                <input
                                                    type="number"
                                                    min={1}
                                                    max={10000}
                                                    value={item.weight}
                                                    onChange={e => updateItemWeight(item.cardId, Number(e.target.value))}
                                                    className="w-16 rounded border border-outline bg-ground px-1.5 py-1 text-right font-mono text-xs text-on-surface outline-none focus:border-primary-bright"
                                                />
                                            </label>
                                            <span className="w-14 text-right font-mono text-xs font-bold text-primary-bright tabular-nums">
                                                {pct}%
                                            </span>
                                            <button
                                                type="button"
                                                aria-label="Remover carta do pacote"
                                                onClick={() => removeItem(item.cardId)}
                                                className="rounded p-1 text-on-surface-muted hover:text-danger"
                                            >
                                                <X className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {/* Busca de cartas para adicionar */}
                        <div className="relative mb-2">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-on-surface-muted" />
                            <input
                                type="search"
                                placeholder="Buscar carta para adicionar ao pacote..."
                                value={cardSearch}
                                onChange={e => setCardSearch(e.target.value)}
                                className="w-full rounded-lg border border-outline bg-surface-slot py-1.5 pl-8 pr-3 text-xs text-on-surface outline-none focus:border-primary-bright"
                            />
                        </div>
                        <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                            {availableCards.map(card => (
                                <button
                                    key={card.id}
                                    type="button"
                                    onClick={() => addCardToPack(card.id)}
                                    className="inline-flex items-center gap-1 rounded-md border border-outline-subtle bg-surface-slot px-2 py-1 text-[11px] text-on-surface transition hover:border-primary hover:text-primary-bright"
                                >
                                    <Plus className="h-3 w-3" />
                                    <span>{card.icon}</span>
                                    <span className="max-w-[130px] truncate">{card.name}</span>
                                    <span className="text-[9px] text-on-surface-muted">
                                        {TYPE_LABELS[card.type]}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>

                    {feedback && (
                        <div
                            className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                                feedback.kind === 'ok'
                                    ? 'border-success/50 bg-emerald-950/60 text-success'
                                    : 'border-danger/50 bg-red-950/60 text-red-200'
                            }`}
                        >
                            {feedback.text}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={saving}
                        className="w-full rounded-xl bg-gradient-to-r from-primary-deep to-primary py-2.5 text-sm font-bold text-ground transition hover:brightness-110 disabled:opacity-50"
                    >
                        {saving
                            ? 'Salvando...'
                            : editingId !== null
                              ? 'Salvar Alterações do Pacote'
                              : 'Criar Pacote'}
                    </button>
                </form>
            </section>

            {/* Modal Conceder Pacote */}
            {grantPackTarget && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-ground/80 p-4 backdrop-blur-sm"
                    onClick={e => {
                        if (e.target === e.currentTarget) setGrantPackTarget(null);
                    }}
                >
                    <form onSubmit={handleGrantSubmit} className="neon-panel w-full max-w-md space-y-4 p-5">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="text-base font-bold text-on-surface">
                                Conceder {grantPackTarget.icon} {grantPackTarget.name}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setGrantPackTarget(null)}
                                className="rounded p-1 text-on-surface-muted hover:text-on-surface"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <label className="flex items-center gap-2 text-xs font-medium text-on-surface">
                            <input
                                type="checkbox"
                                checked={grantToAll}
                                onChange={e => setGrantToAll(e.target.checked)}
                                className="h-4 w-4 rounded accent-cyan-400"
                            />
                            Enviar para todos os jogadores ativos
                        </label>

                        {!grantToAll && (
                            <label className="block space-y-1">
                                <span className="text-xs font-medium text-on-surface-muted">Jogador</span>
                                <select
                                    required
                                    value={grantUserId}
                                    onChange={e => setGrantUserId(Number(e.target.value))}
                                    className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2 text-sm text-on-surface outline-none focus:border-primary-bright"
                                >
                                    {users.map(u => (
                                        <option key={u.id} value={u.id}>
                                            {u.displayName} (@{u.username})
                                        </option>
                                    ))}
                                </select>
                            </label>
                        )}

                        <label className="block space-y-1">
                            <span className="text-xs font-medium text-on-surface-muted">Quantidade (1–50)</span>
                            <input
                                type="number"
                                min={1}
                                max={50}
                                value={grantQty}
                                onChange={e => setGrantQty(Number(e.target.value))}
                                className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2 font-mono text-sm text-on-surface outline-none focus:border-primary-bright"
                            />
                        </label>

                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setGrantPackTarget(null)}
                                className="rounded-xl border border-outline bg-surface-slot px-4 py-2 text-xs font-semibold text-on-surface-muted"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                disabled={granting}
                                className="rounded-xl bg-secondary px-4 py-2 text-xs font-bold text-ground disabled:opacity-50"
                            >
                                {granting ? 'Enviando...' : 'Confirmar Envio'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}

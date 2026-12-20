import { Download } from 'lucide-react';
import { usePwa } from '../../context/PwaContext';

interface PwaInstallButtonProps {
    variant?: 'header' | 'card';
}

export function PwaInstallButton({ variant = 'header' }: PwaInstallButtonProps) {
    const { canInstall, promptInstall } = usePwa();
    if (!canInstall) return null;

    if (variant === 'card') {
        return (
            <button
                type="button"
                onClick={promptInstall}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-primary/40 bg-primary-container/50 px-4 py-2.5 text-xs font-semibold text-primary-bright transition hover:border-primary-bright hover:bg-primary-container/80"
            >
                <Download className="h-3.5 w-3.5" />
                Instalar App na Tela Inicial
            </button>
        );
    }

    return (
        <button
            type="button"
            onClick={promptInstall}
            title="Instalar Card Duel como aplicativo"
            className="inline-flex items-center gap-1.5 rounded-lg border border-primary/45 bg-primary-container/60 px-2.5 py-1.5 text-xs font-semibold text-primary-bright transition hover:border-primary-bright hover:bg-primary-container"
        >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Instalar</span>
        </button>
    );
}

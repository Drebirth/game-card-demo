import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
// @ts-ignore módulo ESM interno sem declaração .d.ts
import { createApp } from '../../src/app.js';
// @ts-ignore módulo ESM interno sem declaração .d.ts
import { attachPvpWebSocketServer } from '../../src/ws/pvpServer.js';
// @ts-ignore adaptador de testes em memória sem declaração .d.ts
import { createInMemoryPrisma } from './inMemoryPrisma.mjs';

let server: Server;
let pvpWs: { close: () => Promise<void> };
let baseUrl = '';

test.beforeAll(async () => {
    const prisma = createInMemoryPrisma();
    const app = createApp(prisma);
    server = await new Promise<Server>(resolve => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
    pvpWs = attachPvpWebSocketServer(server, prisma);
});

test.afterAll(async () => {
    if (pvpWs) {
        try {
            await pvpWs.close();
        } catch {
            // Ignora no encerramento
        }
    }
    if (server) {
        server.closeAllConnections?.();
        await new Promise<void>(resolve => server.close(() => resolve()));
    }
});

async function registerUser(request: APIRequestContext, prefix: string) {
    const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`.slice(0, 12);
    const username = `${prefix}_${suffix}`.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 20);
    const displayName = `Duelista ${prefix}`;
    const password = 'Password123';

    const res = await request.post(`${baseUrl}/api/auth/register`, {
        data: { username, displayName, password }
    });
    expect(res.ok(), `Falha ao registrar ${username}: ${res.status()}`).toBeTruthy();
    const body = await res.json();
    return { username, displayName, password, token: body.token as string };
}

async function seedAuthToken(page: Page, token: string) {
    await page.addInitScript((tok: string) => {
        window.localStorage.setItem('card_duel_token', tok);
    }, token);
}

test('Redirects legados de /arena preservam destino e parâmetros', async ({ request }) => {
    const cases: Array<[string, string]> = [
        ['/arena', '/lobby'],
        ['/arena.html', '/lobby'],
        ['/arena?npcId=1', '/duel?npcId=1'],
        ['/arena?mode=pvp', '/duel?mode=pvp'],
        ['/arena?view=studio', '/studio']
    ];
    for (const [from, expected] of cases) {
        const res = await request.get(`${baseUrl}${from}`, { maxRedirects: 0 });
        expect(res.status(), `${from} deve retornar 302`).toBe(302);
        expect(res.headers()['location']).toBe(expected);
    }
});

test('Desktop (1440×900): Login → Lobby → Deck → Arena PvE → Retorno sem vazamento de CSS', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', err => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${baseUrl}/login`);

    const suffix = Math.random().toString(36).slice(2, 7);
    await page.getByRole('button', { name: 'Criar Conta' }).click();
    await page.getByPlaceholder('ex: duelista_pro').fill(`desk_${suffix}`);
    await page.getByPlaceholder('ex: Comandante Kael').fill('Duelista Desktop');
    await page.getByPlaceholder('••••••').fill('123456');
    await page.getByRole('button', { name: 'Criar Conta e Começar' }).click();

    await expect(page).toHaveURL(/\/lobby$/);
    await expect(page.getByText('Oponente NPC (Campanha)')).toBeVisible();

    await page.getByRole('link', { name: 'Editar Coleção e Deck' }).click();
    await expect(page).toHaveURL(/\/deck$/);
    await expect(page.getByText(/20\s*\/\s*20-30/).first()).toBeVisible();

    await page.getByRole('link', { name: 'Quartel General' }).click();
    await expect(page).toHaveURL(/\/lobby$/);

    await page.getByRole('button', { name: /Duelar contra Duelista Virtual/i }).click();
    await expect(page).toHaveURL(/\/duel\?npcId=1$/);

    await expect(page.locator('#view-arena')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('#turn-badge')).toContainText(/Turno \d+/);
    await expect(page.locator('#player-hand .card')).not.toHaveCount(0, { timeout: 15_000 });

    const duelStylesCount = await page.locator('link[data-duel-style="true"]').count();
    expect(duelStylesCount).toBeGreaterThanOrEqual(1);

    // Verifica que não existe elipse giratória de holograma
    expect(await page.locator('.vfx-holo-emitter').count()).toBe(0);
    // No desktop, o card mobile de foco da mão deve permanecer oculto e a sidebar visível
    await expect(page.locator('.mobile-hand-focus')).not.toBeVisible();
    await expect(page.locator('.sidebar-column')).toBeVisible();

    // Aguarda animação inicial terminar para poder encerrar turno
    await expect(page.locator('#btn-end-turn')).toBeEnabled({ timeout: 15_000 });
    await page.locator('#btn-end-turn').click();

    // Aguarda turno do NPC finalizar e retornar ao jogador (ou fim de duelo)
    await page.waitForFunction(() => {
        const gameOver = document.getElementById('gameover-modal');
        if (gameOver && !gameOver.classList.contains('hidden')) return true;
        const turnBadge = document.getElementById('turn-badge');
        const endBtn = document.getElementById('btn-end-turn') as HTMLButtonElement | null;
        return Boolean(turnBadge && /Turno [2-9]/.test(turnBadge.textContent || '') && endBtn && !endBtn.disabled);
    }, undefined, { timeout: 25_000 });

    await page.locator('#btn-back-lobby').click();
    await expect(page).toHaveURL(/\/lobby$/);

    const leakedStyles = await page.locator('link[data-duel-style="true"]').count();
    expect(leakedStyles).toBe(0);
    expect(pageErrors, `Erros de página no Desktop: ${pageErrors.join(' | ')}`).toEqual([]);
});

test('Mobile (390×844): sem header.topbar, botão Desistir em control-bar e trava de retorno', async ({ page, request }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', err => pageErrors.push(err.message));

    const user = await registerUser(request, 'mob');
    await page.setViewportSize({ width: 390, height: 844 });
    await seedAuthToken(page, user.token);

    await page.goto(`${baseUrl}/lobby`);
    await expect(page.getByText('Oponente NPC (Campanha)')).toBeVisible();

    await page.getByRole('button', { name: /Duelar contra Duelista Virtual/i }).click();
    await expect(page).toHaveURL(/\/duel\?npcId=1$/);
    await expect(page.locator('#view-arena')).toBeVisible({ timeout: 15_000 });

    // No mobile, header.topbar e sidebar (Inspetor/Histórico) devem estar ocultos
    await expect(page.locator('header.topbar')).not.toBeVisible();
    await expect(page.locator('.sidebar-column')).not.toBeVisible();

    // Botão desistir mobile visível dentro de .control-bar e habilitado no turno do jogador
    const concedeBtn = page.locator('.control-bar #btn-mobile-concede');
    await expect(concedeBtn).toBeVisible();
    await expect(concedeBtn).toBeEnabled({ timeout: 15_000 });
    await expect(page.locator('#player-hand .card')).not.toHaveCount(0, { timeout: 15_000 });

    // Layout mobile Mão Visível — exclusivamente modo FOCO (sem Foco/Grade/Expandir)
    const focusCard = page.locator('.mobile-hand-focus');
    const focusBtn = page.locator('.mobile-hand-focus-btn');
    await expect(focusCard).toBeVisible();
    await expect(focusBtn).toBeVisible();
    await expect(page.locator('.arena-player-card').getByRole('button', { name: /^(Foco|Grade|Expandir)$/i })).toHaveCount(0);

    // Ordem vertical Stitch: Card do Jogador / Mão acima da Control Bar
    const playerBox = await page.locator('.arena-player-card').boundingBox();
    const controlBox = await page.locator('.control-bar').boundingBox();
    expect(playerBox && controlBox && playerBox.y < controlBox.y).toBe(true);

    // Toque no dock seleciona carta em foco sem abrir modal imediatamente
    const secondDockCard = page.locator('#player-hand .card').nth(1);
    const secondCardName = ((await secondDockCard.locator('.card-name').textContent()) || '').trim();
    await secondDockCard.click();
    await expect(secondDockCard).toHaveClass(/is-hand-focused/);
    await expect(page.locator('.mobile-hand-focus-name')).toHaveText(secondCardName);
    await expect(page.locator('#action-modal')).toHaveClass(/hidden/);

    // Botão principal da carta em foco abre o modal de ação normalmente
    await focusBtn.click();
    await expect(page.locator('#action-modal')).not.toHaveClass(/hidden/, { timeout: 5_000 });
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.locator('#action-modal')).toHaveClass(/hidden/);

    // Tocar na arte/ícone da carta em foco abre o Spotlight completo e fecha com Escape / botão ×
    const focusPreview = page.locator('.mobile-hand-focus-art, .mobile-hand-focus-icon').first();
    await focusPreview.click();
    await expect(page.locator('#card-spotlight')).not.toHaveClass(/hidden/, { timeout: 5_000 });
    await expect(page.locator('#card-spotlight .card-spotlight-frame')).toBeVisible();
    await expect(page.locator('#card-spotlight .spotlight-name')).toHaveText(secondCardName);
    await page.keyboard.press('Escape');
    await expect(page.locator('#card-spotlight')).toHaveClass(/hidden/);

    // Encerra turno para o NPC jogar e valida Spotlight em carta revelada (e sigilo em faceDown)
    await page.locator('#btn-end-turn').click();
    await page.waitForFunction(() => {
        const gameOver = document.getElementById('gameover-modal');
        if (gameOver && !gameOver.classList.contains('hidden')) return true;
        const turnBadge = document.getElementById('turn-badge');
        const endBtn = document.getElementById('btn-end-turn') as HTMLButtonElement | null;
        return Boolean(turnBadge && /Turno [2-9]/.test(turnBadge.textContent || '') && endBtn && !endBtn.disabled);
    }, undefined, { timeout: 25_000 });

    const gameOverHidden = await page.locator('#gameover-modal').evaluate(el => el.classList.contains('hidden'));
    if (gameOverHidden) {
        const npcRevealed = page
            .locator('#npc-monster-zone .card:not(.card-facedown), #npc-spell-zone .card:not(.card-facedown)')
            .first();
        if ((await npcRevealed.count()) > 0) {
            const npcCardName = ((await npcRevealed.locator('.card-name').textContent()) || '').trim();
            await npcRevealed.click();
            await expect(page.locator('#card-spotlight')).not.toHaveClass(/hidden/, { timeout: 5_000 });
            await expect(page.locator('#card-spotlight .spotlight-name')).toHaveText(npcCardName);
            await page.locator('#card-spotlight .card-spotlight-close').click();
            await expect(page.locator('#card-spotlight')).toHaveClass(/hidden/);
        }

        const npcFaceDown = page
            .locator('#npc-monster-zone .card.card-facedown, #npc-spell-zone .card.card-facedown')
            .first();
        if ((await npcFaceDown.count()) > 0) {
            await npcFaceDown.click();
            await expect(page.locator('#card-spotlight')).toHaveClass(/hidden/);
        }
    }

    // Trava de retorno: voltar pelo histórico permanece em /duel e abre confirmação de desistência
    await page.evaluate(() => window.history.back());
    await expect(page.locator('#action-modal')).not.toHaveClass(/hidden/, { timeout: 5_000 });
    await expect(page.locator('#action-modal-title')).toContainText('Desistir');
    expect(page.url()).toContain('/duel');

    // Fecha modal pelo botão Continuar Duelando
    await page.getByRole('button', { name: 'Continuar Duelando' }).click();
    await expect(page.locator('#action-modal')).toHaveClass(/hidden/);

    // Agora desiste pelo botão #btn-mobile-concede da .control-bar
    await concedeBtn.click();
    await expect(page.locator('#action-modal')).not.toHaveClass(/hidden/);
    await expect(page.locator('#action-modal-title')).toContainText('Desistir');
    await page.getByRole('button', { name: 'Confirmar Desistência' }).click();

    await expect(page.locator('#gameover-modal')).not.toHaveClass(/hidden/, { timeout: 10_000 });
    await expect(page.locator('#gameover-reason')).toContainText(/desistiu/i);

    await page.locator('#btn-gameover-lobby').click();
    await expect(page).toHaveURL(/\/lobby$/);
    expect(pageErrors, `Erros de página no Mobile: ${pageErrors.join(' | ')}`).toEqual([]);
});

test('PvP Online: 2 contextos Chromium criam sala, entram e finalizam duelo por rendição', async ({ browser, request }) => {
    const hostUser = await registerUser(request, 'pvpA');
    const guestUser = await registerUser(request, 'pvpB');

    const ctxA = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const ctxB = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const errors: string[] = [];
    pageA.on('pageerror', e => errors.push(`A: ${e.message}`));
    pageB.on('pageerror', e => errors.push(`B: ${e.message}`));

    try {
        await seedAuthToken(pageA, hostUser.token);
        await seedAuthToken(pageB, guestUser.token);

        await Promise.all([pageA.goto(`${baseUrl}/lobby`), pageB.goto(`${baseUrl}/lobby`)]);
        await Promise.all([
            expect(pageA.getByRole('button', { name: 'Jogar PvP Online' })).toBeEnabled(),
            expect(pageB.getByRole('button', { name: 'Jogar PvP Online' })).toBeEnabled()
        ]);

        // Host cria sala privada
        await pageA.getByRole('button', { name: 'Jogar PvP Online' }).click();
        await pageA.getByRole('button', { name: 'Criar Sala Privada' }).click();
        const codeLocator = pageA.locator('[aria-labelledby="pvp-modal-title"] p.font-mono.text-3xl');
        await expect(codeLocator).not.toHaveText('------', { timeout: 10_000 });
        const roomCode = (await codeLocator.textContent() || '').trim();
        expect(roomCode.length).toBeGreaterThanOrEqual(4);

        // Guest entra na sala pelo código
        await pageB.getByRole('button', { name: 'Jogar PvP Online' }).click();
        await pageB.getByPlaceholder(/Código da sala/i).fill(roomCode);
        await pageB.getByRole('button', { name: 'Entrar', exact: true }).click();

        // Ambos transitam automaticamente para /duel?mode=pvp
        await Promise.all([
            expect(pageA).toHaveURL(/\/duel\?mode=pvp$/, { timeout: 15_000 }),
            expect(pageB).toHaveURL(/\/duel\?mode=pvp$/, { timeout: 15_000 })
        ]);
        await Promise.all([
            expect(pageA.locator('#view-arena')).toBeVisible({ timeout: 15_000 }),
            expect(pageB.locator('#view-arena')).toBeVisible({ timeout: 15_000 })
        ]);
        await expect(pageA.locator('#pvp-room-badge')).toContainText(roomCode);
        await expect(pageB.locator('#pvp-room-badge')).toContainText(roomCode);

        // Aguarda animação inicial terminar e identifica quem tem o turno ativo
        let activeSide: 'A' | 'B' | null = null;
        await expect.poll(async () => {
            if (await pageA.locator('#btn-end-turn').isEnabled()) {
                activeSide = 'A';
                return true;
            }
            if (await pageB.locator('#btn-end-turn').isEnabled()) {
                activeSide = 'B';
                return true;
            }
            return false;
        }, { timeout: 15_000 }).toBe(true);
        const activePage = activeSide === 'A' ? pageA : pageB;
        await expect(activePage.locator('#btn-concede-duel')).toBeVisible({ timeout: 10_000 });
        await activePage.locator('#btn-concede-duel').click();

        // Ambos devem receber modal de fim de jogo
        await Promise.all([
            expect(pageA.locator('#gameover-modal')).not.toHaveClass(/hidden/, { timeout: 15_000 }),
            expect(pageB.locator('#gameover-modal')).not.toHaveClass(/hidden/, { timeout: 15_000 })
        ]);

        expect(errors, `Erros no PvP: ${errors.join(' | ')}`).toEqual([]);
    } finally {
        await ctxA.close();
        await ctxB.close();
    }
});

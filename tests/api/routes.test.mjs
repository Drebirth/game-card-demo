import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createApp } from '../../src/app.js';
import { validateCardPayload } from '../../src/routes/cards.js';

let server;
let baseUrl;

before(async () => {
    const mockPrisma = {
        $queryRawUnsafe: async () => [{ '?column?': 1 }]
    };
    const app = createApp(mockPrisma);
    server = await new Promise(resolve => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
    if (server) {
        await new Promise(resolve => server.close(resolve));
    }
});

test('Rotas da SPA React retornam 200 servindo public/app/index.html', async () => {
    for (const route of ['/', '/login', '/lobby', '/deck', '/studio', '/duel']) {
        const res = await fetch(`${baseUrl}${route}`);
        const text = await res.text();
        assert.strictEqual(res.status, 200, `${route} retornou ${res.status}`);
        assert.ok(text.includes('/app/assets/'), `${route} deve servir SPA React public/app/index.html`);
    }
});

test('Rotas legadas /arena redirecionam com 302 preservando parâmetros', async () => {
    const cases = [
        ['/arena', '/lobby'],
        ['/arena.html', '/lobby'],
        ['/arena?npcId=1', '/duel?npcId=1'],
        ['/arena?mode=pvp', '/duel?mode=pvp'],
        ['/arena?view=studio', '/studio']
    ];
    for (const [from, expectedLocation] of cases) {
        const res = await fetch(`${baseUrl}${from}`, { redirect: 'manual' });
        assert.strictEqual(res.status, 302, `${from} deve retornar 302 (recebido ${res.status})`);
        assert.strictEqual(res.headers.get('location'), expectedLocation, `${from} deve redirecionar para ${expectedLocation}`);
    }
});

test('Painel Admin, health check e assets compartilhados de /duel retornam 200', async () => {
    const adminRes = await fetch(`${baseUrl}/admin`);
    assert.strictEqual(adminRes.status, 200);
    const adminText = await adminRes.text();
    assert.ok(adminText.includes('html'));

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.strictEqual(healthRes.status, 200);

    for (const asset of [
        '/js/engine/rules.js',
        '/js/ui/vfx.js',
        '/js/net/pvpClient.js',
        '/css/arena-stitch.css',
        '/img/cards/f_volcanic_caldera.jpg'
    ]) {
        const res = await fetch(`${baseUrl}${asset}`);
        assert.strictEqual(res.status, 200, `${asset} retornou ${res.status}`);
    }
});

test('Arquivos legados removidos não existem e não servem JavaScript', async () => {
    const removedFiles = [
        'public/index.html',
        'public/js/main.js',
        'public/js/api.js',
        'public/js/ui/renderer.js',
        'public/js/ui/lobby.js',
        'public/js/ui/cardStudio.js',
        'public/css/mobile/auth.css',
        'public/css/mobile/lobby.css',
        'public/css/mobile/card-studio.css'
    ];
    for (const rel of removedFiles) {
        assert.strictEqual(fs.existsSync(path.resolve(rel)), false, `${rel} deveria ter sido removido`);
    }

    for (const jsRoute of ['/js/main.js', '/js/api.js', '/js/ui/renderer.js']) {
        const res = await fetch(`${baseUrl}${jsRoute}`);
        const contentType = res.headers.get('content-type') || '';
        assert.ok(!contentType.includes('javascript'), `${jsRoute} não deve mais servir JS (content-type: ${contentType})`);
    }
});

test('Recursos PWA (manifest, service worker, offline e ícones) respondem corretamente', async () => {
    const manifestRes = await fetch(`${baseUrl}/manifest.webmanifest`);
    assert.strictEqual(manifestRes.status, 200);
    assert.match(manifestRes.headers.get('content-type') || '', /manifest\+json/i);
    assert.match(manifestRes.headers.get('cache-control') || '', /no-cache/i);
    const manifest = await manifestRes.json();
    assert.strictEqual(manifest.display, 'standalone');
    assert.strictEqual(manifest.start_url, '/lobby');
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length === 3);
    assert.ok(Array.isArray(manifest.shortcuts) && manifest.shortcuts.length === 2);

    const swRes = await fetch(`${baseUrl}/sw.js`);
    assert.strictEqual(swRes.status, 200);
    assert.match(swRes.headers.get('cache-control') || '', /no-cache/i);
    const swText = await swRes.text();
    assert.ok(swText.includes('SKIP_WAITING'));
    assert.ok(swText.includes('/api/'));

    const offlineRes = await fetch(`${baseUrl}/offline.html`);
    assert.strictEqual(offlineRes.status, 200);
    const offlineText = await offlineRes.text();
    assert.match(offlineText, /Sem conexão/i);

    const iconChecks = [
        ['/icons/icon.svg', /svg/i],
        ['/icons/apple-touch-icon.png', /image\/png/i],
        ['/icons/icon-192.png', /image\/png/i],
        ['/icons/icon-512.png', /image\/png/i],
        ['/icons/icon-maskable-512.png', /image\/png/i]
    ];
    for (const [iconPath, mimeRe] of iconChecks) {
        const res = await fetch(`${baseUrl}${iconPath}`);
        assert.strictEqual(res.status, 200, `${iconPath} retornou ${res.status}`);
        assert.match(res.headers.get('content-type') || '', mimeRe, `MIME inesperado em ${iconPath}`);
    }

    const spaRes = await fetch(`${baseUrl}/lobby`);
    const spaHtml = await spaRes.text();
    assert.ok(spaHtml.includes('/manifest.webmanifest'), 'HTML da SPA deve referenciar /manifest.webmanifest');
    assert.ok(spaHtml.includes('viewport-fit=cover'), 'HTML da SPA deve incluir viewport-fit=cover');
});

test('Validação de nível de monstros em validateCardPayload (1, 2 e 3)', () => {
    const baseMonster = {
        name: 'Dragão Teste',
        type: 'monster',
        rarity: 'rare',
        icon: '🐉',
        atk: 2000,
        def: 1500,
        element: 'fire',
        description: 'Monstro de teste.'
    };

    const defRes = validateCardPayload(baseMonster);
    assert.equal(defRes.ok, true);
    assert.equal(defRes.data.level, 1);

    for (const lvl of [1, 2, 3]) {
        const res = validateCardPayload({ ...baseMonster, level: lvl });
        assert.equal(res.ok, true, `Nível ${lvl} deveria ser válido`);
        assert.equal(res.data.level, lvl);
    }

    assert.equal(validateCardPayload({ ...baseMonster, level: 0 }).ok, false);
    assert.equal(validateCardPayload({ ...baseMonster, level: 4 }).ok, false);
    assert.equal(validateCardPayload({ ...baseMonster, level: 'abc' }).ok, false);

    const badSpell = validateCardPayload({
        name: 'Magia Teste',
        type: 'spell',
        rarity: 'common',
        icon: '✨',
        effectType: 'heal_lp',
        effectValue: 500,
        level: 2,
        description: 'Magia com nível inválido.'
    });
    assert.equal(badSpell.ok, false);

    const badField = validateCardPayload({
        name: 'Campo Teste',
        type: 'field',
        rarity: 'rare',
        icon: '🌋',
        element: 'fire',
        effectType: 'field_elemental',
        effectValue: 300,
        level: 2,
        description: 'Campo com nível inválido.'
    });
    assert.equal(badField.ok, false);
});

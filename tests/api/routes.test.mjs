import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createApp } from '../../src/app.js';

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

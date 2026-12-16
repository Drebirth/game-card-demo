import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ENGINE_ROOT = path.resolve(__dirname, '../../public/js');

const ENGINE_FILES = [
    'data/cards.js',
    'engine/gameState.js',
    'engine/rules.js'
];

export function createDuelEngine() {
    const context = vm.createContext({
        console,
        Math,
        Date,
        Number,
        String,
        Boolean,
        Array,
        Object,
        JSON,
        Promise,
        setTimeout,
        clearTimeout,
        globalThis: null
    });
    context.globalThis = context;

    for (const relPath of ENGINE_FILES) {
        const fullPath = path.join(ENGINE_ROOT, relPath);
        const code = fs.readFileSync(fullPath, 'utf8');
        vm.runInContext(code, context, { filename: relPath });
    }

    return {
        Cards: context.CardDuel.Cards,
        State: context.CardDuel.State,
        Rules: context.CardDuel.Rules
    };
}

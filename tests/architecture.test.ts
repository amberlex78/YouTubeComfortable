/// <reference types="node" />
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const SRC_ROOT = path.join(PROJECT_ROOT, 'src');

type TokenKind = 'ident' | 'string' | 'number' | 'regex' | 'punct';

interface Token {
    kind: TokenKind;
    value: string;
    line: number;
}

interface ParsedSourceModule {
    /** POSIX path relative to project root, e.g. `src/shared/settings.ts` */
    relPath: string;
    absPath: string;
    tokens: Token[];
}

interface ModuleImportEdge {
    specifier: string;
    /** Resolved POSIX path relative to project root (if relative import), else null */
    resolvedTarget: string | null;
    line: number;
}

const REGEX_PRECEDING_KEYWORDS = new Set([
    'return',
    'throw',
    'case',
    'typeof',
    'void',
    'delete',
    'in',
    'instanceof',
    'yield',
    'await',
    'of',
    'else',
    'do'
]);

const DECLARATION_KEYWORDS = new Set([
    'function',
    'class',
    'interface',
    'type',
    'enum',
    'const',
    'let',
    'var'
]);

const PROPERTY_KEY_PRECEDING_TOKENS = new Set([
    '{',
    ',',
    ';',
    'readonly',
    'public',
    'private',
    'protected'
]);

const FORBIDDEN_PURE_MODULE_GLOBALS = new Set([
    'window',
    'self',
    'document',
    'navigator',
    'location',
    'history',
    'localStorage',
    'sessionStorage',
    'indexedDB',
    'Element',
    'HTMLElement',
    'SVGElement',
    'Node',
    'ParentNode',
    'Document',
    'Window',
    'ShadowRoot',
    'MutationObserver',
    'ResizeObserver',
    'IntersectionObserver',
    'CustomEvent',
    'MouseEvent',
    'KeyboardEvent',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'getComputedStyle',
    'fetch',
    'XMLHttpRequest',
    'chrome',
    'browser'
]);

const YOUTUBE_TAG_OR_EVENT_RE = /\b(?!yt-comfortable(?:-|\b))(?:ytd|tp-yt|ytm|yt)-[a-z0-9-]+/i;
const YOUTUBE_INTERNAL_PAYLOAD_RE = /\b(?:ytInitialData|ytcfg)\b|\/youtubei\/v1\//;

function isIdentStart(ch: string): boolean {
    return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_' || ch === '$';
}

function isIdentPart(ch: string): boolean {
    return isIdentStart(ch) || (ch >= '0' && ch <= '9');
}

function canPrecedeRegex(prev: Token | undefined): boolean {
    if (!prev) {
        return true;
    }
    if (prev.kind === 'ident') {
        return REGEX_PRECEDING_KEYWORDS.has(prev.value);
    }
    if (prev.kind === 'punct') {
        return prev.value !== ')' && prev.value !== ']' && prev.value !== '++' && prev.value !== '--';
    }
    return false;
}

/**
 * Lightweight TypeScript/JavaScript lexical tokenizer that strips comments,
 * extracts string & template literal chunks (including nested `${...}` expressions),
 * handles regex literals, and tracks 1-based line numbers without external parser APIs.
 */
function tokenizeTypeScript(source: string): Token[] {
    const tokens: Token[] = [];
    const templateBraceDepthStack: number[] = [];
    let braceDepth = 0;
    let i = 0;
    let line = 1;

    const readEscapedChar = (): string => {
        const ch = source[i++];
        if (ch === '\n') {
            line++;
        }
        return ch ?? '';
    };

    const scanTemplateChunk = (startLine: number): void => {
        let chunk = '';
        while (i < source.length) {
            const ch = source[i++];
            if (ch === '\\') {
                chunk += readEscapedChar();
                continue;
            }
            if (ch === '`') {
                tokens.push({ kind: 'string', value: chunk, line: startLine });
                return;
            }
            if (ch === '$' && source[i] === '{') {
                i++; // consume '{'
                tokens.push({ kind: 'string', value: chunk, line: startLine });
                templateBraceDepthStack.push(braceDepth);
                braceDepth++;
                tokens.push({ kind: 'punct', value: '${', line });
                return;
            }
            if (ch === '\n') {
                line++;
            }
            chunk += ch;
        }
        tokens.push({ kind: 'string', value: chunk, line: startLine });
    };

    while (i < source.length) {
        const ch = source[i];

        if (ch === '\n') {
            line++;
            i++;
            continue;
        }
        if (ch === ' ' || ch === '\t' || ch === '\r') {
            i++;
            continue;
        }

        // Single-line comment
        if (ch === '/' && source[i + 1] === '/') {
            i += 2;
            while (i < source.length && source[i] !== '\n') {
                i++;
            }
            continue;
        }

        // Multi-line comment
        if (ch === '/' && source[i + 1] === '*') {
            i += 2;
            while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
                if (source[i] === '\n') {
                    line++;
                }
                i++;
            }
            i += 2;
            continue;
        }

        // String literal ('...' or "...")
        if (ch === "'" || ch === '"') {
            const quote = ch;
            const startLine = line;
            i++;
            let value = '';
            while (i < source.length) {
                const c = source[i++];
                if (c === '\\') {
                    value += readEscapedChar();
                    continue;
                }
                if (c === quote) {
                    break;
                }
                if (c === '\n') {
                    line++;
                }
                value += c;
            }
            tokens.push({ kind: 'string', value, line: startLine });
            continue;
        }

        // Template literal start
        if (ch === '`') {
            const startLine = line;
            i++;
            scanTemplateChunk(startLine);
            continue;
        }

        // Resume template literal after closing `}` of `${...}`
        if (
            ch === '}' &&
            templateBraceDepthStack.length > 0 &&
            braceDepth - 1 === templateBraceDepthStack[templateBraceDepthStack.length - 1]
        ) {
            templateBraceDepthStack.pop();
            braceDepth--;
            tokens.push({ kind: 'punct', value: '}', line });
            i++;
            scanTemplateChunk(line);
            continue;
        }

        // Regex literal
        if (ch === '/' && canPrecedeRegex(tokens[tokens.length - 1])) {
            const startLine = line;
            let raw = '/';
            i++;
            let inCharClass = false;
            while (i < source.length) {
                const c = source[i++];
                raw += c;
                if (c === '\\') {
                    if (i < source.length) {
                        raw += readEscapedChar();
                    }
                    continue;
                }
                if (c === '[') {
                    inCharClass = true;
                } else if (c === ']') {
                    inCharClass = false;
                } else if (c === '/' && !inCharClass) {
                    break;
                } else if (c === '\n') {
                    line++;
                    break;
                }
            }
            while (i < source.length && isIdentPart(source[i])) {
                raw += source[i++];
            }
            tokens.push({ kind: 'regex', value: raw, line: startLine });
            continue;
        }

        // Numbers
        if (ch >= '0' && ch <= '9') {
            const startLine = line;
            let num = '';
            while (i < source.length && (isIdentPart(source[i]) || source[i] === '.')) {
                num += source[i++];
            }
            tokens.push({ kind: 'number', value: num, line: startLine });
            continue;
        }

        // Identifiers & keywords
        if (isIdentStart(ch)) {
            const startLine = line;
            let ident = '';
            while (i < source.length && isIdentPart(source[i])) {
                ident += source[i++];
            }
            tokens.push({ kind: 'ident', value: ident, line: startLine });
            continue;
        }

        // Track brace depth for template expressions
        if (ch === '{') {
            braceDepth++;
            tokens.push({ kind: 'punct', value: '{', line });
            i++;
            continue;
        }
        if (ch === '}') {
            if (braceDepth > 0) {
                braceDepth--;
            }
            tokens.push({ kind: 'punct', value: '}', line });
            i++;
            continue;
        }

        // Multi-char punctuation we care about (`?.`, `++`, `--`)
        if (
            (ch === '?' && source[i + 1] === '.') ||
            (ch === '+' && source[i + 1] === '+') ||
            (ch === '-' && source[i + 1] === '-')
        ) {
            tokens.push({ kind: 'punct', value: ch + source[i + 1], line });
            i += 2;
            continue;
        }

        tokens.push({ kind: 'punct', value: ch, line });
        i++;
    }

    return tokens;
}

function toPosixRelative(absPath: string): string {
    return path.relative(PROJECT_ROOT, absPath).split(path.sep).join('/');
}

function collectSourceModules(dir: string): ParsedSourceModule[] {
    const entries = readdirSync(dir, { withFileTypes: true });
    const modules: ParsedSourceModule[] = [];

    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            modules.push(...collectSourceModules(fullPath));
            continue;
        }
        if (!entry.isFile() || !entry.name.endsWith('.ts') || entry.name.endsWith('.d.ts')) {
            continue;
        }
        const content = readFileSync(fullPath, 'utf8');
        modules.push({
            relPath: toPosixRelative(fullPath),
            absPath: fullPath,
            tokens: tokenizeTypeScript(content)
        });
    }

    return modules.sort((a, b) => a.relPath.localeCompare(b.relPath));
}

function resolveRelativeImport(fromAbsPath: string, specifier: string): string | null {
    if (!specifier.startsWith('.')) {
        return null;
    }

    const baseCandidate = path.resolve(path.dirname(fromAbsPath), specifier);
    const candidates = [
        baseCandidate,
        `${baseCandidate}.ts`,
        path.join(baseCandidate, 'index.ts')
    ];

    for (const candidate of candidates) {
        if (existsSync(candidate) && statSync(candidate).isFile()) {
            return toPosixRelative(candidate);
        }
    }

    return toPosixRelative(baseCandidate);
}

function collectModuleImports(mod: ParsedSourceModule): ModuleImportEdge[] {
    const edges: ModuleImportEdge[] = [];
    const { tokens } = mod;

    for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i];
        const next = tokens[i + 1];
        const next2 = tokens[i + 2];

        // `import 'spec'` or `import ... from 'spec'` / `export ... from 'spec'`
        if (
            tok.kind === 'ident' &&
            (tok.value === 'import' || tok.value === 'from') &&
            next?.kind === 'string'
        ) {
            edges.push({
                specifier: next.value,
                resolvedTarget: resolveRelativeImport(mod.absPath, next.value),
                line: next.line
            });
            continue;
        }

        // Dynamic `import('spec')`, `import('spec').Type`, or `require('spec')`
        if (
            tok.kind === 'ident' &&
            (tok.value === 'import' || tok.value === 'require') &&
            next?.kind === 'punct' &&
            next.value === '(' &&
            next2?.kind === 'string'
        ) {
            edges.push({
                specifier: next2.value,
                resolvedTarget: resolveRelativeImport(mod.absPath, next2.value),
                line: next2.line
            });
        }
    }

    return edges;
}

function isPureNodeModule(relPath: string): boolean {
    return (
        relPath === 'src/shared/types.ts' ||
        relPath.startsWith('src/shared/i18n/') ||
        relPath === 'src/shared/settings.ts' ||
        relPath === 'src/popup/popup-config.ts' ||
        relPath === 'src/shared/storage-schema.ts' ||
        relPath === 'src/shared/backup-schema.ts' ||
        relPath === 'src/youtube/json-utils.ts' ||
        relPath === 'src/youtube/sapisid.ts' ||
        /^src\/youtube\/[^/]+-parser\.ts$/.test(relPath) ||
        relPath === 'src/deck/deck-store.ts'
    );
}

function isNonGlobalIdentifierOccurrence(tokens: readonly Token[], index: number): boolean {
    const prev = tokens[index - 1];
    const prev2 = tokens[index - 2];
    const next = tokens[index + 1];
    const next2 = tokens[index + 2];

    // Member access `obj.window` or `obj?.window` (except `globalThis.window`)
    if (prev?.kind === 'punct' && (prev.value === '.' || prev.value === '?.')) {
        return !(prev2?.kind === 'ident' && prev2.value === 'globalThis');
    }

    // Local declaration name (`const window = ...`, `interface Document ...`)
    if (prev?.kind === 'ident' && DECLARATION_KEYWORDS.has(prev.value)) {
        return true;
    }

    // Object literal or interface property key (`{ window: ... }` or `{ window?: ... }`)
    const isColonAfter =
        (next?.kind === 'punct' && next.value === ':') ||
        (next?.kind === 'punct' && next.value === '?' && next2?.kind === 'punct' && next2.value === ':');
    if (isColonAfter && prev && PROPERTY_KEY_PRECEDING_TOKENS.has(prev.value)) {
        return true;
    }

    return false;
}

function validateLayerEdge(from: string, to: string): string | null {
    if (from.startsWith('src/shared/')) {
        if (!to.startsWith('src/shared/')) {
            return 'src/shared/* is the base layer and must not import from youtube/, content/, deck/, or popup/.';
        }
        return null;
    }

    if (from.startsWith('src/popup/')) {
        if (!to.startsWith('src/popup/') && !to.startsWith('src/shared/')) {
            return 'src/popup/* must work strictly through src/shared/* (no imports from youtube/, content/, or deck/).';
        }
        return null;
    }

    if (from.startsWith('src/youtube/')) {
        if (!to.startsWith('src/youtube/') && to !== 'src/shared/types.ts') {
            return 'src/youtube/* may only import internal src/youtube/* modules or domain types from src/shared/types.ts.';
        }
        return null;
    }

    if (from.startsWith('src/deck/ui/')) {
        if (
            !to.startsWith('src/deck/ui/') &&
            to !== 'src/deck/deck-store.ts' &&
            (!to.startsWith('src/shared/') || to === 'src/shared/storage.ts')
        ) {
            return 'src/deck/ui/* must remain pure Shadow DOM UI components (pass data/callbacks via options instead of importing src/youtube/* or src/shared/storage.ts).';
        }
        return null;
    }

    if (from.startsWith('src/deck/')) {
        if (
            !to.startsWith('src/deck/') &&
            !to.startsWith('src/youtube/') &&
            !to.startsWith('src/shared/')
        ) {
            return 'src/deck/* must not import from src/content/* or src/popup/* (wire content and deck only in src/content/index.ts).';
        }
        return null;
    }

    if (from === 'src/content/index.ts') {
        if (to.startsWith('src/popup/')) {
            return 'src/content/index.ts must not import from src/popup/*.';
        }
        return null;
    }

    if (from.startsWith('src/content/')) {
        if (
            !to.startsWith('src/content/') &&
            !to.startsWith('src/youtube/') &&
            !to.startsWith('src/shared/')
        ) {
            return 'src/content/* (except composition root src/content/index.ts) must stay decoupled from src/deck/* and src/popup/*.';
        }
        return null;
    }

    return null;
}

const sourceModules = collectSourceModules(SRC_ROOT);

describe('architecture invariants & layer boundaries', () => {
    it('discovers all TypeScript modules in src/', () => {
        expect(sourceModules.length).toBeGreaterThan(0);
    });

    it('enforces zero runtime npm dependencies and minimal manifest.json permissions', () => {
        const packageJson = JSON.parse(
            readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8')
        ) as Record<string, unknown>;
        expect(
            packageJson.dependencies ?? {},
            'Runtime npm dependencies are forbidden — keep zero runtime dependencies.'
        ).toEqual({});

        for (const mod of sourceModules) {
            for (const edge of collectModuleImports(mod)) {
                expect(
                    edge.specifier.startsWith('.'),
                    `${mod.relPath}:${edge.line} imports non-relative package "${edge.specifier}". Only local relative modules are allowed in src/.`
                ).toBe(true);
            }
        }

        const manifest = JSON.parse(
            readFileSync(path.join(PROJECT_ROOT, 'manifest.json'), 'utf8')
        ) as {
            permissions?: unknown;
            host_permissions?: unknown;
            optional_permissions?: unknown;
            content_scripts?: Array<{ matches?: unknown }>;
            browser_specific_settings?: {
                gecko?: {
                    data_collection_permissions?: Record<string, unknown>;
                };
            };
        };

        expect(
            manifest.permissions,
            'manifest.json must request only the ["storage"] permission.'
        ).toEqual(['storage']);
        expect(
            manifest.host_permissions,
            'manifest.json must not add host_permissions.'
        ).toBeUndefined();
        expect(
            manifest.optional_permissions,
            'manifest.json must not add optional_permissions.'
        ).toBeUndefined();

        const matches = (manifest.content_scripts ?? []).flatMap((cs) => cs.matches ?? []);
        expect(
            matches,
            'manifest.json content_scripts must match only ["*://*.youtube.com/*"].'
        ).toEqual(['*://*.youtube.com/*']);

        const geckoDataCollection =
            manifest.browser_specific_settings?.gecko?.data_collection_permissions;
        expect(
            geckoDataCollection,
            'Firefox data_collection_permissions must declare only valid keys (required: ["none"]).'
        ).toEqual({ required: ['none'] });
    });

    it('enforces one-way dependency boundaries across shared, popup, youtube, content, and deck', () => {
        const violations: string[] = [];

        for (const mod of sourceModules) {
            for (const edge of collectModuleImports(mod)) {
                if (!edge.resolvedTarget) {
                    continue;
                }
                const reason = validateLayerEdge(mod.relPath, edge.resolvedTarget);
                if (reason) {
                    violations.push(
                        `${mod.relPath}:${edge.line} -> ${edge.resolvedTarget} (${reason})`
                    );
                }
            }
        }

        expect(
            violations,
            `Architectural layer boundary violations found:\n${violations.join('\n')}`
        ).toEqual([]);
    });

    it('keeps pure Node-testable modules free of DOM, browser, network, and WebExtension globals', () => {
        const pureModules = sourceModules.filter((mod) => isPureNodeModule(mod.relPath));
        expect(pureModules.length).toBeGreaterThanOrEqual(9);

        const violations: string[] = [];

        for (const mod of pureModules) {
            for (const edge of collectModuleImports(mod)) {
                if (edge.resolvedTarget && !isPureNodeModule(edge.resolvedTarget)) {
                    violations.push(
                        `${mod.relPath}:${edge.line} imports non-pure module ${edge.resolvedTarget}. Pure Node modules may only import other pure modules.`
                    );
                }
            }

            for (let i = 0; i < mod.tokens.length; i++) {
                const tok = mod.tokens[i];
                if (
                    tok.kind === 'ident' &&
                    FORBIDDEN_PURE_MODULE_GLOBALS.has(tok.value) &&
                    !isNonGlobalIdentifierOccurrence(mod.tokens, i)
                ) {
                    violations.push(
                        `${mod.relPath}:${tok.line} references browser/extension global "${tok.value}". Keep pure modules runnable in Node without DOM/fetch/chrome.`
                    );
                }
            }
        }

        expect(
            violations,
            `Impure browser/DOM/chrome usage inside pure Node-testable modules:\n${violations.join('\n')}`
        ).toEqual([]);
    });

    it('routes all YouTube custom tags, SPA events, and InnerTube payloads through src/youtube/*', () => {
        const featureModules = sourceModules.filter(
            (mod) => mod.relPath.startsWith('src/content/') || mod.relPath.startsWith('src/deck/')
        );
        const violations: string[] = [];

        for (const mod of featureModules) {
            for (const tok of mod.tokens) {
                if (tok.kind !== 'string') {
                    continue;
                }
                const tagOrEventMatch = tok.value.match(YOUTUBE_TAG_OR_EVENT_RE);
                if (tagOrEventMatch) {
                    violations.push(
                        `${mod.relPath}:${tok.line} hardcodes YouTube tag/event "${tagOrEventMatch[0]}". Move selectors to src/youtube/selectors.ts and SPA listeners to src/youtube/spa.ts.`
                    );
                }

                const payloadMatch = tok.value.match(YOUTUBE_INTERNAL_PAYLOAD_RE);
                if (payloadMatch) {
                    violations.push(
                        `${mod.relPath}:${tok.line} references YouTube internal payload/endpoint "${payloadMatch[0]}". Route all InnerTube/ytInitialData logic through src/youtube/*.`
                    );
                }
            }
        }

        expect(
            violations,
            `YouTube Anti-Corruption Layer bypassed in content/deck:\n${violations.join('\n')}`
        ).toEqual([]);
    });

    it('restricts chrome.storage access to src/shared/storage.ts and forbids unkeyed storage.local.get(null)', () => {
        const violations: string[] = [];

        for (const mod of sourceModules) {
            const { tokens } = mod;
            for (let i = 0; i < tokens.length; i++) {
                const tok = tokens[i];

                // `chrome.storage` or `chrome?.storage`
                if (
                    mod.relPath !== 'src/shared/storage.ts' &&
                    tok.kind === 'ident' &&
                    tok.value === 'chrome' &&
                    tokens[i + 1]?.kind === 'punct' &&
                    (tokens[i + 1].value === '.' || tokens[i + 1].value === '?.') &&
                    tokens[i + 2]?.kind === 'ident' &&
                    tokens[i + 2].value === 'storage'
                ) {
                    violations.push(
                        `${mod.relPath}:${tok.line} accesses chrome.storage directly. Use typed atomic helpers from src/shared/storage.ts.`
                    );
                }

                // `storage.local.get()` / `storage.local.get(null)` / `storage.local.get(undefined)`
                if (
                    tok.kind === 'ident' &&
                    tok.value === 'storage' &&
                    tokens[i + 1]?.value === '.' &&
                    tokens[i + 2]?.value === 'local' &&
                    tokens[i + 3]?.value === '.' &&
                    tokens[i + 4]?.value === 'get' &&
                    tokens[i + 5]?.value === '('
                ) {
                    const arg = tokens[i + 6];
                    const isUnkeyedGet =
                        arg?.value === ')' ||
                        (arg?.kind === 'ident' &&
                            (arg.value === 'null' || arg.value === 'undefined'));

                    if (isUnkeyedGet) {
                        violations.push(
                            `${mod.relPath}:${tok.line} calls storage.local.get() without an explicit STORAGE_KEYS key. Only atomic keys ytc_settings and ytc_deck are permitted.`
                        );
                    }
                }
            }
        }

        expect(
            violations,
            `Storage gateway invariants violated:\n${violations.join('\n')}`
        ).toEqual([]);
    });

    it('uses only data-ytc-* attribute selectors in src/content/filters.css', () => {
        const filtersCss = readFileSync(
            path.join(SRC_ROOT, 'content', 'filters.css'),
            'utf8'
        );
        const withoutComments = filtersCss.replace(/\/\*[\s\S]*?\*\//g, '');
        const dataAttrRegex = /\[\s*(data-[a-z0-9_-]+)/gi;
        const invalidAttrs: string[] = [];

        for (const match of withoutComments.matchAll(dataAttrRegex)) {
            const attrName = match[1];
            if (!attrName.toLowerCase().startsWith('data-ytc-')) {
                invalidAttrs.push(attrName);
            }
        }

        expect(
            invalidAttrs,
            `All extension data-* selectors in src/content/filters.css must start with "data-ytc-". Found: ${invalidAttrs.join(', ')}`
        ).toEqual([]);
    });

    it('accurately detects simulated violations while ignoring comments and object keys', () => {
        // Layer violation checks
        expect(validateLayerEdge('src/shared/settings.ts', 'src/youtube/spa.ts')).toBeTruthy();
        expect(validateLayerEdge('src/popup/popup.ts', 'src/deck/deck.ts')).toBeTruthy();
        expect(validateLayerEdge('src/youtube/spa.ts', 'src/shared/storage.ts')).toBeTruthy();
        expect(validateLayerEdge('src/youtube/spa.ts', 'src/shared/types.ts')).toBeNull();
        expect(validateLayerEdge('src/deck/ui/toast.ts', 'src/youtube/selectors.ts')).toBeTruthy();
        expect(validateLayerEdge('src/deck/ui/toast.ts', 'src/shared/storage.ts')).toBeTruthy();
        expect(
            validateLayerEdge('src/content/content-controller.ts', 'src/deck/deck.ts')
        ).toBeTruthy();
        expect(validateLayerEdge('src/content/index.ts', 'src/deck/deck.ts')).toBeNull();

        // Tokenizer ignores comments and distinguishes global references from property keys/accesses
        const sampleTokens = tokenizeTypeScript(`
            // window document ytd-app chrome.storage
            /* fetch('https://youtube.com') ytd-guide-renderer */
            const safeObj = { window: 1, fetch: true };
            const prop = safeObj.document;
            const actualGlobal = globalThis.fetch;
            const tpl = \`prefix \${safeObj.window} ytd-guide-renderer\`;
        `);

        const globalHits = sampleTokens
            .map((tok, idx) =>
                tok.kind === 'ident' &&
                FORBIDDEN_PURE_MODULE_GLOBALS.has(tok.value) &&
                !isNonGlobalIdentifierOccurrence(sampleTokens, idx)
                    ? tok.value
                    : null
            )
            .filter((val): val is string => val !== null);

        expect(globalHits).toEqual(['fetch']);

        const ytTagHits = sampleTokens
            .filter((tok) => tok.kind === 'string')
            .map((tok) => tok.value.match(YOUTUBE_TAG_OR_EVENT_RE)?.[0] ?? null)
            .filter((val): val is string => val !== null);

        expect(ytTagHits).toEqual(['ytd-guide-renderer']);
    });
});

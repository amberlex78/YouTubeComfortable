import * as esbuild from 'esbuild';
import { watch as watchFile } from 'node:fs';
import { copyFile, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const isWatch = process.argv.includes('--watch');

const STATIC_ASSETS = [
    { src: 'manifest.json', dest: 'manifest.json' },
    { src: '_locales/en/messages.json', dest: '_locales/en/messages.json' },
    { src: '_locales/uk/messages.json', dest: '_locales/uk/messages.json' },
    { src: 'icons/icon16.png', dest: 'icons/icon16.png' },
    { src: 'icons/icon32.png', dest: 'icons/icon32.png' },
    { src: 'icons/icon48.png', dest: 'icons/icon48.png' },
    { src: 'icons/icon128.png', dest: 'icons/icon128.png' },
    { src: 'src/content/filters.css', dest: 'content/filters.css' },
    { src: 'src/youtube/comments.css', dest: 'content/comments.css' },
    { src: 'src/youtube/sidebar-width.css', dest: 'content/sidebar-width.css' },
    { src: 'src/deck/deck-host.css', dest: 'content/deck-host.css' },
    { src: 'src/popup/popup.html', dest: 'popup/popup.html' },
    { src: 'src/popup/popup.css', dest: 'popup/popup.css' },
    { src: 'src/popup/options.html', dest: 'popup/options.html' },
    { src: 'src/popup/options.css', dest: 'popup/options.css' }
];

async function copyAsset({ src, dest }) {
    const srcPath = path.join(rootDir, src);
    const destPath = path.join(distDir, dest);
    await mkdir(path.dirname(destPath), { recursive: true });
    await copyFile(srcPath, destPath);
}

async function copyAllStaticAssets() {
    await Promise.all(STATIC_ASSETS.map((asset) => copyAsset(asset)));
}

function startStaticWatchers() {
    const timers = new Map();

    for (const asset of STATIC_ASSETS) {
        const srcPath = path.join(rootDir, asset.src);
        watchFile(srcPath, () => {
            const prev = timers.get(asset.src);
            if (prev) {
                clearTimeout(prev);
            }
            timers.set(
                asset.src,
                setTimeout(async () => {
                    timers.delete(asset.src);
                    try {
                        await copyAsset(asset);
                        console.log(`[watch] Copied ${asset.src} -> dist/${asset.dest}`);
                    } catch (err) {
                        console.error(`[watch] Failed to copy ${asset.src}:`, err);
                    }
                }, 60)
            );
        });
    }
}

/** @type {esbuild.BuildOptions} */
const buildOptions = {
    entryPoints: [
        { in: path.join(rootDir, 'src/content/index.ts'), out: 'content/content' },
        { in: path.join(rootDir, 'src/popup/popup.ts'), out: 'popup/popup' },
        { in: path.join(rootDir, 'src/popup/options.ts'), out: 'popup/options' }
    ],
    outdir: distDir,
    bundle: true,
    format: 'iife',
    target: 'es2022',
    charset: 'utf8',
    loader: { '.css': 'text' },
    sourcemap: isWatch ? 'inline' : false,
    logLevel: 'info'
};

async function main() {
    await rm(distDir, { recursive: true, force: true });
    await copyAllStaticAssets();

    if (isWatch) {
        const ctx = await esbuild.context(buildOptions);
        await ctx.watch();
        startStaticWatchers();
        console.log('[watch] Watching TypeScript and static assets...');
    } else {
        await esbuild.build(buildOptions);
        console.log('[build] Extension built successfully into dist/');
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});

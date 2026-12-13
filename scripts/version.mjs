import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));

const [command, tag] = process.argv.slice(2);
const files = new Map();
const updates = new Map();

function read(path) {
    const content = readFileSync(path, 'utf8');
    files.set(path, content);
    return content;
}

function validate(version) {
    const parts = version.split('.');
    if (parts.length !== 3 || parts.every(part => part === '0') ||
        parts.some(part => !/^(0|[1-9]\d*)$/.test(part) || Number(part) > 65535)) {
        throw new Error('Invalid extension version: ' + version);
    }
}

const pkg = JSON.parse(read('package.json'));
const current = pkg.version;
validate(current);

const components = ['major', 'minor', 'patch'];
const index = components.indexOf(command);
let next = current;
if (command !== 'check') {
    if (index < 0 || tag) throw new Error('Expected check, major, minor, or patch');
    const numbers = current.split('.').map(Number);
    numbers[index]++;
    numbers.fill(0, index + 1);
    next = numbers.join('.');
    validate(next);
} else if (tag !== undefined && tag !== 'v' + current) {
    throw new Error('Expected tag v' + current + ', received ' + tag);
}

function updateVersion(path, object) {
    if (object.version !== current) throw new Error('Expected ' + current + ' in ' + path);
    object.version = next;
}

for (const path of ['package.json', 'package-lock.json', 'manifest.json']) {
    const data = path === 'package.json' ? pkg : JSON.parse(read(path));
    updateVersion(path, data);
    if (path === 'package-lock.json') updateVersion(path, data.packages['']);
    const content = path === 'manifest.json'
        ? files.get(path).replace(/"version"\s*:\s*"[\d.]+"/, '"version": "' + next + '"')
        : JSON.stringify(data, null, 4) + '\n';
    updates.set(path, content);
}

for (const path of ['README.md', 'README.uk.md']) {
    const text = read(path);
    const link = /^(\[(?:Version|Версія) v)([\d.]+)(\]\(CHANGELOG\.md\))$/m;
    if (text.match(link)?.[2] !== current) throw new Error('Version link mismatch in ' + path);
    updates.set(path, text.replace(link, (_, prefix, version, suffix) => prefix + next + suffix));
}

const log = read('CHANGELOG.md');
const headings = [...log.matchAll(/^## (.+)$/gm)];
if (headings[0]?.[1] !== 'Unreleased' || headings[1]?.[1] !== 'v' + current) {
    throw new Error('Expected CHANGELOG.md to start with Unreleased and v' + current);
}
updates.set('CHANGELOG.md', log.replace(/^## Unreleased$/m, '## Unreleased\n\n## v' + next));

if (command !== 'check') {
    // Validate every file before writing, then roll back a failed update.
    const written = [];
    try {
        for (const [path, content] of updates) {
            written.push(path);
            writeFileSync(path, content);
        }
    } catch (error) {
        for (const path of written.reverse()) {
            try {
                writeFileSync(path, files.get(path));
            } catch (restoreError) {
                console.error('Check ' + path, restoreError.message);
            }
        }
        throw error;
    }
}
console.log('YouTube Comfortable v' + next);

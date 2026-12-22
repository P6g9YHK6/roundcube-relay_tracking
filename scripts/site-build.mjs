// relay_tracking website: copies site/ to the output folder (default _site/) with the plugin's version, the date and
// "What's new" of the newest release from CHANGELOG.md, egg.js and the social preview. site.yml publishes the result.
//   node scripts/site-build.mjs [out]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(process.argv[2] || path.join(root, '_site'));
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const version = read('relay_tracking.php').match(/'version' => '([0-9.]+)'/)[1];
// the release's section: from its "## X.Y.Z (date)" heading to the next one
const changelog = read('CHANGELOG.md');
const head = changelog.match(
    new RegExp('^## ' + version.replace(/\./g, '\\.') + ' \\((\\d{4}-\\d{2}-\\d{2})\\)$', 'm'),
);
if (!head) throw new Error('CHANGELOG.md has no section for ' + version);
const section = changelog.slice(head.index + head[0].length).split(/^## /m)[0];
const changes = section
    .replace(/\n {2,}/g, ' ')
    .split('\n')
    .filter((l) => l.startsWith('- '))
    .map((l) => '<li>' + esc(l.slice(2).trim()).replace(/`([^`]+)`/g, '<code>$1</code>') + '</li>');
if (!changes.length) throw new Error('nothing listed under ' + version + ' in CHANGELOG.md');

const vars = {
    VERSION: version,
    DATE: head[1],
    CHANGES: changes.join('\n          '),
    EXPIRES: new Date(Date.now() + 365 * 86400000).toISOString().replace(/\.\d+Z$/, 'Z'),
};

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, 'site'), out, { recursive: true });
fs.copyFileSync(path.join(root, 'egg.js'), path.join(out, 'egg.js'));
fs.copyFileSync(path.join(root, 'docs', 'social-preview.png'), path.join(out, 'img', 'social-preview.png'));

(function fill(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const f = path.join(dir, e.name);
        if (e.isDirectory()) fill(f);
        else if (/\.(html|xml|txt)$/.test(e.name)) {
            const text = fs.readFileSync(f, 'utf8').replace(/\{\{(\w+)\}\}/g, (m, k) => {
                if (!(k in vars)) throw new Error('unknown {{' + k + '}} in ' + path.relative(out, f));
                return vars[k];
            });
            fs.writeFileSync(f, text);
        }
    }
})(out);
console.log(
    'built ' + path.relative(root, out) + '/ for ' + version + ' (' + head[1] + ', ' + changes.length + ' changes)',
);

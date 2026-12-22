// relay_tracking website test: the built site (scripts/site-build.mjs) served locally under the same path as on
// GitHub Pages, opened in headless Chrome. Light, dark and phone width; no accessibility problem found by axe-core,
// no script error, no request to another site except GitHub's API for the latest release, keyboard and theme button.
//   node scripts/site-build.mjs && node tests/browser/site_test.mjs [_site]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, root } from './harness.mjs';

const dir = path.resolve(process.argv[2] || path.join(root, '_site'));
const base = '/roundcube-relay_tracking/';
const axe = fs.readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const types = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.txt': 'text/plain',
    '.xml': 'application/xml',
};

const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    let f = url.startsWith(base) ? path.join(dir, url.slice(base.length)) : null;
    if (f && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!f || !f.startsWith(dir) || !fs.existsSync(f)) {
        res.writeHead(404, { 'content-type': 'text/html' });
        return res.end(fs.readFileSync(path.join(dir, '404.html')));
    }
    res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
    res.end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port;

let failed = 0,
    reached = false;
function check(name, ok, got) {
    console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || got === undefined ? '' : ': got ' + got));
    if (!ok) failed++;
}

const browser = await launch();
try {
    async function open(url, { scheme = 'light', width = 1200 } = {}) {
        const tab = await browser.newPage();
        const errors = [],
            outside = [];
        await tab.setRequestInterception(true);
        tab.on('request', (r) => {
            const u = r.url();
            if (u.startsWith(origin) || u.startsWith('data:')) return r.continue();
            // the only outside call allowed; answered offline here, the page must stay as built
            if (u === 'https://api.github.com/repos/P6g9YHK6/roundcube-relay_tracking/releases/latest')
                return r.abort();
            outside.push(u);
            r.abort();
        });
        tab.on('pageerror', (e) => errors.push(e.message));
        tab.on(
            'console',
            (c) =>
                c.type() === 'error' &&
                !/net::ERR_FAILED|Failed to load resource/.test(c.text()) &&
                errors.push(c.text()),
        );
        await tab.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }]);
        await tab.setViewport({ width, height: 900 });
        const res = await tab.goto(origin + url, { waitUntil: 'networkidle0' });
        Object.assign(tab, { errors, outside, status: res.status() });
        return tab;
    }
    async function audit(tab, what) {
        await tab.addScriptTag({ content: axe });
        const res = await tab.evaluate(() =>
            window.axe.run(document, {
                runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
            }),
        );
        const v = res.violations.map((x) => x.id + ' (' + x.nodes.map((n) => n.target.join(' ')).join(', ') + ')');
        check(what + ': no accessibility problem', !v.length, v.join('; '));
        check(what + ': no script error', !tab.errors.length, tab.errors.join('; '));
        check(what + ': nothing loaded from other sites', !tab.outside.length, tab.outside.join(', '));
    }

    let tab = await open(base);
    check('home page answers', tab.status === 200, tab.status);
    const home = await tab.evaluate(() => ({
        h1: document.querySelector('h1') && document.querySelector('h1').textContent,
        version: document.querySelector('.version').textContent,
        changes: document.querySelectorAll('#changes li').length,
        left: document.body.innerHTML.match(/\{\{\w+\}\}/),
        images: Array.from(document.images)
            .filter((i) => i.loading !== 'lazy')
            .every((i) => i.complete && i.naturalWidth > 0),
    }));
    check('the page shows what it is for', /Who got your mail/.test(home.h1 || ''), home.h1);
    check(
        'it names a version and what changed',
        /^\d+\.\d+\.\d+$/.test(home.version) && home.changes > 0,
        JSON.stringify(home),
    );
    check('every placeholder was filled', !home.left, String(home.left));
    check('the pictures load', home.images);
    await tab.keyboard.press('Tab');
    const skip = await tab.evaluate(() => document.activeElement.className);
    check('Tab reaches the skip link first', skip === 'skip', skip);
    const themes = [];
    for (let i = 0; i < 3; i++) {
        await tab.click('.theme');
        themes.push(
            await tab.evaluate(
                () =>
                    (document.documentElement.getAttribute('data-theme') || 'auto') +
                    ':' +
                    getComputedStyle(document.body).backgroundColor,
            ),
        );
    }
    check(
        'the theme button goes light, dark, automatic',
        /^light:.*\|dark:.*\|auto:/.test(themes.join('|')) && themes[0].split(':')[1] !== themes[1].split(':')[1],
        themes.join(' | '),
    );
    await audit(tab, 'light');
    await tab.close();

    tab = await open(base, { scheme: 'dark' });
    await audit(tab, 'dark');
    await tab.close();

    tab = await open(base, { width: 390 });
    const wide = await tab.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    check('phone width: the page does not scroll sideways', !wide);
    await audit(tab, 'phone width');
    await tab.close();

    tab = await open(base + 'no-such-page');
    check(
        'a missing page answers 404 with a way home',
        tab.status === 404 && !!(await tab.$('a[href="/roundcube-relay_tracking/"]')),
    );
    await audit(tab, '404 page');
    await tab.close();

    for (const f of [
        'robots.txt',
        'sitemap.xml',
        '.well-known/security.txt',
        'llms.txt',
        'humans.txt',
        'favicon.svg',
        'img/social-preview.png',
        'img/apple-touch-icon.png',
        'egg.js',
    ]) {
        const res = await fetch(origin + base + f);
        const body = await res.text();
        check(f + ' is there', res.ok && body.length > 0 && !/\{\{\w+\}\}/.test(body), res.status);
    }
    reached = true;
} finally {
    await browser.close();
    server.close();
}
if (!reached) failed++;
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);

// relay_tracking tests: the tracking box in headless Chrome, as a person uses it. Light and dark mode, phone width,
// keyboard only, no accessibility problem found by axe-core (WCAG 2.2 AA rules), no script error.
//   npm ci && node tests/browser/box_page_test.mjs        (CHROME=/path/to/chrome if it is not found)
//   SMOKE_OUT=dir keeps a screenshot of every state checked
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fixtures, page, launch } from './harness.mjs';

const axe = fs.readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const out = process.env.SMOKE_OUT;
if (out) fs.mkdirSync(out, { recursive: true });

let failed = 0,
    reached = false;
function check(name, ok, got) {
    console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || got === undefined ? '' : ': got ' + got));
    if (!ok) failed++;
}

const browser = await launch();
try {
    async function open(m, theme, width = 1200) {
        const tab = await browser.newPage();
        const errors = [];
        tab.on('pageerror', (e) => errors.push(e.message));
        tab.on('console', (c) => c.type() === 'error' && errors.push(c.text()));
        await tab.setViewport({ width, height: 800 });
        await tab.setContent(page(m, theme), { waitUntil: 'load' });
        tab.errors = errors;
        return tab;
    }

    async function audit(tab, what) {
        await tab.addScriptTag({ content: axe });
        const res = await tab.evaluate(() =>
            window.axe.run(document.getElementById('rt-track'), {
                runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
            }),
        );
        const v = res.violations.map((x) => x.id + ' (' + x.nodes.map((n) => n.target.join(' ')).join(', ') + ')');
        check(what + ': no accessibility problem', !v.length, v.join('; '));
        if (out) await tab.screenshot({ path: path.join(out, what.replace(/\W+/g, '-') + '.png'), fullPage: true });
    }

    async function expandAll(tab) {
        await tab.evaluate(() => {
            const head = document.querySelector('#rt-track .rt-head');
            if (head.getAttribute('aria-expanded') !== 'true') head.click();
            document.querySelectorAll('#rt-track .rt-toggle[aria-expanded="false"]').forEach((b) => b.click());
        });
    }

    // a mail without problems: closed, opened with the keyboard alone
    let tab = await open(fixtures.relay, 'light');
    const state = () =>
        tab.evaluate(() => ({
            head: document.querySelector('.rt-head').getAttribute('aria-expanded'),
            body: !document.querySelector('.rt-body').hidden,
            focus: document.activeElement && document.activeElement.className,
        }));
    let s = await state();
    check('a mail without problems starts closed', s.head === 'false' && !s.body, JSON.stringify(s));
    await tab.keyboard.press('Tab');
    s = await state();
    check('Tab reaches the box first', s.focus === 'rt-head', s.focus);
    await tab.keyboard.press('Enter');
    s = await state();
    check('Enter opens the box and says so', s.head === 'true' && s.body, JSON.stringify(s));
    await tab.keyboard.press('Tab');
    s = await state();
    check('Tab moves on to the first timeline button', s.focus === 'rt-toggle', s.focus);
    await tab.keyboard.press('Space');
    const tl = await tab.evaluate(() => ({
        expanded: document.querySelector('.rt-toggle').getAttribute('aria-expanded'),
        shown: !document.querySelector('.rt-tl').hidden,
        first: Array.from(document.querySelectorAll('.rt-tl')[0].querySelectorAll('.rt-ev')).map((e) => e.textContent),
    }));
    check('Space shows the timeline and says so', tl.expanded === 'true' && tl.shown, JSON.stringify(tl));
    check(
        'only the first real open is marked as the first opening',
        tl.first.join('|') === 'Sent|Delivered|Opened *|First opening|Clicked|Opened',
        tl.first.join('|'),
    );
    const tag = await tab.evaluate(() => {
        const span = document.querySelector('.rt-row-first .rt-ev span');
        const st = span && getComputedStyle(span);
        return st ? { radius: parseFloat(st.borderRadius), bg: st.backgroundColor } : null;
    });
    check(
        'the first opening is a tag of its own',
        !!tag && tag.radius > 0 && tag.bg !== 'rgba(0, 0, 0, 0)',
        JSON.stringify(tag),
    );
    await expandAll(tab);
    await audit(tab, 'light mode');
    check('no script error', !tab.errors.length, tab.errors.join('; '));
    await tab.close();

    for (const [name, m, theme, width] of [
        ['dark mode', fixtures.relay, 'dark', 1200],
        ['problems in dark mode', fixtures.problems, 'dark', 1200],
        ['problems in light mode', fixtures.problems, 'light', 1200],
        ['phone width', fixtures.relay, 'light', 390],
    ]) {
        tab = await open(m, theme, width);
        if (m === fixtures.problems) {
            const open = await tab.evaluate(() => document.querySelector('.rt-head').getAttribute('aria-expanded'));
            check(name + ': a mail with problems opens by itself', open === 'true', open);
        }
        if (width < 500) {
            const wide = await tab.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
            check(name + ': the page does not scroll sideways', !wide);
        }
        await expandAll(tab);
        await audit(tab, name);
        check(name + ': no script error', !tab.errors.length, tab.errors.join('; '));
        await tab.close();
    }
    // the easter egg: seven quick taps on the version, a mail runs the relay, Esc puts the page back
    tab = await open(fixtures.relay, 'light');
    await tab.click('#rt-track .rt-head');
    const tapVersion = async (n) => {
        for (let i = 0; i < n; i++) await tab.click('#rt-track .rt-version', { delay: 10 });
    };
    await tapVersion(6);
    check('six taps on the version do nothing', !(await tab.$('.rt-egg')));
    await new Promise((r) => setTimeout(r, 700));
    await tapVersion(7);
    const egg = await tab.$('.rt-egg');
    check('seven quick taps on the version start the relay race', !!egg);
    check(
        'the race is hidden from screen readers',
        (await tab.evaluate(() => document.querySelector('.rt-egg').getAttribute('aria-hidden'))) === 'true',
    );
    const done = await tab
        .waitForFunction(() => /Clicked in [0-9.]+ s/.test(document.querySelector('.rt-egg small').textContent), {
            timeout: 9000,
        })
        .then(() => true)
        .catch(() => false);
    check('the first mail runs to Clicked by itself, against the stopwatch', done);
    await tab.mouse.click(600, 500);
    check(
        'a tap sends another mail',
        (await tab.evaluate(() => document.querySelector('.rt-egg-foot').textContent)).startsWith('2 sent'),
        await tab.evaluate(() => document.querySelector('.rt-egg-foot').textContent),
    );
    await tab.keyboard.press('Escape');
    const gone = await tab
        .waitForFunction(() => !document.querySelector('.rt-egg'), { timeout: 2000 })
        .then(() => true)
        .catch(() => false);
    check('Esc puts the page back', gone);
    check('the race left no script error', !tab.errors.length, tab.errors.join('; '));
    await tab.close();

    // reduced motion: the arrow of the box turns without animation
    tab = await open(fixtures.relay, 'light');
    await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    const motion = await tab.evaluate(
        () => getComputedStyle(document.querySelector('#rt-track .rt-head'), '::after').transitionDuration,
    );
    check('nothing moves when the system asks for reduced motion', motion === '0s', motion);
    await tab.close();
    reached = true;
} finally {
    await browser.close();
}
if (!reached) failed++;
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);

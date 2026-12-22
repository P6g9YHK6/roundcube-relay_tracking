// relay_tracking: the tracking box in a real browser. Builds a page that looks like a mail opened in Roundcube's
// Elastic skin (light or dark), with a stand-in for Roundcube's rcmail object and made-up demo data, then loads the
// plugin's own relay_tracking.js and CSS. Used by the browser test (box_page_test.mjs) and by the screenshots
// (scripts/media/capture.mjs), so the pictures show what is tested.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

export const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// Elastic's icon font is Font Awesome 5 Free under the name "Icons" (the box's head and location icons use it)
const icons = fs
    .readFileSync(path.join(root, 'node_modules/@fortawesome/fontawesome-free/webfonts/fa-solid-900.woff2'))
    .toString('base64');

// labels as Roundcube hands them to the page (localization/en_US.inc)
export function labels() {
    const out = {};
    read('localization/en_US.inc').replace(/\$labels\['(\w+)'\] = '((?:[^'\\]|\\.)*)';/g, (m, k, v) => {
        out['relay_tracking.' + k] = v.replace(/\\'/g, "'");
    });
    return out;
}

// Demo data only: documentation addresses (example.org, *.test) and IPs (192.0.2.0/24, 198.51.100.0/24)
const D = (h, m, s = 0) =>
    `2026-12-14T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}Z`;
function dates(recipients) {
    const out = {};
    recipients.forEach((r) =>
        r.events.forEach((e) => {
            const d = new Date(e[0]);
            out[e[0]] =
                'Mon 14.12.2026 ' +
                String(d.getUTCHours() + 1).padStart(2, '0') +
                ':' +
                String(d.getUTCMinutes()).padStart(2, '0');
        }),
    );
    return out;
}
function msg(m) {
    const version = read('relay_tracking.php').match(/'version' => '([0-9.]+)'/)[1];
    return Object.assign({ lag: '1-2 h', known: true, days: 90, hosts: {}, dates: dates(m.recipients), version }, m);
}

export const fixtures = {
    // a mail to a client: delivered, opened by the provider's proxy, then really opened and clicked
    relay: msg({
        name: 'Brevo',
        hosts: {
            '192.0.2.44': {
                location: 'Lausanne, Vaud, CH',
                provider: 'Swisscom (Schweiz) AG',
                rdns: 'dyn-44.swisscom.test',
            },
            '198.51.100.7': { location: 'Geneva, Geneva, CH', provider: 'Sunrise GmbH', rdns: 'cpe-7.sunrise.test' },
            '203.0.113.9': { location: 'Ashburn, Virginia, US', provider: 'Apple Inc.' },
        },
        recipients: [
            {
                email: 'claire.martin@example.org',
                events: [
                    [D(8, 2), 'sent'],
                    [D(8, 2, 4), 'delivered'],
                    [D(8, 2, 9), 'proxy_open', '', '203.0.113.9'],
                    [D(9, 41), 'opened', '', '192.0.2.44'],
                    [D(9, 43), 'clicked', 'https://shop.example.org/offer/2027', '192.0.2.44'],
                    [D(13, 15), 'opened', '', '198.51.100.7'],
                ],
            },
            {
                email: 'accounting@example.org',
                events: [
                    [D(8, 2), 'sent'],
                    [D(8, 4), 'deferred', '451 4.7.1 Greylisted, try again later'],
                    [D(8, 19), 'delivered'],
                    [D(10, 5), 'opened', '', '198.51.100.7'],
                ],
            },
            {
                email: 'luca.rossi@example.org',
                events: [
                    [D(8, 2), 'sent'],
                    [D(8, 2, 5), 'delivered'],
                ],
            },
        ],
    }),
    // a mail with problems: opens by itself
    problems: msg({
        name: 'Brevo',
        recipients: [
            {
                email: 'old.address@example.org',
                events: [
                    [D(8, 2), 'sent'],
                    [
                        D(8, 2, 6),
                        'hard_bounce',
                        '550 5.1.1 <old.address@example.org>: Recipient address rejected: User unknown',
                    ],
                ],
            },
            { email: 'unsubscribed@example.org', events: [[D(8, 2), 'blocked', 'contact unsubscribed earlier']] },
            {
                email: 'team@example.org',
                events: [
                    [D(8, 2), 'sent'],
                    [D(8, 2, 3), 'delivered'],
                    [D(9, 12), 'opened'],
                ],
            },
        ],
    }),
};

export function page(m, theme = 'light') {
    const dark = theme === 'dark';
    return `<!doctype html>
<html lang="en" class="${dark ? 'dark-mode' : ''}">
<head>
<meta charset="utf-8">
<title>Offer 2027 - Roundcube Webmail</title>
<style>
  @font-face { font-family: 'Icons'; font-weight: 900; src: url(data:font/woff2;base64,${icons}) format('woff2'); }
  body { margin: 0; font: 14px/1.45 Roboto, "Segoe UI", system-ui, sans-serif;
         background: ${dark ? '#21292c' : '#fff'}; color: ${dark ? '#c5d1d3' : '#2c363a'}; }
  main { max-width: 1100px; padding: 1.25rem 1.5rem; }
  #message-header h1 { font-size: 1.25rem; font-weight: 500; margin: 0 0 0.5rem; }
  #message-header p { margin: 0.1rem 0; font-size: 0.86rem; opacity: 0.8; }
  .body { margin-top: 1.25rem; max-width: 46rem; }
</style>
<style>${read('skins/elastic/relay_tracking.css')}</style>
</head>
<body>
<main>
  <div id="message-header">
    <h1>Our offer for 2027</h1>
    <p>From Example Shop &lt;hello@shop.example.org&gt; on Mon 14.12.2026 09:02</p>
    <p>To ${m.recipients.map((r) => r.email.replace(/</g, '&lt;')).join(', ')}</p>
  </div>
  <div class="body"><p>Hello,</p><p>Please find our offer for next year below. As always, reply to this mail with any question.</p></div>
</main>
<script>
  window.__listeners = [];
  window.rcmail = {
    env: { task: 'mail', action: 'show', locale: 'en_US', relay_tracking_msg: ${JSON.stringify(m)} },
    get_label: function (k) { return (${JSON.stringify(labels())})[k] || k; },
    addEventListener: function (ev, fn) { if (ev === 'init') window.__listeners.push(fn); }
  };
</script>
<script>${read('relay_tracking.js')}</script>
<script>${read('egg.js')}</script>
<script>window.__listeners.forEach(function (fn) { fn(); });</script>
</body>
</html>`;
}

// Chrome or Chromium: CHROME, else the usual places (GitHub's ubuntu runners have google-chrome)
export async function launch() {
    const candidates = [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
    const executablePath = candidates.find((c) => c && fs.existsSync(c));
    if (!executablePath) throw new Error('no Chrome found, set CHROME');
    return puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox', '--font-render-hinting=none'] });
}

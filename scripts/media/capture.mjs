// relay_tracking: every picture of the project, from the real tracking box (relay_tracking.js and its CSS) with
// made-up demo data, in headless Chrome. Same page as the browser test (tests/browser/harness.mjs).
//   npm ci && node scripts/media/capture.mjs        (CHROME=/path/to/chrome if it is not found)
// Writes the README screenshots and the social preview to docs/, and the website's pictures and icon to site/img/.
import fs from 'node:fs';
import path from 'node:path';
import { fixtures, page, launch, root } from '../../tests/browser/harness.mjs';

const docs = path.join(root, 'docs');
const img = path.join(root, 'site', 'img');
fs.mkdirSync(img, { recursive: true });

function fail(what) {
    console.error('capture: ' + what);
    process.exit(1);
}

const browser = await launch();
try {
    // The mail header and the box, with a little room around them
    async function shot(m, theme, prepare, files) {
        const tab = await browser.newPage();
        const errors = [];
        tab.on('pageerror', (e) => errors.push(e.message));
        await tab.setViewport({ width: 1200, height: 750, deviceScaleFactor: 2 });
        await tab.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
        await tab.setContent(page(m, theme), { waitUntil: 'load' });
        await tab.evaluate(prepare);
        await tab.evaluate(() => document.fonts.ready);
        if (errors.length) fail('script error: ' + errors.join('; '));
        const box = await tab.$('#rt-track');
        if (!box) fail('no tracking box on the page');
        const b = await box.boundingBox(),
            top = await (await tab.$('#message-header')).boundingBox();
        const clip = { x: 0, y: 0, width: b.x + b.width + b.x, height: b.y + b.height + 14 };
        if (top.y < 0 || clip.height < 300) fail('the box does not look as expected (' + JSON.stringify(b) + ')');
        for (const f of files) {
            await tab.screenshot({
                path: f,
                // same 2x size for the site, which shows them about 1100 px wide
                clip,
                type: f.endsWith('.webp') ? 'webp' : 'png',
                quality: f.endsWith('.webp') ? 90 : undefined,
            });
            console.log('wrote ' + path.relative(root, f));
        }
        await tab.close();
    }

    // open box, first recipient's timeline shown (what someone opening a sent mail does)
    await shot(
        fixtures.relay,
        'light',
        () => {
            document.querySelector('#rt-track .rt-head').click();
            document.querySelector('#rt-track .rt-toggle').click();
        },
        [path.join(docs, 'screenshot-tracking.png'), path.join(img, 'tracking-light.webp')],
    );
    // a mail with problems opens by itself, with the timelines of the recipients concerned
    await shot(fixtures.problems, 'dark', () => {}, [
        path.join(docs, 'screenshot-problems-dark.png'),
        path.join(img, 'problems-dark.webp'),
    ]);

    // social preview 1280x640: name, one line, the box itself
    const shotData = fs.readFileSync(path.join(docs, 'screenshot-tracking.png')).toString('base64');
    const tab = await browser.newPage();
    await tab.setViewport({ width: 1280, height: 640, deviceScaleFactor: 1 });
    await tab.setContent(`<!doctype html><html><head><style>
        body { margin: 0; width: 1280px; height: 640px; overflow: hidden; background: #f3f6f5;
               font-family: Roboto, "Segoe UI", system-ui, sans-serif; color: #1d2a2e; }
        .text { position: absolute; left: 72px; top: 0; bottom: 0; width: 470px; display: flex; flex-direction: column;
                justify-content: center; }
        h1 { font-size: 58px; margin: 0 0 18px; letter-spacing: -1px; }
        p { font-size: 27px; line-height: 1.35; margin: 0 0 30px; color: #3c4b50; }
        .steps { display: flex; gap: 10px; flex-wrap: wrap; }
        .steps span { font-size: 19px; font-weight: 600; padding: 6px 14px; border-radius: 999px; background: #dcefe5; color: #11613e; }
        .steps span.bad { background: #f8dcdc; color: #a3161c; }
        .pic { position: absolute; left: 592px; top: 64px; width: 640px; border-radius: 14px; overflow: hidden;
               box-shadow: 0 18px 50px rgba(20, 40, 45, 0.22); background: #fff; }
        .pic img { display: block; width: 100%; }
    </style></head><body>
        <div class="text">
            <h1>relay_tracking</h1>
            <p>Delivery tracking for Roundcube: see who got your mail, opened it and clicked.</p>
            <div class="steps"><span>Sent</span><span>Delivered</span><span>First opening</span><span>Clicked</span><span class="bad">Bounced</span></div>
        </div>
        <div class="pic"><img src="data:image/png;base64,${shotData}" alt=""></div>
    </body></html>`);
    await tab.screenshot({ path: path.join(docs, 'social-preview.png') });
    console.log('wrote docs/social-preview.png');

    // apple-touch-icon (180x180, no transparency) from the site's SVG icon
    const icon = fs.readFileSync(path.join(root, 'site', 'favicon.svg'), 'utf8');
    await tab.setViewport({ width: 180, height: 180, deviceScaleFactor: 1 });
    await tab.setContent(
        '<body style="margin:0;background:#fff;display:grid;place-items:center;width:180px;height:180px">' +
            icon.replace('<svg ', '<svg width="150" height="150" ') +
            '</body>',
    );
    await tab.screenshot({ path: path.join(img, 'apple-touch-icon.png') });
    console.log('wrote site/img/apple-touch-icon.png');
    await tab.close();
} finally {
    await browser.close();
}

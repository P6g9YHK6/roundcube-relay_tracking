/**
 * relay_tracking: the easter egg. Seven quick taps on the version (any element with data-egg, at the bottom of the
 * tracking box and of the website) turn the page into a night relay race: a mail runs the baton from Sent to
 * Delivered, Opened and Clicked while a stopwatch times it. It runs once by itself to show what to do; every tap sends
 * another mail, which may be deferred, opened by a proxy or bounce. Esc, Close or a few seconds untouched put the page
 * back. Changes nothing: no request, no storage, hidden from screen readers.
 *
 * @licstart  The following is the entire license notice for the JavaScript code in this file.
 *
 * Copyright (C) P6g9YHK6
 *
 * The JavaScript code in this page is free software: you can redistribute it and/or modify it under the terms of the
 * GNU General Public License as published by the Free Software Foundation, either version 3 of the License, or (at
 * your option) any later version.
 *
 * @licend  The above is the entire license notice for the JavaScript code in this file.
 */
(function () {
    'use strict';

    var TAPS = 7,
        GAP_MS = 600,
        IDLE_MS = 7000,
        LANES = 4,
        SPEED = 18, // % of the width per second: Sent to Clicked in 4 s
        STOPS = [
            ['Sent', 12],
            ['Delivered', 36],
            ['Opened', 60],
            ['Clicked', 84],
        ],
        // how the mails sent by a tap end, by weight
        FATES = ['clicked', 'clicked', 'clicked', 'clicked', 'clicked', 'retry', 'retry', 'proxy', 'proxy', 'bounce'];

    var CSS =
        '.rt-egg{position:fixed;inset:0;z-index:2147483000;overflow:hidden;cursor:pointer;color:#e7f2ec;' +
        'font:15px/1.4 Roboto,"Segoe UI",system-ui,sans-serif;background:radial-gradient(ellipse at 50% 0,#1f4a37,#0c1a14 70%);' +
        'animation:rt-egg-in .5s ease-out;transition:opacity .5s;user-select:none}' +
        '.rt-egg.rt-egg-out{opacity:0}' +
        '.rt-egg-head{position:absolute;left:24px;right:24px;top:18px;display:flex;justify-content:space-between;align-items:flex-start;gap:16px}' +
        '.rt-egg-head b{display:block;font-size:22px;font-weight:700}' +
        '.rt-egg-head small{display:block;color:#a9c7b7;font-size:14px;min-height:20px}' +
        '.rt-egg-right{display:flex;align-items:center;gap:14px}' +
        '.rt-egg-watch{font:600 28px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#fff;min-width:7ch;text-align:right}' +
        '.rt-egg-close{font:600 13px Roboto,system-ui,sans-serif;color:#e7f2ec;background:rgba(255,255,255,.1);' +
        'border:1px solid rgba(255,255,255,.28);border-radius:999px;padding:0 16px;min-height:36px;cursor:pointer}' +
        '.rt-egg-track{position:absolute;left:0;right:0;top:28%;height:56%;' +
        'background:repeating-linear-gradient(180deg,rgba(255,255,255,.04) 0 calc(25% - 2px),rgba(255,255,255,.22) calc(25% - 2px) 25%),' +
        'linear-gradient(180deg,#8a3b2a,#6f2e21)}' +
        '.rt-egg-stop{position:absolute;top:-34px;bottom:0;width:0;border-left:3px solid rgba(255,255,255,.75)}' +
        '.rt-egg-stop span{position:absolute;top:0;left:0;transform:translateX(-50%);white-space:nowrap;font-weight:700;' +
        'font-size:13px;letter-spacing:.04em;text-transform:uppercase;color:#fff;background:#0c1a14;padding:3px 10px;border-radius:999px}' +
        '.rt-egg-stop.rt-egg-lit span{background:#3dd68c;color:#0c1a14}' +
        '.rt-egg-mail{position:absolute;width:46px;height:32px;margin:-16px 0 0 -23px;transition:none}' +
        '.rt-egg-mail svg{display:block;animation:rt-egg-bob .22s ease-in-out infinite alternate}' +
        '.rt-egg-pill{position:absolute;transform:translate(-50%,-150%);white-space:nowrap;font-size:12px;font-weight:700;' +
        'padding:3px 9px;border-radius:999px;background:#fff;color:#11613e;pointer-events:none;animation:rt-egg-pop .3s cubic-bezier(.3,1.6,.6,1)}' +
        '.rt-egg-pill.rt-egg-first{background:#3dd68c;color:#0c1a14}' +
        '.rt-egg-pill.rt-egg-auto{background:#f0c000;color:#2b2200}' +
        '.rt-egg-pill.rt-egg-bad{background:#ff6369;color:#2b0002}' +
        '.rt-egg-foot{position:absolute;left:24px;right:24px;bottom:18px;color:#a9c7b7;font-size:14px}' +
        '@keyframes rt-egg-in{from{opacity:0}}' +
        '@keyframes rt-egg-bob{from{transform:translateY(-3px) rotate(-4deg)}to{transform:translateY(3px) rotate(4deg)}}' +
        '@keyframes rt-egg-pop{from{transform:translate(-50%,-150%) scale(.4);opacity:0}}' +
        '@media (prefers-reduced-motion:reduce){.rt-egg,.rt-egg-mail svg,.rt-egg-pill{animation:none}.rt-egg{transition:none}}';

    var ENVELOPE =
        '<svg width="46" height="32" viewBox="0 0 46 32"><rect x="2" y="2" width="42" height="28" rx="4" fill="#fff" ' +
        'stroke="#0c1a14" stroke-width="2"/><path d="M3 4l20 15L43 4" fill="none" stroke="#0c1a14" stroke-width="2"/>' +
        '<circle cx="35" cy="23" r="4" fill="#3dd68c"/></svg>';

    var taps = 0,
        last = 0,
        open = null;

    function el(tag, cls, text) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text) e.textContent = text;
        return e;
    }

    function reduced() {
        return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function start() {
        if (open) return;
        if (!document.getElementById('rt-egg-style')) {
            var style = el('style');
            style.id = 'rt-egg-style';
            style.textContent = CSS;
            document.head.appendChild(style);
        }
        var still = reduced(),
            root = el('div', 'rt-egg'),
            head = el('div', 'rt-egg-head'),
            title = el('div'),
            status = el('small', null, 'On your marks...'),
            right = el('div', 'rt-egg-right'),
            watch = el('span', 'rt-egg-watch', '0.00 s'),
            close = el('button', 'rt-egg-close', 'Close · Esc'),
            track = el('div', 'rt-egg-track'),
            foot = el('div', 'rt-egg-foot', 'Tap anywhere to send another mail'),
            stops = [];
        root.setAttribute('aria-hidden', 'true');
        title.appendChild(el('b', null, 'The mail relay'));
        title.appendChild(status);
        close.type = 'button';
        close.tabIndex = -1;
        right.appendChild(watch);
        right.appendChild(close);
        head.appendChild(title);
        head.appendChild(right);
        STOPS.forEach(function (s) {
            var line = el('div', 'rt-egg-stop');
            line.style.left = s[1] + '%';
            line.appendChild(el('span', null, s[0]));
            track.appendChild(line);
            stops.push(line);
        });
        root.appendChild(track);
        root.appendChild(head);
        root.appendChild(foot);

        var runners = [],
            lane = 0,
            frame = null,
            idle = null,
            timers = [],
            stats = { sent: 0, clicked: 0, bounced: 0 },
            newest = null;

        function later(fn, ms) {
            timers.push(setTimeout(fn, ms));
        }
        function wait(ms) {
            clearTimeout(idle);
            idle = setTimeout(stop, ms);
        }
        function secs(r, now) {
            return (((r.end || now) - r.start) / 1000).toFixed(2) + ' s';
        }
        function tally() {
            foot.textContent =
                stats.sent +
                ' sent · ' +
                stats.clicked +
                ' clicked' +
                (stats.bounced ? ' · ' + stats.bounced + ' bounced' : '') +
                ' · tap anywhere to send another mail';
        }
        function place(r) {
            r.el.style.left = r.x + '%';
            r.el.style.top = 'calc(28% + ' + (r.lane * 14 + 7) + '% + ' + r.y + 'px)';
            r.el.style.transform = r.spin ? 'rotate(' + r.spin + 'deg)' : '';
        }
        function pill(r, text, kind) {
            var p = el('div', 'rt-egg-pill' + (kind ? ' rt-egg-' + kind : ''), text);
            p.style.left = r.x + '%';
            p.style.top = 'calc(28% + ' + (r.lane * 14 + 7) + '%)';
            root.appendChild(p);
            later(function () {
                p.remove();
            }, 1600);
        }
        function finish(r, text, now) {
            r.end = now;
            r.state = 'done';
            if (r === newest) status.textContent = text.replace('$t', secs(r, now));
            tally();
            later(function () {
                r.el.remove();
            }, 900);
        }

        function spawn(fate) {
            var r = {
                fate: fate,
                lane: lane++ % LANES,
                x: STOPS[0][1],
                y: 0,
                spin: 0,
                next: 1,
                state: 'run',
                start: performance.now(),
                el: el('div', 'rt-egg-mail'),
            };
            r.el.innerHTML = ENVELOPE;
            root.appendChild(r.el);
            place(r);
            runners.push(r);
            newest = r;
            stats.sent++;
            status.textContent = 'Sent. Go!';
            pill(r, 'Sent');
            tally();
            if (!frame) frame = requestAnimationFrame(tick);
        }

        // a mail reaches stop i
        function reach(r, i, now) {
            if (i === 1 && r.fate === 'retry' && !r.retried) {
                r.retried = true;
                r.state = 'back';
                r.until = now + (still ? 700 : 450);
                pill(r, 'Deferred', 'auto');
                return;
            }
            if (i === 1 && r.fate === 'bounce') {
                r.state = 'fall';
                r.vy = -260;
                stats.bounced++;
                pill(r, 'Hard bounce', 'bad');
                finish(r, 'Hard bounce: that address does not exist. Stopwatch stopped at $t.', now);
                r.state = still ? 'done' : 'fall';
                return;
            }
            if (i === 2 && r.fate === 'proxy') {
                pill(r, 'Opened *', 'auto');
                finish(r, 'Opened * by an image proxy after $t: no click, no proof of a read.', now);
                return;
            }
            pill(r, i === 2 ? 'First opening' : STOPS[i][0], i === 2 ? 'first' : null);
            stops[i].classList.add('rt-egg-lit');
            later(function () {
                stops[i].classList.remove('rt-egg-lit');
            }, 500);
            r.next++;
            if (i === 3) {
                stats.clicked++;
                finish(r, (r.retried ? 'Deferred once, still ' : '') + 'Clicked in $t: read for sure.', now);
            }
        }

        function tick(now) {
            var dt = Math.min(0.05, (now - (tick.last || now)) / 1000);
            tick.last = now;
            runners.forEach(function (r) {
                if (r.state === 'run') {
                    var goal = STOPS[r.next][1];
                    // reduced motion: from stop to stop in jumps, no running
                    if (still) {
                        r.wait = r.wait || now;
                        if (now - r.wait >= ((goal - STOPS[r.next - 1][1]) / SPEED) * 1000) {
                            r.x = goal;
                            r.wait = now;
                            reach(r, r.next, now);
                        }
                    } else {
                        r.x = Math.min(goal, r.x + SPEED * dt);
                        if (r.x >= goal) reach(r, r.next, now);
                    }
                } else if (r.state === 'back') {
                    if (!still) r.x -= SPEED * 1.6 * dt;
                    if (now >= r.until) {
                        r.state = 'run';
                        r.wait = now;
                    }
                } else if (r.state === 'fall') {
                    r.x -= SPEED * 0.8 * dt;
                    r.vy += 900 * dt;
                    r.y += r.vy * dt;
                    r.spin -= 400 * dt;
                    if (r.y > 400) r.state = 'done';
                }
                place(r);
            });
            runners = runners.filter(function (r) {
                return r.state !== 'done' || r.el.isConnected;
            });
            if (newest && newest.state !== 'done' && newest.state !== 'fall') watch.textContent = secs(newest, now);
            else if (newest && newest.end) watch.textContent = secs(newest, newest.end);
            frame = open === root ? requestAnimationFrame(tick) : null;
        }

        function onKey(e) {
            if (e.key === 'Escape') stop();
        }
        function stop() {
            if (open !== root) return;
            open = null;
            clearTimeout(idle);
            timers.forEach(clearTimeout);
            if (frame) cancelAnimationFrame(frame);
            document.removeEventListener('keydown', onKey);
            root.classList.add('rt-egg-out');
            setTimeout(
                function () {
                    root.remove();
                },
                still ? 0 : 500,
            );
        }
        root.addEventListener('click', function (e) {
            if (e.target === close) return stop();
            spawn(FATES[Math.floor(Math.random() * FATES.length)]);
            wait(IDLE_MS);
        });
        document.addEventListener('keydown', onKey);
        document.body.appendChild(root);
        open = root;
        // the first mail runs by itself, all the way, so people see what to do
        later(function () {
            spawn('clicked');
        }, 700);
        wait(IDLE_MS + 5000);
    }

    // a tap counts on any [data-egg] element
    document.addEventListener('click', function (e) {
        var spot = e.target && e.target.closest && e.target.closest('[data-egg]');
        if (!spot) return;
        var now = Date.now();
        taps = now - last < GAP_MS ? taps + 1 : 1;
        last = now;
        if (taps >= TAPS) {
            taps = 0;
            start();
        }
    });
})();

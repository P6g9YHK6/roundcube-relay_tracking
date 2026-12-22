# relay_tracking

[![CI](https://github.com/P6g9YHK6/roundcube-relay_tracking/actions/workflows/ci.yml/badge.svg)](https://github.com/P6g9YHK6/roundcube-relay_tracking/actions/workflows/ci.yml)
[![Packagist](https://img.shields.io/packagist/v/p6g9yhk6/relay_tracking)](https://packagist.org/packages/p6g9yhk6/relay_tracking)
[![PHP 7.3+](https://img.shields.io/badge/PHP-7.3%2B-777bb4?logo=php&logoColor=white)](#requirements)
[![Roundcube 1.6+](https://img.shields.io/badge/Roundcube-1.6%2B-37beff)](https://roundcube.net)
[![License](https://img.shields.io/github/license/P6g9YHK6/roundcube-relay_tracking)](LICENSE)

_Every mail runs a relay. This one holds the stopwatch._

Roundcube plugin: per recipient delivery tracking (delivered, opened, clicked, bounced, spam, unsubscribed) for mail
sent through a transactional SMTP relay: Brevo, Postmark, Mailgun, SendGrid, Mailjet, Lettermint, SMTP2GO, Scaleway
TEM, MailerSend, Amazon SES, Resend.

Without a relay, or next to one, Roundcube can also track opens and clicks itself
([self tracking](#self-tracking-optional)).

**[See it on the website](https://p6g9yhk6.github.io/roundcube-relay_tracking/)**

![A sent mail in Roundcube with the tracking box open: a stepper per recipient (Sent, Delivered, Opened, Clicked) and the first recipient's timeline, where an automatic open by Apple's proxy is marked in amber, the first real open is a green "First opening" tag and each row shows the IP's town and network owner](docs/screenshot-tracking.png)

![The same box in dark mode on a mail with problems, opened by itself with a red border: a hard bounce with the server's "User unknown" reply and a contact the relay blocked](docs/screenshot-problems-dark.png)

## Quick start

1. Install the plugin from Roundcube's folder: `composer require p6g9yhk6/relay_tracking`
2. On the server, copy the [collector](collectors/) with a settings file for your relay (`RELAY`, `DOMAINS`, the API
   key file and the folder Roundcube reads), as in [Collector](#3-collector)
3. Run it every 5 minutes from cron, then open a sent mail: the tracking box is above it

No relay? Turn on [self tracking](#self-tracking-optional) instead of steps 2 and 3.

## Features

- **Delivery tracking box** above every sent mail: summary for all recipients, opened automatically on a problem.
- **Stepper per recipient**: Sent > Delivered > Opened > Clicked with dates and counts; bounces, blocked contacts,
  spam complaints and unsubscribes in red.
- **Timeline per recipient**: one row per event with time, event, detail (clicked link, bounce reason) and IP; the
  first real open is tagged **First opening**, as in Brevo's logs.
- **Retries and automatic opens kept apart**: a deferral followed by a delivery is a retry, not a problem; opens by
  image proxies (Apple, Proton, ...) are marked as automatic, since only clicks prove a read.
- **Self tracking** (optional, off by default): without a relay, or next to one, Roundcube itself adds an open pixel
  and sends the links through its own address, and shows the opens and clicks in the same box (Sent > Opened >
  Clicked). Chosen per mail with a "Track opens and clicks" box in compose; the sender's own views are not counted.
- **IP details** (optional): location (city, region, country), network owner or reverse DNS domain, and a link to an
  online lookup.
- **User preferences** (Settings > Preferences): show IP addresses, who they belong to, where they are (Displaying
  Messages > Delivery tracking); track opens and clicks of new mails by default (Composing Messages > Delivery
  tracking, with self tracking on).
- Dates in the user's Roundcube date format and timezone; English and French; light and dark mode.

**Roundcube holds no relay key.** A collector (a script on the server, with the key) reads the relay's API and writes
JSON files to a folder Roundcube only reads. One relay = one subfolder = one settings file for the collector, which
has a driver per relay (see [Relays](#relays)). Self tracking needs no key and no collector: Roundcube stores its own
opens and clicks in its database.

## Usage

### Requirements

- Roundcube 1.6 or later with the Elastic skin (or a skin derived from it), PHP 7.3 or later.
- Self tracking: the plugin's two tables in Roundcube's database (MySQL/MariaDB, PostgreSQL or SQLite).
- Relays, on the server running the collector: bash 4+, curl (7.75+ for Amazon SES), jq 1.6+, flock, GNU date; `dig` for
  reverse DNS, `xz` for owners and locations.
- Relays: a relay API key allowed to read its events (what each relay needs is in the header of its driver).

### 1. Plugin

With Composer, from Roundcube's folder:

```sh
composer require p6g9yhk6/relay_tracking
```

Or by hand: copy this repository to `plugins/relay_tracking` and add it to the plugin list in `config/config.inc.php`:

```php
$config['plugins'][] = 'relay_tracking';
```

### 2. Folders

Keep everything under one folder, with the collector (key, config, state) out of Roundcube's reach:

```
/srv/relay-tracking/
  collector/   root only: script, config, state (caches, location data)
  data/        collector output, read by Roundcube, with the history of every mail (archive/): back it up
  plugin/      the plugin, if Roundcube runs in a container and loads it from a mount
```

```sh
install -d -m 755 /srv/relay-tracking /srv/relay-tracking/data
install -d -m 700 /srv/relay-tracking/collector
```

With Docker, mount `data/` (and `plugin/` if used) read-only:

```yaml
volumes:
  - /srv/relay-tracking/data:/var/roundcube/relays:ro
  - /srv/relay-tracking/plugin:/var/www/html/plugins/relay_tracking:ro
```

Then tell the plugin where the data is (default `/var/roundcube/relays`):

```php
$config['relay_tracking_dir'] = '/var/roundcube/relays';
```

### 3. Collector

On the server, as root (Brevo here; any relay of the [list](#relays)):

```sh
C=/srv/relay-tracking/collector
cp -r collectors/relay-collector.sh collectors/relays $C/
cp collectors/relay-collector.conf.example $C/brevo.conf
chmod 600 $C/brevo.conf

# the API key, alone in its file (paste it, then Ctrl-D)
umask 077; cat > $C/brevo.key
```

Edit `brevo.conf`:

```sh
RELAY=brevo
RELAY_DIR=/srv/relay-tracking/data/brevo
DOMAINS="example.org"
API_KEY_FILE=/srv/relay-tracking/collector/brevo.key
STATE_DIR=/srv/relay-tracking/collector/state/brevo
```

plus the optional settings below and those of the relay. Try it without writing anything, then schedule it every 5
minutes:

```sh
DRY_RUN=1 $C/relay-collector.sh $C/brevo.conf
echo "*/5 * * * * root $C/relay-collector.sh $C/brevo.conf" > /etc/cron.d/relay-tracking
```

The box appears for users with an identity on one of `DOMAINS`. Brevo publishes events up to 1-2 hours after
sending; until then a mail shows as pending. For a second relay, add another settings file, folder and cron line.

Relays keep events for a limited time (Brevo: 90 days). The collector keeps them longer: events older than the
relay's window move to `archive/` in the relay's data folder and stay there forever, unless `KEEP_DAYS` says
otherwise. A mail's history therefore starts when the collector first ran, and only lasts as long as that folder.

### Self tracking (optional)

Needs no relay and no collector. Create the plugin's tables (Composer does it; by hand, from Roundcube's folder):

```sh
bin/initdb.sh --dir=plugins/relay_tracking/SQL --package=relay_tracking
```

then turn it on:

```php
$config['relay_tracking_self'] = true;
// when recipients reach Roundcube under another address than the one used to send
$config['relay_tracking_self_url'] = 'https://mail.example.org/';
```

The pixel and links point to `?_task=relay_tracking`, answered without a login: if a proxy or firewall puts Roundcube
behind an authentication, let that through. Each new mail gets a "Track opens and clicks" box in its options, ticked
per the user's preference (Settings > Preferences > Composing Messages). Only the HTML part is tracked: plain text
mail is sent as it is. All recipients get the same mail, so an open or a click can come from any of them; the box shows
one row for all of them, without delivery information. Opening the mail from the sender's own Roundcube session is not
counted.

An open within 20 seconds of sending, or from a client that gives no detail about itself (Apple Mail Privacy
Protection), is marked as automatic: the recipient's provider loading images on receipt, not a reader. A mail keeps at
most 500 opens and clicks. Upgrading from 2.4 and earlier: nothing to do unless you turn self tracking on, the tables
are only used then.

### Upgrading

Upgrading from 2.3 and earlier: the old `brevo-collector.sh` keeps working. To move to the new one, copy the files
as above, add `RELAY=brevo` to the existing settings file and point the cron line at
`relay-collector.sh <settings file>`; nothing else changes.

## Configuration

### Roundcube

Copy [`config.inc.php.dist`](config.inc.php.dist) to `config.inc.php` in the plugin folder, or set these in
Roundcube's main config.

| Option                           | Default                 |                                                                                            |
| -------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------ |
| `relay_tracking_dir`             | `/var/roundcube/relays` | folder the collectors write to                                                             |
| `relay_tracking_untracked_after` | `86400`                 | seconds without any event before a mail shows "no tracking" instead of pending             |
| `relay_tracking_stale_after`     | `3600`                  | seconds without an update of the data before the box says so (`0`: never)                  |
| `relay_tracking_show_ip`         | `true`                  | default of the preference "Show IP addresses"                                              |
| `relay_tracking_show_owner`      | `true`                  | default of the preference "Show who the IP belongs to"                                     |
| `relay_tracking_show_location`   | `true`                  | default of the preference "Show where the IP is"                                           |
| `relay_tracking_self`            | `false`                 | self tracking: open pixel and links served by Roundcube                                    |
| `relay_tracking_self_url`        | `''`                    | public address of Roundcube in the pixel and links (empty: the one the mail was sent from) |
| `relay_tracking_self_track`      | `true`                  | default of the preference "Track opens and clicks of the mails I send"                     |
| `relay_tracking_self_ip`         | `false`                 | keep the IP of each open and click                                                         |
| `relay_tracking_self_days`       | `90`                    | days the self tracking of a mail is kept (`0`: forever)                                    |

The display preferences only change what is shown; add them to `$config['dont_override']` to enforce the defaults.
With `relay_tracking_self_track` in it, its value applies to every mail and the compose box is not shown.

### Collector

Set in the settings file (see [the example](collectors/relay-collector.conf.example)).

| Setting        | Default                           |                                                                                                                                  |
| -------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `RELAY`        | required                          | relay: `brevo`, `postmark`, `mailgun`, `sendgrid`, `mailjet`, `lettermint`, `smtp2go`, `scaleway`, `mailersend`, `ses`, `resend` |
| `RELAY_DIR`    | required                          | output folder, e.g. `/srv/relay-tracking/data/brevo`                                                                             |
| `DOMAINS`      | required                          | sender domains going through the relay, space separated; other senders on the account are ignored                                |
| `API_KEY_FILE` | required                          | file holding only the API key (`chmod 600`)                                                                                      |
| `INCLUDE_IP`   | `0`                               | `1` keeps the IP of each event                                                                                                   |
| `IP_LOOKUP`    | `0`                               | `1` adds each IP's reverse DNS name (needs `INCLUDE_IP=1`, `dig`)                                                                |
| `IP_ASN`       | `1`                               | network owner from DB-IP Lite data, searched locally (needs `INCLUDE_IP=1`, `xz`); `0` turns it off                              |
| `IP_GEO`       | `0`                               | `1` adds the location from DB-IP Lite data, searched locally (needs `INCLUDE_IP=1`, `xz`)                                        |
| `GEO_URL`      | this repo's `geoip` branch        | where the owner and location data is downloaded from                                                                             |
| `EVENT_DAYS`   | what the relay keeps              | days of events read from the relay                                                                                               |
| `KEEP_DAYS`    | `0`                               | days events are kept after the relay dropped them, in `archive/` (`0`: forever; at least `EVENT_DAYS`)                           |
| `LAG`          | the relay's                       | publication delay shown while a mail is pending                                                                                  |
| `ALERT_CMD`    | none                              | shell command run when the collector keeps failing and when it works again, message in `$1`                                      |
| `ALERT_AFTER`  | `3`                               | failed runs in a row before `ALERT_CMD` is run                                                                                   |
| `STATE_DIR`    | `/var/lib/relay-tracking-<relay>` | lock, caches, accumulated events, location data; keep it on persistent storage                                                   |

Relay settings (region, project, queue...) are listed at the end of the example and in each driver's header.

The config file is sourced as shell: it must belong to the user running the collector and not be writable by others,
or the collector refuses to start.

### Relays

| Relay            | Events read from                    | Correlation with the Message-ID         | Opens / clicks | IP                 | Default window               |
| ---------------- | ----------------------------------- | --------------------------------------- | -------------- | ------------------ | ---------------------------- |
| **Brevo**        | global feed                         | kept by Brevo                           | yes            | yes                | 90 d                         |
| **Postmark**     | search + details per message        | `X-PM-Metadata-rt-mid` header           | yes            | first open, clicks | 45 d                         |
| **Mailgun**      | Logs API, since the last run        | `X-Mailgun-Variables` header            | yes            | yes                | 30 d (plan)                  |
| **SendGrid**     | Email Activity (paid add-on)        | `X-SMTPAPI` unique argument             | yes            | no                 | 30 d                         |
| **Mailjet**      | messages + history per message      | `X-MJ-CustomID` header                  | yes, no link   | no                 | 30 d                         |
| **Lettermint**   | messages + events per message       | `X-LM-Metadata-rt_mid` header           | yes            | no                 | 28 d                         |
| **SMTP2GO**      | activity search, since the last run | Message-ID from the stored headers      | yes            | yes                | 30 d (plan)                  |
| **Scaleway TEM** | state of each email                 | `message_id` (to check)                 | no             | no                 | 30 d                         |
| **MailerSend**   | activity, since the last run        | `250 queued as` id from the Postfix log | yes            | no                 | 30 d (plan)                  |
| **Amazon SES**   | SNS > SQS queue, emptied each run   | original headers in each event          | yes            | yes                | 90 d (kept by the collector) |
| **Resend**       | latest event per email only         | `message_id` (to check)                 | latest only    | no                 | 30 d                         |

The headers are added by the plugin when sending (from `headers` in `relay.json`), so only mail sent after the
collector first ran is tracked on those relays. Each driver in [`collectors/relays/`](collectors/relays) starts with
what it does, the key it needs, its settings and links to the relay's API documentation.

Brevo runs in production; the other drivers follow the relays' API documentation (November 2026) and are tested
against sample answers built from it, not yet against real accounts: try one with `DRY_RUN=1` and a real send first.
A new relay needs only a driver: the contract is at the top of
[`relay-collector.sh`](collectors/relay-collector.sh).

### IP owners and locations

The `geoip` branch holds [DB-IP](https://db-ip.com)'s free "IP to ASN Lite" and "IP to City Lite" databases, converted
by [`tools/dbip-convert.py`](tools/dbip-convert.py) to xz files (about 2.5 MB for the owners, 18 MB for the locations).
A [daily workflow](.github/workflows/geoip.yml) rebuilds the branch when DB-IP publishes a new month, as a single
commit. Collectors with `IP_ASN=1` or `IP_GEO=1` check its `VERSION` once a day and download the files they need only
when it changed; the IPs are searched in them locally.

IP Geolocation by DB-IP, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); the tracking box credits
it wherever an owner or a location is shown.

### Data format (v1)

What a collector writes to `<relay_tracking_dir>/<id>/` (`id`: `[a-z0-9_-]{1,32}`), atomically (temporary file, then
rename), folder `755` and files `644`:

| File          | Content                                                                                                                                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `relay.json`  | `{"format": 1, "id", "name", "domains": [..], "capabilities": [..], "lag", "events_days", "headers"?: {..}}`                                                                                             |
| `events.json` | `{"generated", "days", "since"?, "archive"?, "messages": {"<Message-ID>": {"<recipient>": [[date, type, extra?, ip?], ...]}}, "hosts"?: {"<ip>": {"rdns", "provider", "country"?, "region"?, "city"?}}}` |

- `capabilities`: `events` (required), `opens`, `clicks`.
- `headers`: headers the plugin adds to each mail sent from the relay's domains, `{message_id}` replaced by the mail's
  Message-ID; for relays that do not report the Message-ID (names `X-...` only, removed by the relay before delivery).
- `<Message-ID>`: the header as Roundcube sent it, angle brackets included. Recipient `"*"` = events without a
  recipient, applied to all of them.
- `since`: start of the data when the collector could not read the whole `days` window; older mails then show
  "history unavailable". With `archive: true`, the start of all the data, `archive/` included.
- `archive/<xx>.jsonl` (with `archive: true`): events older than the `days` window, one JSON object per line,
  `{"m": Message-ID, "e": recipient, "d": date, "t": type, "l": link, "r": reason, "i": IP, "h"?: host of the IP}`,
  `m` first; `xx` = the first two hex digits of the MD5 of the Message-ID. Lines are appended, a repeated line counts
  once.
- Event types: `sent`, `delivered`, `deferred`, `soft_bounce`, `hard_bounce`, `blocked`, `invalid`, `error`, `opened`,
  `proxy_open`, `clicked`, `spam`, `unsubscribed`; others are ignored. `extra` = clicked link or bounce reason (`""`
  when empty but an IP follows). Dates in ISO 8601.

## Good to know

### Troubleshooting

**Mails stay on "pending", or the box says "Tracking data not updated since ..."**: Roundcube only shows what the
collector wrote, so look at the collector first.

1. Run it by hand: `relay-collector.sh brevo.conf; echo $?`. It prints what is wrong and exits with 1.
2. `key not readable`: `API_KEY_FILE` does not point to the key (moved, renamed, empty or not readable).
3. `HTTP 401` or `403`: the relay refuses the key.
4. No error: check that the cron job runs and that `events.json` in `RELAY_DIR` is recent.

A run reads the whole window of most relays again, so what was missed comes back once it works. Set `ALERT_CMD` to be
told when the collector keeps failing.

### Privacy

Open and click tracking is done by the relay (tracking pixel, rewritten links); turn it off at the relay if you do not
want it. The plugin only does it itself with self tracking (`relay_tracking_self`, off by default), on mail the sender
chose to track; it then keeps the date and type of each open and click, the clicked link, and the IP only with
`relay_tracking_self_ip`, for `relay_tracking_self_days`. For relays, without `INCLUDE_IP` the data holds only dates,
event types, clicked links and bounce reasons. IP addresses are the recipients' (or their provider's proxy): personal
data, so only keep them with a basis for it. Everything a collector writes is kept forever by default: set
`KEEP_DAYS` to limit it. Owners and locations are looked up locally and never send the IPs anywhere;
reverse DNS (`IP_LOOKUP`) asks the DNS, and the IP link sends one IP to iplocation.net when clicked. Self tracking looks
nothing up: its IPs (with `relay_tracking_self_ip`) are shown without location or owner.

### Limits

- Relays publish events late (Brevo: up to 1-2 hours): until then a mail shows as pending.
- A mail's history starts when the collector first ran. On Postmark, Mailgun, SendGrid, Mailjet and Lettermint,
  which need the headers the plugin adds, only mail sent after that is tracked.
- Opens are a hint, not a proof: image proxies (Apple, Proton...) load the pixel on receipt or hide the reader.
  Only clicks prove a read.
- Self tracking sends the same mail to every recipient, so its opens and clicks can't be told apart per recipient.

## Build

There is nothing to compile: the plugin is PHP, one script and one stylesheet, and the collector is bash with jq.
To try it, install it in a test Roundcube as in [Usage](#usage); self tracking needs no relay.

Tests (each runs on its own; `npm ci` first for the JS ones):

```sh
tests/consistency_test.sh               # labels, versions, README tables, no em dash
php tests/php/plugin_test.php           # the plugin against stand-ins for Roundcube, real SQLite
tests/php/endpoint_test.sh              # open pixel and tracked links over HTTP
tests/collector/collector_test.sh       # converter and a full collector run with a fixture driver
tests/sql/schema_test.sh sqlite         # the SQL schemas (also mysql, postgres)
node tests/js/box_test.js               # the tracking box in jsdom
node tests/browser/box_page_test.mjs    # the box in Chrome: keyboard, dark mode, phone width, axe-core
```

[CI](.github/workflows/ci.yml) runs all of them on every change, lints the PHP on 7.3 to 8.4, runs prettier,
shellcheck, ruff and actionlint, and writes each job's results in the run's summary. A daily job checks that the geoip
branch is on DB-IP's latest release.

The screenshots, the social preview and the website's pictures come from `node scripts/media/capture.mjs`, which
draws the real box with made-up demo data.

The [website](https://p6g9yhk6.github.io/roundcube-relay_tracking/) is `site/`, built by `node scripts/site-build.mjs`
(version and "What's new" from `CHANGELOG.md`) and tested with `node tests/browser/site_test.mjs`;
[site.yml](.github/workflows/site.yml) publishes it after each release.

## To do

- Try the drivers other than Brevo against real accounts (they are tested against sample answers from the relays'
  documentation).
- Scaleway TEM and Resend: confirm that their `message_id` is the Message-ID header Roundcube sends.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request, [SECURITY.md](SECURITY.md) to report a
vulnerability privately, the [code of conduct](CODE_OF_CONDUCT.md) and the
[accessibility statement](ACCESSIBILITY.md).

## License

GPL-3.0-or-later, like Roundcube (see [LICENSE](LICENSE)). Location data: DB-IP, CC BY 4.0.

<p align="center"><i>Sent, delivered, opened, clicked: baton passed, stopwatch stopped.</i></p>

# Security policy

## Supported versions

Only the latest release gets fixes. Update before reporting.

## Reporting a vulnerability

Please don't open a public issue. Use **Report a vulnerability** on the
[Security tab](https://github.com/P6g9YHK6/roundcube-relay_tracking/security/advisories/new) instead, so it stays
private until a fix is out.

Include the plugin, Roundcube and PHP versions, the relay and database you use, and steps to reproduce. I'll reply
within a few days.

## Scope

Things that matter most:

- One Roundcube user seeing another user's tracking data, recipients or IP details
- The collector: relay API keys leaking, or crafted webhook or API data reaching the database or the page (SQL
  injection, XSS in the tracking box)
- Self tracking: the open pixel and link endpoints (open redirect, forged or replayed hits, leaking which mail a link
  belongs to)
- IP lookups sending recipient data anywhere the user didn't enable

Out of scope: what the relays themselves record (their pixel and rewritten links, turned off at the relay), and bugs in
Roundcube or the relays, which can't be fixed here (report those upstream). Attacks that need the collector's
settings file or Roundcube's config to be writable: whoever can write them can already run code on the server.

🐤

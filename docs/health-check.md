# Site health check

The site health workflow runs daily (scheduled 08:17 UTC; GitHub often starts it hours late) and after every push to `main`. It can also be run manually from GitHub Actions. Since 29 Dec 2026 it sends **no email itself**: it passes the browser results to the admin, whose hourly and daily monitors email the recipients saved in Site health, once per new or cleared problem, plus a weekly report. `RESEND_API_KEY` and `HEALTH_ALERT_FROM` are needed only on the admin Netlify project, not in GitHub. The sender must be on the domain verified in Vanessa's Resend account (`alert.vanessaflowyoga.co.uk`).

`scripts/send-health-alert.cjs` is no longer called by the workflow.

The audit checks the sitemap and every listed public page, the separate admin sign-in and Identity service, thank-you page, internal links, the four Netlify form declarations, the Behold Instagram feed, Momence purchase links and reviews feed, and the GitHub repository. It writes a JSON report and exits non-zero on failures. It is read-only: it does **not** submit a form, confirm an email reached an inbox, click through checkout, or prove a consent-gated map is visible in every browser. Those require separate manual or synthetic browser testing. A third-party HTTP error can be a real outage or a block on automated requests; inspect before making site changes.

GitHub can disable scheduled workflows in a public repository after 60 days without repository activity. If this site becomes infrequently updated, move the schedule to a dedicated uptime service; do not treat the GitHub schedule as a permanent independent uptime guarantee.

Run locally with `node scripts/health-check.cjs`. To save a report, set `HEALTH_REPORT_PATH=health-report.json`. The live Instagram feed returned HTTP 402 on 22 September 2026 during the initial audit; this predates the new CMS branch and should be checked in Behold.

## GA4 check from GitHub (9 Dec 2026)

From GitHub's machines Google's tag sends the Google Ads and Meta page views but, almost always, no GA4 page view. Diagnosed in a run (f86a731): the GA4 script loads (HTTP 200), `config G-YW7F61L016` is in the data layer, consent is granted, the page is visible. The same tag, consent and automated browser send GA4 every time from an ordinary connection, so Google decides by network. The browser check therefore passes GA4 on GitHub when its script loaded and it was configured after Accept all, and still counts a real page view when one arrives. Google Ads and Meta stay strict. If GA4 numbers ever look wrong, check GA4 Realtime from a normal browser.

Failed page loads now say who refused and how (status, `server` header, start of the body). One run on 9 Dec saw 16 pages answer 403 partway through; it did not recur in the next run.

## Instagram feed and Behold's view limit (29 Dec 2026)

Behold's free plan allows 1,200 feed requests a month, then returns HTTP 402 until the start of the next month. The browser check was making about 47 of them per run, enough to use the allowance on its own. It now uses a sample feed, so only `health-check.cjs` and the admin's daily audit request the real one (once each per run). On the website, `instagram-grid.js` requests the feed only when the strip is about to scroll into view, and shows six studio photos if Behold is paused or unreachable. The admin still reports the pause as "Instagram feed (Behold)".

## Confirming links by hand (29 Dec 2026)

Site health lists failures first, then manual checks, then passes. Outside links that refuse automatic visits (HTTP 401, 403 or 429, such as TikTok and the ICO) have an "I checked: it's fine" button. It is saved in the private `vfy-health` settings as the optional field `reviewed: {<url>: {checkedAt, by}}` (additive), lasts six weeks, can be undone, and never hides a link that fails outright. Rules: `admin-app/lib/health-review.mjs`.

## Slow moments and crashed runs (2 Jan 2027)

The admin's daily, hourly and "Run checks now" audits make their website requests through `admin-app/lib/health-request.mjs`. A request that times out (4 seconds) or drops is tried once more (6 seconds) before it counts as failed; an HTTP error is reported straight away. Requests run 10 to 12 at a time (was 20 to 30). Retries stop 16 seconds into a run and no request goes past 25 seconds, so a slow site still produces a saved report.

Before this, a response left unread when its timer ended crashed the function: the admin showed "Health checks are unavailable" (HTTP 502) and kept the previous results.

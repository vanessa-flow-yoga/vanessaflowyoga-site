# Vanessa Flow Yoga admin: separate Netlify project

The admin is a **new Netlify project**, not a path on the customer-facing website project. For now, use the new project's own `*.netlify.app` address. Add `admin.vanessaflowyoga.co.uk` only when DNS and the custom domain are ready. The project can use the **same GitHub repository** as the website; it does not need a second repository or a second copy of the content.

## Two builds from the same repository

- Customer website Netlify project (`vanessaflow`): repository root, `netlify.toml` at root, normal `npm run build`, publishes `_site`, and keeps `/admin` returning 404.
- New admin Netlify project: connect the **same** repository but set its base directory to `admin-app`. Its own `admin-app/netlify.toml` runs `npm run build` and publishes `dist`, with Functions under `admin-app/netlify/functions`. No special environment variable is needed to select the admin build. The admin build includes `/admin/`, sends the new project's root there, and adds `X-Robots-Tag: noindex, nofollow` across the preview mirror. Public site pages are copied into this separate build solely so unsaved wording previews can use the real layout without cross-origin access.

The old Sveltia GitHub-login editor and OAuth functions are retired. Do not re-enable them. The browser receives no GitHub write credential.

## One-time setup on the **new** project

1. Verify the Netlify project is connected to exactly `vanessa-flow-yoga/vanessaflowyoga-site` and has its own `*.netlify.app` address. Do not use a cached CLI target or another business's Netlify account.
2. Enable Netlify Identity, set registration to **Invite only**, and leave external/social login disabled. Invite `hello@charlie-harris.com` and `vanessa@vanessaflowyoga.co.uk`; give each the `admin` role. They choose their own passwords from invitation emails. Future admins can be added in Identity Users.
3. Store a fine-grained GitHub credential with Contents read/write permission for **only** `vanessa-flow-yoga/vanessaflowyoga-site` as the new Netlify project's server-side secret `VFY_GITHUB_CONTENT_TOKEN`. Never commit or display its value. If the organisation requires a GitHub App instead of a personal token, adapt the server function before launch.
4. Test sign-in, password recovery, content reads, preview, denied access for a non-admin, save conflicts, new posts, image upload, timetable, retreats and prices. Writes are disabled by default. For safe testing, set `VFY_ADMIN_WRITE_BRANCH` to a dedicated review branch **only on the new project**. Netlify branch deploys are not automatic unless configured.
5. Only after successful tests and owner approval, set `VFY_ADMIN_WRITE_BRANCH=main` on the new project. **Publish changes** then commits site content to GitHub; the customer-facing project deploys from that commit. Images currently upload at selection time to the configured branch, so production writes need that behavior accepted or revised first.
6. Later, add `admin.vanessaflowyoga.co.uk` as a custom domain on this **new** project, verify TLS and login, then update DNS. Do not change nameservers, MX or TXT records.

## Current state (24 September 2026)

The separate admin project is live at `https://admin.vanessaflowyoga.co.uk/admin/` and `https://vanessa-flow-yoga-admin.netlify.app/admin/`. Charlie confirmed successful sign-in and a direct live publish. The admin write branch is `main`. The former customer-site `/admin/` remains removed. The GitHub content token expires on 24 October 2026 and must be rotated before then.

Media, Site health, and optional per-post SEO editing have been deployed. Signed-in health controls still need Charlie/Vanessa verification. The health screen runs technical cookie-gating, responsive setup and server-response checks automatically. A full legal GDPR review, real-user speed score and pixel-perfect mobile review cannot be inferred from those checks. Form delivery requires a real test submission and inbox receipt confirmation. Alert email is **not active** until the admin Netlify project has a verified mail sender and `RESEND_API_KEY` plus `HEALTH_ALERT_FROM` in its Functions environment, followed by a real delivered test. The email recipients and alert categories are edited in the admin after deployment.


## General retreat teaser (10 October 2026)

General retreats page edits `/retreats`: label, title, teaser text, background video,
poster fallback and form heading/introduction. Old experience, past-retreat and
review fields remain in the JSON for compatibility but are hidden from this editor.
Optional `hero_video` and `momence_form_code` fields extend schema 1.0 additively.
The build, server validation and unsaved preview share `shared/retreat-teaser.cjs`.

Upload an MP4 under 4 MB or paste a direct HTTPS MP4 URL. Uploads create a media
commit immediately; publishing this page selects the new file. Larger clips must
be compressed or hosted separately. The poster is still shown for reduced motion
and data-saving visitors. HTTPS videos are permitted by the media CSP.

Paste the complete Vanessa Momence lead form embed. Only known field settings,
required consent, source ID, public widget token, success message and three colour
variables are extracted. Only host 13063 and the official Momence lead-form script
are permitted. Custom JavaScript and HTML are never executed. The generated form
remains held until functional cookie consent. Preview renders the unsaved video,
copy and form settings together; no enquiry is submitted automatically.

While a retreat is ticked to show (see "Retreat landing page" below) it replaces
this teaser at /retreats; the teaser returns when that retreat is unticked or
marked fully booked. Verify real video upload/publish and Momence lead receipt
after sign-in; builds and tests do not prove those external flows.


## Retreat landing page (26 November 2026)

Upcoming retreats builds a full retreat landing page. Content lives in
`content/retreats/<slug>.json`, **schema 2.0**, defined in `shared/retreat-page.cjs`
(the single source of truth for the shape, limits, validation and rendering, shared
by the build, the admin editor and server-side save validation). Schema 1.0 was
never rendered or published; the build skips 1.0 files with a warning and the
admin refuses to save or open them.

The editor has 14 numbered sections in page order. Simple lists (for-you points,
included, not included, timeline) are one textarea with one item per line;
the timeline uses `time | activity`. Rooms, photos, reviews and questions are
cards with their own add buttons. `*stars*` colour words in headings. Empty
sections are hidden on the page.

Switching: `/retreats` shows the retreat when **Show this retreat on the retreats
page** is ticked and **Fully booked** is not. Otherwise the general teaser stays.
If several are ticked, the first by file name wins and the build logs a warning.
There are no date-based switches, because the site only rebuilds when something
is published. **Last few places** adds a yellow banner. A room ticked full is
greyed out and removed from the form.

Form: the Save my spot form is a Netlify Form named `retreat-enquiry` (fields
retreat, first_name, last_name, email, phone, room, party, message, consent) that
posts to `/retreat-thank-you`. That thank-you page (noindex, no popup, not in the
sitemap) is always built and carries a hidden copy of the form, so the form stays
registered between retreats. Who receives the emails is a Netlify form
notification setting, not admin content. While a retreat is live, the health
audit checks for this form instead of the teaser's Momence form.

Review link (8 December 2026): every retreat file is also built at
`/retreat-preview/<file name>` (for example `/retreat-preview/siesta-soul-retreat`),
noindex, not in the sitemap and linked from nowhere, whether or not it is live.
It uses the same `retreat-enquiry` form, so the page can be shared for review and
its forms tested before it goes live. The admin shows this link while a retreat is
not live.

Thank-you page (8 December 2026): takes the retreat's own colours, plays
`thank_you.video` (new optional 2.1 field, an MP4 like the hero video; falls back
to the hero video, then the hero photo), shows the dates as chips, the next steps,
and up to four photos from the day as polaroids. Its wording says plainly that
nothing is booked and no payment has been taken. The review copy's forms post to
`/retreat-preview/<file name>-thank-you`, built the same way for that retreat;
the live page's forms post to `/retreat-thank-you` as before.

Testing: `admin-app/tests/retreat-page.test.mjs`. A sample retreat lives in
`admin-app/tests/fixtures/retreats/`; build with
`VFY_RETREATS_DIR=admin-app/tests/fixtures/retreats node scripts/build-site.cjs`
to preview it without touching live content.

## Legal documents (16 October 2026)

Terms and conditions and Cancellation policy are editable admin sections. Their canonical content is `content/legal/terms.json` and `content/legal/cancellation.json` (schema 1.0). Each has an updated date and ordered sections with a stable `id`, heading and body. Keep existing section references to preserve incoming links. Paragraphs, `- ` bullet lists, `**bold**` and `[label](link)` are supported; raw HTML is displayed as text. The shared `shared/legal.cjs` renderer is used by the build and unsaved preview, with server-side validation before writes. Cancellation policy remains the full source for notice periods and freeze rules; Terms links to it.

**20 December 2026: Privacy policy and Cookie policy added; legal schema 1.1.** Both pages are now editable under Policies (`content/legal/privacy.json`, `content/legal/cookies.json`). Schema 1.1 (additive; 1.0 documents still valid) adds optional locked sections `{id, heading, locked:<key>}`. Their HTML lives in `LOCKED` in `shared/legal.cjs`, not in the document, because it describes how the website works: on the cookie page, "Your choices" with the Change cookie settings button (`cookie-choices`) and "The cookies we use" (`cookie-list`); on the privacy page, "Services our website uses" (Meta, Google, Behold, Netlify and the outside-UK safeguards paragraph, `website-services`). The admin shows locked sections read-only with no Remove button; validation (browser and server) rejects a save that drops a required locked section or uses one on the wrong document. **When the site starts or stops loading a cookie or third-party service, update `LOCKED` in code.** The editor can still add, edit, remove and reorder every other section. Same publish: Vanessa's complaints wording (section 8) and text-message marketing lines (sections 2 and 3), privacy updated date 20 December 2026.

Preview is optional throughout the admin. Publish does not require a prior preview; permissions, validation and conflict checks still apply.

## Health alerts and blog ordering (26 October 2026)

The admin blog collection reads each article's title and `published` date from the current GitHub content, sorts publication dates newest first, and shows the date beside the title. Equal dates use title/path order; undated articles appear last. Metadata caching uses the file's GitHub blob SHA, so saved date changes invalidate that article's cached metadata. The public blog already sorts by publication date. Article dates and URLs are not rewritten by this change.

The daily admin audit now checks an authenticated read of homepage content using the same server-side GitHub token and content branch as the editor. It includes the configured token expiry as a GitHub-category failure within 14 days of expiry, after expiry, or if the expiry is missing/invalid. Keep GitHub connection selected in alert choices. Set `VFY_GITHUB_TOKEN_EXPIRES_AT` to the real expiry on every renewal; no expiry date is hard-coded as a fallback. The owner confirmed the renewed token expires on 25 November 2026, and this date was saved on the admin Netlify project. Secret/environment changes require a new admin deployment.

Email sending still requires a Vanessa-specific Resend sending key in `RESEND_API_KEY` and a verified sender in `HEALTH_ALERT_FROM`, on the separate admin project with Functions scope. The Site health screen has a **Send test email** control that sends only to saved recipients and reports provider acceptance honestly; confirm both inboxes before treating delivery as verified. Scheduled provider failures are saved in the report and displayed in Site health. Never store sender keys in Git, chat or another project's configuration.

## Direct publishing and checkout links (3 November 2026)

The owner requested removal of Preview from content editors. Editors now offer Publish changes directly, retaining server authentication, content validation and SHA conflict checks. A failed publishing-mode check retries once; opening a section rechecks access, and a Retry connection button preserves in-progress edits. A genuine read-only deployment still cannot publish.

Pasting a Momence membership checkout link fills its product ID automatically. The editor, API validation and build share the same HTTPS Momence membership-link parser, accepting tracking query parameters, fragments and trailing slashes while rejecting lookalike hosts and non-checkout links. Website/confirmed Momence price equality remains required. Booking links are escaped in generated HTML.

The owner's current 10-class pack expiry is six months from purchase. Updated homepage, membership page and Terms wording; Terms updated 3 November 2026. This website change does not alter purchased packs or products inside Momence. No replacement checkout URL was supplied or saved in this session.

## Weekly status and change-triggered alerts (3 November 2026)

- Full audit: daily at 08:17 UTC. Essential public-site/admin/Identity/actual publishing-token checks: hourly at minute 47. The hourly job also detects a full audit older than 36 hours.
- Weekly summary: the daily job sends on the first audit of each Europe/London week (normally Monday morning), even when everything passes. An initial report is due after first activation. **Send weekly report now** sends an on-demand summary and records this week's delivery. **Send test email** remains a delivery-only test.
- Alerts: new selected failed checks, newly escalated token expiry, and recovery after previously alerted failures. Unchanged failures stay quiet until the weekly summary. Publishing-token expiry escalates at 14 days, 7 days, 1 day and expiry. Provider failures do not mark a notification successfully sent, so later runs retry. Saved recipients apply to both weekly reports and alerts. Weekly summaries include all failed/warning checks, regardless of alert-category choices.
- Existing private `vfy-health` Netlify Blobs store holds a versioned notification-state record and a separate essential-check report. This adds no database or cross-project dependencies. The admin dashboard combines newer essential results with the latest full audit and shows the last email attempt/weekly acceptance timestamp. Provider acceptance is not evidence of inbox delivery.
- Sender setup: the owner selected Resend's free plan. Prefer a dedicated sending subdomain such as `alerts.vanessaflowyoga.co.uk`; verify the exact Vanessa domain/account and add only the provider's required sending records. Leave existing root-domain mailbox routing intact. Owner enters a domain-scoped sending key directly into the separate admin project's secret `RESEND_API_KEY`; set `HEALTH_ALERT_FROM` to an address on that verified subdomain. Redeploy and verify both recipient inboxes.
- Device/sync impact: portable repo code and the existing admin-only Netlify configuration; no machine setup, new path dependencies or other project's accounts. Rollback is the prior code/config deployment; notification state is retained privately. Resend credentials must never be stored in repo/chat or a synced directory.
- GitHub's independent public Site health workflow has not been disabled or changed by this release. Its separate GitHub notification emails are not the new Resend weekly/status emails.

## Publishing feedback (4 November 2026)

The Prices section has one amount per plan and an explicit Momence confirmation checkbox. Changing the amount clears that plan's confirmation; link-only changes preserve it. Existing `momence_confirmed_amount` storage and server validation remain compatible. Errors name the affected plan and appear inside the sticky Publish bar. Publishing disables the button while the request runs, preventing duplicate submissions. Production save logs record status/outcome and GitHub rejection status only, never content, credentials or user details.

## Membership options and photo library (7 December 2026)

**Prices schema 2.0 (major bump).** `content/prices.json` moves from 1.0 (exactly five fixed plans, price and link only) to **2.0**, defined in `shared/prices.cjs` (source of truth for shape, limits, validation, card rendering and the thank-you purchase map; shared by the build, admin editor and server save validation). Why: the owner needs to add membership options herself. What changed: each plan now carries its card wording (`name` replaces `label`, plus `kicker`, `period`, `points[]`, `button`) and `featured` / `hidden` flags; custom plans (`custom-<id>`) can be added, removed and reordered. Old data: the single 1.0 file was migrated in the same commit with the live card wording; the build and admin refuse 1.0, so there is no fallback period.

- The intro pass is always first and always shown; only its price and link are used (its wording stays in Pricing page wording and the intro pass page).
- Every shown option appears on both the pricing page and the homepage, same order and wording. Up to **7** can be shown besides the intro pass (`LIMITS.shown`): both pages lay cards four to a row, so this keeps each to two rows. A part-filled last row is centred (`.ways-grid` is flex from this change). Hidden options do not count; up to 12 can be stored.
- Core plans (`limited`, `unlimited`, `annual`, `ten-pack`) can be hidden but not removed, because the intro pass page still quotes Unlimited and the core figures. Those figures are still swapped in hand-written pages.
- `membership.html` cards after the intro pass are rebuilt between `PLANS_START` / `PLANS_END`, and `index.html` cards after the intro pass card between `HOME_PLANS_START` / `HOME_PLANS_END` (no ribbon, linking to the pricing page), both after the figure swap, so a new option priced like an old figure is not rewritten. The homepage previously showed Unlimited, Limited and the 10-class pack with shorter hand-written wording; it now shows all four core options with the pricing page wording.
- `thankyou.html` purchase values between `PLAN_VALUES_START` / `PLAN_VALUES_END` are generated for every plan, hidden ones included; the retired intro product `23857` stays outside the markers.
- Text limits (`LIMITS` in `shared/prices.cjs`): name 28, small label 28, period 10, up to 5 bullets of 45, button 20 characters. Tested with maximum-length content and £4,999 at 1400, 1041, 800 and 375 px wide on both pages: at 1400 px names and bullets stay within two lines and the button on one; at 1041 px (narrowest four-across layout, 221 px cards) the longest content wraps one more line, the button can wrap to two lines inside the pill and a four-figure price pushes the period whole onto the next line. Nothing is cut off or overflows at any width. CSS safety nets: `.way-cta` wraps instead of clipping, `.per` never splits.
- Rules: up to 12 options stored and 7 shown, one shown "Most popular", unique Momence products, whole pounds £1 to £5,000, Momence price confirmation per plan.

**Photo library.** Media library has an "Add photos to the library" upload (several at once). Photos are resized in the browser like other uploads and saved to `images/library/`. These commits carry `[skip netlify]`, so they trigger no Netlify build on either project; a photo ships with the next publish. The admin lists not-yet-built photos live from GitHub (`admin-content?media=uploads`: `images/`, `images/blog/`, `images/retreats/`, `images/library/`) and shows them through `admin-content?media-file=` (signed-in admins only), so a photo uploaded to one page can be picked for another before the site rebuilds. Every photo field has "Choose from the photo library", which lists built site photos plus those live uploads and fills in the path.

**Removing library photos.** An unused library photo has "Remove from the photo library" (`DELETE admin-content?media-file=`). The server only removes files in `images/library/`, and refuses if the path appears in any `content/*.json`, `content/retreats/*.json` or `post/*.md` on the write branch, or has references in the last admin build's `media-library.json`. The delete commit carries `[skip netlify]`. Photos outside the library are not removable from the admin.

**Admin rebuilds.** The admin Netlify project (base directory `admin-app`) skips a build when nothing under its base changed, but it also bundles `../shared` (price, retreat, legal and popup rules). `admin-app/netlify.toml` sets `ignore = "git diff --quiet $CACHED_COMMIT_REF $COMMIT_REF -- . ../shared"` so a change to either rebuilds it. Content-only saves still skip the admin build (it reads content live from GitHub). A manual "retry deploy" with no changes may also be skipped by this rule; use "Clear cache and deploy" if a forced rebuild is ever needed.

## Pricing rows and per-class prices (8 December 2026)

- `content/prices.json` stays schema **2.0**: three optional fields added (additive, no bump). `group` (`start`, `pass` or `membership`) puts a card in a row; plans without it fall back to `start` for the intro pass, `pass` for the 10 class pass, `membership` otherwise. `classes` (1 to 200) or `unlimited_weeks` (1 to 104), never both, drive the per-class line. Unlimited plans are priced per class at two classes a week, and the card says so. One class shows "Pay as you go". Blank counts are removed on save.
- Pricing page and homepage show rows in order, each with a coral eyebrow line and a bold title ending in a coral full stop: Intro pass (the intro pass, then any `start` options such as a drop-in), Class passes, Memberships. Eyebrows live in `GROUPS` in shared/prices.cjs (the Intro pass one is hand-written in both pages). Only the Class passes row is framed: a brand purple (`--purple`) outline with its eyebrow as a tab on the top edge (owner chose option C from `site/mockups/pricing-options.html`). Empty rows are left out. Cards stay white; the intro pass has a coral border. On desktop a row holding a single card lays it out side by side; a row of exactly four fits on one line, and any other row is three across. The intro pass per-class line is recalculated at build time.
- The first row is titled "Intro pass" while the intro pass is alone, and "Getting started" once another option (such as a drop-in) is shown in it (`startHeading`, applied at build time).
- Admin: each option has a row choice and the two counts, with a live preview of the per-class line.
- Data change (owner instruction): Limited V Flow hidden (10 Class Pass briefly hidden, then shown again the same day); Limited's hand-written "Just £13 per class" bullet removed (now calculated).
- Fixed a test that looped forever once Limited was hidden (cap test cloned a hidden plan).

**Retreat page schema 2.1 (8 Dec 2026, minor bump), source of truth `shared/retreat-page.cjs`.**
- Why the bump: `*stars*` gained a meaning in more fields. Story headings are now "accent" (stars colour words) and the invitation, story and host text are now "mark" (stars highlight words with a marker). The build and admin read 2.0 and 2.1 (`READABLE`); the admin saves as 2.1. Only one 2.0 file existed (Siesta & Soul), whose stars were written for this.
- Additive within 2.1 (optional, files without them render as before): `palette` (nine colour roles, each `#rrggbb` or empty for the site colour), `highlights.cards[].image/image_alt`, `day.timeline[].image/image_alt` (polaroids), `included.image/image_alt` and `travel_photo {image, image_alt}` (background photos), `host.image2/image2_alt` (second round photo), `enquiry.image/image_alt` and `image2/image2_alt` (a photo beside the top and bottom forms, each its own). `gallery_style` (`columns`, the default when missing, or `drift`; anything else is refused).
- Display rules: the hero label is split at its first "·" and the part after it shows in the highlight colour. Highlight cards keep their four arched cards, with the photo filling the arch; headings are sized to stay on one line on desktop. The photo band is full width with the line over it. The day is a sideways row of polaroids, pinned and moved by scroll on wide screens, swiped on phones. The Save my spot form appears under the invitation and at the end (one Netlify form); "Who's coming" is Just me / Me and one other.
- Motion lives in `retreat-page.js` and `retreat-page.css`: photos sit in frames and drift with scroll at their own speed, eased each frame. Headings and paragraphs read along: every word is on the page from the start, faint, and fills in as the text moves up the screen (the hero title fills in on load). Cards and blocks fade in without moving. The gallery either slides as columns against each other with scroll (two columns up to five photos, three from six, staggered, the first photo largest; gallery photos are not enlarged, so they stay sharp) or drifts as one looping row that pauses under the pointer; the loop's repeated photos are hidden from screen readers. Nothing is hidden without JavaScript, and all motion is off for reduced-motion visitors (the drifting row becomes a plain sideways scroll).
- Additive within 2.1 (8 Dec 2026): `wording {<key>: text}`, defined by `WORDING` in `shared/retreat-page.cjs`. It covers the section labels, the fixed headings (included, reviews, travel, FAQ, thank-you sections), the booking button, the booking steps, the form points, title, subline and send button, and every line of the thank-you page. A missing or empty key uses the standard wording, so older files render as before. Headings take `*stars*` to colour words; in the FAQ contact line and the thank-you help line the starred words become the contact link. New retreats start with every key filled in. The admin shows each field in the section where it appears on the page, with the longer groups (booking steps, form wording, thank-you wording) in fold-outs. The standard step 2 text no longer says Vanessa will "hold your room"; it now reads "She'll answer your questions and talk you through the rooms."
- Admin: optional Preview (unsaved content, form disabled), live status and post-publish link, a Colours section with white-text contrast warnings, and a photo field for each new image. The Photos section has a "How the photos move" choice. Timeline photos are keyed to their line and survive edits to the timeline text.

## Admin navigation, optional Preview everywhere and unsaved-change warning (8 December 2026)

From the 8 Dec admin audit (`site/docs/admin-audit-2026-12-08.md`, outside this repo). No content schema changed.

- **Menu grouped** in `admin-app/lib/admin-nav.mjs` (`NAV`): Everyday updates, Website pages, Policies, Tools. The Overview shows the same groups with one-line descriptions. Pages split across two editors open as one menu entry with tabs: Pricing page (Membership options and prices, Page wording) and Retreats (Retreat pages, General teaser page). `ALSO_ON` links editors that change the same page. A test checks every editor is in the menu exactly once.
- **Each screen has an address**: `#/`, `#/<editor>`, `#/posts/<file>`, `#/retreats/<file>`, `#/<editor>/new` (`parseRoute`/`routeFor`, tested; entry paths are restricted to `post/*.md` and `content/retreats/*.json`). Refresh and the browser back button keep your place. After a new post or retreat is first published the address switches to its file.
- **Unsaved changes**: each editor snapshots its content when opened and after publishing (`draftKey`). The action bar says "Unsaved changes" or "No unsaved changes". Leaving by the menu, back button, sign out or closing the tab asks first.
- **Checks as you type**: the action bar shows the first problem that would stop publishing ("Fix before publishing: …"), using the same rules as Publish and the server. Not blocking; Publish still checks.
- **Weekly timetable**: classes are put in time order on publish instead of refusing to publish.
- **Page wording grouped by part of the page** (`COPY_SECTIONS`), top to bottom, each with "See it on the website". A test checks the groups cover every field in `content/page-copy/*.json` exactly once.
- **Optional Preview in every editor** (owner decision 8 Dec, reversing the 3 Nov removal; Preview is never required). `admin-app/src/preview.js` loads the page from the admin's copy of the site and inserts the unsaved content with the build's own renderers: page wording by `data-copy-key`, legal via `shared/legal.cjs`, general retreats via `shared/retreat-teaser.cjs`, the popup through the site's `vfy:popup-preview` event, prices via `shared/prices.cjs` (pricing page and homepage), timetable and latest cards via the new `shared/timetable.cjs` and `shared/latest.cjs`, blog posts through markdown-it with the site's settings. Escape closes a preview even after clicking inside it. Retreat pages keep their own preview.
- **Build refactor**: `scripts/render-editor-content.cjs` now uses `shared/timetable.cjs` and `shared/latest.cjs` for timetable and latest-card validation and markup. Built `_site` output was compared byte for byte before and after: identical.
- `markdown-it` added to the admin's devDependencies (bundled into `admin/app.js`, already present through Eleventy).
- Fixes: the popup editor's status listener no longer throws on every keystroke in other editors; the General retreats note no longer says the Momence form waits for cookie consent (untrue since 3 Dec); repeated "Publish changes directly." removed from intros; two em dashes removed from Site health wording.

## Site health monitor fixes and new checks (9 December 2026)

Follows the health checks audit in the workspace (`site/docs/admin-audit-2026-12-08.md`).

- **Fixed false alarms**: the GitHub workflow now waits for Netlify before *both* checks (the HTML check used to run against a half-published site after every push). The anonymous GitHub API probe is gone from both audits (rate-limited, HTTP 403); the signed-in content check covers GitHub. Library photos that 404 but are not used on any page now warn instead of fail (the admin's photo list only refreshes on its next build).
- **Retreat Save my spot form** (Netlify form `retreat-enquiry`) is now checked everywhere: the browser check loads every retreat page listed in `/content/retreat-list.json` (`/retreat-preview/<file>`, not in the sitemap) and fills nothing but confirms the form is usable; on `/retreats` it accepts either the Save my spot form (retreat live) or the Momence lead form. The daily admin audit confirms the form on each retreat page and on `/retreat-thank-you`. "Save my spot (retreat booking) form delivery" is on the manual tests list.
- **Tracking**: the browser check fails if anything is sent to Google or Meta before a cookie choice, and confirms GA4, Google Ads and Meta Pixel page views after "Accept all" (IDs read from `consent.js`). Every tracking request in a test visit is blocked after being seen, so checks never reach analytics or ad audiences. The accepted visitor uses a normal Chrome user agent because Meta ignores headless browsers. Results file under "Cookies and tracking".
- **New daily checks** (`admin-app/lib/site-checks.mjs`, unit tested): certificate expiry (warn under 21 days, fail under 7), domain renewal from the .uk registry (warn under 45 days, fail under 14), email records (Google MX, exactly one SPF including Google, DMARC), every checkout link in `content/prices.json` (product exists in Momence; price in the Momence product name matches the site).
- **Failed builds** (hourly): each build writes `/version.json` (schema 1.0: `{schema_version, commit, built_at}`, commit from Netlify's `COMMIT_REF`, null locally). The hourly check compares it with GitHub main and fails if a change has not reached the site after 20 minutes. Commits marked `[skip netlify]` are ignored.
- The HTML check now also probes `momence.com/m/<id>` product links.
- Full audit runtime measured at about 12 seconds against the live site.

## Photo fields: thumbnails, one photo library, no duplicate uploads (9 December 2026)

Owner request after Vanessa started editing the Siesta & Soul retreat photos.

- **Thumbnail on every photo field** (all editors): shows the chosen photo and updates when the path is typed, a photo is picked or one is uploaded. A photo not yet on the admin's copy of the site falls back to the admin's GitHub file view.
- **Every photo upload goes into the photo library** (`images/library/`), whichever editor it comes from, so the library is the one place photos live. Library uploads commit with `[skip netlify]`; the photo ships with the next publish that uses it. Older photos in `images/retreats/`, `images/blog/` and `images/` stay where they are and remain in the library view and picker.
- **No duplicate files**: the upload function compares the photo's git blob id with every file in the upload folders and, if the same photo is already there, returns that file (`{path, reused: true}`) instead of saving a copy. Resizing in the same browser was checked to give identical bytes; an edited or re-exported photo counts as a new one.
- Unused retreat uploads from 9 Dec (`a-crate-of-lemons-xodn3`, `altea-old-town-xpdaf`, `cuatrefinques-xylkp` in `images/retreats/`) were left in place pending the owner's say.

## Retreat page: phone layout, timeline arrows, standard prices (9 December 2026)

Vanessa's feedback on the Siesta & Soul page.

- **Phone overlap fixed**: stacked grids on the retreat page now use fixed row gaps on screens up to 860px. Percentage gaps resolve differently once columns stack; in Safari (reproduced in WebKit 18.2) the "This retreat is for you if" box ran 60px under the Save your spot card, and in Chrome the intro photo sat outside its grid.
- **Less crowded on phones** (up to 600px): smaller headings (34px, Save your spot 38px) and body text (17px), 16px side margins, 60px section spacing, and a wider form (fields 266px to 302px on an iPhone 13).
- **A day on retreat**: arrow buttons and a hint under the row (owner choice: keep the sideways row, add arrows). Phones: arrows slide the row one photo. Wide screens (pinned row): arrows scroll the page by one photo's worth. Back is disabled at the start, next at the end. In `retreat-page.js`, outside the motion code, so it works with reduced motion too.
- **Prices**: the early bird price is no longer shown (Vanessa, 9 Dec). Rooms now show the standard prices: Olivera £2,700, single en-suite £2,300 (was the £2,100 early bird), shared twin £1,600 pp. The "Standard £..." lines were removed from the room descriptions, and the FAQ "When does the early bird end?" was removed.

### Follow-up the same day

- **Save my spot thank-you page**: the form's action now ends in `.html?f=retreat-enquiry` (`/retreat-preview/<file>-thank-you.html?f=retreat-enquiry`). The `?f=` tag is needed because Netlify's pretty-URL rewrite strips `.html` from plain links, as it did on the first attempt. Without it Netlify showed its own plain "Thank you! Your form submission has been received" page (found by the owner's test submission). The daily audit now fails if a retreat form's thank-you address does not end in `.html` or does not load.
- **Privacy policy link** on the form opens in a new tab.
- **Timeline on computers**: the pinned, scroll-linked row is retired (it moved too little and the arrows sat off screen on shorter laptops). All screens use the slide-through row with arrows; on computers the photos are bigger (280 to 340px) and the row can be dragged with the mouse or a trackpad.
- **Second fix (the address alone did not help)**: the Save my spot form is now sent in the background (`fetch('/')` with the form fields, as in Netlify's form setup guide) and the page then opens the retreat's own thank-you page itself. A plain post still showed Netlify's generic page, most likely because `retreat-enquiry` exists in several copies (each retreat page, `/retreat-sample`, and hidden copies on the thank-you pages that had no action) and Netlify keeps one definition per name. The hidden copies now carry `/retreat-thank-you.html?f=retreat-enquiry` as well. Without JavaScript, or if the background send fails, the form posts the ordinary way. Tested in WebKit and Chrome with the post intercepted (lands on `/retreat-preview/siesta-soul-retreat-thank-you`); a going-live build was checked locally (/retreats form leads to /retreat-thank-you, which shows Siesta & Soul).

### Retreat pages simplified (9 Dec 2026)

Owner rule: a general retreats page and one specific retreat page, nothing else.
- **No retreat live:** /retreats is the general page (Momence form, shows its own "submission received" message). Each retreat being prepared has one private review page, `/retreat-preview/<file name>`, with its own thank-you page, so it can be checked before going live.
- **A retreat live:** /retreats is that retreat; its form goes to /retreat-thank-you. That retreat gets no review page: `/retreat-preview/<its file>` and its `-thank-you` redirect (302) to /retreats and /retreat-thank-you. Any review link with no page (a deleted retreat, the old /retreat-sample) also redirects to /retreats. Unticking brings the review page back, which is why the redirects are 302. The rules are written into `_redirects` at build time by `render-editor-content.cjs`; works for every future retreat with no manual step.
- **One hidden form copy** only, on /retreat-thank-you (keeps `retreat-enquiry` registered while the general page shows). Review thank-you pages no longer carry one. When live, every copy of the form has the same thank-you address.
- `/retreat-thank-you` is always built because the admin preview uses it as its page shell; while nothing is live it shows a general thank-you and is linked from nowhere.
- The design sample (`content/retreat-sample.json`, /retreat-sample) is retired.
- `retreat-list.json` entries gain `live` (additive; schema stays 2.1). Health checks check /retreats for the live retreat instead of its review page.
- What's included background swapped from `drone-shot-june-6bizl` (900x500) to `library/villa-and-pool-from-the-air-cf419` (1350x1012).

### Permanent retreat addresses (9 Dec 2026, replaces the section above)

Owner decision: /retreats is always the general page; the menu, not the address, changes.
- **Every retreat** is built at `/retreats/<file name>` from its first publish, with its thank-you page at `/retreats/<file name>/thank-you`. The file name comes from the title at first publish and never changes, so the address is permanent (better for GA4, ads and shared links).
- **Not live:** noindex, not in the sitemap or menu; anyone with the link can see it and send its form. This replaces the separate review address.
- **Live** (`show_on_retreats_page` ticked, not `fully_booked`): indexed, added to the sitemap, a "Next retreat" card on /retreats (`renderNextCard`), and, when exactly one is live, every "Retreats" menu link on the site points at it (build rewrites `href="/retreats">Retreats<`). With several live, the menu stays on /retreats and the card lists them ("Coming up").
- **Retreat schema 2.2 (minor bump):** `show_on_retreats_page` changed meaning (it used to replace /retreats). No shape change; 2.0 and 2.1 still read, saved as 2.2. `retreat-list.json` is now list schema 2.2 with `live` and `path` per entry.
- **Old addresses** (301): `/retreat-preview/<slug>` and `-thank-you` to the permanent pages; `/retreat-preview/*`, `/retreat-sample` and `/retreat-thank-you` to /retreats. Written into `_redirects` by `render-editor-content.cjs`.
- **No hidden form copies.** Every retreat page carries the visible `retreat-enquiry` form, which keeps it registered.
- **Admin preview layout:** `/retreat-layout.html` is built every deploy; the customer site answers 404 for it (forced rule), and `admin-app/build.cjs` removes that rule so the admin can load it.
- Health checks: `checkRetreatForms` checks each `/retreats/<slug>` form and thank-you page, and that the home page menu links the live retreat when exactly one is live. The browser check covers retreat pages from the list.

## Preview matches the published page; timeline edited one moment at a time (10 December 2026)

- **Preview fix.** On the hosted admin, every Preview showed the page without its inline styles and scripts. The admin's own pages (`/admin/*`) send a strict Content-Security-Policy (no inline styles or scripts), and the preview frame used `srcdoc`, which inherits it. So a retreat's own colours (set as inline CSS variables), the polaroid tilts, the hidden cookie banner and the preview's form guard were all blocked, and the retreat showed in the site's standard colours. Local demo mode sends no such header, which is why earlier checks passed. Now `build.cjs` writes a blank `/preview-frame.html` at the admin's root (outside `/admin/`, so it gets the website's own policy) and `showHtml()` in `src/preview.js` writes the preview into it. Used by the retreat Preview and every other editor's Preview. The admin's own policy is unchanged.
- **Timeline editor.** The single "time | activity" text box is replaced by one card per moment (Time, What happens, polaroid photo) with Up, Down, Remove and "+ Add a moment". The text box re-matched photos to lines by their wording on every keystroke and dropped them when lines changed, leaving a blank coloured polaroid. Data shape unchanged (`day.timeline[]: {time, activity, image, image_alt}`), so no schema change. The photo label says a moment without a photo shows its time in a coloured box.
- Verified: admin tests 96/96, admin build passes; local server sending the live `_headers` policies: retreat Preview shows the retreat colours, polaroids, no cookie banner, no policy errors; rewording, moving and adding moments kept every photo with its moment, and Preview showed the edits.
- **Follow-up, same day: no tracking from previews.** Once previews ran the site's own scripts, a browser that had accepted cookies on the admin loaded GA4, Google Ads and the Meta pixel inside Preview (found on the hosted admin). `preview-frame.html` now carries its own extra policy (a `<meta>` Content-Security-Policy, enforced on top of the website's) that blocks Google and Meta scripts and connections and still allows Momence. The pop-up Preview, which loaded the real `/index.html`, now goes through the same page. The preview waits for the written page to finish loading before scrolling or showing the pop-up. Verified locally with cookies accepted: no GA4/Ads/Meta requests in the retreat, pop-up and ten other Previews; the pop-up shows.

## Retreat urgency banners and optional prices (10 December 2026)

- **Top banner.** The existing "Last few places" tick (`last_few_places`) is now "Show the urgency banner at the top", with its own wording box (`wording.urgency_text`, default "Last few places left.", up to 70 characters).
- **Room banners.** Each room card has "Show a banner on this room" (`rooms.items[].banner`) and "Banner wording" (`banner_text`, up to 40), for example "Only 2 left". It shows as a slanted, stitched ribbon across the room photo (dashed edges, small stars, shadow, a soft shine every few seconds; no shine with reduced motion), like the tape on the page's polaroids. A room ticked as full shows a dark "Sold out" ribbon unless the wording says otherwise, and its photo fades to grey. A room with no photo shows the ribbon as a flat band at the top of the card. A ticked banner on a room that is not full needs wording (save check).
- **Top banner design (owner feedback 10 Dec: plain).** Band in the Accent colour with a darker edge each side, soft shadow and shine, pulsing dot, bold wording and the Save my spot link as a white pill.
- **Colour (owner decision 10 Dec).** Both banners use the retreat's main colour, Accent (`--coral`, the buttons' colour; terracotta `#b8322a` for Siesta & Soul), not the Pop colour (the pink `#d9547e`, set when the page was built on 8 Dec), which the old "Last few places" bar used. White words unless dark ones read better on the Accent (white on `#b8322a` is about 6:1). Pop still colours the "Most booked" label.
- **Optional prices (owner request 10 Dec).** A room's price is optional: empty, 0 or missing hides the price line on its card (the admin field shows empty for 0). The Starting price fact is optional even when the retreat is live; empty hides "From ..." in the facts bar, the phone booking bar and the /retreats card. Previously a room could not be saved without a price, and a live retreat needed a starting price. Prices 1 to 20,000 whole pounds as before.
- **Schema.** Retreat 2.2. New optional fields are additive; price 0 or missing (previously refused) now means "not shown"; no existing value changes meaning, so no version bump. Logged here and in the schema notes in `shared/retreat-page.cjs`.
- Verified: admin tests 98/98 (banner and optional-price tests), admin and site builds pass; in Preview under the live security rules, desktop and phone: terracotta top banner with custom wording and white pill, "Only 2 left" ribbon in terracotta across the photo, "Sold out" ribbon dark, no prices shown and no save problem with all prices and the starting price empty.

## Website stats from Google Analytics (13 December 2026)

New admin screen **Tools > Website stats** (`#/marketing`). Owner decision 13 Dec: read the existing GA4 property (option A) rather than build our own counter, so nothing new tracks visitors and Netlify credit use stays near zero.

**What it shows**, for the last 7, 28 or 90 days, each compared with the same number of days before: visits, visitors, booking button clicks, purchases and value, membership enquiries, engaged visits; visits per day; where visitors come from (channel) with booking clicks, purchases and value; first page people see (landing pages) with click-to-book rate; where people click to book (page and Momence product); what people bought; form enquiries (thank-you page views by `?f=`); sources and campaigns (utm tags); common next steps (page to page, from GA4's page referrer); most viewed pages; devices; towns.

**Limits, shown on the screen:** GA4 only loads after analytics consent, so totals undercount; use them for comparison. GA4 may hide very small numbers (thresholding); the screen says so when it happens. Purchases only cover membership-type products, as in `thankyou.html`.

**New site event `booking_click`** (`consent.js`): any click (or middle-click) on a link to `momence.com`, on any page including script-added links, sends `link_url` and `link_text` to GA4, only when analytics consent is given. Counting starts from the deploy; earlier periods show none. Covered by the existing cookie policy wording.

**How it works:** `admin-app/netlify/functions/marketing-scheduled.mjs` runs daily at 05:40 UTC; **Update now** calls `admin-marketing` (admin role required). Both use `lib/ga4.mjs` (service-account sign-in, read-only `analytics.readonly` scope, no library) and `lib/marketing-report.mjs` (16 reports per period, 12 batch calls per refresh). Product names come from the published `content/prices.json`. The result is stored in the private Netlify Blobs store `vfy-marketing` (key `report`, plus `last-error`): aggregate counts only, no visitor-level data.

**Stored report contract:** `schema_version` 1.0, defined in `lib/marketing-contract.mjs` with the field list in the `lib/marketing-report.mjs` header. Change it per the schema-versioning rule.

**Owner setup (one-off; the screen says "not connected" until done):**
1. Google Cloud project `vfy-google` (ID `vanessa-flow-yoga-stats`) and service account `vfy-stats` exist as of 30 December, with the Analytics Data API and Search Console API on. Still to do: create a JSON key for the service account.
2. In GA4 (property for `G-QWKMW3X8MS`, see the 29 December entry), Admin > Property access management: add the service account's email as **Viewer**. Note the numeric **Property ID** (Admin > Property details).
3. On the **admin** Netlify project (not the public site), add environment variables scoped to Functions: `GA4_PROPERTY_ID` (numbers only), `GA4_CLIENT_EMAIL`, `GA4_PRIVATE_KEY` (the key's `private_key` value; `\n` escapes are fine). Netlify Functions have a 4 KB limit on all their environment variables together; the key is about 1.7 KB, so keep other variables scoped to Builds where they are not needed by Functions.
4. Redeploy the admin, open Website stats and press **Update now**.

**Rollback:** remove the three variables (the screen shows "not connected" and the daily job skips), or remove the `marketing-scheduled` schedule and the `vfy-marketing` store. The public site is unaffected apart from the `booking_click` listener in `consent.js`.

Verified 13 Dec: admin tests 106/106 (8 new: settings, signed token, request batching, labels, report shaping, 403 message, contract); site and admin builds pass; screen checked in local preview with sample figures, desktop and phone, all three periods, no console errors; `booking_click` checked on a local copy with tracking IDs blanked: sent for a Momence link with analytics consent, not for an internal link, not without analytics consent. **Not verified:** a real GA4 pull (needs the owner setup above).

## New Google Analytics property (29 December 2026)

Nobody could find the Google login that owns the original property (`G-YW7F61L016`, Analytics account 149681680), so the owner created a new one: **`G-QWKMW3X8MS`**. Website stats reads the new one, so its figures start from the day this went live.

`consent.js` now sends to both: `GA4_ID` is the new property (the health monitor reads this name) and `GA4_OLD_ID` is the original, kept running so its history has no gap if the login is recovered. To drop the old one, set `GA4_OLD_ID` to `''`. No Tag Manager.

Verified locally with tracking calls captured, not sent: nothing loads before a cookie choice; with analytics consent both properties get `page_view` and `booking_click`.

## Google search and monthly history in Website stats (30 December 2026)

Website stats now has three views: **Visitors** (unchanged), **Google search** and **Month by month**. Nothing on the public site changed.

**Google search** (last 7, 28 or 90 days against the same number before): clicks, times seen, clicked when seen and average position; searches we want to win (`TARGET_SEARCHES` in `lib/search-contract.mjs`); easy wins (position 4 to 15, not her name); missed clicks (page 1, clicked less than half as often as is usual for that position); clicks per day; what people searched; pages and blog posts found. Rows need a minimum number of views before they count as an easy win or missed click (`LEAST_SEEN` in `lib/search-report.mjs`). The usual click rates are a rough guide of ours, not Google figures.

**Month by month** keeps one row per calendar month from December 2026 (a part month). A month is fetched daily until five days after it ends and both sources have been read, then never again. A failed source keeps the figures already saved and is retried. If the saved history is in an unknown format the update stops rather than replace it. Each month also stores its top 25 searches and pages, for later comparisons.

**How it works:** the same daily job and **Update now** button. `lib/search-console.mjs` uses the same service account with the read-only `webmasters.readonly` scope. Visitors, search and history are fetched and stored separately, so one failing does not affect the others; each view shows its own error.

**Setup:** no new key. As well as the GA4 steps above, add the service account as a **Restricted** user on `https://vanessaflowyoga.co.uk/` in Search Console. Only if a different Search Console entry is used, set `GSC_SITE_URL` (for example `sc-domain:vanessaflowyoga.co.uk`).

**Limits, shown on the screen:** search figures end three days ago, exclude the map listing, and Google leaves out rare searches.

**Contracts:** store `vfy-marketing`, new keys `search` and `history` (each `schema_version` 1.0, field lists in the headers of `lib/search-report.mjs` and `lib/stats-history.mjs`), plus `search-error` and `history-error`. The existing `report` contract is unchanged at 1.0. The `admin-marketing` response gains optional fields only.

**Rollback:** revert the commit. The saved months stay in the store; do not delete the `history` key, as old months cannot be rebuilt once Google's 16-month limit passes.

Verified 30 Dec: admin tests 121/121, site and admin builds pass, all three views checked in local preview with sample figures on desktop and phone. **Not verified:** a real pull from Google, which needs the service account access and key.

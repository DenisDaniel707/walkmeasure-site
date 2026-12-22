# WalkMeasure — site de prezentare / presentation website

Static site, English (`index.html`, the home page) and Romanian (`ro/index.html`), desktop
and mobile. Visitors in Romania (by their device's time zone) who open the English home
page from outside the site are sent to the Romanian one.
Plain HTML + CSS + a little JavaScript. No build step, no frameworks, no cookies, no
analytics, no external fonts or scripts, so no cookie banner is needed. The two fonts
are self-hosted in `assets/fonts/` (see the README there).

Look: warm paper, ink and the app's green, with the app icon's dotted yellow line as the
one extra colour. The motifs come from the app itself: a plot walked corner to corner
(A, B, C, D), dimension labels like the side lengths on the app's plan, a tape-measure
rule at the foot of each page. Headings are Bricolage Grotesque, text is Instrument Sans.
The site is light only, also when the visitor's system is in dark mode.

```
website/
├── index.html               English home page
├── privacy.html             English privacy page
├── terms.html               English terms and refunds page (with the legal identity)
├── ro/index.html            Romanian home page
├── ro/confidentialitate.html  Romanian privacy page
├── ro/termeni.html          Romanian terms and refunds page
├── guides/, ro/ghiduri/     measuring guides (built by marketing/guides-src)
├── tools/, ro/instrumente/  free calculators (built by marketing/tools-src)
├── get/                     where Meta ads lead: one App Store button (see "The ad page")
├── sitemap.xml, llms.txt    written by scripts/seo.py build (see "SEO")
├── <32 hex>.txt             the IndexNow key (see "SEO"); keep it
├── en/, confidentialitate.html  old addresses, forwarding to the pages above (keep them)
└── assets/
    ├── styles.css           all styles (light + dark mode)
    ├── site.js              menu, scroll reveal, walked lines, "how it works" slideshow
    ├── favicon.svg
    ├── fonts/               self-hosted woff2 (Bricolage Grotesque, Instrument Sans)
    ├── img/                 app icon, og images, floor-plan PDF, app/ screenshots, demo/ (the old step slides, SVG)
    └── video/               hero background loop, the five step clips and the three Why clips (HEVC, AV1, H.264), with posters
```

## Cache busting

The pages load `assets/styles.css?v=35` and `assets/site.js?v=29`. When you change either
file, raise the number in every page (both home pages, both privacy pages, both terms pages, 404)
and in the two generators (`STYLES_V` / `SITE_JS_V` in `marketing/tools-src/gen/build.js`, the
`<link>` lines in `marketing/guides-src/build.py`), so browsers and GitHub Pages' cache fetch
the new version.

## The ad page (`get/`)

Meta doesn't allow App Store links in Traffic ads, so ads lead to
`https://walkmeasure.com/get/?a=<token>`. `assets/get.js` puts the token in the App Store
links as `ct=ma_<token>` (small letters and digits, up to 24); nothing is stored or sent
anywhere else. Styles: `assets/get.css`. The page is `noindex`, isn't in the sitemap and has
no Romanian version. It also loads `styles.css?v=…`: raise that number here too.

The links also carry `pt=…`, the provider token App Store Connect needs to credit downloads to
a campaign (Analytics → Campaigns → + shows it). Apple lists a campaign only after 5 different
Apple Accounts installed from it, so give a small campaign one token, not one per ad. The page
has no Smart App Banner on purpose: its downloads wouldn't be counted.

## Content-Security-Policy

Every page has a `<meta http-equiv="Content-Security-Policy">` that loads only the
site's own files: no inline `<script>`, no `style="…"` attributes, nothing from other
addresses. Put scripts in `assets/*.js` and styles in `styles.css`. If a page must load
something from elsewhere (a YouTube embed: `frame-src https://www.youtube-nocookie.com`),
add it to the policy in every page, and to the same header set in Cloudflare.

## Preview locally

```bash
python3 -m http.server 8765 --directory website
```

Then open http://localhost:8765 (EN) and http://localhost:8765/ro/ (RO).

## SEO

The plan behind the pages (which query each page targets, titles, links) is in
`marketing/seo/` (`keyword-map.md`; `README.md` for Search Console, Bing and launch-day steps).

**After editing any page, run `python3 scripts/seo.py build`, then commit `website/` and
`scripts/seo-state.json` together.** It rewrites three things from the pages:

- the FAQ JSON-LD of both home pages, from their visible FAQ (Google requires the two to match
  word for word), and the WebPage name and description, from the title and meta description;
- `sitemap.xml`, with every page's en/ro/x-default pair and a `<lastmod>` that changes only when
  the page's own text changes (not for a cache number or a footer edit);
- the page list at the end of `llms.txt`, a plain-text summary of the product for AI assistants
  and answer engines. The facts above its marker are hand-written: keep them to what the home page
  says (no accuracy figures, no survey claims).

`python3 scripts/seo.py check` looks for missing titles, descriptions and canonicals, hreflang
pairs that don't point back, more or less than one H1, JSON-LD that doesn't parse, a FAQ JSON-LD
that differs from the visible FAQ, broken internal links and files `build` would change.
`publish-website.sh` runs it and refuses to publish on an error.

**The guides and calculators are generated.** Edit them in `marketing/guides-src/` and
`marketing/tools-src/`, rebuild there (each README says how), then copy them in with
`scripts/sync-generated-pages.sh` and run `scripts/seo.py build`. The generators write into
`marketing/site-additions/`; never copy that whole folder over `website/`, because its home,
privacy and 404 pages are older than the ones here.

**IndexNow.** After each publish, the script sends the pages that changed to IndexNow, which
Bing, Yandex, Seznam and Naver share, so they recrawl within hours. It proves the request is ours
with the key file at the site root (`<key>.txt`, holding the same key); don't delete or rename it.
Google doesn't take IndexNow and reads `sitemap.xml` instead. To send every page again by hand:
`python3 scripts/seo.py indexnow`.

**What each page carries:** a title that opens with the searched words and ends with the brand, a
meta description under about 155 characters, a canonical URL, hreflang pairs where an English and
a Romanian page match, Open Graph and X cards with a 1200 × 630 image, `robots` set to allow large
image previews, and JSON-LD (Organization, WebSite and the app on the home pages; Article,
BreadcrumbList and FAQPage on guides; WebApplication on calculators). Don't add star ratings or
review counts to the JSON-LD until the page shows real ones.

## Old addresses

English used to live under `/en/` and the Romanian privacy page at the root. The pages at
`en/index.html`, `en/privacy.html` and `confidentialitate.html` now only forward to the
new addresses. Keep them: the app's Settings and Pro screen link to
`https://walkmeasure.com/en/privacy.html` and `https://walkmeasure.com/en/#faq`.

## Before publishing

The App Store link is in (https://apps.apple.com/app/id6825132676, live since 15 December 2026):
every `data-appstore` button, the Smart App Banner meta tag and the home pages' JSON-LD. The guides
and calculators take it from `marketing/guides-src/build.py` (`STORE`) and
`marketing/tools-src/config.js` (`appStoreUrl`).

Nothing is missing any more. `assets/img/anpc-sal.png` is ANPC's official SAL pictogram
(https://www.anpc.ro/download/sal/SAL-PICTOGRAMA.png, from https://www.anpc.ro/sal, downloaded 21
December 2026). Their file is 201 × 50 px and the order asks for 250 × 50, so the artwork sits
unchanged on a transparent 250 × 50 canvas.

The site describes version 1.3, on the App Store since 22 December 2026. The app pictures in
`assets/img/app/` (English) and `assets/img/app/ro/` (Romanian) were taken from it.

The App Store buttons are plain links. To see in App Analytics which pages bring downloads, put
the `pt=` number from an App Store Connect campaign link in `appStoreProviderToken`
(`marketing/tools-src/config.js`) and `PROVIDER_TOKEN` (`marketing/guides-src/build.py`), and add
`?pt=…&ct=web_home_en&mt=8` (`_ro`) to the home pages' buttons.

The pages name the developer and the contact email. Notes on the legal pages: `docs/LEGAL_CHECKLIST.md`
in the app repository.

`scripts/publish-website.sh`
refuses to publish while any `{{…}}` is left in `website/` or the badge file is missing.
Why each item is there: `docs/LEGAL_CHECKLIST.md`.

To publish accuracy figures, use your own field results (taped side vs. measured side)
and add them to the FAQ answer "Cât de precisă este?" / "How accurate is it?".

## "How it works" clips

The five steps in the `#how` section are short clips, one per step (`assets/video/how-1` …
`how-5`), each as HEVC, AV1 and H.264 at 1080p, and at 720p for phones, plus a poster (the
clip's last frame). `site.js` adds the sources, fetches the clips (about 1 MB in all) once
the section comes near, and plays each clip once when its step comes up, in step with the
progress bar. A step lasts 5 seconds, or what its figure's `data-step` says: step 1 is 4 s
(its "Selfie stick" switch turns on just after the hands stop, at 2.2 s) and step 4 is 3 s
(its clip and walk line are done in about a second). Visitors who ask for less motion or to
save data, and pages without JavaScript, see the posters.

Each clip has an overlay in the videos' overlay style, an `<svg class="ov">` right after its
`<video>`: the "Selfie stick" switch turning on (1), corner A popping with a buzz ring where
the phone lands (2), buzz ripples on the handle and "Point A recorded" (3), the dotted walk
line from A at the left flag to his heels (4), and the line from D closing on A with "Closed
outline" (5). They are drawn in the footage's own 1920×1080 coordinates and timed with SMIL
(`begin` = seconds into the clip); `site.js` starts each overlay's timeline when its clip
starts playing, pauses it with the clip, and shows the end state (matching the poster) when
there's no motion. Step 3's figure has `data-buzz`, the second the picture shakes. The
overlays are pinned to these exact clips (where the phone lands, the flags, his heels, the
camera pan in step 4), so new clips need their positions and times measured again. The
labels use the app's own wording (translated on the Romanian page) and carry no numbers.

To replace them (five 1920×1080 clips, in step order; black frames at the end are trimmed):

```bash
scripts/encode-how-it-works.sh step1.mp4 step2.mp4 step3.mp4 step4.mp4 step5.mp4
```

The prompts they were made from: `marketing/video/how-it-works/`.

## "Why WalkMeasure" clips

Each of the three cards in the green `#why` band opens with a short clip (`assets/video/why-1`
… `why-3`: the last roll of turf going down, writing the quote in the van, walking off alone
with the stick), 960×540 as HEVC, AV1 and H.264, with two stills each: the first frame
(`-first.webp`, shown until the clip plays) and the last (`-poster.webp`). `site.js` fetches
a clip as its card comes near and loops it while the card is in view, pausing it when the
card scrolls away; cards that come into view together start one after another. Visitors who ask for less motion
or to save data, and pages without JavaScript, see the posters. No overlays, no numbers.

They were cut from one three-shot film. To replace them, give the film and each card's in and
out point in seconds, on the film's hard cuts:

```bash
scripts/encode-why-clips.sh film.mp4 0-6.1 7.3-12 12-15.08
```

The prompt: `marketing/video/why/`.

## Prices

The `#pricing` section and the "Cât costă? / How much does it cost?" and "Pot plăti o
singură dată? / Can I pay once?" answers show 19,99 lei and $3.99 a month for Pro Monthly,
and 249,99 lei and $49.99 once for Pro Lifetime, at the launch price until 30 June 2027 (the
Lifetime card's "Launch price" sticker and note, the "Can I pay once?" answer, the JSON-LD
`priceValidUntil` and `llms.txt` say so; search for `2027` to find them all). Never go back to an
undated "limited time": EU and UK consumer law treat it as fake urgency. If you change a price in
App Store Connect, update both pages (the app itself always shows the App Store's prices).

The home pages follow a one-page business plan: a specific customer (people who quote
by the square meter), the expensive problem (a wrong area), the narrow promise (the
number on the spot, with how far to trust it), proof built into the product (the
start/finish check, the margin on every number, the free first project) and the two ways
to pay. Keep new copy honest: no accuracy figures, no promises the app can't check.

## Hero video

The home pages' hero runs a muted background loop behind the headline (`.hero-film`).
`assets/video/` holds it in three sizes, 1440p for screens 1200 px and wider, 1080p, and an
810×1080 centre crop for phones, each as HEVC (Safari), AV1 (Chrome, Firefox) and H.264
(fallback), plus `hero-poster.webp` (the first frame). Each visitor downloads one file:
about 2.4–3 MB on a wide screen, under 1 MB on a phone. `site.js` fills in the sources,
so visitors who ask for less motion or to save data, and pages without JavaScript, see the
poster only. The loop pauses while it's scrolled out of view.

To replace it with a new edit (1920×1080 master; black frames at the end are trimmed):

```bash
scripts/encode-hero-video.sh "/path/to/new edit.mp4"
```

The footage is AI-generated, so the footer disclaimer on both home pages says so ("The videos
on this page are AI-generated." / „Videoclipurile de pe această pagină sunt generate cu AI.").
Keep that sentence while any clip is AI footage. How the clips were made:
`marketing/video/05-hero-ai-clips.md`.

## Updating screenshots

The app screenshots are in `assets/img/app/` as 660×1434 WebP files, made from the App
Store screenshots (`docs/app-store/screenshots/`, 1320×2868) so the site matches the store
listing. To refresh them after new App Store screenshots:

```bash
for f in docs/app-store/screenshots/*.png; do
  n=$(basename "$f" .png | sed 's/^0[0-9]-//')
  magick "$f" -resize 660x -strip -quality 82 -define webp:method=6 "website/assets/img/app/$n.webp"
done
```

`floor-plan-pdf.webp` is the top of an exported floor-plan PDF page (title, plan and room table).

## Publishing (walkmeasure.com)

The site is served by GitHub Pages from the **public** repo
`DenisDaniel707/walkmeasure-site`, which holds only this folder. The app and
everything else live in the **private** repo `DenisDaniel707/walkmeasure`.

To publish changes: commit them in the main repo, then run

```bash
scripts/publish-website.sh
```

It splits `website/` out of the main repo's history and pushes it to the site
repo's `main` branch; Pages redeploys within a minute or two.

Files GitHub Pages uses here: `CNAME` (the custom domain), `.nojekyll` (serve
files as they are), `404.html` (shown for unknown addresses). `sitemap.xml` and
`robots.txt` are for search engines; add new pages to the sitemap.

DNS for walkmeasure.com (at the registrar):

| Type  | Host | Value                                                                              |
| ----- | ---- | ---------------------------------------------------------------------------------- |
| A     | @    | 185.199.108.153                                                                    |
| A     | @    | 185.199.109.153                                                                    |
| A     | @    | 185.199.110.153                                                                    |
| A     | @    | 185.199.111.153                                                                    |
| AAAA  | @    | 2606:50c0:8000::153, 2606:50c0:8001::153, 2606:50c0:8002::153, 2606:50c0:8003::153 |
| CNAME | www  | denisdaniel707.github.io                                                           |

Remove any other A/AAAA records for `@` (such as the registrar's parking page).

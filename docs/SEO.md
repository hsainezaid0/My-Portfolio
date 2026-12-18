# SEO: audit, setup and 30-day plan

Goal: make **zaidhsaine.com** the first result for **Zaid Hsaine** in English and French, and rank for "Zaid Hsaine + cybersecurity / skills / projects / alternance".

## 1. What was wrong (audit, before)

| Problem | Impact |
|---|---|
| French existed only as text swapped in by JavaScript after the page loaded | Google indexed **only English**; the French site was invisible |
| No language URLs, no `hreflang`, no `x-default` | Google could not serve the right language |
| Structured data only on the home page, without LinkedIn | Weak link between the site and your other profiles |
| Social preview (Open Graph) tags only on some pages | Poor previews when pages are shared |
| Share image file name with a space (`epitech pic.jpg`) | Fragile URL (`epitech%20pic.jpg`) |
| Sitemap listed English pages only | Other languages never submitted |

## 2. What is implemented now

**Real pages per language.** Pages are written once in English in `src/pages/`; `npm run build` makes translated copies in `/en/` and `/fr/`. The text is in the HTML itself, so Google indexes every language.

| | English | Français |
|---|---|---|
| Home | `/en/` | `/fr/` |
| About | `/en/about.html` | `/fr/about.html` |
| Skills | `/en/skills.html` | `/fr/skills.html` |
| Projects | `/en/projects.html` | `/fr/projects.html` |
| Contact | `/en/contact.html` | `/fr/contact.html` |

On every page:
- **Title and description** written per language (`src/i18n/seo.ts`), leading with the name, about 60 and 160 characters.
- **`<html lang>`** set to the page language.
- **Canonical** link to itself, and **`hreflang`** links to the other language plus **`x-default`** (`/` for home, the English page elsewhere).
- **Meta robots** set to `index, follow, max-image-preview:large`. Thanks and 404 pages are `noindex`.
- **Open Graph** and **Twitter card** tags in the page language, with `og:locale` and its alternates.
- **JSON-LD structured data**, all from facts on the site:
  - `Person`: name, job title, EMSI and EPITECH Paris, skills, and `sameAs` links to LinkedIn, GitHub and the online CV;
  - `WebSite` and `WebPage` on every page;
  - `ProfilePage` on About;
  - `BreadcrumbList` on inner pages;
  - an `ItemList` of `CreativeWork` items for the projects.
- **Internal links** stay in the same language, and a real **EN · FR switcher** links to the same page in each language.

Site-wide:
- **`/`** is the language chooser (`x-default`). It sends visitors to their last language or their browser's language, and keeps links for crawlers.
- **Old addresses** (`/about.html`…) redirect to `/en/…`: with a 301 on Vercel (`vercel.json`), and a redirect page plus canonical on GitHub Pages.
- **`/404.html`** is a real page (`noindex`), with links to both home pages.
- **`sitemap.xml`** lists 10 URLs, each with its `xhtml:link` language alternates.
- **`robots.txt`** allows everything except `/api/` and points to the sitemap.
- **Caching:** fonts are cached for 1 year, images for 1 week, CSS and JS for 1 day; pages are always revalidated (`vercel.json`).
- **The share image** was renamed to `assets/zaid-hsaine.jpg`.

**Checks.** `npm run build` fails if a page lacks a title, a description or one `<h1>`, if `hreflang` is missing, if the JSON-LD is invalid, or if an internal link is broken. `npm run build:report` lists any text without a translation; only code, commands and addresses remain.

## 3. Remaining issues (to do)

1. **Share image too small.** `assets/zaid-hsaine.jpg` is 240×240. Make a **1200×630** image (photo, name, title) for previews on LinkedIn and WhatsApp. Then set it in `scripts/build-site.ts` (`IMAGE`) and switch the Twitter card to `summary_large_image`.
2. **Hosting.** GitHub Pages cannot send real 301 redirects (it uses redirect pages instead) or custom headers. Vercel uses `vercel.json` fully; check the API on a Vercel preview before switching the domain.
3. **Fonts:** about 450 KB in four files. Subsetting them to the Latin characters used would save about 300 KB and improve LCP on mobile.
4. **Lighthouse** was not run here: run it in Chrome DevTools on the live site.

## 4. Google Search Console (step by step)

1. Go to https://search.google.com/search-console and click **Add property**, then **Domain**, and enter `zaidhsaine.com`.
2. Google shows a **TXT record** (`google-site-verification=…`). Add it in your domain's DNS settings (where you bought `zaidhsaine.com`), with type TXT and host `@`.
3. Wait a few minutes to a few hours, then click **Verify**. No code on the site is needed.
4. Go to **Sitemaps**, enter `sitemap.xml` and submit.
5. In **URL inspection**, request indexing for `https://zaidhsaine.com/en/`, and `/fr/`, then for each About page.
6. A few days later, check **Pages** (indexed or not) and **Performance**: search for queries containing your name.

**Bing Webmaster Tools** (https://www.bing.com/webmasters): sign in and choose **Import from Google Search Console**, which copies the site and the sitemap.

**Google Analytics 4** is not added on purpose. Visitors in France and Morocco would need a cookie-consent banner. If you want statistics, prefer a privacy-friendly tool without cookies (for example Plausible or Vercel Web Analytics); Search Console already shows search traffic for free.

## 5. 30-day plan

**Week 1: get indexed**
- Deploy the new version and check that `/en/` and `/fr/` open on zaidhsaine.com.
- Set up Search Console and Bing as above, submit the sitemap and request indexing of both home pages.

**Week 2: connect your identity**
- Use the same name and photo everywhere, and put `https://zaidhsaine.com` as the website on LinkedIn, GitHub (profile README and website field) and your online CV.
- Add the site's link to the README of your main GitHub repos (Snort lab, HireLoop, this portfolio).
- Create the 1200×630 share image.

**Week 3: content**
- Write one detailed project page, for example the Snort lab: what you configured, the rules and the results. Detailed pages rank for "Zaid Hsaine Snort" and "Snort intrusion detection student".
- Add one or two real feedback quotes (with permission) from EMSI or EPITECH classmates.

**Week 4: measure and adjust**
- In Search Console → Performance, check impressions and position for "Zaid Hsaine" and "Zaid Hsaine cybersécurité".
- Rewrite the title or description of any page with impressions but few clicks.
- Check **Pages** for anything "Discovered, not indexed" and request indexing.

Never buy links or use link farms: for a personal name, consistent official profiles that link to the site are what matters.

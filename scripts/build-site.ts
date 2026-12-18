// Builds the multilingual site: npm run build:site
//
// The pages are written once, in English, in src/pages/. This script makes a real,
// fully translated copy of each page for every language (/en/, /fr/), so that
// search engines can index both. For each page and language it:
// - translates text and accessibility labels with the dictionaries (public/js/shared/translations.js
//   for French);
// - sets <html lang>;
// - rewrites internal links to the same language (/fr/projects.html) and asset links
//   to absolute paths (/css/style.css);
// - writes the head: title, description, robots, canonical, hreflang (+ x-default),
//   Open Graph, Twitter card and JSON-LD structured data (Person, WebSite, WebPage,
//   ProfilePage, BreadcrumbList, projects);
// - replaces the EN/FR toggle with an EN / FR switcher that links to the same
//   page in each language.
// It also writes the language chooser at /, redirect pages for the old addresses,
// /404.html, sitemap.xml and robots.txt, then checks its own output.
// All of it is written to dist/, which is not in git.
//
// Options: --report  lists text that has no translation yet.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import seedProjects from '../api/_lib/projects-seed.json' with { type: 'json' };
import { JOB_TITLE, LANGS, LOCALES, NAME, PAGES, PROFILES, SITE, pageUrl, type Lang, type PageId } from '../src/i18n/seo.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path: string) => readFileSync(root + path, 'utf8');
// Everything generated goes into dist/, never next to the sources.
const write = (path: string, text: string) => {
    const file = `${root}dist/${path}`;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
};

// ---------- Dictionaries (English text -> translation) ----------

function loadDictionary(file: string, variable: string): Record<string, string> {
    const context: { window: Record<string, unknown> } = { window: {} };
    runInNewContext(read(file), context);
    return (context.window[variable] ?? {}) as Record<string, string>;
}
const DICTS: Record<Lang, Record<string, string>> = {
    en: {},
    fr: loadDictionary('public/js/shared/translations.js', 'portfolioFrench')
};
const DICT_FILES: Partial<Record<Lang, string>> = { fr: '/js/shared/translations.js' };

const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();
// Words that stay the same in every language (names, tools, file names, symbols).
const KEEP = /^(?:[\d\s\W_]+|[A-Z][\w.+#-]*(?:\s[A-Z][\w.+#-]*)*|[\w.-]+\.(?:md|log|pdf|py|js|html)|~\/.*|\$.*|EN|FR)$/;
const missing: Record<Lang, Map<string, Set<string>>> = { en: new Map(), fr: new Map() };

function translate(text: string, lang: Lang, page: string): string {
    if (lang === 'en') return text;
    const key = normalize(text);
    if (!key) return text;
    const found = DICTS[lang][key];
    if (found !== undefined) {
        const lead = text.match(/^\s*/)?.[0] ?? '';
        const trail = text.match(/\s*$/)?.[0] ?? '';
        return lead + found + trail;
    }
    if (/[A-Za-z]{2}/.test(key) && !KEEP.test(key)) {
        const list = missing[lang].get(key) ?? new Set<string>();
        list.add(page);
        missing[lang].set(key, list);
    }
    return text;
}

// ---------- Links ----------

const PAGE_FILES = new Set(Object.values(PAGES).map(page => page.file));
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\/)/i;

function localLink(value: string, lang: Lang): string {
    if (!value || EXTERNAL.test(value)) return value;
    const match = value.match(/^([^?#]*)(.*)$/);
    const path = match?.[1] ?? '';
    const rest = match?.[2] ?? '';
    if (PAGE_FILES.has(path)) return `/${lang}/${path === 'index.html' ? '' : path}${rest}`;
    return `/${path}${rest}`;
}

// ---------- Head ----------

const IMAGE = `${SITE}/assets/zaid-hsaine.jpg`;
// The 1200 x 630 card shown when a page is shared (LinkedIn, X, WhatsApp...).
const SOCIAL_IMAGE = `${SITE}/assets/og-zaid-hsaine.jpg`;
const SOCIAL_ALT: Record<Lang, string> = {
    en: 'Zaid Hsaine, cybersecurity and software development student, open to an alternance from 2027',
    fr: 'Zaid Hsaine, étudiant en cybersécurité et développement logiciel, ouvert à une alternance dès 2027'
};
const EMAIL = 'hsainezaid@gmail.com';
const PERSON_ID = `${SITE}/#person`;
const WEBSITE_ID = `${SITE}/#website`;
const escapeAttr = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const PERSON_DESCRIPTION: Record<Lang, string> = {
    en: 'Computer science student at EMSI, on exchange at EPITECH Paris, working on cybersecurity and software development.',
    fr: 'Étudiant en informatique à l’EMSI, en échange à EPITECH Paris, spécialisé en cybersécurité et développement logiciel.'
};

function structuredData(page: PageId, lang: Lang): object {
    const seo = PAGES[page].text[lang];
    const url = pageUrl(lang, page);
    const person = {
        '@type': 'Person',
        '@id': PERSON_ID,
        name: 'Zaid Hsaine',
        alternateName: ['زيد احساين', 'Hsaine Zaid'],
        url: `${SITE}/`,
        image: IMAGE,
        jobTitle: JOB_TITLE[lang],
        description: PERSON_DESCRIPTION[lang],
        affiliation: [
            { '@type': 'CollegeOrUniversity', name: 'EMSI', address: { '@type': 'PostalAddress', addressLocality: 'Fès', addressCountry: 'MA' } },
            { '@type': 'CollegeOrUniversity', name: 'EPITECH Paris', address: { '@type': 'PostalAddress', addressLocality: 'Paris', addressCountry: 'FR' } }
        ],
        knowsAbout: ['Cybersecurity', 'Network security', 'Intrusion detection', 'Snort', 'Python', 'C', 'Linux', 'Git', 'HTML', 'CSS', 'Embedded systems'],
        alumniOf: [
            { '@type': 'CollegeOrUniversity', name: 'EMSI' },
            { '@type': 'CollegeOrUniversity', name: 'EPITECH Paris' }
        ],
        email: `mailto:${EMAIL}`,
        contactPoint: {
            '@type': 'ContactPoint',
            contactType: 'recruiting',
            email: EMAIL,
            url: pageUrl(lang, 'contact'),
            availableLanguage: ['en', 'fr']
        },
        knowsLanguage: ['en', 'fr', 'ar'],
        sameAs: PROFILES
    };
    const website = {
        '@type': 'WebSite',
        '@id': WEBSITE_ID,
        url: `${SITE}/`,
        name: 'Zaid Hsaine',
        alternateName: ['زيد احساين', 'Zaid Hsaine portfolio'],
        inLanguage: [...LANGS],
        publisher: { '@id': PERSON_ID }
    };
    const webPage: Record<string, unknown> = {
        '@type': page === 'about' || page === 'index' ? ['WebPage', 'ProfilePage'] : page === 'projects' ? ['WebPage', 'CollectionPage'] : 'WebPage',
        '@id': `${url}#webpage`,
        url,
        name: seo.title,
        description: seo.description,
        inLanguage: lang,
        isPartOf: { '@id': WEBSITE_ID },
        about: { '@id': PERSON_ID },
        primaryImageOfPage: { '@type': 'ImageObject', url: IMAGE }
    };
    if (page === 'about' || page === 'index') webPage.mainEntity = { '@id': PERSON_ID };
    const graph: object[] = [website, person, webPage];
    if (page !== 'index') {
        webPage.breadcrumb = { '@id': `${url}#breadcrumb` };
        graph.push({
            '@type': 'BreadcrumbList',
            '@id': `${url}#breadcrumb`,
            itemListElement: [
                { '@type': 'ListItem', position: 1, name: PAGES.index.text[lang].crumb, item: pageUrl(lang, 'index') },
                { '@type': 'ListItem', position: 2, name: seo.crumb, item: url }
            ]
        });
    }
    if (page === 'projects') {
        graph.push({
            '@type': 'ItemList',
            '@id': `${url}#projects`,
            name: seo.crumb,
            itemListElement: seedProjects.map((project, index) => {
                const text = project.text[lang];
                // A project with a GitHub link is published source code.
                const repository = project.links.find(link => /^https:\/\/github\.com\/[^/]+\/[^/]+/.test(link.url))?.url;
                return {
                    '@type': 'ListItem',
                    position: index + 1,
                    item: {
                        '@type': repository ? 'SoftwareSourceCode' : 'CreativeWork',
                        ...(repository ? { codeRepository: repository } : {}),
                        '@id': `${url}#${project.slug}`,
                        url: `${url}#${project.slug}`,
                        name: text.title,
                        description: text.summary,
                        image: `${SITE}/${project.cover}`,
                        keywords: project.stack.join(', '),
                        creator: { '@id': PERSON_ID },
                        inLanguage: lang
                    }
                };
            })
        });
    }
    return { '@context': 'https://schema.org', '@graph': graph };
}

function headTags(page: PageId, lang: Lang): string {
    const { indexable } = PAGES[page];
    const seo = PAGES[page].text[lang];
    const url = pageUrl(lang, page);
    const lines = [
        `<title>${escapeAttr(seo.title)}</title>`,
        `<meta name="description" content="${escapeAttr(seo.description)}" />`,
        `<meta name="robots" content="${indexable ? 'index, follow, max-image-preview:large, max-snippet:-1' : 'noindex, follow'}" />`
    ];
    if (indexable) {
        lines.push(`<link rel="canonical" href="${url}" />`);
        for (const other of LANGS) lines.push(`<link rel="alternate" hreflang="${other}" href="${pageUrl(other, page)}" />`);
        lines.push(`<link rel="alternate" hreflang="x-default" href="${page === 'index' ? `${SITE}/` : pageUrl('en', page)}" />`);
    }
    lines.push(
        `<meta property="og:type" content="${page === 'about' ? 'profile' : 'website'}" />`,
        `<meta property="og:site_name" content="${escapeAttr(NAME[lang])}" />`,
        `<meta property="og:title" content="${escapeAttr(seo.title)}" />`,
        `<meta property="og:description" content="${escapeAttr(seo.description)}" />`,
        `<meta property="og:url" content="${url}" />`,
        `<meta property="og:image" content="${SOCIAL_IMAGE}" />`,
        '<meta property="og:image:width" content="1200" />',
        '<meta property="og:image:height" content="630" />',
        `<meta property="og:image:alt" content="${escapeAttr(SOCIAL_ALT[lang])}" />`,
        `<meta property="og:locale" content="${LOCALES[lang]}" />`,
        ...LANGS.filter(other => other !== lang).map(other => `<meta property="og:locale:alternate" content="${LOCALES[other]}" />`)
    );
    if (page === 'about') {
        lines.push('<meta property="profile:first_name" content="Zaid" />', '<meta property="profile:last_name" content="Hsaine" />');
    }
    lines.push(
        '<meta name="twitter:card" content="summary_large_image" />',
        `<meta name="twitter:title" content="${escapeAttr(seo.title)}" />`,
        `<meta name="twitter:description" content="${escapeAttr(seo.description)}" />`,
        `<meta name="twitter:image" content="${SOCIAL_IMAGE}" />`,
        `<meta name="twitter:image:alt" content="${escapeAttr(SOCIAL_ALT[lang])}" />`,
        `<script type="application/ld+json">${JSON.stringify(structuredData(page, lang))}</script>`
    );
    return lines.map(line => `    ${line}`).join('\n');
}

// ---------- One page in one language ----------

const LANG_LABEL: Record<Lang, string> = { en: 'English', fr: 'Français' };
// theme-init.js without its comments, written into each page's <head>.
const THEME_INIT = read('public/js/shared/theme-init.js').replace(/^\s*\/\/.*$/gm, '').replace(/\s+/g, ' ').trim();

function buildPage(page: PageId, lang: Lang): string {
    const source = read(`src/pages/${PAGES[page].file}`);
    const { document } = parseHTML(source);
    const html = document.documentElement;
    html.setAttribute('lang', lang);
    html.removeAttribute('dir');

    // Head: drop the hand-written SEO tags, then write the generated ones.
    for (const selector of ['title', 'meta[name="description"]', 'meta[name="robots"]', 'link[rel="canonical"]', 'link[rel="alternate"]',
        'meta[property^="og:"]', 'meta[property^="profile:"]', 'meta[name^="twitter:"]', 'script[type="application/ld+json"]']) {
        for (const element of document.querySelectorAll(selector)) element.remove();
    }
    // The old in-page text switcher is replaced by real pages.
    for (const script of document.querySelectorAll('script[src]')) {
        const src = script.getAttribute('src') ?? '';
        if (/^\/?js\/shared\/(?:translations|language)\.js/.test(src)) script.remove();
    }
    const themeInit = document.querySelector('script[src*="theme-init.js"]');
    const runtime = document.createElement('div');
    runtime.innerHTML = (DICT_FILES[lang] ? `<script src="${DICT_FILES[lang]}?v=i18n-3" defer></script>` : '') + '<script src="/js/shared/i18n.js?v=i18n-3" defer></script>';
    if (themeInit) {
        themeInit.after(...runtime.childNodes);
        // The theme script is tiny and must run before the styles: put it in the page
        // instead of making the browser fetch it first.
        const inline = document.createElement('script');
        inline.textContent = THEME_INIT;
        themeInit.replaceWith(inline);
    }

    // Text and labels. The parser splits text at entities such as &amp;: merge the
    // pieces first, so "Systems & tools" is looked up as one text, as in a browser.
    document.body.normalize();
    const walker = document.createTreeWalker(document.body, 4 /* SHOW_TEXT */);
    const texts: (typeof walker.currentNode)[] = [];
    while (walker.nextNode()) texts.push(walker.currentNode);
    for (const node of texts) {
        if (node.parentElement?.closest('script, style')) continue;
        node.nodeValue = translate(node.nodeValue ?? '', lang, page);
    }
    for (const element of document.querySelectorAll('[aria-label], [placeholder], [alt], [title]')) {
        for (const name of ['aria-label', 'placeholder', 'alt', 'title']) {
            const value = element.getAttribute(name);
            if (value) element.setAttribute(name, translate(value, lang, page));
        }
    }

    // Links and assets.
    for (const element of document.querySelectorAll('[href], [src]')) {
        for (const name of ['href', 'src']) {
            const value = element.getAttribute(name);
            if (value !== null) element.setAttribute(name, localLink(value, lang));
        }
    }
    // After the contact form, go back to the thank-you page in the same language.
    const next = document.querySelector('input[name="_next"]');
    if (next) next.setAttribute('value', `${SITE}/${lang}/thanks.html`);

    // Language switcher: the same page in each language.
    // A <div role="group">, not a <nav>: the header styles every <nav> as the main menu.
    const switcher = document.createElement('div');
    switcher.className = 'language-toggle language-switch';
    switcher.setAttribute('role', 'group');
    switcher.setAttribute('aria-label', translate('Language', lang, page));
    for (const other of LANGS) {
        const link = document.createElement('a');
        link.className = 'language-option';
        link.dataset.language = other;
        link.setAttribute('href', `/${other}/${page === 'index' ? '' : PAGES[page].file}`);
        link.setAttribute('hreflang', other);
        link.setAttribute('lang', other);
        link.setAttribute('title', LANG_LABEL[other]);
        link.setAttribute('aria-label', LANG_LABEL[other]);
        if (other === lang) link.setAttribute('aria-current', 'true');
        link.textContent = other.toUpperCase();
        switcher.append(link);
    }
    for (const toggle of document.querySelectorAll('.language-toggle')) toggle.replaceWith(switcher.cloneNode(true));

    let output = '<!doctype html>\n' + html.outerHTML;
    output = output.replace(/(<meta name="viewport"[^>]*>)/, `$1\n${headTags(page, lang)}`);
    return output;
}

// ---------- Site-wide files ----------

function languageChooser(): string {
    const links = LANGS.map(lang => `<a href="/${lang}/" hreflang="${lang}" lang="${lang}">${LANG_LABEL[lang]}</a>`).join('\n            ');
    const alternates = LANGS.map(lang => `<link rel="alternate" hreflang="${lang}" href="${pageUrl(lang, 'index')}" />`).join('\n    ');
    return `<!doctype html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Zaid Hsaine | Portfolio in English and French</title>
    <meta name="description" content="Zaid Hsaine, cybersecurity and software development student. Choose your language: English or Français. Portfolio en français et en anglais." />
    <link rel="canonical" href="${SITE}/" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Zaid Hsaine" />
    <meta property="og:title" content="Zaid Hsaine | Portfolio in English and French" />
    <meta property="og:description" content="Cybersecurity and software development student. Portfolio in English and French." />
    <meta property="og:url" content="${SITE}/" />
    <meta property="og:image" content="${SOCIAL_IMAGE}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escapeAttr(SOCIAL_ALT.en)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:image" content="${SOCIAL_IMAGE}" />
    ${alternates}
    <link rel="alternate" hreflang="x-default" href="${SITE}/" />
    <meta name="theme-color" content="#080d1b" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg?v=zh-3" />
    <script>
        // Opens the site in the visitor's language: their last choice, else the browser's.
        (function () {
            var langs = ['en', 'fr'], choice = null;
            try { choice = localStorage.getItem('portfolio-language'); } catch (e) {}
            if (langs.indexOf(choice) < 0) {
                var wanted = (navigator.languages || [navigator.language || 'en']).map(function (l) { return String(l).slice(0, 2).toLowerCase(); });
                choice = wanted.filter(function (l) { return langs.indexOf(l) >= 0; })[0] || 'en';
            }
            location.replace('/' + choice + '/' + location.hash);
        })();
    </script>
    <style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#080d1b;color:#edf3ff;font:16px/1.6 system-ui,sans-serif}a{color:#63ead3;margin:0 10px}</style>
</head>
<body>
    <main>
        <h1>Zaid Hsaine</h1>
        <p>
            ${links}
        </p>
    </main>
</body>
</html>
`;
}

/** The old addresses (/about.html…) move to /en/… and keep any #anchor. */
function redirectPage(file: string): string {
    const target = `/en/${file === 'index.html' ? '' : file}`;
    return `<!doctype html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <title>Zaid Hsaine</title>
    <link rel="canonical" href="${SITE}${target}" />
    <meta name="robots" content="noindex, follow" />
    <meta http-equiv="refresh" content="0; url=${target}" />
    <script>
        (function () {
            var choice = 'en';
            try { if (['en', 'fr'].indexOf(localStorage.getItem('portfolio-language')) >= 0) choice = localStorage.getItem('portfolio-language'); } catch (e) {}
            location.replace('/' + choice + '/${file === 'index.html' ? '' : file}' + location.hash);
        })();
    </script>
</head>
<body><a href="${target}">Zaid Hsaine</a></body>
</html>
`;
}

function sitemap(): string {
    const today = new Date().toISOString().slice(0, 10);
    const urls: string[] = [];
    for (const [id, page] of Object.entries(PAGES) as [PageId, (typeof PAGES)[PageId]][]) {
        if (!page.indexable) continue;
        for (const lang of LANGS) {
            const alternates = LANGS.map(other => `    <xhtml:link rel="alternate" hreflang="${other}" href="${pageUrl(other, id)}"/>`);
            alternates.push(`    <xhtml:link rel="alternate" hreflang="x-default" href="${id === 'index' ? `${SITE}/` : pageUrl('en', id)}"/>`);
            urls.push(`  <url>\n    <loc>${pageUrl(lang, id)}</loc>\n    <lastmod>${today}</lastmod>\n${alternates.join('\n')}\n  </url>`);
        }
    }
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`;
}

const ROBOTS = `User-agent: *
Allow: /
Disallow: /api/

Sitemap: ${SITE}/sitemap.xml
`;

// ---------- Build and check ----------

const problems: string[] = [];
const built = new Map<string, string>();

for (const id of Object.keys(PAGES) as PageId[]) {
    for (const lang of LANGS) {
        const html = buildPage(id, lang);
        const path = `${lang}/${PAGES[id].file}`;
        built.set(path, html);
        write(path, html);
    }
}
write('index.html', languageChooser());
for (const id of ['about', 'skills', 'projects', 'contact', 'thanks'] as PageId[]) write(PAGES[id].file, redirectPage(PAGES[id].file));
// Hosts show /404.html for unknown addresses: the English one, with links to every language.
write('404.html', (built.get('en/404.html') ?? '').replace('</main>', `<p class="lang-links">${LANGS.map(lang => `<a href="/${lang}/" hreflang="${lang}" lang="${lang}">${LANG_LABEL[lang]}</a>`).join(' · ')}</p></main>`));
write('sitemap.xml', sitemap());
write('robots.txt', ROBOTS);

// Checks: every generated page has its tags, valid JSON-LD, one h1, and only links that exist.
for (const [path, html] of built) {
    const { document } = parseHTML(html);
    const id = (Object.keys(PAGES) as PageId[]).find(key => path.endsWith(`/${PAGES[key].file}`)) ?? 'index';
    if (document.querySelectorAll('h1').length !== 1) problems.push(`${path}: ${document.querySelectorAll('h1').length} <h1> (expected 1)`);
    if (!document.querySelector('title')?.textContent) problems.push(`${path}: no title`);
    if (!document.querySelector('meta[name="description"]')) problems.push(`${path}: no description`);
    if (PAGES[id].indexable && document.querySelectorAll('link[hreflang]').length !== LANGS.length + 1) problems.push(`${path}: hreflang links missing`);
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
        try { JSON.parse(script.textContent ?? ''); } catch { problems.push(`${path}: invalid JSON-LD`); }
    }
    for (const element of document.querySelectorAll('a[href]')) {
        const href = element.getAttribute('href') ?? '';
        const match = href.match(/^\/(en|fr)\/([^?#]*)/);
        if (match && match[2] && !PAGE_FILES.has(match[2])) problems.push(`${path}: broken link ${href}`);
        if (/^[^/#a-z]/i.test(href) && !/^(?:https?|mailto|tel):/i.test(href)) problems.push(`${path}: relative link ${href}`);
    }
}

for (const lang of ['fr'] as const) {
    const count = missing[lang].size;
    if (count) console.log(`${lang.toUpperCase()}: ${count} text(s) without a translation${process.argv.includes('--report') ? ':' : ' (run with --report to list them)'}`);
    if (process.argv.includes('--report')) for (const [text, pages] of missing[lang]) console.log(`  [${[...pages].join(', ')}] ${text}`);
}
if (problems.length) {
    console.error(`Build finished with ${problems.length} problem(s):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
}
console.log(`Built ${built.size} pages (${LANGS.join(', ')}), the language chooser, redirects, 404, sitemap.xml and robots.txt.`);

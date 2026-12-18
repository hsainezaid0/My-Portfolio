// Language helpers shared by the page scripts. Each language has its own pages
// (/en/, /fr/), already translated in the HTML; this file only helps the
// scripts with text they create themselves.
// - portfolioLang: the page language ('en' or 'fr').
// - portfolioT(english): the same text in the page language (from translations.js,
//   French only), or the English text when there is no translation.
// - portfolioHref('projects.html#snort'): a link to that page in the same language.
// It also remembers the language, so / and the old addresses open it next time.
(() => {
    const lang = document.documentElement.lang === 'fr' ? 'fr' : 'en';
    const dictionary = lang === 'fr' ? window.portfolioFrench : null;
    const PAGES = ['index.html', 'about.html', 'skills.html', 'projects.html', 'contact.html', 'thanks.html', '404.html'];

    window.portfolioLang = lang;
    window.portfolioT = text => (dictionary && dictionary[text]) || text;
    window.portfolioHref = target => {
        const match = String(target).match(/^([^?#]*)(.*)$/);
        const path = match ? match[1] : '';
        const rest = match ? match[2] : '';
        if (!PAGES.includes(path)) return target;
        return `/${lang}/${path === 'index.html' ? '' : path}${rest}`;
    };

    try { localStorage.setItem('portfolio-language', lang); } catch { /* private mode */ }
    document.addEventListener('click', event => {
        const link = event.target.closest && event.target.closest('.language-switch a[hreflang]');
        if (!link) return;
        try { localStorage.setItem('portfolio-language', link.getAttribute('hreflang')); } catch { /* private mode */ }
        // Keep the #anchor when changing language (projects.html#snort -> /fr/projects.html#snort).
        if (location.hash && !link.hash) link.hash = location.hash;
    });
})();

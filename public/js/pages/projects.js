// Project cards on the Projects page and the home page.
// - The cards written in the HTML always work (static hosting, no JavaScript).
// - When the API is there (npm run dev, or online on Vercel), the cards are rebuilt
//   from /api/projects, so edits made in the admin show up without touching the HTML.
//   The home page shows the featured projects (three at most).
// - Filters show one category at a time; the search box filters by name or technology.
// - A click anywhere on a card opens its preview in a dialog; projects.html#snort
//   opens that preview directly.
(() => {
    const grid = document.querySelector('.projects-grid');
    if (!grid) return;
    const isHome = Boolean(grid.closest('.featured-work'));
    const filters = [...document.querySelectorAll('.project-filters [data-filter]')];
    const search = document.querySelector('.project-search input');
    const empty = document.querySelector('.projects-empty');
    let category = 'all';
    let projects = null;

    const lang = () => (document.documentElement.lang === 'fr' ? 'fr' : 'en');
    const t = text => (window.portfolioT ? window.portfolioT(text) : text);
    const CATEGORY = { security: 'Security', web: 'Web', embedded: 'Embedded', apps: 'Apps' };
    const STATUS = { finished: 'Finished', live: 'Live', in_progress: 'In progress' };
    const STATE_CLASS = { finished: 'is-finished', live: 'is-live', in_progress: 'is-progress' };

    const tiles = () => [...grid.querySelectorAll('.project-tile')];

    // ---------- Filters and search ----------

    function searchText(tile) {
        return ['h3', '.tile-body > p', '.tile-tags', '.preview-stack']
            .map(selector => tile.querySelector(selector)?.textContent || '')
            .join(' ')
            .toLowerCase();
    }

    function show(next = category) {
        category = next;
        const needle = search ? search.value.trim().toLowerCase() : '';
        let shown = 0;
        filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === category)));
        tiles().forEach((tile, index) => {
            const visible = (category === 'all' || tile.dataset.category === category) && (!needle || searchText(tile).includes(needle));
            tile.hidden = !visible;
            tile.classList.remove('is-entering');
            if (!visible) return;
            shown++;
            tile.classList.add('scroll-reveal', 'is-revealed');
            tile.style.setProperty('--reveal-delay', '0ms');
            void tile.offsetWidth;
            tile.querySelector('article').style.animationDelay = `${index % 3 * 60}ms`;
            tile.classList.add('is-entering');
        });
        if (empty) empty.hidden = shown > 0;
    }

    function updateCounts() {
        filters.forEach(button => {
            const count = button.querySelector('.filter-count');
            if (!count) return;
            const key = button.dataset.filter;
            count.textContent = tiles().filter(tile => key === 'all' || tile.dataset.category === key).length;
        });
    }

    filters.forEach(button => button.addEventListener('click', () => show(button.dataset.filter)));
    if (search) search.addEventListener('input', () => show());

    // ---------- Preview dialogs (event delegation, so rebuilt cards work too) ----------

    function open(tile) {
        const dialog = tile.querySelector('dialog');
        if (!dialog || dialog.open || typeof dialog.showModal !== 'function') return;
        dialog.showModal();
        const body = dialog.querySelector('.preview-body');
        if (body) body.scrollTop = 0;
    }

    grid.addEventListener('click', event => {
        const tile = event.target.closest('.project-tile');
        if (!tile) return;
        const dialog = tile.querySelector('dialog');
        if (event.target.closest('.tile-open')) return open(tile);
        if (event.target.closest('.preview-close')) return dialog.close();
        // A click on the dark area around the preview closes it.
        if (event.target === dialog) dialog.close();
    });

    grid.addEventListener('close', event => {
        const tile = event.target.closest('.project-tile');
        // Remove "#snort" from the address without adding a history entry.
        if (tile && location.hash === '#' + tile.id) history.replaceState(null, '', location.pathname + location.search);
    }, true);

    // Older browsers without <dialog>: the open button would do nothing, so hide it.
    function hideUnsupported() {
        tiles().forEach(tile => {
            const dialog = tile.querySelector('dialog');
            const button = tile.querySelector('.tile-open');
            if (dialog && button && typeof dialog.showModal !== 'function') button.hidden = true;
        });
    }

    function openFromAddress() {
        const slug = decodeURIComponent(location.hash.slice(1));
        const tile = tiles().find(item => item.id && item.id === slug);
        if (!tile) return;
        if (search) search.value = '';
        show('all');
        open(tile);
    }

    // ---------- Cards rebuilt from the API ----------

    function el(tag, props = {}, ...children) {
        const node = document.createElement(tag);
        for (const [key, value] of Object.entries(props)) {
            if (key === 'class') node.className = value;
            else if (value !== undefined && value !== null && value !== false) node.setAttribute(key, value === true ? '' : value);
        }
        for (const child of children.flat()) if (child !== null && child !== undefined && child !== false) node.append(child);
        return node;
    }

    const closeIcon = () => {
        const wrap = document.createElement('span');
        wrap.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>';
        return wrap.firstChild;
    };

    function cover(project, text, withStatus) {
        return el('div', { class: 'tile-cover' },
            project.cover ? el('img', { src: '/' + project.cover, alt: text.coverAlt, width: '800', height: '500', loading: withStatus ? null : 'lazy' }) : null,
            el('span', { class: 'tile-badge' }, t(CATEGORY[project.category])),
            withStatus ? el('span', { class: `tile-badge tile-status${project.status === 'in_progress' ? ' is-progress' : ''}` }, t(STATUS[project.status])) : null);
    }

    function card(project) {
        const text = project.text[lang()] || project.text.en;
        const previewId = `preview-${project.slug}`;
        return el('li', { class: 'project-tile', id: project.slug, 'data-category': project.category },
            el('article', {},
                cover(project, text, false),
                el('div', { class: 'tile-body' },
                    el('div', { class: 'tile-title' },
                        el('h3', {}, el('button', { class: 'tile-open', type: 'button', 'aria-haspopup': 'dialog' }, text.title)),
                        el('span', { class: 'tile-arrow', 'aria-hidden': 'true' }, '↗')),
                    el('p', {}, text.summary),
                    el('div', { class: 'tile-meta' },
                        el('span', { class: `tile-state ${STATE_CLASS[project.status]}` },
                            project.status === 'live' ? el('span', { class: 'tile-state-dot', 'aria-hidden': 'true' }) : null,
                            t(STATUS[project.status])),
                        el('ul', { class: 'tile-tags', 'aria-label': t('Technologies used') },
                            project.stack.slice(0, 3).map(item => el('li', {}, item)))))),
            el('dialog', { class: 'project-preview', 'aria-labelledby': previewId },
                el('div', { class: 'preview-top' },
                    cover(project, text, true),
                    el('button', { class: 'preview-close', type: 'button', 'aria-label': t('Close preview') }, closeIcon())),
                el('div', { class: 'preview-body' },
                    el('p', { class: 'preview-stack' }, project.stack.join(' / ')),
                    el('p', { class: 'preview-title', id: previewId }, text.title),
                    el('p', { class: 'preview-summary' }, text.summary),
                    text.details.length ? el('dl', { class: 'preview-details' },
                        text.details.map(detail => el('div', {}, el('dt', {}, detail.label), el('dd', {}, detail.text)))) : null,
                    project.links.map(link => el('a', { class: 'button', href: link.url, target: '_blank', rel: 'noopener noreferrer' },
                        `${link.label[lang()] || link.label.en} ↗`)))));
    }

    function render() {
        const list = isHome ? projects.filter(project => project.featured).slice(0, 3) : projects;
        if (!list.length) return;
        grid.replaceChildren(...list.map(card));
        hideUnsupported();
        updateCounts();
        show();
    }

    async function loadFromApi() {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        try {
            const response = await fetch('/api/projects', { signal: controller.signal, headers: { Accept: 'application/json' } });
            if (!response.ok || !(response.headers.get('content-type') || '').includes('application/json')) return;
            const data = await response.json();
            if (!Array.isArray(data.projects) || !data.projects.length) return;
            projects = data.projects;
            render();
            openFromAddress();
        } catch {
            // No API (static hosting) or a slow network: the cards from the HTML stay.
        } finally {
            clearTimeout(timer);
        }
    }

    document.addEventListener('portfolio:languagechange', () => { if (projects) render(); });
    addEventListener('hashchange', openFromAddress);

    hideUnsupported();
    openFromAddress();
    loadFromApi();
})();

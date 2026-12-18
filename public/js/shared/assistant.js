// "Ask about Zaid": a small chat panel that answers questions from this site's
// own content through /api/assistant (a language model, called from the server). The panel only
// appears when the API answers (npm run dev, or online on Vercel); on static
// hosting the button is never shown.
(() => {
    const TEXT = {
        en: {
            open: 'Ask about Zaid', title: 'Ask about Zaid', close: 'Close the assistant',
            intro: 'Hi! I answer questions about Zaid using only what this site says: his studies, skills, projects and availability.',
            placeholder: 'Ask a question…', send: 'Send', note: 'AI answers can be wrong. For anything important, write to Zaid.',
            thinking: 'Thinking…', suggestions: ['What is Zaid looking for?', 'Which projects show his security skills?', 'What does he know about Linux?'],
            unavailable: "The assistant isn't turned on yet. You can write to Zaid through the contact page.",
            limited: 'You asked a lot of questions in a short time. Please try again a bit later.',
            busy: 'The assistant is busy right now. Please try again in a minute.',
            failed: 'Something went wrong. Please try again.',
            tabChat: 'Chat', tabFacts: 'Quick facts', tabsLabel: 'Assistant view',
            facts: [
                ['Studies', 'EMSI (Fes), on exchange at EPITECH Paris'],
                ['Focus', 'Cybersecurity and software development'],
                ['Looking for', 'A cybersecurity alternance from 2027'],
                ['Based in', 'Paris, France']
            ],
            linksTitle: 'Reach Zaid',
            links: [['Contact page', 'contact.html'], ['Online CV', 'https://hsainezaid0.github.io/CV---RESUME/'],
                ['LinkedIn', 'https://www.linkedin.com/in/hsainezaid-/'], ['GitHub', 'https://github.com/hsainezaid0']],
            pages: { contact: 'contact page', projects: 'projects', skills: 'skills', about: 'about page', index: 'home page' }
        },
        fr: {
            open: 'Questions sur Zaid', title: 'Questions sur Zaid', close: "Fermer l'assistant",
            intro: "Bonjour ! Je réponds aux questions sur Zaid uniquement à partir de ce site : ses études, compétences, projets et disponibilités.",
            placeholder: 'Posez une question…', send: 'Envoyer', note: "Les réponses de l'IA peuvent se tromper. Pour l'essentiel, écrivez à Zaid.",
            thinking: 'Réflexion…', suggestions: ['Que recherche Zaid ?', 'Quels projets montrent ses compétences en sécurité ?', 'Que sait-il faire sous Linux ?'],
            unavailable: "L'assistant n'est pas encore activé. Vous pouvez écrire à Zaid depuis la page contact.",
            limited: 'Vous avez posé beaucoup de questions en peu de temps. Réessayez un peu plus tard.',
            busy: "L'assistant est occupé. Réessayez dans une minute.",
            failed: "Une erreur s'est produite. Réessayez.",
            tabChat: 'Discussion', tabFacts: "L'essentiel", tabsLabel: "Vue de l'assistant",
            facts: [
                ['Études', 'EMSI (Fès), en échange à EPITECH Paris'],
                ['Domaine', 'Cybersécurité et développement logiciel'],
                ['Recherche', 'Une alternance en cybersécurité dès 2027'],
                ['Basé à', 'Paris, France']
            ],
            linksTitle: 'Contacter Zaid',
            links: [['Page contact', 'contact.html'], ['CV en ligne', 'https://hsainezaid0.github.io/CV---RESUME/'],
                ['LinkedIn', 'https://www.linkedin.com/in/hsainezaid-/'], ['GitHub', 'https://github.com/hsainezaid0']],
            pages: { contact: 'page contact', projects: 'projets', skills: 'compétences', about: 'page à propos', index: "page d'accueil" }
        }
    };
    // Links to the site's pages stay in the visitor's language (/fr/contact.html…).
    const pageHref = path => (window.portfolioHref ? window.portfolioHref(path.replace(/^\/(?:(?:en|fr)\/)?/, '')) : path);
    // A readable label for a bare page path the model wrote, e.g. "/contact.html" -> "contact page".
    function pageLabel(path) {
        const name = (path.match(/([a-z0-9-]+)\.html/) || [])[1] || 'index';
        const hash = (path.match(/#([a-z0-9-]+)/) || [])[1];
        return hash ? `${TEXT[lang()].pages.projects} › ${hash}` : TEXT[lang()].pages[name] || path;
    }
    const lang = () => (document.documentElement.lang === 'fr' ? 'fr' : 'en');
    const t = key => TEXT[lang()][key];
    const history = [];
    let busy = false;

    // ---------- Safe, minimal markdown (bold, links, bullet lists) ----------

    function escape(text) {
        return text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
    }

    const PAGE_PATH = '\\/(?:(?:en|fr)\\/)?[a-z0-9-]+\\.html(?:#[a-z0-9-]+)?';

    function inline(text) {
        return escape(text)
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/\[([^\]]+)\]\(((?:\/|https:\/\/|#)[^\s)]+)\)/g, (match, label, url) => {
                // "#snort" from the model means a project: send it to the Projects page.
                if (url.startsWith('#')) url = `/projects.html${url}`;
                const external = url.startsWith('https://');
                // "[/contact.html](/contact.html)": show "contact page", not the path.
                if (new RegExp(`^${PAGE_PATH}$`).test(label)) label = pageLabel(label);
                return `<a href="${external ? url : pageHref(url)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${label}</a>`;
            })
            // "[/contact.html]" (a path in square brackets) and bare paths become readable links.
            .replace(new RegExp(`\\[(${PAGE_PATH})\\]`, 'g'), (match, path) => `<a href="${pageHref(path)}">${pageLabel(path)}</a>`)
            .replace(new RegExp(`(^|[\\s(])(${PAGE_PATH})(?![^<]*<\\/a>)`, 'g'), (match, before, path) => `${before}<a href="${pageHref(path)}">${pageLabel(path)}</a>`)
            // "the contact page <a>contact page</a>": keep the words once, as the link.
            .replace(/([^\s<>]+ [^\s<>]+) <a href="([^"]+)">([^<]+)<\/a>/g, (match, words, href, label) =>
                (words.toLowerCase() === label.toLowerCase() ? `<a href="${href}">${words}</a>` : match));
    }

    function markdown(text) {
        const blocks = [];
        let list = null;
        for (const line of text.split('\n')) {
            const item = line.match(/^\s*[-*•]\s+(.*)/);
            if (item) {
                list ??= [];
                list.push(`<li>${inline(item[1])}</li>`);
                continue;
            }
            if (list) { blocks.push(`<ul>${list.join('')}</ul>`); list = null; }
            if (line.trim()) blocks.push(`<p>${inline(line)}</p>`);
        }
        if (list) blocks.push(`<ul>${list.join('')}</ul>`);
        return blocks.join('');
    }

    // ---------- Panel ----------

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'assistant-launch';
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', 'assistant-panel');
    button.hidden = true;
    button.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 20l1.3-3.9A9 8 0 1 1 7.7 19L3 20"/></svg><span></span>';

    const panel = document.createElement('section');
    panel.id = 'assistant-panel';
    panel.className = 'assistant-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-labelledby', 'assistant-title');
    panel.innerHTML = `
        <header class="assistant-head">
            <p class="assistant-title" id="assistant-title"><span class="assistant-dot" aria-hidden="true"></span><span></span></p>
            <button type="button" class="assistant-close"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        </header>
        <div class="assistant-tabs" role="tablist">
            <button type="button" role="tab" id="assistant-tab-chat" aria-controls="assistant-view-chat" aria-selected="true" data-view="chat"></button>
            <button type="button" role="tab" id="assistant-tab-facts" aria-controls="assistant-view-facts" aria-selected="false" data-view="facts" tabindex="-1"></button>
        </div>
        <div class="assistant-view" id="assistant-view-chat" role="tabpanel" aria-labelledby="assistant-tab-chat">
            <div class="assistant-log" aria-live="polite"></div>
            <div class="assistant-suggestions"></div>
            <form class="assistant-form">
                <label class="visually-hidden" for="assistant-input"></label>
                <textarea id="assistant-input" rows="1" maxlength="1000" required></textarea>
                <button type="submit" class="assistant-send"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg><span class="visually-hidden"></span></button>
            </form>
            <p class="assistant-note"></p>
        </div>
        <div class="assistant-view assistant-facts" id="assistant-view-facts" role="tabpanel" aria-labelledby="assistant-tab-facts" hidden></div>`;

    const log = panel.querySelector('.assistant-log');
    const form = panel.querySelector('.assistant-form');
    const input = panel.querySelector('#assistant-input');
    const suggestions = panel.querySelector('.assistant-suggestions');
    const tabs = [...panel.querySelectorAll('.assistant-tabs [role="tab"]')];
    const facts = panel.querySelector('.assistant-facts');

    function showView(view) {
        tabs.forEach(tab => {
            const on = tab.dataset.view === view;
            tab.setAttribute('aria-selected', String(on));
            tab.tabIndex = on ? 0 : -1;
            panel.querySelector(`#${tab.getAttribute('aria-controls')}`).hidden = !on;
        });
        if (view === 'chat') input.focus();
    }

    // "Quick facts": a grouped list like the iOS Settings app, built with DOM nodes (no HTML strings).
    function renderFacts() {
        const group = (rows, title) => {
            const box = document.createElement('div');
            box.className = 'assistant-group';
            if (title) {
                const heading = document.createElement('p');
                heading.className = 'assistant-group-title';
                heading.textContent = title;
                facts.append(heading);
            }
            rows.forEach(row => box.append(row));
            facts.append(box);
        };
        facts.replaceChildren();
        group(t('facts').map(([label, value]) => {
            const row = document.createElement('div');
            row.className = 'assistant-fact';
            const name = document.createElement('span');
            name.textContent = label;
            const text = document.createElement('strong');
            text.textContent = value;
            row.append(name, text);
            return row;
        }));
        group(t('links').map(([label, url]) => {
            const link = document.createElement('a');
            link.className = 'assistant-fact is-link';
            const external = url.startsWith('https://');
            link.href = external ? url : pageHref(url);
            if (external) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
            link.textContent = label;
            const chevron = document.createElement('span');
            chevron.setAttribute('aria-hidden', 'true');
            chevron.textContent = external ? '↗' : '›';
            link.append(chevron);
            return link;
        }), t('linksTitle'));
    }

    function bubble(role, html) {
        const node = document.createElement('div');
        node.className = `assistant-msg is-${role}`;
        node.innerHTML = html;
        log.append(node);
        log.scrollTop = log.scrollHeight;
        return node;
    }

    function labels() {
        button.querySelector('span').textContent = t('open');
        button.setAttribute('aria-label', t('open'));
        panel.querySelector('.assistant-title span:last-child').textContent = t('title');
        panel.querySelector('.assistant-close').setAttribute('aria-label', t('close'));
        panel.querySelector('label[for="assistant-input"]').textContent = t('placeholder');
        input.placeholder = t('placeholder');
        panel.querySelector('.assistant-send .visually-hidden').textContent = t('send');
        panel.querySelector('.assistant-note').textContent = t('note');
        panel.querySelector('.assistant-tabs').setAttribute('aria-label', t('tabsLabel'));
        tabs[0].textContent = t('tabChat');
        tabs[1].textContent = t('tabFacts');
        renderFacts();
        if (!history.length) {
            log.replaceChildren();
            bubble('assistant', `<p>${escape(t('intro'))}</p>`);
            suggestions.replaceChildren(...t('suggestions').map(text => {
                const chip = document.createElement('button');
                chip.type = 'button';
                chip.textContent = text;
                chip.addEventListener('click', () => ask(text));
                return chip;
            }));
        }
    }

    function toggle(open) {
        panel.hidden = !open;
        button.setAttribute('aria-expanded', String(open));
        button.classList.toggle('is-open', open);
        if (open) input.focus();
        else button.focus();
    }

    async function ask(question) {
        question = question.trim();
        if (!question || busy) return;
        busy = true;
        suggestions.replaceChildren();
        bubble('user', `<p>${escape(question)}</p>`);
        history.push({ role: 'user', content: question });
        input.value = '';
        const answer = bubble('assistant', `<p class="assistant-wait">${escape(t('thinking'))}</p>`);
        let text = '';
        try {
            const response = await fetch('/api/assistant', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ locale: lang(), messages: history.slice(-12) })
            });
            if (!response.ok || !response.body) {
                const data = await response.json().catch(() => ({}));
                const reason = data.error === 'busy' ? 'busy' : response.status === 503 ? 'unavailable' : response.status === 429 ? 'limited' : 'failed';
                throw new Error(reason);
            }
            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                text += decoder.decode(value, { stream: true });
                answer.innerHTML = markdown(text);
                log.scrollTop = log.scrollHeight;
            }
            if (!text.trim()) throw new Error('failed');
            history.push({ role: 'assistant', content: text.slice(0, 4000) });
        } catch (error) {
            history.pop();
            const key = ['unavailable', 'limited', 'busy'].includes(error.message) ? error.message : 'failed';
            answer.innerHTML = `<p>${escape(t(key))}</p>`;
            answer.classList.add('is-error');
        } finally {
            busy = false;
            input.focus();
        }
    }

    tabs.forEach((tab, index) => {
        tab.addEventListener('click', () => showView(tab.dataset.view));
        tab.addEventListener('keydown', event => {
            if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
            const next = tabs[(index + 1) % tabs.length];
            showView(next.dataset.view);
            next.focus();
        });
    });
    button.addEventListener('click', () => toggle(panel.hidden));
    panel.querySelector('.assistant-close').addEventListener('click', () => toggle(false));
    panel.addEventListener('keydown', event => { if (event.key === 'Escape') toggle(false); });
    form.addEventListener('submit', event => { event.preventDefault(); ask(input.value); });
    input.addEventListener('keydown', event => {
        if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); ask(input.value); }
    });
    document.addEventListener('portfolio:languagechange', labels);

    // Show the button only where the assistant is turned on (on this computer it also
    // shows without an API key, so the panel can be tried).
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    fetch('/api/assistant', { headers: { Accept: 'application/json' } })
        .then(response => (response.ok ? response.json() : null))
        .then(status => {
            if (!status || !(status.available || local)) return;
            document.body.append(button, panel);
            labels();
            button.hidden = false;
        })
        .catch(() => {});
})();

// Contact page: the copy button for the email address, and the "Send feedback"
// button, which marks the form as feedback so the message arrives with its own subject.
(() => {
    // --- Copy the email address ---
    const copy = document.querySelector('.reach-copy');
    if (copy) {
        const notice = document.querySelector('.reach-copied span');
        let timer = 0;

        // Older browsers and insecure pages have no clipboard API: copy through a hidden field.
        function legacyCopy(text) {
            const field = document.createElement('textarea');
            field.value = text;
            field.setAttribute('readonly', '');
            field.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
            document.body.append(field);
            field.select();
            let done = false;
            try { done = document.execCommand('copy'); } catch {}
            field.remove();
            return done;
        }

        function copied() {
            copy.classList.add('is-copied');
            if (notice) notice.hidden = false;
            clearTimeout(timer);
            timer = setTimeout(() => {
                copy.classList.remove('is-copied');
                if (notice) notice.hidden = true;
            }, 2000);
        }

        copy.addEventListener('click', async () => {
            const text = copy.dataset.copy;
            try {
                await navigator.clipboard.writeText(text);
                copied();
            } catch {
                // If nothing can copy, the address stays readable right next to the button.
                if (legacyCopy(text)) copied();
            }
        });
    }

    // --- Type of message (Message / Alternance offer / Feedback / Other) ---
    // The chosen type sets the subject of the e-mail and is saved with the message.
    const form = document.querySelector('.message-form');
    const kinds = form ? [...form.querySelectorAll('[data-kind]')] : [];
    const SUBJECTS = {
        contact: "New message from Zaid Hsaine's portfolio",
        alternance: "Alternance offer from Zaid Hsaine's portfolio",
        feedback: "Feedback from Zaid Hsaine's portfolio",
        other: "Other message from Zaid Hsaine's portfolio"
    };
    const TYPES = { contact: 'Message', alternance: 'Alternance offer', feedback: 'Feedback', other: 'Other' };
    let kind = 'contact';

    function setKind(next) {
        kind = SUBJECTS[next] ? next : 'contact';
        kinds.forEach(button => {
            const on = button.dataset.kind === kind;
            button.setAttribute('aria-checked', String(on));
            button.tabIndex = on ? 0 : -1;
        });
        const subject = form.querySelector('input[name="_subject"]');
        const type = form.querySelector('input[name="type"]');
        if (subject) subject.value = SUBJECTS[kind];
        if (type) type.value = TYPES[kind];
    }

    if (form && kinds.length) {
        kinds.forEach(button => button.addEventListener('click', () => setKind(button.dataset.kind)));
        // Arrow keys move between the types, like other radio groups.
        form.querySelector('.message-kind-list').addEventListener('keydown', event => {
            const index = kinds.findIndex(button => button.dataset.kind === kind);
            const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
            if (index < 0 || !step) return;
            event.preventDefault();
            const next = kinds[(index + step + kinds.length) % kinds.length];
            setKind(next.dataset.kind);
            next.focus();
        });
        setKind('contact');
    }

    // --- Save a copy in the admin inbox ---
    // Before the form sends its e-mail through formsubmit.co, the message is also
    // saved by /api/contact. If the API is not there (or slow), the e-mail still goes.
    if (form) {
        let sending = false;
        form.addEventListener('submit', async event => {
            if (sending) return;
            event.preventDefault();
            sending = true;
            const value = name => (form.elements[name] ? form.elements[name].value : '');
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 4000);
            try {
                await fetch('/api/contact', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        name: value('name'), email: value('email'), message: value('message'),
                        honey: value('_honey'), kind,
                        locale: document.documentElement.lang === 'fr' ? 'fr' : 'en'
                    }),
                    keepalive: true,
                    signal: controller.signal
                });
            } catch {
                // Offline API or static hosting: the e-mail below is enough.
            }
            clearTimeout(timer);
            form.submit();
        });
    }

    // --- "Send feedback" in the side card: switches the form to Feedback ---
    const feedbackButton = document.querySelector('.reach-feedback-button');
    if (form && feedbackButton) {
        feedbackButton.addEventListener('click', () => {
            setKind('feedback');
            const first = form.querySelector('#sender-name');
            const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
            form.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
            if (first) first.focus({ preventScroll: true });
        });
    }
})();

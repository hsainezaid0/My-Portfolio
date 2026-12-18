// Admin dashboard (browser side). Compiled to dist/js/admin.js by `npm run build`.
// Owner sign-in, the inbox of contact messages and the project editor.
// Security rules for this file:
// - Everything goes through /api/admin/*, which checks the session on the server.
// - Data from the server is only ever shown as text (textContent / attributes set
//   one by one): there is no innerHTML anywhere, so a message containing HTML or
//   <script> is displayed, never run. The page's Content-Security-Policy also
//   refuses inline scripts.

type Category = 'security' | 'web' | 'embedded' | 'apps';
type Status = 'finished' | 'in_progress' | 'live';
type Lang = 'en' | 'fr';
type Detail = { label: string; text: string };
type ProjectText = { title: string; summary: string; coverAlt: string; details: Detail[] };
type Link = { url: string; label: Record<Lang, string> };
type ProjectData = {
    slug: string;
    category: Category;
    status: Status;
    featured: boolean;
    published: boolean;
    cover: string;
    stack: string[];
    links: Link[];
    text: Record<Lang, ProjectText>;
};
type Project = ProjectData & { id: number; order: number };
type Message = {
    id: number;
    name: string;
    email: string;
    message: string;
    kind: string;
    locale: string;
    created_at: string;
    read_at: string | null;
};
type Panel = 'login' | 'inbox' | 'projects' | 'editor';

// ---------- DOM helpers ----------

function must<T extends Element>(selector: string, root: ParentNode = document): T {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`Missing element: ${selector}`);
    return element;
}
const all = <T extends Element>(selector: string, root: ParentNode = document): T[] => [...root.querySelectorAll<T>(selector)];

type Props = {
    class?: string;
    type?: string;
    href?: string;
    name?: string;
    value?: string;
    rows?: string;
    maxlength?: string;
    required?: boolean;
    disabled?: boolean;
    'aria-label'?: string;
    onclick?: (event: MouseEvent) => void;
};
type Child = Node | string | null | undefined | false;

/** Builds an element. Text children become text nodes: nothing is parsed as HTML. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (props.onclick) (node as HTMLElement).addEventListener('click', props.onclick);
    for (const [key, value] of Object.entries(props) as [keyof Props, Props[keyof Props]][]) {
        if (value === undefined || value === false || key === 'onclick') continue;
        if (key === 'class') node.className = String(value);
        else if (key === 'href') (node as HTMLAnchorElement).href = safeHref(String(value));
        else node.setAttribute(key, value === true ? '' : String(value));
    }
    for (const child of children.flat()) {
        if (child === null || child === undefined || child === false) continue;
        node.append(child);
    }
    return node;
}

/** Only https, http and mailto links: a "javascript:" address can never become a link. */
function safeHref(value: string): string {
    try {
        const url = new URL(value, location.href);
        return ['https:', 'http:', 'mailto:'].includes(url.protocol) ? url.href : '#';
    } catch {
        return '#';
    }
}

function field(root: ParentNode, name: string): HTMLInputElement | HTMLTextAreaElement {
    return must<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`, root);
}

// ---------- State ----------

const status = must<HTMLParagraphElement>('.admin-status');
const panels = new Map<Panel, HTMLElement>(all<HTMLElement>('[data-panel]').map(panel => [panel.dataset.panel as Panel, panel]));
const tabs = must<HTMLElement>('.admin-tabs');
const signOut = must<HTMLButtonElement>('[data-signout]');
const loginForm = must<HTMLFormElement>('[data-login]');
const passwordField = must<HTMLInputElement>('#admin-password');
const codeField = must<HTMLInputElement>('#admin-code');
const codeBox = must<HTMLElement>('[data-code-field]');
let messages: Message[] = [];
let projects: Project[] = [];
let editing: Project | null = null;

const ERRORS: Record<string, string> = {
    wrong_password: 'Wrong password.',
    wrong_credentials: 'Wrong password or code. Codes change every 30 seconds and each one works only once.',
    rate_limited: 'Too many attempts. Wait a few minutes and try again.',
    unauthorized: 'Your session has ended. Sign in again.',
    slug_taken: 'Another project already uses this slug.',
    invalid_input: 'Some fields are missing or too long. Check the form and try again.',
    admin_not_configured: 'The admin is turned off on this server.'
};

function say(text: string, tone: 'info' | 'error' = 'info'): void {
    status.textContent = text;
    status.dataset.tone = tone;
    if (text && tone !== 'error') setTimeout(() => { if (status.textContent === text) status.textContent = ''; }, 3500);
}

async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
    const init: RequestInit = { method: options.method ?? 'GET', credentials: 'same-origin', cache: 'no-store' };
    if (options.body !== undefined) {
        init.headers = { 'Content-Type': 'application/json' };
        init.body = JSON.stringify(options.body);
    }
    const response = await fetch(path, init);
    const data = (await response.json().catch(() => ({}))) as { error?: string } & T;
    if (response.status === 401 && path !== '/api/admin/session') showLogin();
    if (!response.ok) throw new Error((data.error && ERRORS[data.error]) || `Something went wrong (${data.error ?? response.status}).`);
    return data;
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.');

function show(name: Panel): void {
    for (const [key, panel] of panels) panel.hidden = key !== name;
    for (const button of all<HTMLButtonElement>('button', tabs)) {
        const current = button.dataset.view === name || (name === 'editor' && button.dataset.view === 'projects');
        if (current) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
    }
}

function setTwoFactor(on: boolean): void {
    codeBox.hidden = !on;
    codeField.required = on;
}

function showLogin(notConfigured = false): void {
    tabs.hidden = true;
    signOut.hidden = true;
    must<HTMLElement>('[data-not-configured]').hidden = !notConfigured;
    loginForm.hidden = notConfigured;
    messages = [];
    projects = [];
    show('login');
    if (!notConfigured) passwordField.focus();
}

async function showApp(): Promise<void> {
    tabs.hidden = false;
    signOut.hidden = false;
    show('inbox');
    await Promise.all([loadMessages(), loadProjects()]);
}

// ---------- Sign-in ----------

loginForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = must<HTMLButtonElement>('button[type="submit"]', loginForm);
    button.disabled = true;
    try {
        // Copying from a terminal or an app often adds spaces: they are never part of
        // a generated password or a code.
        const body: { password: string; code?: string } = { password: passwordField.value.trim() };
        if (!codeBox.hidden) body.code = codeField.value.replace(/\s/g, '');
        await api('/api/admin/session', { method: 'POST', body });
        say('Signed in.');
        await showApp();
    } catch (error: unknown) {
        say(errorText(error), 'error');
        passwordField.select();
    } finally {
        // The password and code never stay in the page longer than needed.
        passwordField.value = '';
        codeField.value = '';
        button.disabled = false;
    }
});

signOut.addEventListener('click', async () => {
    await api('/api/admin/session', { method: 'DELETE' }).catch(() => undefined);
    say('Signed out.');
    showLogin();
});

tabs.addEventListener('click', event => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-view]');
    if (button?.dataset.view) show(button.dataset.view as Panel);
});

// ---------- Inbox ----------

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const formatDate = (value: string) => dateFormat.format(new Date(value));

async function loadMessages(): Promise<void> {
    messages = (await api<{ messages: Message[] }>('/api/admin/messages')).messages;
    renderMessages();
}

type InboxFilter = 'all' | 'unread' | 'read';
let inboxFilter: InboxFilter = 'all';
let selectedId: number | undefined;

const kindLabel = (kind: string) => (kind === 'alternance' ? 'alternance offer' : kind);

function renderMessages(): void {
    const unread = messages.filter(message => !message.read_at).length;
    const badge = must<HTMLElement>('[data-unread]');
    badge.textContent = String(unread);
    badge.hidden = unread === 0;
    const counts: Record<InboxFilter, number> = { all: messages.length, unread, read: messages.length - unread };
    for (const button of all<HTMLButtonElement>('[data-inbox-filter]')) {
        const key = button.dataset.inboxFilter as InboxFilter;
        button.setAttribute('aria-pressed', String(key === inboxFilter));
        must<HTMLElement>('[data-count]', button).textContent = String(counts[key]);
    }

    const list = must<HTMLUListElement>('[data-messages]');
    const shown = messages.filter(message =>
        inboxFilter === 'all' || (inboxFilter === 'unread' ? !message.read_at : Boolean(message.read_at)));
    if (!shown.length) {
        const empty = !messages.length ? 'No messages yet.' : inboxFilter === 'unread' ? 'No unread messages. All caught up!' : 'No read messages.';
        list.replaceChildren(el('li', { class: 'admin-muted admin-empty' }, empty));
        return;
    }
    list.replaceChildren(...shown.map(message => {
        const isUnread = !message.read_at;
        return el('li', {},
            el('button', {
                type: 'button',
                class: `admin-item ${isUnread ? 'is-unread' : 'is-read'}${message.id === selectedId ? ' is-selected' : ''}`,
                'aria-label': `${isUnread ? 'Unread' : 'Read'} message from ${message.name}`,
                onclick: () => void openMessage(message.id)
            },
            el('span', { class: 'admin-item-top' },
                el('strong', {}, message.name),
                el('time', {}, formatDate(message.created_at))),
            el('span', { class: 'admin-item-text' }, message.message.slice(0, 90)),
            el('span', { class: 'admin-item-tags' },
                isUnread
                    ? el('span', { class: 'admin-chip is-new' }, 'New')
                    : el('span', { class: 'admin-read-mark' }, '✓ Read'),
                message.kind !== 'contact' ? el('span', { class: 'admin-chip is-accent' }, kindLabel(message.kind)) : null)));
    }));
}

for (const button of all<HTMLButtonElement>('[data-inbox-filter]')) {
    button.addEventListener('click', () => {
        inboxFilter = button.dataset.inboxFilter as InboxFilter;
        renderMessages();
    });
}

/** Opens a message; opening an unread message marks it as read. */
async function openMessage(id: number): Promise<void> {
    const message = messages.find(item => item.id === id);
    if (!message) return;
    selectedId = id;
    if (!message.read_at) await setRead(message, true);
    else showMessage(message);
}

function showMessage(message: Message): void {
    renderMessages();
    const subject = encodeURIComponent(message.kind === 'feedback' ? 'Re: your feedback' : message.kind === 'alternance' ? 'Re: your alternance offer' : 'Re: your message');
    const mail = `mailto:${encodeURIComponent(message.email)}`;
    const isUnread = !message.read_at;
    must<HTMLElement>('[data-message]').replaceChildren(
        el('div', { class: 'admin-message-head' },
            el('div', {}, el('h2', {}, message.name), el('a', { href: mail }, message.email)),
            el('time', {}, formatDate(message.created_at))),
        el('p', { class: 'admin-chips' },
            isUnread
                ? el('span', { class: 'admin-chip is-new' }, 'Unread')
                : el('span', { class: 'admin-chip is-read' }, `✓ Read ${formatDate(message.read_at ?? message.created_at)}`),
            el('span', { class: 'admin-chip' }, kindLabel(message.kind)),
            el('span', { class: 'admin-chip' }, message.locale.toUpperCase())),
        el('p', { class: 'admin-message-body' }, message.message),
        el('div', { class: 'admin-actions' },
            el('a', { class: 'admin-primary', href: `${mail}?subject=${subject}` }, 'Reply by e-mail'),
            el('button', { type: 'button', class: 'admin-ghost', onclick: () => void setRead(message, isUnread) },
                isUnread ? 'Mark as read' : 'Mark as unread'),
            el('button', { type: 'button', class: 'admin-danger', onclick: () => void deleteMessage(message) }, 'Delete')));
}

/** Marks read or unread, then shows the message again (without marking it read again). */
async function setRead(message: Message, read: boolean): Promise<void> {
    try {
        const data = await api<{ message: Pick<Message, 'read_at'> }>('/api/admin/messages', { method: 'PATCH', body: { id: message.id, read } });
        message.read_at = data.message.read_at;
        showMessage(message);
        if (!read) say('Marked as unread.');
    } catch (error: unknown) {
        say(errorText(error), 'error');
    }
}

async function deleteMessage(message: Message): Promise<void> {
    if (!confirm(`Delete the message from ${message.name}? This cannot be undone.`)) return;
    try {
        await api(`/api/admin/messages?id=${message.id}`, { method: 'DELETE' });
        messages = messages.filter(item => item.id !== message.id);
        selectedId = undefined;
        renderMessages();
        must<HTMLElement>('[data-message]').replaceChildren(el('p', { class: 'admin-muted' }, 'Message deleted.'));
    } catch (error: unknown) {
        say(errorText(error), 'error');
    }
}

must<HTMLButtonElement>('[data-refresh]').addEventListener('click', () => {
    loadMessages().then(() => say('Inbox updated.')).catch((error: unknown) => say(errorText(error), 'error'));
});

// ---------- Projects ----------

const LABELS: Record<Category | Status, string> = {
    security: 'Security', web: 'Web', embedded: 'Embedded', apps: 'Apps',
    finished: 'Finished', in_progress: 'In progress', live: 'Live'
};

async function loadProjects(): Promise<void> {
    projects = (await api<{ projects: Project[] }>('/api/admin/projects')).projects;
    renderProjects();
}

function renderProjects(): void {
    must<HTMLOListElement>('[data-projects]').replaceChildren(...projects.map((project, index) => el('li', { class: 'admin-card admin-project' },
        el('div', { class: 'admin-order' },
            el('button', { type: 'button', class: 'admin-icon', 'aria-label': `Move ${project.text.en.title} up`, disabled: index === 0, onclick: () => void move(index, -1) }, '↑'),
            el('button', { type: 'button', class: 'admin-icon', 'aria-label': `Move ${project.text.en.title} down`, disabled: index === projects.length - 1, onclick: () => void move(index, 1) }, '↓')),
        el('div', { class: 'admin-project-main' },
            el('strong', {}, project.text.en.title),
            el('span', { class: 'admin-chips' },
                el('span', { class: 'admin-chip' }, LABELS[project.category]),
                el('span', { class: 'admin-chip' }, LABELS[project.status]),
                project.published ? null : el('span', { class: 'admin-chip is-warning' }, 'hidden'),
                project.featured ? el('span', { class: 'admin-chip is-accent' }, 'featured') : null)),
        el('button', { type: 'button', class: 'admin-ghost', onclick: () => openEditor(project) }, 'Edit'))));
}

async function move(index: number, step: -1 | 1): Promise<void> {
    const order = projects.map(project => project.id);
    const other = order[index + step];
    const current = order[index];
    if (other === undefined || current === undefined) return;
    order[index] = other;
    order[index + step] = current;
    try {
        projects = (await api<{ projects: Project[] }>('/api/admin/projects', { method: 'PATCH', body: { order } })).projects;
        renderProjects();
        say('Order saved.');
    } catch (error: unknown) {
        say(errorText(error), 'error');
    }
}

// ---------- Editor ----------

const form = must<HTMLFormElement>('[data-editor]');
const langs: Record<Lang, HTMLFieldSetElement> = {
    en: must<HTMLFieldSetElement>('[data-lang="en"]', form),
    fr: must<HTMLFieldSetElement>('[data-lang="fr"]', form)
};
const formField = <T extends HTMLElement>(name: string) => must<T>(`[name="${name}"]`, form);

const removeRow = (event: MouseEvent) => (event.currentTarget as Element).closest('.admin-row')?.remove();

function detailRow(detail: Detail = { label: '', text: '' }): HTMLDivElement {
    return el('div', { class: 'admin-row' },
        el('label', {}, 'Label', el('input', { name: 'label', value: detail.label, maxlength: '60', required: true })),
        el('label', { class: 'admin-row-wide' }, 'Text', el('textarea', { name: 'text', rows: '3', maxlength: '1500', required: true }, detail.text)),
        el('button', { type: 'button', class: 'admin-icon', 'aria-label': 'Remove this detail', onclick: removeRow }, '×'));
}

function linkRow(link: Link = { url: '', label: { en: '', fr: '' } }): HTMLDivElement {
    return el('div', { class: 'admin-row' },
        el('label', { class: 'admin-row-wide' }, 'URL', el('input', { name: 'url', type: 'url', value: link.url, maxlength: '300', required: true })),
        el('label', {}, 'Label (EN)', el('input', { name: 'label-en', value: link.label.en, maxlength: '60', required: true })),
        el('label', {}, 'Label (FR)', el('input', { name: 'label-fr', value: link.label.fr, maxlength: '60', required: true })),
        el('button', { type: 'button', class: 'admin-icon', 'aria-label': 'Remove this link', onclick: removeRow }, '×'));
}

function emptyProject(): ProjectData {
    const text = (): ProjectText => ({ title: '', summary: '', coverAlt: '', details: [] });
    return {
        slug: '', category: 'web', status: 'in_progress', cover: '', stack: [], links: [],
        published: false, featured: false, text: { en: text(), fr: text() }
    };
}

function openEditor(project: Project | null): void {
    editing = project;
    const data: ProjectData = project ?? emptyProject();
    must<HTMLElement>('#editor-title').textContent = project ? `Edit: ${project.text.en.title}` : 'New project';
    formField<HTMLInputElement>('slug').value = data.slug;
    formField<HTMLSelectElement>('category').value = data.category;
    formField<HTMLSelectElement>('status').value = data.status;
    formField<HTMLInputElement>('cover').value = data.cover;
    formField<HTMLInputElement>('stack').value = data.stack.join(', ');
    formField<HTMLInputElement>('published').checked = data.published;
    formField<HTMLInputElement>('featured').checked = data.featured;
    for (const lang of ['en', 'fr'] as const) {
        const fieldset = langs[lang];
        const text = data.text[lang];
        field(fieldset, 'title').value = text.title;
        field(fieldset, 'summary').value = text.summary;
        field(fieldset, 'coverAlt').value = text.coverAlt;
        must<HTMLElement>('[data-details]', fieldset).replaceChildren(...text.details.map(detail => detailRow(detail)));
    }
    must<HTMLElement>('[data-links]', form).replaceChildren(...data.links.map(link => linkRow(link)));
    must<HTMLButtonElement>('[data-delete-project]').hidden = !project;
    show('editor');
    formField<HTMLInputElement>('slug').focus();
}

function readEditor(): ProjectData {
    const readText = (lang: Lang): ProjectText => {
        const fieldset = langs[lang];
        return {
            title: field(fieldset, 'title').value,
            summary: field(fieldset, 'summary').value,
            coverAlt: field(fieldset, 'coverAlt').value,
            details: all<HTMLElement>('.admin-row', must('[data-details]', fieldset)).map(row => ({
                label: field(row, 'label').value,
                text: field(row, 'text').value
            }))
        };
    };
    return {
        slug: formField<HTMLInputElement>('slug').value.trim(),
        category: formField<HTMLSelectElement>('category').value as Category,
        status: formField<HTMLSelectElement>('status').value as Status,
        cover: formField<HTMLInputElement>('cover').value.trim(),
        stack: formField<HTMLInputElement>('stack').value.split(',').map(item => item.trim()).filter(Boolean),
        published: formField<HTMLInputElement>('published').checked,
        featured: formField<HTMLInputElement>('featured').checked,
        links: all<HTMLElement>('.admin-row', must('[data-links]', form)).map(row => ({
            url: field(row, 'url').value.trim(),
            label: { en: field(row, 'label-en').value, fr: field(row, 'label-fr').value }
        })),
        text: { en: readText('en'), fr: readText('fr') }
    };
}

for (const button of all<HTMLButtonElement>('[data-add-detail]', form)) {
    button.addEventListener('click', () => {
        const fieldset = button.closest('fieldset');
        if (fieldset) must<HTMLElement>('[data-details]', fieldset).append(detailRow());
    });
}
must<HTMLButtonElement>('[data-add-link]', form).addEventListener('click', () => must<HTMLElement>('[data-links]', form).append(linkRow()));
must<HTMLButtonElement>('[data-close-editor]').addEventListener('click', () => show('projects'));
must<HTMLButtonElement>('[data-new-project]').addEventListener('click', () => openEditor(null));

form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const project = readEditor();
    try {
        if (editing) await api('/api/admin/projects', { method: 'PUT', body: { id: editing.id, project } });
        else await api('/api/admin/projects', { method: 'POST', body: { project } });
        await loadProjects();
        show('projects');
        say('Project saved. The site shows the change on the next page load.');
    } catch (error: unknown) {
        say(errorText(error), 'error');
    }
});

must<HTMLButtonElement>('[data-delete-project]').addEventListener('click', async () => {
    if (!editing || !confirm(`Delete "${editing.text.en.title}"? This cannot be undone.`)) return;
    try {
        await api(`/api/admin/projects?id=${editing.id}`, { method: 'DELETE' });
        await loadProjects();
        show('projects');
        say('Project deleted.');
    } catch (error: unknown) {
        say(errorText(error), 'error');
    }
});

// ---------- Start ----------

api<{ configured: boolean; twoFactor: boolean; signedIn: boolean }>('/api/admin/session')
    .then(session => {
        setTwoFactor(session.twoFactor);
        if (!session.configured) return showLogin(true);
        return session.signedIn ? showApp() : showLogin();
    })
    .catch(() => say('The admin API is not running here. Start the site with "npm run dev".', 'error'));

export {};

// Makes the home page terminal usable: type a command, press Enter.
// Up / Down recall earlier commands, Tab completes, Ctrl+L clears the screen.
// The terminal keeps its size; new answers scroll into view inside it.
// Answers follow the site's language (English or French).
(() => {
    const terminal = document.getElementById('terminal');
    if (!terminal) return;
    const screen = terminal.querySelector('.terminal-content');
    const log = terminal.querySelector('.terminal-log');
    const form = terminal.querySelector('.terminal-form');
    const input = terminal.querySelector('.terminal-input');
    const footer = terminal.querySelector('.terminal-footer');
    const idle = terminal.querySelector('.terminal-idle');
    if (!screen || !log || !form || !input) return;

    // Terminal answers are written in English and French; the page language picks one.
    const lang = () => window.portfolioLang || document.documentElement.lang;
    const french = () => lang() === 'fr';
    const say = (en, fr) => (french() ? fr : en);
    const pageHref = target => (window.portfolioHref ? window.portfolioHref(target) : target);

    const links = {
        email: 'hsainezaid@gmail.com',
        github: 'https://github.com/hsainezaid0',
        linkedin: 'https://www.linkedin.com/in/hsainezaid-/',
        cv: 'https://hsainezaid0.github.io/CV---RESUME/'
    };
    const pages = {
        home: 'index.html',
        about: 'about.html',
        education: 'about.html#education-title',
        skills: 'skills.html',
        projects: 'projects.html',
        contact: 'contact.html'
    };
    const projects = [
        ['Personal portfolio', 'Portfolio personnel'],
        ['Snort intrusion detection', 'Détection d’intrusion Snort'],
        ['Smart parking (Arduino)', 'Parking intelligent (Arduino)'],
        ['EMSI hackathon app', 'Appli du hackathon EMSI'],
        ['Discord bot', 'Bot Discord'],
        ['HireLoop job board', 'Job board HireLoop'],
        ['2D game in Java (in progress)', 'Jeu 2D en Java (en cours)']
    ];
    const skills = [
        ['Programming', 'Programmation', 'C, Python, SQL'],
        ['Web', 'Web', 'HTML, CSS, JavaScript'],
        ['Systems & tools', 'Systèmes & outils', 'Linux, Git, GitHub'],
        ['Cybersecurity', 'Cybersécurité', 'Networking, Footprinting,\n  Cryptography, Web security, Snort']
    ];
    const education = [
        ['2023', 'Scientific baccalaureate', 'Baccalauréat scientifique'],
        ['2023-24', 'Cybersecurity bootcamp', 'Bootcamp cybersécurité'],
        ['2024-25', 'EMSI, prep year 1', 'EMSI, cycle prépa 1'],
        ['2025-26', 'EMSI, prep year 2', 'EMSI, cycle prépa 2'],
        ['2026-27', 'EPITECH Paris, exchange', 'EPITECH Paris, échange']
    ];
    const files = {
        'profile.py': () => [
            'name = "Zaid Hsaine"',
            '',
            'school = "EMSI"',
            'exchange = "EPITECH Paris"',
            '',
            'interests = [',
            `    "${say('Cybersecurity', 'Cybersécurité')}",`,
            `    "${say('Software development', 'Développement logiciel')}"`,
            ']',
            '',
            `status = "${say('Still learning...', 'Toujours en apprentissage...')}"`
        ].join('\n'),
        'goals.py': () => [
            'goals = [',
            `    "${say('Build useful software', 'Créer des logiciels utiles')}",`,
            `    "${say('Understand security', 'Comprendre la sécurité')}",`,
            `    "${say('Learn through practice', 'Apprendre par la pratique')}",`,
            `    "${say('Keep improving', 'Continuer à progresser')}"`,
            ']',
            '',
            `mindset = "${say('Try. Debug. Repeat.', 'Essayer. Déboguer. Recommencer.')}"`
        ].join('\n'),
        'contact.txt': () => `email   ${links.email}\ngithub  ${links.github.replace('https://', '')}\ncv      ${links.cv.replace('https://', '')}`
    };

    const history = [];
    let historyIndex = null;

    const error = text => ({ text, error: true });

    // Each command returns the text to print (or nothing).
    const commands = {
        help: {
            about: ['List the commands', 'Lister les commandes'],
            run: () => {
                const names = Object.keys(commands).filter(name => !commands[name].hidden);
                const width = Math.max(...names.map(name => name.length));
                return { text: names.map(name => name.padEnd(width + 2) + say(...commands[name].about)).join('\n') };
            }
        },
        whoami: {
            about: ['Who is Zaid?', 'Qui est Zaid ?'],
            run: () => ({
                text: say(
                    'Zaid Hsaine, computer science student, Paris, FR\nStudent at EMSI, on exchange at EPITECH Paris.\nLooking for a cybersecurity alternance starting in 2027.',
                    'Zaid Hsaine, étudiant en informatique, Paris, FR\nÉtudiant à l’EMSI, en échange à EPITECH Paris.\nÀ la recherche d’une alternance en cybersécurité à partir de 2027.'
                )
            })
        },
        ls: {
            about: ['List files', 'Lister les fichiers'],
            run: () => ({ text: Object.keys(files).join('   ') })
        },
        cat: {
            about: ['Show a file', 'Lire un fichier'],
            run: args => {
                if (!args[0]) return error(say('Usage: cat <file>. Try cat goals.py', 'Usage : cat <fichier>. Essayez cat goals.py'));
                const file = files[args[0]];
                if (!file) return error(say(`cat: ${args[0]}: no such file`, `cat: ${args[0]} : fichier introuvable`));
                return { text: file() };
            }
        },
        projects: {
            about: ['My projects', 'Mes projets'],
            run: () => ({
                text: projects.map(([en, fr]) => '- ' + say(en, fr)).join('\n')
                    + say('\n\nType open projects for the details.', '\n\nTapez open projects pour les détails.')
            })
        },
        skills: {
            about: ['My skills', 'Mes compétences'],
            run: () => ({ text: skills.map(([en, fr, list]) => `${say(en, fr)}\n  ${list}`).join('\n') })
        },
        education: {
            about: ['My studies', 'Mon parcours'],
            run: () => ({ text: education.map(([year, en, fr]) => year.padEnd(9) + say(en, fr)).join('\n') })
        },
        contact: {
            about: ['Reach me', 'Me contacter'],
            run: () => ({ text: files['contact.txt']() })
        },
        open: {
            about: ['Open a page', 'Ouvrir une page'],
            run: args => {
                const page = args[0] || '';
                if (page === 'github' || page === 'cv') {
                    window.open(links[page], '_blank', 'noopener');
                    return { text: say(`Opening ${page} in a new tab...`, `Ouverture de ${page} dans un nouvel onglet...`) };
                }
                if (!pages[page]) {
                    const list = [...Object.keys(pages), 'github', 'cv'].join(', ');
                    return error(say(`No page named "${page}". Try: ${list}`, `Aucune page « ${page} ». Essayez : ${list}`));
                }
                setTimeout(() => { location.href = pageHref(pages[page]); }, 350);
                return { text: say(`Opening ${page}...`, `Ouverture de ${page}...`) };
            }
        },
        theme: {
            about: ['Light / dark mode', 'Mode clair / sombre'],
            run: args => {
                if (args[0] !== 'dark' && args[0] !== 'light') {
                    return error(say('Usage: theme dark  or  theme light', 'Usage : theme dark  ou  theme light'));
                }
                if (typeof selectTheme === 'function') selectTheme(args[0]);
                return { text: `theme -> ${args[0]}` };
            }
        },
        lang: {
            about: ['English / French', 'Anglais / français'],
            run: args => {
                if (!['en', 'fr'].includes(args[0])) return error(say('Usage: lang en | fr', 'Usage : lang en | fr'));
                const link = document.querySelector(`.language-switch a[hreflang="${args[0]}"]`);
                if (link && lang() !== args[0]) setTimeout(() => link.click(), 350);
                return { text: { en: 'Language: English', fr: 'Langue : français' }[args[0]] };
            }
        },
        history: {
            about: ['Past commands', 'Commandes tapées'],
            run: () => ({ text: history.map((line, index) => String(index + 1).padStart(3) + '  ' + line).join('\n') })
        },
        clear: {
            about: ['Clear the screen', 'Effacer l’écran'],
            run: () => { clear(); return null; }
        },
        status: {
            about: ['Am I available?', 'Suis-je disponible ?'],
            run: () => ({
                text: say(
                    '● Open to a cybersecurity alternance from 2027.\n  Based in Paris, on exchange at EPITECH.\n  Type contact or open contact to write to me.',
                    '● Ouvert à une alternance en cybersécurité dès 2027.\n  Basé à Paris, en échange à EPITECH.\n  Tapez contact ou open contact pour m’écrire.'
                )
            })
        },
        neofetch: {
            about: ['Profile at a glance', 'Le profil en un coup d’œil'],
            run: () => {
                const art = ['  ______ _   _ ', ' |___  /| | | |', '    / / | |_| |', '   / /  |  _  |', '  / /__ | | | |', ' /_____||_| |_|'];
                const info = [
                    'zaid@portfolio',
                    '--------------',
                    `${say('Role', 'Rôle')}:     ${say('Computer science student', 'Étudiant en informatique')}`,
                    `${say('School', 'École')}:   EMSI → EPITECH Paris`,
                    `Focus:    ${say('Cybersecurity, software', 'Cybersécurité, logiciel')}`,
                    `${say('Stack', 'Outils')}:    C, Python, JS, Linux, Snort`,
                    `${say('Status', 'Statut')}:   ${say('Alternance from 2027', 'Alternance dès 2027')}`,
                    `${say('Theme', 'Thème')}:    ${document.documentElement.dataset.theme === 'light' ? say('light', 'clair') : say('dark', 'sombre')}`
                ];
                const rows = Math.max(art.length, info.length);
                return { text: Array.from({ length: rows }, (_, i) => (art[i] || '').padEnd(18) + (info[i] || '')).join('\n') };
            }
        },
        email: {
            about: ['Copy my email address', 'Copier mon adresse e-mail'],
            run: () => {
                copyText(links.email);
                return { text: say(`${links.email} copied to the clipboard.`, `${links.email} copiée dans le presse-papiers.`) };
            }
        },
        github: {
            about: ['Open my GitHub', 'Ouvrir mon GitHub'],
            run: () => openLink('github')
        },
        linkedin: {
            about: ['Open my LinkedIn', 'Ouvrir mon LinkedIn'],
            run: () => openLink('linkedin')
        },
        cv: {
            about: ['Open my online CV', 'Ouvrir mon CV en ligne'],
            run: () => openLink('cv')
        },
        search: {
            about: ['Search the site', 'Rechercher sur le site'],
            run: args => {
                const opener = document.querySelector('.search-open') || document.querySelector('.nav-search');
                if (!opener) return error(say('Search is not available here.', 'La recherche n’est pas disponible ici.'));
                opener.click();
                const query = args.join(' ');
                // Fill the search window with the words typed after "search".
                requestAnimationFrame(() => {
                    const field = document.querySelector('.palette-input');
                    if (!field || !query) return;
                    field.value = query;
                    field.dispatchEvent(new Event('input', { bubbles: true }));
                });
                return { text: say('Opening the search...', 'Ouverture de la recherche...') };
            }
        },
        nmap: {
            about: ['Scan this site (simulation)', 'Scanner ce site (simulation)'],
            run: () => ({
                text: [
                    say('Starting Nmap scan on zaidhsaine.com (simulation)', 'Démarrage du scan Nmap sur zaidhsaine.com (simulation)'),
                    '',
                    'PORT      STATE  SERVICE',
                    `80/tcp    open   home       ${say('(the home page)', '(l’accueil)')}`,
                    `443/tcp   open   about      ${say('(who I am)', '(qui je suis)')}`,
                    `8080/tcp  open   skills     ${say('(what I can do)', '(ce que je sais faire)')}`,
                    `8443/tcp  open   projects   ${say('(what I built)', '(mes réalisations)')}`,
                    `25/tcp    open   contact    ${say('(write to me)', '(écrivez-moi)')}`,
                    '22/tcp    closed ssh',
                    '',
                    say('Nmap done: 1 host up. Type open <service> to visit one.', 'Scan terminé : 1 hôte actif. Tapez open <service> pour en visiter un.')
                ].join('\n')
            })
        },
        ping: {
            about: ['Check the site is up', 'Vérifier que le site répond'],
            run: () => {
                const times = Array.from({ length: 4 }, () => (8 + Math.random() * 14).toFixed(1));
                return {
                    text: [
                        'PING zaidhsaine.com: 56 data bytes',
                        ...times.map((time, i) => `64 bytes: icmp_seq=${i} ttl=57 time=${time} ms`),
                        '',
                        say('4 packets sent, 4 received, 0% packet loss', '4 paquets envoyés, 4 reçus, 0 % de perte')
                    ].join('\n')
                };
            }
        },
        snort: {
            about: ['A detection rule I write', 'Une règle de détection que j’écris'],
            run: () => ({
                text: [
                    say('# Example Snort rule: alert on an Nmap SYN scan', '# Exemple de règle Snort : alerte sur un scan SYN Nmap'),
                    'alert tcp any any -> $HOME_NET any (flags:S; \\',
                    '  msg:"Possible TCP SYN scan"; \\',
                    '  detection_filter:track by_src, count 20, seconds 5; \\',
                    '  sid:1000001; rev:1;)',
                    '',
                    say('Tested in the lab with Nmap and hping3. Type open projects for the full project.', 'Testée en laboratoire avec Nmap et hping3. Tapez open projects pour voir le projet.')
                ].join('\n')
            })
        },
        man: {
            about: ['Explain a command', 'Expliquer une commande'],
            run: args => {
                const name = (args[0] || '').toLowerCase();
                const command = commands[name];
                if (!name) return error(say('Usage: man <command>. Try man nmap', 'Usage : man <commande>. Essayez man nmap'));
                if (!command || command.hidden) return error(say(`No manual entry for ${name}`, `Aucune entrée de manuel pour ${name}`));
                const usage = usages[name];
                return { text: `${name} - ${say(...command.about)}${usage ? '\n' + say('Usage: ', 'Usage : ') + usage : ''}` };
            }
        },
        echo: {
            about: ['Repeat some text', 'Répéter un texte'],
            run: args => ({ text: args.join(' ') || ' ' })
        },
        date: {
            about: ['Today’s date and time', 'La date et l’heure'],
            run: () => ({ text: new Date().toLocaleString(french() ? 'fr-FR' : 'en-GB', { dateStyle: 'full', timeStyle: 'short' }) })
        },
        pwd: {
            about: ['Where you are', 'Où vous êtes'],
            run: () => ({ text: '/home/zaid/portfolio' })
        },
        exit: {
            hidden: true,
            run: () => ({ text: say('There is no exit... Type clear to start over.', 'Il n’y a pas de sortie... Tapez clear pour recommencer.') })
        },
        sudo: {
            hidden: true,
            run: () => error(say('Nice try. This incident will be reported.', 'Bien essayé. Cet incident sera signalé.'))
        }
    };

    // How to call the commands that take an argument (shown by "man").
    const usages = {
        cat: 'cat <file>',
        open: 'open <home|about|education|skills|projects|contact|github|cv>',
        theme: 'theme <dark|light>',
        lang: 'lang <en|fr>',
        search: 'search [words]',
        man: 'man <command>',
        echo: 'echo <text>'
    };

    function openLink(name) {
        window.open(links[name], '_blank', 'noopener');
        return { text: say(`Opening ${name} in a new tab...`, `Ouverture de ${name} dans un nouvel onglet...`) };
    }

    async function copyText(text) {
        try {
            await navigator.clipboard.writeText(text);
        } catch {
            // Older browsers: copy through a hidden field.
            const field = document.createElement('textarea');
            field.value = text;
            field.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
            document.body.append(field);
            field.select();
            try { document.execCommand('copy'); } catch {}
            field.remove();
        }
    }

    function print(text, kind) {
        const line = document.createElement(kind === 'input' ? 'p' : 'pre');
        line.className = 'terminal-line is-' + kind;
        if (kind === 'input') {
            const prompt = document.createElement('span');
            prompt.className = 'prompt';
            prompt.textContent = '$';
            line.append(prompt, ' ' + text);
        } else line.textContent = text;
        log.append(line);
    }

    function clear() {
        log.replaceChildren();
        // The first command and its file are part of the page: hide them too.
        // The terminal keeps the same size; only its content goes.
        introElements().forEach(element => { element.hidden = true; });
        screen.scrollTop = 0;
    }

    function execute(raw) {
        const line = raw.trim();
        if (!line) return;
        history.push(line);
        historyIndex = null;
        print(line, 'input');
        const [name, ...args] = line.split(/\s+/);
        const command = commands[name.toLowerCase()];
        const result = command
            ? command.run(args)
            : error(say(`command not found: ${name}. Type help to see what's available.`,
                `commande introuvable : ${name}. Tapez help pour voir la liste.`));
        if (result && result.text) print(result.text, result.error ? 'error' : 'output');
        // The terminal keeps its size: the newest answer scrolls into view inside it,
        // and the command line stays visible below it.
        scrollToEnd();
    }

    function scrollToEnd() {
        screen.scrollTo({ top: screen.scrollHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }

    // Tab: completes the command name, or the argument of open / cat / lang / theme.
    function complete(value) {
        const parts = value.split(' ');
        if (parts.length === 1) {
            const matches = Object.keys(commands).filter(name => !commands[name].hidden && name.startsWith(parts[0].toLowerCase()));
            return matches.length === 1 ? matches[0] + ' ' : value;
        }
        const options = {
            open: [...Object.keys(pages), 'github', 'cv'],
            cat: Object.keys(files),
            lang: ['en', 'fr'],
            theme: ['dark', 'light'],
            man: Object.keys(commands).filter(name => !commands[name].hidden)
        }[parts[0]];
        if (!options || parts.length !== 2) return value;
        const matches = options.filter(option => option.startsWith(parts[1]));
        return matches.length === 1 ? parts[0] + ' ' + matches[0] : value;
    }

    form.addEventListener('submit', event => {
        event.preventDefault();
        execute(input.value);
        input.value = '';
    });

    input.addEventListener('keydown', event => {
        if (event.key === 'ArrowUp') {
            event.preventDefault();
            if (!history.length) return;
            historyIndex = historyIndex === null ? history.length - 1 : Math.max(0, historyIndex - 1);
            input.value = history[historyIndex];
        } else if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (historyIndex === null) return;
            historyIndex++;
            if (historyIndex >= history.length) {
                historyIndex = null;
                input.value = '';
            } else input.value = history[historyIndex];
        } else if (event.key === 'Tab' && input.value) {
            const completed = complete(input.value);
            if (completed !== input.value) {
                event.preventDefault();
                input.value = completed;
            }
        } else if (event.key.toLowerCase() === 'l' && event.ctrlKey) {
            event.preventDefault();
            clear();
        }
    });

    // Clicking anywhere in the terminal puts the cursor in the command line,
    // unless the visitor is selecting text.
    screen.addEventListener('click', event => {
        if (event.target === input || String(getSelection())) return;
        input.focus({ preventScroll: true });
    });

    if (footer) {
        footer.querySelectorAll('[data-command]').forEach(button => {
            button.addEventListener('click', () => execute(button.dataset.command));
        });
        footer.hidden = false;
    }

    function introElements() {
        return screen.querySelectorAll(':scope > p:first-child, :scope > pre');
    }

    // The terminal has a fixed size: the size it has on arrival, with the welcome text.
    // Longer output scrolls inside it, and clearing the screen does not shrink it.
    // On resize it is measured again the same way (welcome text shown, output hidden).
    function fit() {
        const intro = [...introElements()];
        const hiddenIntro = intro.filter(element => element.hidden);
        hiddenIntro.forEach(element => { element.hidden = false; });
        log.hidden = true;
        screen.style.height = 'auto';
        screen.style.maxHeight = 'none';
        const height = Math.max(screen.scrollHeight, 260) + 'px';
        log.hidden = false;
        hiddenIntro.forEach(element => { element.hidden = true; });
        screen.style.height = height;
        screen.style.maxHeight = height;
        screen.scrollTop = screen.scrollHeight;
    }

    if (idle) idle.hidden = true;
    form.hidden = false;
    terminal.classList.add('is-interactive');
    fit();
    addEventListener('resize', fit);
    document.addEventListener('portfolio:languagechange', () => requestAnimationFrame(fit));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
})();

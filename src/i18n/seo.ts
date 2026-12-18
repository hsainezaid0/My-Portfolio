// Search-engine text for every page in every language: the <title>, the meta
// description (shown under the title in Google), the social-preview text and the
// breadcrumb name. Titles lead with the name and stay short enough (~60 characters)
// to be shown in full; descriptions stay under ~160 characters.
// Only facts that are on the site itself are used here.

export const SITE = 'https://zaidhsaine.com';
export const LANGS = ['en', 'fr'] as const;
export type Lang = (typeof LANGS)[number];
export const LOCALES: Record<Lang, string> = { en: 'en_GB', fr: 'fr_FR' };

export const NAME: Record<Lang, string> = { en: 'Zaid Hsaine', fr: 'Zaid Hsaine' };
export const JOB_TITLE: Record<Lang, string> = {
    en: 'Computer Science Student, Cybersecurity & Software Development',
    fr: 'Étudiant en informatique, cybersécurité et développement logiciel'
};

export type PageId = 'index' | 'about' | 'skills' | 'projects' | 'contact' | 'thanks' | '404';
type PageSeo = { title: string; description: string; crumb: string };

export const PAGES: Record<PageId, { file: string; indexable: boolean; text: Record<Lang, PageSeo> }> = {
    index: {
        file: 'index.html',
        indexable: true,
        text: {
            en: {
                title: 'Zaid Hsaine | Cybersecurity & Software Development Student',
                description: 'Zaid Hsaine, computer science student at EMSI on exchange at EPITECH Paris. Cybersecurity and software projects. Open to an alternance from 2027.',
                crumb: 'Home'
            },
            fr: {
                title: 'Zaid Hsaine | Étudiant en cybersécurité et développement',
                description: 'Zaid Hsaine, étudiant en informatique à l’EMSI, en échange à EPITECH Paris. Cybersécurité et projets logiciels. Ouvert à une alternance dès 2027.',
                crumb: 'Accueil'
            }
        }
    },
    about: {
        file: 'about.html',
        indexable: true,
        text: {
            en: {
                title: 'About Zaid Hsaine | Education and Background',
                description: 'Who is Zaid Hsaine? Computer science student at EMSI (Fes) on exchange at EPITECH Paris, with a cybersecurity bootcamp behind him. Education, path and CV.',
                crumb: 'About'
            },
            fr: {
                title: 'À propos de Zaid Hsaine | Parcours et formation',
                description: 'Qui est Zaid Hsaine ? Étudiant en informatique à l’EMSI (Fès), en échange à EPITECH Paris, après un bootcamp en cybersécurité. Formation, parcours et CV.',
                crumb: 'À propos'
            }
        }
    },
    skills: {
        file: 'skills.html',
        indexable: true,
        text: {
            en: {
                title: 'Skills | Zaid Hsaine: Cybersecurity, Python, C, Linux',
                description: 'Skills of Zaid Hsaine: network security, intrusion detection (Snort), reconnaissance, Python, C, Linux, Git, HTML and CSS. Now learning TypeScript and React.',
                crumb: 'Skills'
            },
            fr: {
                title: 'Compétences | Zaid Hsaine : cybersécurité, Python, C, Linux',
                description: 'Compétences de Zaid Hsaine : sécurité réseau, détection d’intrusion (Snort), Python, C, Linux, Git, HTML et CSS. En apprentissage : TypeScript et React.',
                crumb: 'Compétences'
            }
        }
    },
    projects: {
        file: 'projects.html',
        indexable: true,
        text: {
            en: {
                title: 'Projects | Zaid Hsaine: Snort, HireLoop, Arduino',
                description: 'Projects by Zaid Hsaine: a Snort intrusion detection lab, the HireLoop job board, Arduino smart parking, a hackathon app, a Discord bot and a Java 2D game.',
                crumb: 'Projects'
            },
            fr: {
                title: 'Projets | Zaid Hsaine : Snort, HireLoop, Arduino',
                description: 'Projets de Zaid Hsaine : détection d’intrusion avec Snort, job board HireLoop, parking intelligent Arduino, appli de hackathon, bot Discord et jeu 2D en Java.',
                crumb: 'Projets'
            }
        }
    },
    contact: {
        file: 'contact.html',
        indexable: true,
        text: {
            en: {
                title: 'Contact Zaid Hsaine | Alternance and Projects',
                description: 'Contact Zaid Hsaine for a cybersecurity alternance, a project or a question: message form, email, LinkedIn, GitHub and online CV.',
                crumb: 'Contact'
            },
            fr: {
                title: 'Contacter Zaid Hsaine | Alternance et projets',
                description: 'Contactez Zaid Hsaine pour une alternance en cybersécurité, un projet ou une question : formulaire, e-mail, LinkedIn, GitHub et CV en ligne.',
                crumb: 'Contact'
            }
        }
    },
    thanks: {
        file: 'thanks.html',
        indexable: false,
        text: {
            en: { title: 'Message sent | Zaid Hsaine', description: 'Your message to Zaid Hsaine was sent.', crumb: 'Message sent' },
            fr: { title: 'Message envoyé | Zaid Hsaine', description: 'Votre message à Zaid Hsaine a bien été envoyé.', crumb: 'Message envoyé' }
        }
    },
    '404': {
        file: '404.html',
        indexable: false,
        text: {
            en: { title: 'Page not found | Zaid Hsaine', description: 'This page does not exist.', crumb: 'Not found' },
            fr: { title: 'Page introuvable | Zaid Hsaine', description: 'Cette page n’existe pas.', crumb: 'Introuvable' }
        }
    }
};

/** Official profiles, used in the Person structured data (sameAs). */
export const PROFILES = [
    'https://www.linkedin.com/in/hsainezaid-/',
    'https://github.com/hsainezaid0',
    'https://hsainezaid0.github.io/CV---RESUME/'
];

export const pageUrl = (lang: Lang, page: PageId) =>
    `${SITE}/${lang}/${page === 'index' ? '' : PAGES[page].file}`;

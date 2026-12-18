// Every input that reaches the server is checked against one of these schemas.
// Unknown fields are rejected (strictObject), strings are trimmed and length-limited,
// and anything that does not match is refused with a 400 before it touches the database.
import { z } from 'zod';

const NO_CONTROL = /^[^\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]*$/;

/** A trimmed string of limited length, without control characters (and one line unless multiline). */
const text = (min: number, max: number, multiline = false) =>
    z.string()
        .trim()
        .min(min)
        .max(max)
        .regex(NO_CONTROL)
        .refine(value => multiline || !/[\r\n]/.test(value), 'single line');

export const CATEGORIES = ['security', 'web', 'embedded', 'apps'] as const;
export const STATUSES = ['finished', 'in_progress', 'live'] as const;

const httpUrl = z.url({ protocol: /^https?$/, hostname: z.regexes.domain }).max(300);

const localized = <T extends z.ZodType>(schema: T) => z.strictObject({ en: schema, fr: schema });

const projectText = z.strictObject({
    title: text(2, 120),
    summary: text(10, 400),
    coverAlt: text(0, 300),
    details: z.array(z.strictObject({ label: text(1, 60), text: text(1, 1500, true) })).max(8)
});

export const projectSchema = z.strictObject({
    slug: z.string().trim().min(2).max(60).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    category: z.enum(CATEGORIES),
    status: z.enum(STATUSES),
    featured: z.boolean(),
    published: z.boolean(),
    // Covers are images that ship with the site, never an outside address.
    cover: z.union([z.literal(''), z.string().max(200).regex(/^assets\/[a-z0-9/_.-]+\.(?:svg|png|jpe?g|webp|avif)$/i).refine(path => !path.includes('..'))]),
    stack: z.array(text(1, 40)).max(12),
    links: z.array(z.strictObject({ url: httpUrl, label: localized(text(1, 60)) })).max(4),
    text: localized(projectText)
});
export type ProjectInput = z.infer<typeof projectSchema>;

export const seedSchema = z.array(projectSchema.omit({ published: true }));

const id = z.number().int().positive().max(2_147_483_647);
/** An id from the address (?id=12): digits only. */
export const idParam = z.string().regex(/^[1-9][0-9]{0,9}$/).transform(Number).pipe(id);

export const projectCreate = z.strictObject({ project: projectSchema });
export const projectUpdate = z.strictObject({ id, project: projectSchema });
export const projectOrder = z.strictObject({ order: z.array(id).min(1).max(200) });

export const messageRead = z.strictObject({ id, read: z.boolean() });

export const loginSchema = z.strictObject({
    password: z.string().min(1).max(200),
    code: z.string().regex(/^\d{6}$/).optional()
});

export const contactSchema = z.strictObject({
    name: text(1, 100),
    email: z.email().max(254),
    message: text(2, 5000, true),
    honey: z.string().max(200).optional(),
    kind: z.enum(['contact', 'alternance', 'feedback', 'other']).default('contact'),
    locale: z.enum(['en', 'fr']).default('en')
});

export const assistantSchema = z.strictObject({
    locale: z.enum(['en', 'fr']).default('en'),
    messages: z.array(z.strictObject({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(4000) }))
        .min(1)
        .max(12)
        .refine(list => list.every((message, index) => message.role === (index % 2 === 0 ? 'user' : 'assistant')), 'roles must alternate')
        .refine(list => list.at(-1)?.role === 'user', 'last message must be a question')
        .refine(list => list.every(message => message.role !== 'user' || message.content.length <= 1000), 'question too long')
});

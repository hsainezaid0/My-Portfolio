// POST /api/contact: saves a contact-form message to the admin inbox.
// The form still sends its e-mail copy through formsubmit.co afterwards.
// Guard rails: same-origin JSON only, honeypot field, field limits (schemas.ts),
// 5 messages per hour per visitor, and at most 100 a day for the whole site (so
// nobody can fill the inbox or the database, even from many addresses).
import { getDb } from './_lib/db.ts';
import { allowMethods, handle, readBody, requireSameOrigin, sendJson, visitorId } from './_lib/http.ts';
import { enforceRateLimit } from './_lib/rate-limit.ts';
import { contactSchema } from './_lib/schemas.ts';
import { sql } from './_lib/sql.ts';

export default handle(async (req, res) => {
    if (!allowMethods(req, res, ['POST'])) return;
    requireSameOrigin(req);
    const body = await readBody(req, contactSchema, 16 * 1024);

    // Bots fill the hidden field: pretend it worked and keep nothing.
    if (body.honey) {
        sendJson(res, 200, { ok: true });
        return;
    }

    await enforceRateLimit(res, `contact:${visitorId(req)}`, 5, 60 * 60);
    await enforceRateLimit(res, 'contact:site', 100, 24 * 60 * 60);
    const db = await getDb();
    await db.query(sql`
        insert into messages (name, email, message, kind, locale)
        values (${body.name}, ${body.email}, ${body.message}, ${body.kind}, ${body.locale})`);
    sendJson(res, 201, { ok: true });
});

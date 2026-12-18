// /api/admin/messages (owner only)
//   GET                          -> { messages, unread }
//   PATCH  { id, read: boolean } -> marks a message read or unread
//   DELETE ?id=12                -> deletes a message
import { requireAdmin } from '../_lib/auth.ts';
import { getDb } from '../_lib/db.ts';
import { allowMethods, handle, HttpError, readBody, readParam, requireSameOrigin, sendJson } from '../_lib/http.ts';
import { idParam, messageRead } from '../_lib/schemas.ts';
import { sql } from '../_lib/sql.ts';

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

export default handle(async (req, res) => {
    if (!allowMethods(req, res, ['GET', 'PATCH', 'DELETE'])) return;
    await requireAdmin(req);
    const db = await getDb();

    if (req.method === 'GET') {
        const messages = await db.query<Message>(sql`
            select id, name, email, message, kind, locale, created_at, read_at
            from messages order by created_at desc limit 500`);
        sendJson(res, 200, { messages, unread: messages.filter(message => !message.read_at).length });
        return;
    }

    requireSameOrigin(req);
    if (req.method === 'PATCH') {
        const { id, read } = await readBody(req, messageRead, 1024);
        const [row] = await db.query<Pick<Message, 'id' | 'read_at'>>(sql`
            update messages set read_at = case when ${read} then coalesce(read_at, now()) else null end
            where id = ${id} returning id, read_at`);
        if (!row) throw new HttpError(404, 'not_found');
        sendJson(res, 200, { message: row });
        return;
    }

    const id = readParam(req, 'id', idParam);
    const rows = await db.query(sql`delete from messages where id = ${id} returning id`);
    if (!rows.length) throw new HttpError(404, 'not_found');
    sendJson(res, 200, { ok: true });
});

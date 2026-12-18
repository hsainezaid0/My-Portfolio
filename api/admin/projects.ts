// /api/admin/projects (owner only)
//   GET                       -> every project, hidden ones included
//   POST   { project }        -> creates a project (added at the end)
//   PUT    { id, project }    -> replaces a project
//   PATCH  { order: [ids] }   -> saves a new display order
//   DELETE ?id=3              -> deletes a project
import { requireAdmin } from '../_lib/auth.ts';
import { getDb, type Db } from '../_lib/db.ts';
import { allowMethods, handle, HttpError, readBody, readParam, requireSameOrigin, sendJson } from '../_lib/http.ts';
import { fromRow, listProjects, type ProjectRow } from '../_lib/projects.ts';
import { idParam, projectCreate, projectOrder, projectUpdate } from '../_lib/schemas.ts';
import { sql, type Query } from '../_lib/sql.ts';

/** Runs an insert/update; a duplicate slug becomes a clear 409 instead of a 500. */
async function save(db: Db, query: Query): Promise<ProjectRow | undefined> {
    try {
        const [row] = await db.query<ProjectRow>(query);
        return row;
    } catch (error: unknown) {
        if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') throw new HttpError(409, 'slug_taken');
        throw error;
    }
}

export default handle(async (req, res) => {
    if (!allowMethods(req, res, ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])) return;
    await requireAdmin(req);
    const db = await getDb();

    if (req.method === 'GET') {
        sendJson(res, 200, { projects: await listProjects({ includeHidden: true }) });
        return;
    }

    requireSameOrigin(req);

    if (req.method === 'DELETE') {
        const id = readParam(req, 'id', idParam);
        const rows = await db.query(sql`delete from projects where id = ${id} returning id`);
        if (!rows.length) throw new HttpError(404, 'not_found');
        sendJson(res, 200, { ok: true });
        return;
    }

    if (req.method === 'PATCH') {
        const { order } = await readBody(req, projectOrder, 8 * 1024);
        for (const [index, id] of order.entries()) {
            await db.query(sql`update projects set sort_order = ${(index + 1) * 10} where id = ${id}`);
        }
        sendJson(res, 200, { projects: await listProjects({ includeHidden: true }) });
        return;
    }

    if (req.method === 'POST') {
        const { project: p } = await readBody(req, projectCreate, 64 * 1024);
        const row = await save(db, sql`
            insert into projects (slug, category, status, featured, published, cover, stack, links, text, sort_order)
            values (${p.slug}, ${p.category}, ${p.status}, ${p.featured}, ${p.published}, ${p.cover},
                    ${JSON.stringify(p.stack)}, ${JSON.stringify(p.links)}, ${JSON.stringify(p.text)},
                    (select coalesce(max(sort_order), 0) + 10 from projects))
            returning *`);
        if (!row) throw new HttpError(500, 'not_saved');
        sendJson(res, 201, { project: fromRow(row) });
        return;
    }

    const { id, project: p } = await readBody(req, projectUpdate, 64 * 1024);
    const row = await save(db, sql`
        update projects set slug = ${p.slug}, category = ${p.category}, status = ${p.status}, featured = ${p.featured},
            published = ${p.published}, cover = ${p.cover}, stack = ${JSON.stringify(p.stack)},
            links = ${JSON.stringify(p.links)}, text = ${JSON.stringify(p.text)}, updated_at = now()
        where id = ${id} returning *`);
    if (!row) throw new HttpError(404, 'not_found');
    sendJson(res, 200, { project: fromRow(row) });
});

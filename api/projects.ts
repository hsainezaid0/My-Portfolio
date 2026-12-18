// GET /api/projects: the published projects, in display order (public).
import { allowMethods, handle, sendJson } from './_lib/http.ts';
import { listProjects } from './_lib/projects.ts';

export default handle(async (req, res) => {
    if (!allowMethods(req, res, ['GET'])) return;
    const projects = await listProjects();
    sendJson(res, 200, { projects: projects.map(({ id, published, updatedAt, order, ...project }) => project) });
});

// Reading projects from the database.
import { getDb } from './db.ts';
import type { ProjectInput } from './schemas.ts';
import { sql } from './sql.ts';

export type Project = ProjectInput & { id: number; order: number; updatedAt: string };

export type ProjectRow = {
    id: number;
    slug: string;
    category: ProjectInput['category'];
    status: ProjectInput['status'];
    featured: boolean;
    published: boolean;
    sort_order: number;
    cover: ProjectInput['cover'];
    stack: ProjectInput['stack'];
    links: ProjectInput['links'];
    text: ProjectInput['text'];
    updated_at: string;
};

export function fromRow(row: ProjectRow): Project {
    return {
        id: row.id,
        slug: row.slug,
        category: row.category,
        status: row.status,
        featured: row.featured,
        published: row.published,
        order: row.sort_order,
        cover: row.cover,
        stack: row.stack,
        links: row.links,
        text: row.text,
        updatedAt: row.updated_at
    };
}

export async function listProjects({ includeHidden = false } = {}): Promise<Project[]> {
    const db = await getDb();
    const rows = includeHidden
        ? await db.query<ProjectRow>(sql`select * from projects order by sort_order, id`)
        : await db.query<ProjectRow>(sql`select * from projects where published order by sort_order, id`);
    return rows.map(fromRow);
}

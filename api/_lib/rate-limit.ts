// Fixed-window rate limit stored in the database, so it also holds when the API
// runs on several serverless instances. One atomic upsert per check.
import { getDb } from './db.ts';
import { HttpError, type Response } from './http.ts';
import { sql } from './sql.ts';

export type Limit = { allowed: boolean; count: number; retryAfter: number };

export async function hit(key: string, limit: number, windowSeconds: number): Promise<Limit> {
    const db = await getDb();
    // Now and then, drop counters whose window is over, so the table stays small even
    // when many different visitors (or an attacker with many addresses) come by.
    if (Math.random() < 0.02) await db.query(sql`delete from rate_limits where reset_at < now() - interval '1 day'`);
    const [row] = await db.query<{ count: number; retry_after: number }>(sql`
        insert into rate_limits (key, count, reset_at) values (${key}, 1, now() + make_interval(secs => ${windowSeconds}))
        on conflict (key) do update set
            count = case when rate_limits.reset_at <= now() then 1 else rate_limits.count + 1 end,
            reset_at = case when rate_limits.reset_at <= now() then now() + make_interval(secs => ${windowSeconds}) else rate_limits.reset_at end
        returning count, ceil(extract(epoch from (reset_at - now())))::int as retry_after`);
    const count = row?.count ?? 1;
    return { allowed: count <= limit, count, retryAfter: Math.max(1, row?.retry_after ?? windowSeconds) };
}

/** Reads a counter without increasing it. */
export async function peek(key: string): Promise<number> {
    const db = await getDb();
    const [row] = await db.query<{ count: number }>(sql`select count from rate_limits where key = ${key} and reset_at > now()`);
    return row?.count ?? 0;
}

export function tooMany(res: Response, retryAfter: number): never {
    res.setHeader('Retry-After', String(retryAfter));
    throw new HttpError(429, 'rate_limited');
}

/** Counts one request for `key` and stops it with 429 when over the limit. */
export async function enforceRateLimit(res: Response, key: string, limit: number, windowSeconds: number): Promise<void> {
    const result = await hit(key, limit, windowSeconds);
    if (!result.allowed) tooMany(res, result.retryAfter);
}

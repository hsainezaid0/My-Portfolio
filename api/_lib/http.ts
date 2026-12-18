// Helpers shared by the API handlers. They only use what both Node's own http
// server (scripts/dev-server.ts, on this computer) and Vercel's functions provide.
import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { z } from 'zod';

export type Request = IncomingMessage & { body?: unknown };
export type Response = ServerResponse;
export type Handler = (req: Request, res: Response) => Promise<void>;
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export class HttpError extends Error {
    readonly status: number;
    readonly code: string;
    constructor(status: number, code: string) {
        super(code);
        this.status = status;
        this.code = code;
    }
}

/** Headers sent with every API answer: never cached, never sniffed, never framed. */
function baseHeaders(res: Response): void {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    res.setHeader('Referrer-Policy', 'no-referrer');
}

export function sendJson(res: Response, status: number, body: unknown): void {
    res.statusCode = status;
    baseHeaders(res);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(body));
}

export function startText(res: Response): void {
    res.statusCode = 200;
    baseHeaders(res);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
}

/**
 * Reads and validates a JSON body. Refuses anything that is not application/json
 * (so a plain HTML form on another site cannot post here), larger than `limit`
 * bytes, not valid JSON, or not matching the schema.
 */
export async function readBody<T extends z.ZodType>(req: Request, schema: T, limit = 32 * 1024): Promise<z.infer<T>> {
    const type = String(req.headers['content-type'] ?? '').split(';')[0]?.trim().toLowerCase();
    if (type !== 'application/json') throw new HttpError(415, 'json_required');
    const declared = Number(req.headers['content-length'] ?? 0);
    if (declared > limit) throw new HttpError(413, 'too_large');

    let raw: unknown;
    if (req.body !== undefined && req.body !== null && !Buffer.isBuffer(req.body) && typeof req.body !== 'string') {
        raw = req.body; // already parsed by the host (Vercel)
    } else {
        let text: string;
        if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) text = req.body.toString();
        else {
            const chunks: Buffer[] = [];
            let size = 0;
            for await (const chunk of req) {
                const piece = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
                size += piece.length;
                if (size > limit) throw new HttpError(413, 'too_large');
                chunks.push(piece);
            }
            text = Buffer.concat(chunks).toString('utf8');
        }
        if (Buffer.byteLength(text) > limit) throw new HttpError(413, 'too_large');
        try {
            raw = JSON.parse(text);
        } catch {
            throw new HttpError(400, 'invalid_json');
        }
    }
    const result = schema.safeParse(raw);
    if (!result.success) throw new HttpError(400, 'invalid_input');
    return result.data;
}

/** Validates one query-string parameter (for example ?id=12). */
export function readParam<T extends z.ZodType>(req: Request, name: string, schema: T): z.infer<T> {
    const value = new URL(req.url ?? '/', 'http://local').searchParams.get(name);
    const result = schema.safeParse(value);
    if (!result.success) throw new HttpError(400, `invalid_${name}`);
    return result.data;
}

/** Requests that change something must come from this site (blocks cross-site requests). */
export function requireSameOrigin(req: Request): void {
    const origin = req.headers.origin;
    const host = process.env.VERCEL ? req.headers['x-forwarded-host'] ?? req.headers.host : req.headers.host;
    if (typeof origin !== 'string' || typeof host !== 'string') throw new HttpError(403, 'bad_origin');
    let originHost: string;
    try {
        originHost = new URL(origin).host;
    } catch {
        throw new HttpError(403, 'bad_origin');
    }
    if (originHost !== host) throw new HttpError(403, 'bad_origin');
}

export function allowMethods(req: Request, res: Response, methods: readonly Method[]): boolean {
    if ((methods as readonly string[]).includes(req.method ?? '')) return true;
    res.setHeader('Allow', methods.join(', '));
    sendJson(res, 405, { error: 'method_not_allowed' });
    return false;
}

/**
 * The visitor's address, for rate limits. Forwarded headers can be faked by anyone,
 * so they are only trusted online, where Vercel's proxy sets them itself.
 */
function clientIp(req: Request): string {
    if (process.env.VERCEL) {
        const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',')[0]?.trim();
        if (forwarded) return forwarded;
    }
    return req.socket.remoteAddress ?? 'unknown';
}

/** A hashed visitor id: rate limits work without storing anyone's IP address. */
export function visitorId(req: Request): string {
    return createHash('sha256').update(`${process.env.SESSION_SECRET ?? 'portfolio'}:${clientIp(req)}`).digest('hex').slice(0, 32);
}

export function readCookie(req: Request, name: string): string | null {
    for (const part of String(req.headers.cookie ?? '').split(';')) {
        const index = part.indexOf('=');
        if (index < 0) continue;
        if (part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
    }
    return null;
}

/** Wraps a handler: HttpErrors become JSON answers, anything else a bare 500 (no details leak). */
export function handle(fn: Handler): Handler {
    return async (req, res) => {
        try {
            await fn(req, res);
        } catch (error: unknown) {
            if (error instanceof HttpError) {
                if (!res.headersSent) sendJson(res, error.status, { error: error.code });
                else res.end();
                return;
            }
            console.error(error);
            if (!res.headersSent) sendJson(res, 500, { error: 'server_error' });
            else res.end();
        }
    };
}

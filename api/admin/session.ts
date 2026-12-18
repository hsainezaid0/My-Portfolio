// /api/admin/session
//   GET    -> { configured, twoFactor, signedIn }
//   POST   { password, code? } -> signs in (code required when two-step sign-in is on; see auth.ts)
//   DELETE -> signs out (the session is deleted on the server)
import { adminConfigured, isAdmin, login, logout, twoFactorEnabled } from '../_lib/auth.ts';
import { allowMethods, handle, readBody, requireSameOrigin, sendJson, visitorId } from '../_lib/http.ts';
import { loginSchema } from '../_lib/schemas.ts';

export default handle(async (req, res) => {
    if (!allowMethods(req, res, ['GET', 'POST', 'DELETE'])) return;
    res.setHeader('X-Robots-Tag', 'noindex');

    if (req.method === 'GET') {
        sendJson(res, 200, { configured: adminConfigured(), twoFactor: twoFactorEnabled(), signedIn: await isAdmin(req) });
        return;
    }

    requireSameOrigin(req);
    if (req.method === 'DELETE') {
        await logout(req, res);
        sendJson(res, 200, { ok: true });
        return;
    }

    const { password, code } = await readBody(req, loginSchema, 4 * 1024);
    await login(req, res, password, code, visitorId(req));
    sendJson(res, 200, { ok: true });
});

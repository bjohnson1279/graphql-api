import { Router } from 'express';
import { authenticationClient } from '../database';
import { createHmac } from 'crypto';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { hashPassword, verifyPassword } from './password';
import { authenticate, staffRoles } from './session';
const prisma = authenticationClient();
const router = Router();
router.post('/login', rateLimit({ windowMs: 900000, limit: 10, keyGenerator: req => ipKeyGenerator(req.socket.remoteAddress || '127.0.0.1') }), async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const secret = process.env.JWT_SECRET;
  if (!secret) return res.status(503).json({ error: 'Sign-in is not configured' });
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || email.length > 255 || password.length > 1024) return res.status(400).json({ error: 'Email and password are required' });
  try {
    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    const valid = await verifyPassword(password, user && /^(scrypt:|pbkdf2_sha256:)/.test(user.passwordHash) ? user.passwordHash : 'pbkdf2_sha256:600000:' + '0'.repeat(32) + ':' + '0'.repeat(64));
    if (!user || !valid || !staffRoles.includes(user.role)) return res.status(401).json({ error: 'Invalid email or password' });
    if (user.passwordHash.startsWith('scrypt:')) await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password) } });
    const actor = { id: user.id, tenantId: user.tenantId, role: user.role, email: user.email };
    const iat = Math.floor(Date.now() / 1000);
    const head = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ ...actor, iat, exp: iat + 3600 })).toString('base64url');
    const data = head + '.' + payload;
    return res.json({ token: data + '.' + createHmac('sha256', secret).update(data).digest('base64url'), user: actor });
  } catch { return res.status(503).json({ error: 'Sign-in unavailable' }); }
});
router.get('/me', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try { const user = await authenticate(req.headers.authorization); if (!staffRoles.includes(user.role)) return res.status(403).json({ error: 'Staff access is required' }); return res.json({ user }); }
  catch (error: any) { return res.status(error.status || 503).json({ error: error.status ? error.message : 'Authentication unavailable' }); }
});
export default router;

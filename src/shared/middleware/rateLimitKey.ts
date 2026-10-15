import { ipKeyGenerator } from 'express-rate-limit';

export function rateLimitKey(req: { user?: { tenantId?: string; id?: string }; ip?: string }): string {
  if (req.user?.tenantId && req.user?.id) return req.user.tenantId + ':' + req.user.id;
  return req.ip ? ipKeyGenerator(req.ip) : 'unknown-ip';
}

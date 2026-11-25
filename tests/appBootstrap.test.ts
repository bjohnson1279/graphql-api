const mockStartNotif = jest.fn();
const mockStartHealth = jest.fn();
const mockStartJobGen = jest.fn();
const mockStartPreVisit = jest.fn();
const mockStartAutoCharge = jest.fn();
const mockStartFollowUp = jest.fn();
const mockStartInventory = jest.fn();

jest.mock('../src/shared/database', () => {
  const { AsyncLocalStorage } = require('node:async_hooks');
  return {
    databaseContext: new AsyncLocalStorage(),
    verifyDatabaseRoles: jest.fn().mockResolvedValue(undefined),
    authenticationClient: jest.fn(() => ({})),
    PrismaClient: jest.fn().mockImplementation(() => ({})),
  };
});

jest.mock('../src/domains/comms/NotificationCron', () => ({ startNotificationCron: () => mockStartNotif() }));
jest.mock('../src/domains/crm/HealthScoreCron', () => ({ startHealthScoreCron: () => mockStartHealth() }));
jest.mock('../src/domains/dispatch/JobGenerationCron', () => ({ startJobGenerationCron: () => mockStartJobGen() }));
jest.mock('../src/domains/comms/PreVisitNotificationCron', () => ({ startPreVisitNotificationCron: () => mockStartPreVisit() }));
jest.mock('../src/domains/billing/autoCharge', () => ({ startAutoChargeCron: () => mockStartAutoCharge() }));
jest.mock('../src/domains/sales/FollowUpCron', () => ({ startFollowUpCron: () => mockStartFollowUp() }));
jest.mock('../src/domains/dispatch/InventoryCron', () => ({ startInventoryCron: () => mockStartInventory() }));

jest.mock('../src/shared/middleware/rateLimiter', () => ({
  apiLimiter: (_req: any, _res: any, next: any) => next(),
}));
jest.mock('../src/shared/middleware/usageMetering', () => ({
  usageMetering: (_req: any, _res: any, next: any) => next(),
}));
jest.mock('../src/shared/middleware/auditMiddleware', () => ({
  auditMiddleware: (_req: any, _res: any, next: any) => next(),
}));

const mockAuthenticate = jest.fn(async (auth?: string) => {
  if (!auth) throw Object.assign(new Error('Unauthorized'), { status: 401 });
  return { id: 'u1', tenantId: 't1', role: auth.includes('customer') ? 'CUSTOMER' : 'MANAGER' };
});
jest.mock('../src/shared/auth/session', () => ({
  authenticate: (...args: any[]) => mockAuthenticate(...args),
  requiredRoles: (p: string) => (p.startsWith('/api/v1/hr') ? ['SUPER_ADMIN', 'MANAGER'] : null),
  staffRoles: ['SUPER_ADMIN', 'MANAGER', 'DISPATCHER', 'TECHNICIAN', 'CSR'],
}));

import { startServer } from '../src/index';

describe('GraphQL API bootstrap (src/index.ts)', () => {
  let ctx: { app: any; fastify: any; server: any };

  beforeAll(async () => {
    process.env.ENABLE_BACKGROUND_JOBS = 'true';
    ctx = await startServer({ listen: false });
  });

  afterAll(async () => {
    await ctx?.server?.stop();
    await ctx?.fastify?.close();
  });

  it('starts all 7 background crons and serves /health without auth', async () => {
    expect(mockStartNotif).toHaveBeenCalledTimes(1);
    expect(mockStartHealth).toHaveBeenCalledTimes(1);
    expect(mockStartJobGen).toHaveBeenCalledTimes(1);
    expect(mockStartPreVisit).toHaveBeenCalledTimes(1);
    expect(mockStartAutoCharge).toHaveBeenCalledTimes(1);
    expect(mockStartFollowUp).toHaveBeenCalledTimes(1);
    expect(mockStartInventory).toHaveBeenCalledTimes(1);

    const res = await ctx.fastify.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    if (res.body) expect(JSON.parse(res.body)).toEqual({ status: 'ok', service: 'graphql-api' });
  });

  it('enforces auth, 403 role checks, and blocks direct /uploads access', async () => {
    const unauthRes = await ctx.fastify.inject({ method: 'GET', url: '/api/customers' });
    expect(unauthRes.statusCode).toBe(401);

    const forbiddenRes = await ctx.fastify.inject({
      method: 'GET',
      url: '/api/v1/hr/staff',
      headers: { authorization: 'Bearer customer-tok' },
    });
    expect(forbiddenRes.statusCode).toBe(403);

    const uploadRes = await ctx.fastify.inject({
      method: 'GET',
      url: '/uploads/secret.pdf',
      headers: { authorization: 'Bearer mgr-tok' },
    });
    expect(uploadRes.statusCode).toBe(404);
  });
});

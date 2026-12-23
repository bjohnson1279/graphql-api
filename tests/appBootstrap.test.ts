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
  }, 30000);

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
  }, 30000);

  it('enforces auth, 403 role checks, blocks direct /uploads, serves /graphql context, and wires /api/events SSE', async () => {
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

    // Hit /graphql expressMiddleware context builder + authenticated next()
    const gqlRes = await ctx.fastify.inject({
      method: 'POST',
      url: '/graphql',
      headers: { authorization: 'Bearer mgr-tok', 'content-type': 'application/json' },
      payload: JSON.stringify({ query: '{ __typename }' }),
    });
    expect(gqlRes.statusCode).toBe(200);

    // Exercise /api/events SSE handler directly on Express router stack (closes immediately)
    const layer = ctx.app.router.stack.find((l: any) => l.route?.path === '/api/events');
    expect(layer).toBeDefined();
    let closeCb: (() => void) | undefined;
    const mockReq: any = {
      headers: { authorization: 'Bearer mgr-tok' },
      user: { id: 'u1', tenantId: 't1', role: 'MANAGER' },
      on: (ev: string, cb: () => void) => { if (ev === 'close') closeCb = cb; },
    };
    const mockRes: any = {
      setHeader: jest.fn(),
      flushHeaders: jest.fn(),
      write: jest.fn(),
      end: jest.fn(),
    };
    layer.route.stack[0].handle(mockReq, mockRes);
    expect(mockRes.setHeader).toHaveBeenCalledWith('Content-Type', 'text/event-stream');
    closeCb?.();
  }, 30000);

  it('gives handlers an empty object when a request has no body', async () => {
    let body: unknown = 'handler not reached';
    ctx.app.post('/__body-probe', (req: any, res: any) => { body = req.body; res.end(); });
    await ctx.fastify.inject({ method: 'POST', url: '/__body-probe', headers: { authorization: 'Bearer mgr-tok' } });
    expect(body).toEqual({});
  }, 30000);

  it('binds on an ephemeral port when listen: true and shuts down cleanly', async () => {
    const prevPort = process.env.PORT;
    const prevJobs = process.env.ENABLE_BACKGROUND_JOBS;
    process.env.PORT = '0';
    process.env.ENABLE_BACKGROUND_JOBS = 'false';
    const live = await startServer({ listen: true });
    try {
      expect(live.fastify.server.address()).toBeTruthy();
    } finally {
      await live.server.stop();
      await live.fastify.close();
      if (prevPort === undefined) delete process.env.PORT; else process.env.PORT = prevPort;
      if (prevJobs === undefined) delete process.env.ENABLE_BACKGROUND_JOBS; else process.env.ENABLE_BACKGROUND_JOBS = prevJobs;
    }
  }, 30000);
});

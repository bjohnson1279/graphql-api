const mockPrisma: any = {
  $queryRaw: jest.fn(),
  $executeRawUnsafe: jest.fn(),
  chatConversation: { findMany: jest.fn() },
  chatMessage: { count: jest.fn() },
  trainingCourse: { findMany: jest.fn() },
  employeeOnboardingTask: { findMany: jest.fn() },
};

jest.mock('../src/shared/database', () => ({
  PrismaClient: jest.fn(() => mockPrisma),
}));

import playbookRoutes from '../src/domains/crm/playbookRoutes';
import catalogRoutes from '../src/domains/crm/catalogRoutes';
import deviceRoutes from '../src/domains/crm/deviceRoutes';
import inspectionRoutes from '../src/domains/crm/inspectionRoutes';
import profitabilityRoutes from '../src/domains/crm/profitabilityRoutes';
import recurringRoutes from '../src/domains/crm/recurringRoutes';
import { catalogResolvers } from '../src/domains/crm/catalogResolvers';
import { commercialResolvers } from '../src/domains/crm/commercialResolvers';
import { deviceResolvers } from '../src/domains/crm/deviceResolvers';
import { inspectionResolvers } from '../src/domains/crm/inspectionResolvers';
import { profitabilityResolvers } from '../src/domains/crm/profitabilityResolvers';
import { recurringResolvers } from '../src/domains/crm/recurringResolvers';
import { chatResolvers } from '../src/domains/comms/chatResolvers';
import { hrResolvers } from '../src/domains/hr/resolvers';
import { usageMetering } from '../src/shared/middleware/usageMetering';
import { auditMiddleware } from '../src/shared/middleware/auditMiddleware';
import { jobResolvers } from '../src/domains/dispatch/jobResolvers';
import { optimizeRoute } from '../src/domains/dispatch/dispatchController';
import { createJob } from '../src/domains/dispatch/jobController';
import { dispatchResolvers } from '../src/domains/dispatch/resolvers';

function makeRes() {
  const listeners: Record<string, Function[]> = {};
  const res: any = {
    statusCode: 200,
    body: undefined,
    set() { return this; },
    setHeader() { return this; },
    status(c: number) { this.statusCode = c; return this; },
    json(b: any) { this.body = b; return this; },
    send(b: any) { this.body = b; return this; },
    on(ev: string, fn: Function) { (listeners[ev] ||= []).push(fn); return this; },
    async emit(ev: string) { for (const fn of listeners[ev] || []) await fn(); },
  };
  return res;
}

describe('GraphQL Wave 29: last-mile CRM route/resolver catches, chat/hr resolvers, and usageMetering catch', () => {
  beforeEach(() => jest.clearAllMocks());

  it('covers error catch blocks across all 6 CRM Express routers', async () => {
    const routers = [
      playbookRoutes,
      catalogRoutes,
      deviceRoutes,
      inspectionRoutes,
      profitabilityRoutes,
      recurringRoutes,
    ];
    for (const router of routers) {
      const layer = (router as any).stack.find((l: any) => l.route);
      const handler = layer.route.stack[0].handle;
      const res = makeRes();
      await handler({ headers: {}, query: {}, body: {}, params: {} }, res);
      expect(res.statusCode).toBeGreaterThanOrEqual(400);
    }
  });

  it('covers non-CallbackError catch in all 6 CRM GraphQL resolvers', async () => {
    mockPrisma.$queryRaw.mockRejectedValue(new Error('unexpected crash'));
    const resolvers = [
      { r: catalogResolvers, q: Object.keys(catalogResolvers.Query)[0] },
      { r: commercialResolvers, q: Object.keys(commercialResolvers.Query)[0] },
      { r: deviceResolvers, q: Object.keys(deviceResolvers.Query)[0] },
      { r: inspectionResolvers, q: Object.keys(inspectionResolvers.Query)[0] },
      { r: profitabilityResolvers, q: Object.keys(profitabilityResolvers.Query)[0] },
      { r: recurringResolvers, q: Object.keys(recurringResolvers.Query)[0] },
    ];
    for (const { r, q } of resolvers) {
      await expect((r.Query as any)[q]({}, {}, {})).rejects.toThrow();
    }
  });

  it('covers chatResolvers filters, hrResolvers queries, and usageMetering DB catch', async () => {
    mockPrisma.chatConversation.findMany.mockResolvedValueOnce([]);
    const convs = await chatResolvers.Query.chatConversations(
      {},
      { status: 'OPEN', customerId: 'c1', assignedCsrId: 'u1' },
      { actor: { tenantId: 't1' } }
    );
    expect(convs).toEqual([]);

    mockPrisma.trainingCourse.findMany.mockResolvedValueOnce([{ id: 'tc1' }]);
    expect(await hrResolvers.Query.trainingCourses({}, {}, { actor: { tenantId: 't1' } })).toEqual([{ id: 'tc1' }]);

    mockPrisma.employeeOnboardingTask.findMany.mockResolvedValueOnce([{ id: 'ot1' }]);
    expect(await hrResolvers.Query.onboardingTasks({}, { userId: 'u1' }, { actor: { tenantId: 't1' } })).toEqual([{ id: 'ot1' }]);

    mockPrisma.$executeRawUnsafe.mockRejectedValueOnce(new Error('metering err'));
    const next = jest.fn();
    const mRes = makeRes();
    usageMetering({ method: 'GET', path: '/graphql', route: { path: '/graphql' }, user: { tenantId: 't1' } } as any, mRes, next);
    expect(next).toHaveBeenCalled();
    await mRes.emit('finish');

    // auditMiddleware UUID extraction + DB error catch
    mockPrisma.$executeRawUnsafe.mockRejectedValueOnce(new Error('audit err'));
    const aRes = makeRes();
    auditMiddleware(
      {
        method: 'POST',
        path: '/api/v1/jobs/11111111-1111-1111-1111-111111111111',
        ip: '127.0.0.1',
        get: () => 'jest',
        body: { ok: true },
        user: { id: 'u1', tenantId: 't1', role: 'ADMIN' },
      } as any,
      aRes,
      jest.fn()
    );
    await aRes.emit('finish');

    // jobResolvers jobSignature & recordJobSignature
    await expect(jobResolvers.Query.jobSignature({}, { jobId: 'j1' }, {})).rejects.toThrow();
    await expect(jobResolvers.Mutation.recordJobSignature({}, { jobId: 'j1', signatureSvg: '<svg/>' }, {})).rejects.toThrow();

    // dispatchController.optimizeRoute error catch
    const rOpt = makeRes();
    await optimizeRoute({ headers: {}, body: {} } as any, rOpt);
    expect(rOpt.statusCode).toBeGreaterThanOrEqual(400);

    // dispatchResolvers error catch
    const firstDispatchMutation = Object.keys(dispatchResolvers.Mutation)[0];
    await expect((dispatchResolvers.Mutation as any)[firstDispatchMutation]({}, {}, {})).rejects.toThrow();

    // jobController.createJob success path
    mockPrisma.$queryRaw.mockResolvedValueOnce([{ result: { id: 'j-new' } }]);
    const rCreate = makeRes();
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key';
    const jwt = require('jsonwebtoken');
    const tok = jwt.sign(
      { sub: '11111111-1111-1111-1111-111111111111', id: '11111111-1111-1111-1111-111111111111', tenantId: '22222222-2222-2222-2222-222222222222', role: 'ADMIN' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
    await createJob({ headers: { authorization: `Bearer ${tok}` }, body: { customerId: 'c1' }, params: {} } as any, rCreate);
    expect(rCreate.statusCode).toBe(201);
  });
});

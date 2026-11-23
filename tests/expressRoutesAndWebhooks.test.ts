const mPrismaClient: any = {
  propertyPhoto: { create: jest.fn(), findMany: jest.fn() },
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mPrismaClient),
}));

const mockActor: jest.Mock = jest.fn(() => ({ id: 'u-1', tenantId: 't-1', role: 'MANAGER' }));
const mockCmd: jest.Mock = jest.fn();

class MockCallbackError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

jest.mock('../src/domains/crm/callbackService', () => ({
  callbackActor: (...args: any[]) => mockActor(...args),
  CallbackError: MockCallbackError,
  callbackCommand: (...args: any[]) => mockCmd(...args),
}));
jest.mock('../src/domains/crm/commercialService', () => ({
  callbackActor: (...args: any[]) => mockActor(...args),
  CallbackError: MockCallbackError,
  commercialCommand: (...args: any[]) => mockCmd(...args),
}));
jest.mock('../src/domains/crm/catalogService', () => ({
  callbackActor: (...args: any[]) => mockActor(...args),
  CallbackError: MockCallbackError,
  catalogCommand: (...args: any[]) => mockCmd(...args),
}));
jest.mock('../src/domains/crm/deviceService', () => ({
  callbackActor: (...args: any[]) => mockActor(...args),
  CallbackError: MockCallbackError,
  deviceCommand: (...args: any[]) => mockCmd(...args),
}));
jest.mock('../src/domains/crm/inspectionService', () => ({
  callbackActor: (...args: any[]) => mockActor(...args),
  CallbackError: MockCallbackError,
  inspectionCommand: (...args: any[]) => mockCmd(...args),
}));
jest.mock('../src/domains/crm/profitabilityService', () => ({
  callbackActor: (...args: any[]) => mockActor(...args),
  CallbackError: MockCallbackError,
  profitabilityCommand: (...args: any[]) => mockCmd(...args),
}));
jest.mock('../src/domains/crm/recurringService', () => ({
  callbackActor: (...args: any[]) => mockActor(...args),
  CallbackError: MockCallbackError,
  recurringCommand: (...args: any[]) => mockCmd(...args),
}));
jest.mock('../src/domains/crm/playbookService', () => ({
  callbackActor: (...args: any[]) => mockActor(...args),
  CallbackError: MockCallbackError,
  playbookCommand: (...args: any[]) => mockCmd(...args),
}));

const mockConstructEvent = jest.fn();
jest.mock('../src/domains/billing/stripeService', () => ({
  stripeService: {
    constructEvent: (...args: any[]) => mockConstructEvent(...args),
  },
}));

import callbackRoutes from '../src/domains/crm/callbackRoutes';
import commercialRoutes from '../src/domains/crm/commercialRoutes';
import catalogRoutes from '../src/domains/crm/catalogRoutes';
import deviceRoutes from '../src/domains/crm/deviceRoutes';
import inspectionRoutes from '../src/domains/crm/inspectionRoutes';
import profitabilityRoutes from '../src/domains/crm/profitabilityRoutes';
import recurringRoutes from '../src/domains/crm/recurringRoutes';
import playbookRoutes from '../src/domains/crm/playbookRoutes';
import propertyRoutes from '../src/domains/dispatch/propertyRoutes';
import webhookRoutes from '../src/domains/billing/webhookRoutes';

function mockRes() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined,
    status(c: number) {
      this.statusCode = c;
      return this;
    },
    setHeader(k: string, v: string) {
      this.headers[k] = v;
      return this;
    },
    json(b: any) {
      this.body = b;
      return this;
    },
    send(b: any) {
      this.body = b;
      return this;
    },
  };
  return res;
}

function getHandler(router: any, method: string, path: string) {
  const layer = router.stack.find((l: any) => l.route?.path === path && l.route?.methods?.[method]);
  const stack = layer.route.stack;
  return stack[stack.length - 1].handle;
}

describe('GraphQL Express Routes, Property Photos, and Stripe Webhooks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('invokes GET/POST handlers and error mapping across all 7 CRM Express routers', async () => {
    mockCmd.mockResolvedValue({ ok: true });

    const routers: Array<[any, string, string]> = [
      [callbackRoutes, 'get', '/'],
      [callbackRoutes, 'post', '/'],
      [commercialRoutes, 'get', '/'],
      [commercialRoutes, 'post', '/'],
      [commercialRoutes, 'get', '/:id/summary'],
      [catalogRoutes, 'get', '/'],
      [catalogRoutes, 'post', '/'],
      [catalogRoutes, 'get', '/compliance-summary'],
      [deviceRoutes, 'get', '/'],
      [deviceRoutes, 'post', '/'],
      [deviceRoutes, 'post', '/:id/record_service'],
      [inspectionRoutes, 'post', '/:id/propose_treatment'],
      [profitabilityRoutes, 'get', '/rollup'],
      [recurringRoutes, 'post', '/:id/resolve'],
      [playbookRoutes, 'get', '/'],
      [playbookRoutes, 'post', '/'],
      [playbookRoutes, 'post', '/briefs'],
      [playbookRoutes, 'post', '/templates'],
      [inspectionRoutes, 'get', '/'],
      [inspectionRoutes, 'post', '/'],
      [profitabilityRoutes, 'get', '/'],
      [profitabilityRoutes, 'post', '/policies'],
      [recurringRoutes, 'get', '/'],
      [recurringRoutes, 'post', '/assess'],
    ];

    for (const [router, method, path] of routers) {
      const h = getHandler(router, method, path);
      const r = mockRes();
      await h({ headers: { authorization: 'Bearer tok' }, query: {}, body: {}, params: {} } as any, r);
      expect(r.statusCode).toBe(200);
      expect(r.body).toEqual({ ok: true });
    }

    mockCmd.mockRejectedValueOnce(new MockCallbackError(403, 'Denied'));
    const rErr = mockRes();
    await getHandler(commercialRoutes, 'get', '/')({ headers: {}, query: {}, params: {} } as any, rErr);
    expect(rErr.statusCode).toBe(403);

    mockCmd.mockRejectedValueOnce(new Error('Boom'));
    const r500 = mockRes();
    await getHandler(callbackRoutes, 'get', '/')({ headers: {}, query: {}, params: {} } as any, r500);
    expect(r500.statusCode).toBe(500);
  });

  it('propertyRoutes handles POST/GET /:id/photos and missing file 400', async () => {
    const postH = getHandler(propertyRoutes, 'post', '/:id/photos');
    const getH = getHandler(propertyRoutes, 'get', '/:id/photos');

    const rNoFile = mockRes();
    await postH({ params: { id: 'p-1' }, body: {} } as any, rNoFile);
    expect(rNoFile.statusCode).toBe(400);

    mPrismaClient.propertyPhoto.create.mockResolvedValueOnce({ id: 'ph-1', url: '/uploads/photos/a.jpg' });
    const rOk = mockRes();
    await postH(
      { params: { id: 'p-1' }, body: { jobId: 'j-1', caption: 'Fence', tags: '["ext"]' }, file: { filename: 'a.jpg' } } as any,
      rOk
    );
    expect(rOk.statusCode).toBe(201);

    mPrismaClient.propertyPhoto.findMany.mockResolvedValueOnce([{ id: 'ph-1' }]);
    const rGet = mockRes();
    await getH({ params: { id: 'p-1' } } as any, rGet);
    expect(rGet.body).toHaveLength(1);
  });

  it('webhookRoutes validates stripe-signature and handles payment events', () => {
    const h = getHandler(webhookRoutes, 'post', '/stripe');

    const rMissing = mockRes();
    h({ headers: {}, body: Buffer.from('{}') } as any, rMissing);
    expect(rMissing.statusCode).toBe(400);

    mockConstructEvent.mockImplementationOnce(() => {
      throw new Error('Bad sig');
    });
    const rBad = mockRes();
    h({ headers: { 'stripe-signature': 'sig' }, body: Buffer.from('{}') } as any, rBad);
    expect(rBad.statusCode).toBe(400);

    mockConstructEvent.mockReturnValueOnce({ type: 'payment_intent.succeeded' });
    const rOk = mockRes();
    h({ headers: { 'stripe-signature': 'sig' }, body: Buffer.from('{}') } as any, rOk);
    expect(rOk.body).toEqual({ received: true });

    mockConstructEvent.mockReturnValueOnce({ type: 'payment_intent.payment_failed' });
    const rFail = mockRes();
    h({ headers: { 'stripe-signature': 'sig' }, body: Buffer.from('{}') } as any, rFail);
    expect(rFail.body).toEqual({ received: true });
  });
});

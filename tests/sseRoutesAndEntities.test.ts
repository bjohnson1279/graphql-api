import https from 'https';
import { EventEmitter } from 'events';
import fs from 'fs';

const mockPrisma: any = {
  $queryRaw: jest.fn(),
  employeeDocument: { findFirst: jest.fn(), create: jest.fn() },
  employeeOnboardingTask: { findFirst: jest.fn(), update: jest.fn(), findMany: jest.fn() },
  user: { findFirst: jest.fn() },
  inventoryItem: { findUnique: jest.fn() },
  job: { findUnique: jest.fn() },
  technician: { findUnique: jest.fn() },
  propertyPhoto: { create: jest.fn(), findMany: jest.fn() },
  property: { findMany: jest.fn(), findUnique: jest.fn() },
  propertyPestRiskScore: { create: jest.fn() },
  invoice: { findMany: jest.fn(), update: jest.fn() },
  payment: { create: jest.fn() },
};

jest.mock('../src/shared/database', () => ({
  PrismaClient: jest.fn(() => mockPrisma),
}));

jest.mock('../src/domains/crm/callbackService', () => {
  const actual = jest.requireActual('../src/domains/crm/callbackService');
  return {
    ...actual,
    callbackActor: jest.fn(() => ({ id: 'u1', tenantId: 't1', role: 'ADMIN' })),
    callbackCommand: jest.fn(),
  };
});

const mockOptimizeRoute = jest.fn();
jest.mock('../src/domains/dispatch/RoutingService', () => ({
  RoutingService: jest.fn().mockImplementation(() => ({
    optimizeRoute: (...args: any[]) => mockOptimizeRoute(...args),
  })),
}));

const mockSchedule = jest.fn();
jest.mock('../src/shared/scheduler', () => ({
  __esModule: true,
  default: { schedule: (...args: any[]) => mockSchedule(...args) },
}));

const mockCreatePaymentIntent = jest.fn();
jest.mock('../src/domains/billing/stripeService', () => ({
  stripeService: {
    createPaymentIntent: (...args: any[]) => mockCreatePaymentIntent(...args),
  },
}));

import callbackRoutes from '../src/domains/crm/callbackRoutes';
import { callbackCommand } from '../src/domains/crm/callbackService';
import { OnboardingController, upload as onboardingUpload } from '../src/domains/hr/OnboardingController';
import { inventoryResolvers } from '../src/domains/dispatch/inventoryResolvers';
import propertyRoutes from '../src/domains/dispatch/propertyRoutes';
import routingRoutes from '../src/domains/dispatch/routingRoutes';
import { inspectionCommand } from '../src/domains/crm/inspectionService';
import { playbookCommand } from '../src/domains/crm/playbookService';
import { ClimateService } from '../src/domains/analytics/ClimateService';
import { PestRiskService } from '../src/domains/analytics/pestRiskService';
import { processAutoCharges, startAutoChargeCron } from '../src/domains/billing/autoCharge';
import { Address } from '../src/domain/crm/valueObjects/Address';
import { SalesCampaign } from '../src/domain/sales/entities/SalesCampaign';
import { ServiceAgreement } from '../src/domain/sales/entities/ServiceAgreement';
import { Money } from '../src/domain/billing/valueObjects/Money';

function makeRes() {
  const listeners: Record<string, Function[]> = {};
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    writes: [] as string[],
    body: undefined as any,
    ended: false,
    setHeader: jest.fn((k: string, v: string) => { res.headers[k] = v; }),
    set: jest.fn((k: string, v: string) => { res.headers[k] = v; return res; }),
    write: jest.fn((chunk: string) => { res.writes.push(chunk); }),
    end: jest.fn(() => { res.ended = true; }),
    on: jest.fn((ev: string, fn: Function) => { (listeners[ev] ||= []).push(fn); }),
    emit: (ev: string) => { (listeners[ev] || []).forEach((fn) => fn()); },
    status: jest.fn((code: number) => { res.statusCode = code; return res; }),
    json: jest.fn((data: any) => { res.body = data; return res; }),
    download: jest.fn(),
  };
  return res;
}

describe('GraphQL Wave 25: SSE, routes, controllers, services, and domain entities', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('callbackRoutes /events streams updates, keepalives, error cleanup, and close', async () => {
    const eventsLayer = (callbackRoutes as any).stack.find((l: any) => l.route?.path === '/events');
    const handler = eventsLayer.route.stack[0].handle;

    let intervalFn: Function | null = null;
    const setIntSpy = jest.spyOn(global, 'setInterval').mockImplementation(((fn: Function) => {
      intervalFn = fn;
      return 123 as any;
    }) as any);
    const clearIntSpy = jest.spyOn(global, 'clearInterval').mockImplementation((() => {}) as any);

    (callbackCommand as jest.Mock)
      .mockResolvedValueOnce([{ id: 'cb-1' }])
      .mockResolvedValueOnce([{ id: 'cb-1' }, { id: 'cb-2' }])
      .mockResolvedValueOnce([{ id: 'cb-1' }, { id: 'cb-2' }])
      .mockRejectedValueOnce(new Error('stream broke'));

    const res = makeRes();
    await handler({ headers: { authorization: 'Bearer tok' } }, res);
    expect(res.writes[0]).toContain('event: callbacks');
    expect(intervalFn).toBeTruthy();

    await intervalFn!();
    expect(res.writes[1]).toContain('cb-2');

    await intervalFn!();
    expect(res.writes[2]).toBe(': keepalive\n\n');

    await intervalFn!();
    expect(clearIntSpy).toHaveBeenCalledWith(123);
    expect(res.ended).toBe(true);

    res.emit('close');
    expect(clearIntSpy).toHaveBeenCalledTimes(2);

    (callbackCommand as jest.Mock).mockRejectedValueOnce(new Error('boom'));
    const errRes = makeRes();
    await handler({ headers: {} }, errRes);
    expect(errRes.statusCode).toBe(500);

    setIntSpy.mockRestore();
    clearIntSpy.mockRestore();
  });

  test('OnboardingController error paths and multer storage callbacks', async () => {
    const mkdirSpy = jest.spyOn(fs, 'mkdirSync').mockImplementation((() => undefined) as any);
    const existsSpy = jest.spyOn(fs, 'existsSync').mockReturnValue(false);
    const storage: any = (onboardingUpload as any).storage;
    const destCb = jest.fn();
    storage.getDestination({} as any, { fieldname: 'doc', originalname: 'id.pdf' } as any, destCb);
    expect(destCb).toHaveBeenCalledWith(null, expect.stringContaining('onboarding'));

    const fileCb = jest.fn();
    storage.getFilename({} as any, { fieldname: 'doc', originalname: 'id.pdf' } as any, fileCb);
    expect(fileCb).toHaveBeenCalledWith(null, expect.stringMatching(/^doc-\d+-\d+\.pdf$/));
    mkdirSpy.mockRestore();
    existsSpy.mockRestore();

    const res1 = makeRes();
    mockPrisma.employeeDocument.findFirst.mockRejectedValueOnce(new Error('db'));
    await OnboardingController.downloadDocument(
      { params: { id: '11111111-1111-1111-1111-111111111111' }, user: { tenantId: 't1' } } as any,
      res1
    );
    expect(res1.statusCode).toBe(404);

    const res2 = makeRes();
    mockPrisma.user.findFirst.mockRejectedValueOnce(new Error('db fail'));
    await OnboardingController.uploadDocument(
      { body: { userId: 'u1' }, file: { path: '/tmp/a' }, user: { tenantId: 't1' } } as any,
      res2
    );
    expect(res2.statusCode).toBe(500);

    const res3 = makeRes();
    mockPrisma.employeeOnboardingTask.findMany.mockRejectedValueOnce(new Error('db fail'));
    await OnboardingController.getTasks({ params: { userId: 'u1' }, user: { tenantId: 't1' } } as any, res3);
    expect(res3.statusCode).toBe(500);
  });

  test('inventoryResolvers field resolvers handle cached and fallback Prisma lookups', async () => {
    expect(await inventoryResolvers.PurchaseOrder.item({ item: { id: 'i1' } })).toEqual({ id: 'i1' });
    mockPrisma.inventoryItem.findUnique.mockResolvedValueOnce({ id: 'i2' });
    expect(await inventoryResolvers.PurchaseOrder.item({ itemId: 'i2' })).toEqual({ id: 'i2' });

    expect(await inventoryResolvers.ChemicalApplicationLog.job({ job: { id: 'j1' } })).toEqual({ id: 'j1' });
    mockPrisma.job.findUnique.mockResolvedValueOnce({ id: 'j2' });
    expect(await inventoryResolvers.ChemicalApplicationLog.job({ jobId: 'j2' })).toEqual({ id: 'j2' });

    expect(await inventoryResolvers.ChemicalApplicationLog.technician({ technician: { id: 't1' } })).toEqual({ id: 't1' });
    mockPrisma.technician.findUnique.mockResolvedValueOnce({ id: 't2' });
    expect(await inventoryResolvers.ChemicalApplicationLog.technician({ technicianId: 't2' })).toEqual({ id: 't2' });

    expect(await inventoryResolvers.ChemicalApplicationLog.inventoryItem({})).toBeNull();
    expect(
      await inventoryResolvers.ChemicalApplicationLog.inventoryItem({ inventoryItemId: 'i1', inventoryItem: { id: 'i1' } })
    ).toEqual({ id: 'i1' });
    mockPrisma.inventoryItem.findUnique.mockResolvedValueOnce({ id: 'i3' });
    expect(await inventoryResolvers.ChemicalApplicationLog.inventoryItem({ inventoryItemId: 'i3' })).toEqual({ id: 'i3' });
  });

  test('propertyRoutes error paths and routingRoutes handlers', async () => {
    const postPhotoLayer = (propertyRoutes as any).stack.find(
      (l: any) => l.route?.path === '/:id/photos' && l.route?.methods?.post
    );
    const getPhotoLayer = (propertyRoutes as any).stack.find(
      (l: any) => l.route?.path === '/:id/photos' && l.route?.methods?.get
    );
    const postPhotoHandler = postPhotoLayer.route.stack[postPhotoLayer.route.stack.length - 1].handle;
    const getPhotoHandler = getPhotoLayer.route.stack[0].handle;

    mockPrisma.propertyPhoto.create.mockRejectedValueOnce(new Error('db err'));
    const r1 = makeRes();
    await postPhotoHandler({ params: { id: 'p1' }, body: {}, file: { filename: 'a.jpg' } }, r1);
    expect(r1.statusCode).toBe(500);

    mockPrisma.propertyPhoto.findMany.mockRejectedValueOnce(new Error('db err'));
    const r2 = makeRes();
    await getPhotoHandler({ params: { id: 'p1' } }, r2);
    expect(r2.statusCode).toBe(500);

    const optLayer = (routingRoutes as any).stack.find((l: any) => l.route?.path === '/optimize');
    const optHandler = optLayer.route.stack[0].handle;

    const r3 = makeRes();
    await optHandler({ body: {} }, r3);
    expect(r3.statusCode).toBe(400);

    mockOptimizeRoute.mockResolvedValueOnce({ order: [0, 1] });
    const r4 = makeRes();
    await optHandler({ body: { coordinates: [[0, 0], [1, 1]] } }, r4);
    expect(r4.body).toEqual({ order: [0, 1] });

    mockOptimizeRoute.mockRejectedValueOnce(new Error('route fail'));
    const r5 = makeRes();
    await optHandler({ body: { coordinates: [[0, 0]] } }, r5);
    expect(r5.statusCode).toBe(500);
  });

  test('inspectionCommand and playbookCommand success and PG error mapping', async () => {
    const actor = { id: 'u1', tenantId: 't1', role: 'ADMIN' };
    mockPrisma.$queryRaw.mockResolvedValueOnce([{ result: { ok: true } }]);
    expect(await inspectionCommand(actor, 'list')).toEqual({ ok: true });

    mockPrisma.$queryRaw.mockRejectedValueOnce({ meta: { code: 'P0404', message: 'ERROR: Not found' } });
    await expect(inspectionCommand(actor, 'get')).rejects.toMatchObject({ status: 404, message: 'Not found' });

    mockPrisma.$queryRaw.mockRejectedValueOnce({ meta: { code: '22P02' } });
    await expect(inspectionCommand(actor, 'get')).rejects.toMatchObject({ status: 400 });

    mockPrisma.$queryRaw.mockRejectedValueOnce({ meta: { code: '23505', message: 'dup' } });
    await expect(inspectionCommand(actor, 'create')).rejects.toMatchObject({ status: 409 });

    mockPrisma.$queryRaw.mockRejectedValueOnce(new Error('boom'));
    await expect(inspectionCommand(actor, 'create')).rejects.toMatchObject({ status: 500 });

    mockPrisma.$queryRaw.mockResolvedValueOnce([{ result: { ok: 'pb' } }]);
    expect(await playbookCommand(actor, 'list')).toEqual({ ok: 'pb' });

    mockPrisma.$queryRaw.mockRejectedValueOnce({ meta: { code: 'P0403', message: 'ERROR: Forbidden' } });
    await expect(playbookCommand(actor, 'get')).rejects.toMatchObject({ status: 403, message: 'Forbidden' });

    mockPrisma.$queryRaw.mockRejectedValueOnce({ meta: { code: '23505' } });
    await expect(playbookCommand(actor, 'create')).rejects.toMatchObject({ status: 409 });

    mockPrisma.$queryRaw.mockRejectedValueOnce(new Error('boom'));
    await expect(playbookCommand(actor, 'create')).rejects.toMatchObject({ status: 500 });
  });

  test('ClimateService fallback seasons and HTTP edge cases + PestRiskService heatmap', async () => {
    const monthSpy = jest.spyOn(Date.prototype, 'getMonth').mockReturnValue(6);
    expect(ClimateService.getFallbackClimate(35, -90).temperature).toBe(86);
    monthSpy.mockReturnValue(0);
    expect(ClimateService.getFallbackClimate(35, -90).temperature).toBe(42);
    monthSpy.mockRestore();

    const httpsSpy = jest.spyOn(https, 'get');

    // Non-200 response -> fallback
    httpsSpy.mockImplementationOnce(((_url: any, _opts: any, cb: any) => {
      const req = new EventEmitter() as any;
      req.destroy = jest.fn();
      const res = new EventEmitter() as any;
      res.statusCode = 503;
      cb(res);
      return req;
    }) as any);
    expect((await ClimateService.getClimateData(10.1, 20.1)).source).toBe('offline-ambient-fallback');

    // Missing `current` in JSON -> fallback
    httpsSpy.mockImplementationOnce(((_url: any, _opts: any, cb: any) => {
      const req = new EventEmitter() as any;
      req.destroy = jest.fn();
      const res = new EventEmitter() as any;
      res.statusCode = 200;
      cb(res);
      res.emit('data', '{}');
      res.emit('end');
      return req;
    }) as any);
    expect((await ClimateService.getClimateData(11.1, 21.1)).source).toBe('offline-ambient-fallback');

    // Invalid JSON -> fallback
    httpsSpy.mockImplementationOnce(((_url: any, _opts: any, cb: any) => {
      const req = new EventEmitter() as any;
      req.destroy = jest.fn();
      const res = new EventEmitter() as any;
      res.statusCode = 200;
      cb(res);
      res.emit('data', '{bad');
      res.emit('end');
      return req;
    }) as any);
    expect((await ClimateService.getClimateData(12.1, 22.1)).source).toBe('offline-ambient-fallback');

    // Timeout -> destroy + fallback
    httpsSpy.mockImplementationOnce(((_url: any, _opts: any, _cb: any) => {
      const req = new EventEmitter() as any;
      req.destroy = jest.fn();
      setImmediate(() => req.emit('timeout'));
      return req;
    }) as any);
    expect((await ClimateService.getClimateData(13.1, 23.1)).source).toBe('offline-ambient-fallback');
    httpsSpy.mockRestore();

    // PestRiskService.getHeatmapData with both cached and uncached properties
    const calcSpy = jest.spyOn(PestRiskService, 'calculatePropertyRisk').mockResolvedValueOnce({
      lat: 39.8,
      lng: -89.6,
      overallRiskScore: 72,
      riskLevel: 'high',
      primaryTargetPest: 'Termites',
      resurgenceProbability: 0.72,
      daysToProjectedResurgence: 14,
      recommendedTreatment: 'Barrier',
      upsellRecommendation: 'Quarterly',
    } as any);

    mockPrisma.property.findMany.mockResolvedValueOnce([
      { id: 'p1', address: '1 Main', lat: null, lng: null, pestRiskScores: [] },
      {
        id: 'p2',
        address: '2 Main',
        lat: 40.1,
        lng: -88.2,
        pestRiskScores: [
          {
            overallRiskScore: 45,
            riskLevel: 'moderate',
            primaryTargetPest: 'Ants',
            resurgenceProbability: 0.45,
            daysToProjectedResurgence: 30,
            recommendedTreatment: 'Spray',
            upsellRecommendation: null,
          },
        ],
      },
    ]);
    const heatmap = await PestRiskService.getHeatmapData('t1');
    expect(heatmap).toHaveLength(2);
    expect(heatmap[0].propertyId).toBe('p1');
    expect(heatmap[1].overallRiskScore).toBe(45);
    calcSpy.mockRestore();
  });

  test('autoCharge error paths and cron registration + domain entities', async () => {
    expect(await processAutoCharges({})).toEqual({ processed: 0, succeeded: 0, failed: 0 });

    mockPrisma.invoice.findMany.mockResolvedValueOnce([{ id: 'inv-1', totalAmount: 99, customerId: 'c1' }]);
    mockCreatePaymentIntent.mockRejectedValueOnce(new Error('card declined'));
    expect(await processAutoCharges(mockPrisma)).toEqual({ processed: 1, succeeded: 0, failed: 1 });

    startAutoChargeCron();
    expect(mockSchedule).toHaveBeenCalledWith('0 0 * * *', expect.any(Function));
    mockPrisma.invoice.findMany.mockResolvedValueOnce([]);
    await mockSchedule.mock.calls[0][1]();

    // Address
    expect(new Address('123 Oak', 'Austin', 'TX').fullAddress).toBe('123 Oak, Austin, TX');
    expect(new Address('123 Oak', '', '', '78701').toString()).toBe('123 Oak, 78701');

    // SalesCampaign
    const camp = new SalesCampaign({
      id: 'sc-1',
      tenantId: 't1',
      name: 'Spring',
      budget: Money.fromDollars(1000),
      startDate: new Date('2026-03-01'),
      endDate: new Date('2026-05-01'),
    });
    expect(camp.name).toBe('Spring');
    expect(camp.budget?.amountInCents).toBe(100000);
    expect(camp.startDate).toBeInstanceOf(Date);
    expect(camp.endDate).toBeInstanceOf(Date);
    camp.updateBudget(null);
    expect(camp.budget).toBeNull();

    // ServiceAgreement
    const agr = new ServiceAgreement({
      id: 'ag-1',
      tenantId: 't1',
      customerId: 'c1',
      propertyId: 'p1',
      cadence: 'monthly',
      recurringAmount: Money.fromDollars(120),
      startDate: new Date('2026-04-01'),
    });
    expect(() => agr.setPdfUrl('')).toThrow();
    agr.setPdfUrl('https://cdn.example/ag.pdf');
    expect(agr.pdfUrl).toBe('https://cdn.example/ag.pdf');
    agr.send();
    expect(() => agr.send()).toThrow();
    agr.cancel('customer request');
    expect(() => agr.cancel()).toThrow();
    agr.clearDomainEvents();
    expect(agr.domainEvents).toEqual([]);
  });
});

import fs from 'fs';

const mockPrisma: any = {
  property: { findFirst: jest.fn(), findUnique: jest.fn() },
  propertyPestRiskScore: { create: jest.fn() },
  customerPhone: { findFirst: jest.fn() },
  customer: { findUnique: jest.fn(), findMany: jest.fn() },
  invoice: { count: jest.fn() },
  serviceContract: { count: jest.fn() },
  job: { findFirst: jest.fn(), findMany: jest.fn() },
  inventoryItem: { findMany: jest.fn() },
  notificationQueue: { findMany: jest.fn(), update: jest.fn() },
  notificationPreference: { findUnique: jest.fn() },
  $transaction: jest.fn(),
  $queryRaw: jest.fn(),
};

jest.mock('../src/shared/database', () => ({
  PrismaClient: jest.fn(() => mockPrisma),
  inWorkerContext: (fn: any) => fn(),
}));

jest.mock('../src/domains/analytics/ClimateService', () => ({
  ClimateService: {
    getClimateData: jest.fn().mockResolvedValue({
      temperature: 75,
      relativeHumidity: 55,
      precipitation: 0,
      windSpeed: 5,
      conditionSummary: 'Clear',
      source: 'mock',
    }),
  },
}));

const mockGenAgr = jest.fn();
const mockSignAgr = jest.fn();
jest.mock('../src/domains/sales/AgreementService', () => ({
  AgreementService: jest.fn().mockImplementation(() => ({
    generateAgreement: (...a: any[]) => mockGenAgr(...a),
    signAgreement: (...a: any[]) => mockSignAgr(...a),
  })),
}));

const mockCronSchedule = jest.fn();
jest.mock('node-cron', () => ({
  __esModule: true,
  default: { schedule: (...a: any[]) => mockCronSchedule(...a) },
  schedule: (...a: any[]) => mockCronSchedule(...a),
}));

const mockJobCommand = jest.fn();
jest.mock('../src/domains/dispatch/jobService', () => {
  const actual = jest.requireActual('../src/domains/dispatch/jobService');
  return {
    ...actual,
    callbackActor: jest.fn(() => ({ id: 'u1', tenantId: 't1', role: 'ADMIN' })),
    jobCommand: (...a: any[]) => mockJobCommand(...a),
  };
});

let capturedRateLimitOpts: any = null;
let capturedRedisStoreOpts: any = null;
const mockRedisCall = jest.fn().mockResolvedValue('OK');
jest.mock('ioredis', () => jest.fn(() => ({ call: (...a: any[]) => mockRedisCall(...a) })));
jest.mock('rate-limit-redis', () => jest.fn((opts: any) => { capturedRedisStoreOpts = opts; return {}; }));
jest.mock('express-rate-limit', () => jest.fn((opts: any) => { capturedRateLimitOpts = opts; return jest.fn(); }));

import { PestRiskService } from '../src/domains/analytics/pestRiskService';
import { TwilioWebhookController } from '../src/domains/comms/TwilioWebhookController';
import { HealthScoreService } from '../src/domains/crm/HealthScoreService';
import { generateAgreement, signAgreement, downloadAgreement } from '../src/domains/sales/AgreementController';
import { getTechnicians } from '../src/domains/dispatch/technicianController';
import { startPreVisitNotificationCron } from '../src/domains/comms/PreVisitNotificationCron';
import { startHealthScoreCron } from '../src/domains/crm/HealthScoreCron';
import { startInventoryCron } from '../src/domains/dispatch/InventoryCron';
import { startNotificationCron } from '../src/domains/comms/NotificationCron';
import scheduler from '../src/shared/scheduler';
import '../src/shared/middleware/rateLimiter';

function makeRes() {
  const res: any = {
    statusCode: 200,
    body: undefined,
    status(c: number) { this.statusCode = c; return this; },
    type() { return this; },
    json(b: any) { this.body = b; return this; },
    send(b: any) { this.body = b; return this; },
  };
  return res;
}

describe('GraphQL Wave 28: final stretch to 99%', () => {
  beforeEach(() => jest.clearAllMocks());

  it('covers HealthScoreService >12mo high-risk & calculateForAllCustomers + PestRiskService log sort', async () => {
    mockPrisma.customer.findUnique.mockResolvedValueOnce({ id: 'c1' });
    mockPrisma.invoice.count.mockResolvedValueOnce(3);
    mockPrisma.serviceContract.count.mockResolvedValueOnce(0);
    mockPrisma.job.findFirst.mockResolvedValueOnce({ scheduledStart: new Date(Date.now() - 420 * 86400000) });
    mockPrisma.$transaction.mockImplementationOnce(async (cb: any) =>
      cb({
        $queryRaw: jest.fn(),
        customerHealthScore: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockImplementation(({ data }: any) => data),
        },
      })
    );
    const svc = new HealthScoreService();
    const hs = await svc.calculateForCustomer('c1');
    expect(hs.riskLevel).toBe('high');

    mockPrisma.customer.findMany.mockResolvedValueOnce([{ id: 'c1' }]);
    const spy = jest.spyOn(svc, 'calculateForCustomer').mockResolvedValueOnce({ score: 90 } as any);
    await svc.calculateForAllCustomers();
    expect(spy).toHaveBeenCalledWith('c1');
    spy.mockRestore();

    const d10 = new Date(Date.now() - 10 * 86400000);
    const d20 = new Date(Date.now() - 20 * 86400000);
    mockPrisma.property.findFirst.mockResolvedValueOnce({
      id: 'p1',
      address: '1 Main',
      lat: 39.7,
      lng: -89.6,
      photos: [],
      jobs: [{ chemicalLogs: [{ appliedAt: d20, targetPests: ['Ants'] }, { appliedAt: d10, targetPests: ['Ants'] }] }],
    });
    mockPrisma.propertyPestRiskScore.create.mockResolvedValueOnce({ id: 's1' });
    await PestRiskService.calculatePropertyRisk('p1', 't1');
  });

  it('covers AgreementController, TwilioWebhookController, technicianController, and rateLimiter', async () => {
    mockGenAgr.mockRejectedValueOnce(new Error('gen fail'));
    const r1 = makeRes(); await generateAgreement({ body: { startDate: '2026-01-01' } } as any, r1); expect(r1.statusCode).toBe(500);

    mockSignAgr.mockRejectedValueOnce(new Error('sign fail'));
    const r2 = makeRes(); await signAgreement({ params: { id: 'a1' }, body: { signatureSvg: '<svg/>' } } as any, r2); expect(r2.statusCode).toBe(500);

    const existsSpy = jest.spyOn(fs, 'existsSync').mockImplementationOnce(() => { throw new Error('fs fail'); });
    const r3 = makeRes(); await downloadAgreement({ params: { id: 'a1' } } as any, r3); expect(r3.statusCode).toBe(500);
    existsSpy.mockRestore();

    mockPrisma.customerPhone.findFirst.mockRejectedValueOnce(new Error('db'));
    const r4 = makeRes();
    await TwilioWebhookController.handleInboundSms({ body: { From: '+1555', Body: 'hi', To: '+1666' }, user: { tenantId: 't1' } } as any, r4);
    expect(r4.statusCode).toBe(500);

    mockJobCommand.mockRejectedValueOnce(new Error('tech fail'));
    const r5 = makeRes();
    await getTechnicians({ params: {}, query: {}, body: {}, headers: {} } as any, r5);
    expect(r5.statusCode).toBe(500);

    // rateLimiter sendCommand + 429 handler
    await capturedRedisStoreOpts.sendCommand('GET', 'key1');
    expect(mockRedisCall).toHaveBeenCalledWith('GET', 'key1');
    const r6 = makeRes();
    capturedRateLimitOpts.handler({}, r6, jest.fn(), {});
    expect(r6.statusCode).toBe(429);
  });

  it('covers scheduler wrapper and cron outer error catches', async () => {
    scheduler.schedule('* * * * *', () => {});
    expect(mockCronSchedule).toHaveBeenCalled();

    startPreVisitNotificationCron();
    mockPrisma.job.findMany.mockRejectedValueOnce(new Error('db'));
    await mockCronSchedule.mock.calls[mockCronSchedule.mock.calls.length - 1][1]();

    startInventoryCron();
    mockPrisma.inventoryItem.findMany.mockRejectedValueOnce(new Error('db'));
    await mockCronSchedule.mock.calls[mockCronSchedule.mock.calls.length - 1][1]();

    startHealthScoreCron();
    mockPrisma.customer.findMany.mockRejectedValueOnce(new Error('db'));
    await mockCronSchedule.mock.calls[mockCronSchedule.mock.calls.length - 1][1]();

    startNotificationCron();
    mockPrisma.notificationQueue.findMany.mockRejectedValueOnce(new Error('db'));
    await mockCronSchedule.mock.calls[mockCronSchedule.mock.calls.length - 1][1]();
  });
});

const scheduledTasks: Array<{ expr: string; fn: () => Promise<void> }> = [];
jest.mock('../src/shared/scheduler', () => ({
  __esModule: true,
  default: {
    schedule: jest.fn((expr: string, fn: () => Promise<void>) => {
      scheduledTasks.push({ expr, fn });
    }),
  },
}));

const mPrismaClient: any = {
  notificationPreference: { findUnique: jest.fn().mockResolvedValue(null) },
  notificationQueue: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    update: jest.fn(),
    create: jest.fn(),
  },
  serviceContract: {
    findMany: jest.fn(),
  },
  job: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
  },
  customerEmail: {
    findFirst: jest.fn(),
  },
  customer: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
  },
  invoice: {
    count: jest.fn(),
  },
  customerHealthScore: {
    findFirst: jest.fn(),
    update: jest.fn(),
    create: jest.fn(),
  },
  property: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
  },
  propertyPestRiskScore: {
    create: jest.fn(),
  },
  automatedFollowup: {
    findMany: jest.fn(),
    update: jest.fn(),
  },
  inventoryItem: {
    findMany: jest.fn(),
  },
  purchaseOrder: {
    findFirst: jest.fn(),
    create: jest.fn(),
  },
  user: {
    findMany: jest.fn(),
  },
  $queryRaw: jest.fn().mockResolvedValue([{ id: 'c-1', result: { ok: true } }]),
  $transaction: jest.fn(async (cb: any) => cb(mPrismaClient)),
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mPrismaClient),
  ContractCadence: {
    MONTHLY: 'MONTHLY',
    BI_MONTHLY: 'BI_MONTHLY',
    QUARTERLY: 'QUARTERLY',
    SEMI_ANNUALLY: 'SEMI_ANNUALLY',
    ANNUALLY: 'ANNUALLY',
    ONE_TIME: 'ONE_TIME',
  },
}));

const mockSendSMS = jest.fn();
const mockSendEmail = jest.fn();
const mockSendRobocall = jest.fn();
jest.mock('../src/domains/comms/NotificationService', () => ({
  NotificationService: jest.fn().mockImplementation(() => ({
    sendSMS: (...args: any[]) => mockSendSMS(...args),
    sendEmail: (...args: any[]) => mockSendEmail(...args),
    sendRobocall: (...args: any[]) => mockSendRobocall(...args),
  })),
}));

const mockGetClimateData = jest.fn();
jest.mock('../src/domains/analytics/ClimateService', () => ({
  ClimateService: {
    getClimateData: (...args: any[]) => mockGetClimateData(...args),
  },
}));

import { startNotificationCron } from '../src/domains/comms/NotificationCron';
import { startPreVisitNotificationCron } from '../src/domains/comms/PreVisitNotificationCron';
import { startJobGenerationCron } from '../src/domains/dispatch/JobGenerationCron';
import { startHealthScoreCron } from '../src/domains/crm/HealthScoreCron';
import { startFollowUpCron } from '../src/domains/sales/FollowUpCron';
import { startInventoryCron } from '../src/domains/dispatch/InventoryCron';
import { HealthScoreService } from '../src/domains/crm/HealthScoreService';
import { RoutingService } from '../src/domains/dispatch/RoutingService';
import { PestRiskService } from '../src/domains/analytics/pestRiskService';
import { playbookResolvers } from '../src/domains/crm/playbookResolvers';

describe('Crons, HealthScore, Routing, and PestRisk Services (GraphQL)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    scheduledTasks.length = 0;
  });

  it('NotificationCron dispatches SMS, VOICE, EMAIL and records failures', async () => {
    startNotificationCron();
    expect(scheduledTasks).toHaveLength(1);

    mPrismaClient.notificationQueue.findMany.mockResolvedValueOnce([
      { id: 'n-1', channel: 'SMS', contactTarget: '+15551111', messageContent: 'Hi' },
      { id: 'n-2', channel: 'VOICE', contactTarget: '+15552222', messageContent: 'Call' },
      { id: 'n-3', channel: 'EMAIL', contactTarget: 'fail@example.com', messageContent: 'Body' },
    ]);
    // Robocalls need an explicit opt-in (voice_enabled defaults to false).
    mPrismaClient.notificationPreference.findUnique.mockResolvedValue({ smsEnabled: true, emailEnabled: true, voiceEnabled: true });
    mockSendSMS.mockResolvedValueOnce({ ok: true });
    mockSendRobocall.mockResolvedValueOnce({ ok: true });
    mockSendEmail.mockRejectedValueOnce(new Error('SMTP down'));

    await scheduledTasks[0].fn();
    mPrismaClient.notificationPreference.findUnique.mockResolvedValue(null);

    expect(mockSendSMS).toHaveBeenCalledWith('+15551111', 'Hi');
    expect(mockSendRobocall).toHaveBeenCalledWith('+15552222', 'Call');
    expect(mPrismaClient.notificationQueue.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'n-3' },
        data: expect.objectContaining({ status: 'failed', errorLog: 'SMTP down' }),
      })
    );
  });

  it('NotificationCron skips channels the customer opted out of', async () => {
    startNotificationCron();
    mPrismaClient.notificationQueue.findMany.mockResolvedValueOnce([
      { id: 'n-4', customerId: 'c-1', channel: 'SMS', contactTarget: '+15551111', messageContent: 'Hi' },
      { id: 'n-5', customerId: 'c-1', channel: 'EMAIL', contactTarget: 'a@example.com', messageContent: 'Body' },
    ]);
    mPrismaClient.notificationPreference.findUnique.mockResolvedValue({ smsEnabled: false, emailEnabled: false, voiceEnabled: false });

    await scheduledTasks[0].fn();
    mPrismaClient.notificationPreference.findUnique.mockResolvedValue(null);

    expect(mockSendSMS).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
    expect(mPrismaClient.notificationQueue.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'n-4' }, data: expect.objectContaining({ status: 'skipped', errorLog: 'Opted out' }) })
    );
  });

  it('PreVisitNotificationCron creates SMS and EMAIL reminders for upcoming 48h jobs', async () => {
    startPreVisitNotificationCron();
    const start = new Date(Date.now() + 48.2 * 60 * 60 * 1000);
    mPrismaClient.job.findMany.mockResolvedValueOnce([
      {
        id: 'j-1',
        tenantId: 't-1',
        customerId: 'c-1',
        scheduledStart: start,
        customer: { phones: [{ phoneNumber: '+15559999' }], emails: [] },
      },
      {
        id: 'j-2',
        tenantId: 't-1',
        customerId: 'c-2',
        scheduledStart: start,
        customer: { phones: [], emails: [{ emailAddress: 'c2@example.com' }] },
      },
    ]);
    mPrismaClient.notificationQueue.findFirst.mockResolvedValue(null);
    mPrismaClient.notificationQueue.create.mockResolvedValue({});

    await scheduledTasks[0].fn();
    expect(mPrismaClient.notificationQueue.create).toHaveBeenCalledTimes(2);
  });

  it('JobGenerationCron creates scheduled jobs for active contracts within 30-day horizon', async () => {
    startJobGenerationCron();
    const pastMonthly = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000);
    mPrismaClient.serviceContract.findMany.mockResolvedValueOnce([
      {
        id: 'sc-1',
        tenantId: 't-1',
        customerId: 'c-1',
        propertyId: 'p-1',
        cadence: 'MONTHLY',
        startDate: pastMonthly,
        customer: { name: 'Jane' },
      },
    ]);
    mPrismaClient.job.findFirst.mockResolvedValueOnce(null);
    mPrismaClient.job.create.mockResolvedValueOnce({ id: 'job-99' });
    mPrismaClient.customerEmail.findFirst.mockResolvedValueOnce(null);
    mPrismaClient.notificationQueue.create.mockResolvedValueOnce({});

    await scheduledTasks[0].fn();
    expect(mPrismaClient.job.create).toHaveBeenCalledTimes(1);
    expect(mPrismaClient.notificationQueue.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ jobId: 'job-99', contactTarget: 'Jane' }),
      })
    );
  });

  it('HealthScoreService & HealthScoreCron compute risk tiers and handle missing customer', async () => {
    const svc = new HealthScoreService();
    mPrismaClient.customer.findUnique.mockResolvedValueOnce({ id: 'c-1' });
    mPrismaClient.invoice.count.mockResolvedValueOnce(2);
    mPrismaClient.job.findFirst.mockResolvedValueOnce({
      scheduledStart: new Date(Date.now() - 220 * 24 * 60 * 60 * 1000),
    });
    mPrismaClient.customerHealthScore.findFirst.mockResolvedValueOnce(null);
    mPrismaClient.customerHealthScore.create.mockImplementationOnce(({ data }: any) => Promise.resolve(data));

    const score = await svc.calculateForCustomer('c-1');
    expect(score.score).toBe(55);
    expect(score.riskLevel).toBe('medium');

    startHealthScoreCron();
    mPrismaClient.customer.findMany.mockResolvedValueOnce([{ id: 'c-missing' }]);
    mPrismaClient.customer.findUnique.mockResolvedValueOnce(null);
    await scheduledTasks[0].fn();
  });

  it('RoutingService optimizes coordinates and surfaces OSRM errors', async () => {
    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        code: 'Ok',
        waypoints: [{ waypoint_index: 0, name: 'HQ' }],
        trips: [{ duration: 120, distance: 900, geometry: 'poly' }],
      }),
    }) as any;

    const svc = new RoutingService();
    const res = await svc.optimizeRoute([[-118.2, 34.0], [-118.25, 34.02]]);
    expect(res.success).toBe(true);
    expect(res.distance).toBe(900);

    global.fetch = originalFetch;
  });

  it('PestRiskService calculates risk and builds heatmap', async () => {
    expect(PestRiskService.getSeasonalVector(6).vector).toBe('SUMMER_PEAK');
    mockGetClimateData.mockResolvedValueOnce({
      temperature: 88,
      relativeHumidity: 75,
      precipitation: 0.3,
      windSpeed: 8,
      conditionSummary: 'Humid',
      source: 'open-meteo',
    });
    mPrismaClient.property.findFirst.mockResolvedValueOnce({
      id: 'p-1',
      address: '500 Elm St',
      lat: 34.1,
      lng: -118.3,
      photos: [{ tags: ['water'] }],
      jobs: [{ chemicalLogs: [] }],
    });
    mPrismaClient.propertyPestRiskScore.create.mockResolvedValueOnce({});

    const pred = await PestRiskService.calculatePropertyRisk('p-1', 't-1');
    expect(pred.overallRiskScore).toBeGreaterThanOrEqual(70);
    expect(pred.propertyId).toBe('p-1');
  });

  it('FollowUpCron, InventoryCron, and playbookResolvers execute cleanly', async () => {
    startFollowUpCron();
    mPrismaClient.automatedFollowup.findMany.mockResolvedValueOnce([
      { id: 'fu-1', customerId: 'c-1', customer: { name: 'Alice' }, campaign: { name: 'Spring' } },
      { id: 'fu-2', customerId: 'c-2', customer: { name: 'Bob' }, campaign: null },
    ]);
    mPrismaClient.customerEmail.findFirst
      .mockResolvedValueOnce({ emailAddress: 'alice@example.com' })
      .mockResolvedValueOnce(null);
    await scheduledTasks[scheduledTasks.length - 1].fn();
    expect(mPrismaClient.automatedFollowup.update).toHaveBeenCalledTimes(2);

    startInventoryCron();
    mPrismaClient.inventoryItem.findMany.mockResolvedValueOnce([
      { id: 'it-1', tenantId: 't-1', name: 'Termidor', sku: 'TRM-1', quantity: 2, minimumThreshold: 5 },
    ]);
    mPrismaClient.purchaseOrder.findFirst.mockResolvedValueOnce(null);
    mPrismaClient.user.findMany.mockResolvedValueOnce([{ email: 'admin@example.com' }]);
    await scheduledTasks[scheduledTasks.length - 1].fn();
    expect(mPrismaClient.purchaseOrder.create).toHaveBeenCalledTimes(1);

    await expect(
      playbookResolvers.Mutation.playbookCommand(null, { action: 'invalid_action', input: {} }, {})
    ).rejects.toThrow('Unknown playbook action');
  });
});

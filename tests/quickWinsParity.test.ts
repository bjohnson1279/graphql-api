const mPrisma: any = {
  job: { findMany: jest.fn() },
  customer: { findMany: jest.fn() },
  invoice: { findMany: jest.fn() },
  chemicalApplicationLog: { findMany: jest.fn() },
  notificationQueue: { findMany: jest.fn(), update: jest.fn() },
  notificationPreference: { findUnique: jest.fn(), upsert: jest.fn() },
  customerPhone: { findFirst: jest.fn() },
  contactLog: { create: jest.fn() },
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mPrisma),
}));

jest.mock('../src/shared/scheduler', () => ({
  __esModule: true,
  default: { schedule: jest.fn() },
}));

const mockSendSMS = jest.fn();
const mockSendEmail = jest.fn();
const mockSendRobocall = jest.fn();
jest.mock('../src/domains/comms/NotificationService', () => ({
  NotificationService: jest.fn(() => ({
    sendSMS: mockSendSMS,
    sendEmail: mockSendEmail,
    sendRobocall: mockSendRobocall,
  })),
}));

jest.mock('../src/domains/comms/eventBus', () => ({
  eventBus: { broadcast: jest.fn() },
}));

const mockInspectionCommand = jest.fn();
jest.mock('../src/domains/crm/inspectionService', () => ({
  callbackActor: (auth?: string) => ({ auth }),
  CallbackError: class CallbackError extends Error {
    constructor(public status: number, message: string) { super(message); }
  },
  inspectionCommand: (...args: any[]) => mockInspectionCommand(...args),
}));

const mockDeviceCommand = jest.fn();
jest.mock('../src/domains/crm/deviceService', () => ({
  callbackActor: (auth?: string) => ({ auth }),
  CallbackError: class CallbackError extends Error {
    constructor(public status: number, message: string) { super(message); }
  },
  deviceCommand: (...args: any[]) => mockDeviceCommand(...args),
}));

const mockCatalogCommand = jest.fn();
jest.mock('../src/domains/crm/catalogService', () => ({
  callbackActor: (auth?: string) => ({ auth }),
  CallbackError: class CallbackError extends Error {
    constructor(public status: number, message: string) { super(message); }
  },
  catalogCommand: (...args: any[]) => mockCatalogCommand(...args),
}));

const mockRecurringCommand = jest.fn();
jest.mock('../src/domains/crm/recurringService', () => ({
  callbackActor: (auth?: string) => ({ auth }),
  CallbackError: class CallbackError extends Error {
    constructor(public status: number, message: string) { super(message); }
  },
  recurringCommand: (...args: any[]) => mockRecurringCommand(...args),
}));

const mockProfitabilityCommand = jest.fn();
jest.mock('../src/domains/crm/profitabilityService', () => ({
  callbackActor: (auth?: string) => ({ auth }),
  CallbackError: class CallbackError extends Error {
    constructor(public status: number, message: string) { super(message); }
  },
  profitabilityCommand: (...args: any[]) => mockProfitabilityCommand(...args),
}));

const mockCommercialCommand = jest.fn();
jest.mock('../src/domains/crm/commercialService', () => ({
  callbackActor: (auth?: string) => ({ auth }),
  CallbackError: class CallbackError extends Error {
    constructor(public status: number, message: string) { super(message); }
  },
  commercialCommand: (...args: any[]) => mockCommercialCommand(...args),
}));

import cron from '../src/shared/scheduler';
import { inspectionResolvers } from '../src/domains/crm/inspectionResolvers';
import { deviceResolvers } from '../src/domains/crm/deviceResolvers';
import { catalogResolvers } from '../src/domains/crm/catalogResolvers';
import { recurringResolvers } from '../src/domains/crm/recurringResolvers';
import { profitabilityResolvers } from '../src/domains/crm/profitabilityResolvers';
import { commercialResolvers } from '../src/domains/crm/commercialResolvers';
import { typeDefs } from '../src/typeDefs';
import analyticsRoutes from '../src/domains/analytics/analyticsRoutes';
import { startNotificationCron } from '../src/domains/comms/NotificationCron';
import { TwilioWebhookController } from '../src/domains/comms/TwilioWebhookController';

function mockRes() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined as any,
    contentType: '',
    attachmentName: '',
    status(c: number) { this.statusCode = c; return this; },
    header(k: string, v: string) { this.headers[k] = v; return this; },
    type(t: string) { this.contentType = t; return this; },
    attachment(n: string) { this.attachmentName = n; return this; },
    json(b: any) { this.body = b; return this; },
    send(b: any) { this.body = b; return this; },
    on() { return this; },
    once() { return this; },
    emit() { return true; },
    write() { return true; },
    end() { return this; },
  };
  return res;
}

describe('GraphQL Quick-Win Parity Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('exposes Slice 3 queries and mutation actions across all 6 lagging resolvers and typeDefs', async () => {
    const ctx = { authorization: 'Bearer tok' };
    mockInspectionCommand.mockResolvedValue({ ok: true });
    mockDeviceCommand.mockResolvedValue({ ok: true });
    mockCatalogCommand.mockResolvedValue({ ok: true });
    mockRecurringCommand.mockResolvedValue({ ok: true });
    mockProfitabilityCommand.mockResolvedValue({ ok: true });
    mockCommercialCommand.mockResolvedValue({ ok: true });

    await inspectionResolvers.Query.inspectionProposals(null, { id: 'i1' }, ctx);
    await inspectionResolvers.Mutation.inspectionCommand(null, { action: 'record_consent', input: { id: 'i1' } }, ctx);
    await inspectionResolvers.Mutation.inspectionCommand(null, { action: 'decline_proposal', input: { id: 'i1' } }, ctx);
    expect(mockInspectionCommand).toHaveBeenCalledWith({ auth: 'Bearer tok' }, 'list_proposals', { id: 'i1' });
    expect(mockInspectionCommand).toHaveBeenCalledWith({ auth: 'Bearer tok' }, 'record_consent', { id: 'i1' });
    expect(mockInspectionCommand).toHaveBeenCalledWith({ auth: 'Bearer tok' }, 'decline_proposal', { id: 'i1' });

    await deviceResolvers.Query.deviceScanQr(null, { qr_code: 'QR-1' }, ctx);
    await deviceResolvers.Query.deviceReadings(null, { id: 'd1' }, ctx);
    await deviceResolvers.Mutation.deviceCommand(null, { action: 'assign_qr', input: { id: 'd1' } }, ctx);
    expect(mockDeviceCommand).toHaveBeenCalledWith({ auth: 'Bearer tok' }, 'scan_qr', { qr_code: 'QR-1' });
    expect(mockDeviceCommand).toHaveBeenCalledWith({ auth: 'Bearer tok' }, 'list_readings', { id: 'd1' });
    expect(mockDeviceCommand).toHaveBeenCalledWith({ auth: 'Bearer tok' }, 'assign_qr', { id: 'd1' });

    await catalogResolvers.Query.catalogServiceReports(null, { job_id: 'j1' }, ctx);
    await catalogResolvers.Mutation.catalogCommand(null, { action: 'generate_service_report', input: { job_id: 'j1' } }, ctx);
    await catalogResolvers.Mutation.catalogCommand(null, { action: 'publish_service_report', input: { id: 'r1' } }, ctx);
    expect(mockCatalogCommand).toHaveBeenCalledWith({ auth: 'Bearer tok' }, 'list_service_reports', { job_id: 'j1' });
    expect(mockCatalogCommand).toHaveBeenCalledWith({ auth: 'Bearer tok' }, 'generate_service_report', { job_id: 'j1' });
    expect(mockCatalogCommand).toHaveBeenCalledWith({ auth: 'Bearer tok' }, 'publish_service_report', { id: 'r1' });

    await recurringResolvers.Query.recurringReconcileSummary(null, {}, ctx);
    await recurringResolvers.Mutation.recurringCommand(null, { action: 'generate_missing_job', input: { id: 'e1' } }, ctx);
    expect(mockRecurringCommand).toHaveBeenCalledWith({ auth: 'Bearer tok' }, 'reconcile_summary', {});
    expect(mockRecurringCommand).toHaveBeenCalledWith({ auth: 'Bearer tok' }, 'generate_missing_job', { id: 'e1' });

    await profitabilityResolvers.Query.profitabilityContractPnl(null, { id: 'c1' }, ctx);
    await profitabilityResolvers.Mutation.profitabilityCommand(null, { action: 'contract_pnl', input: { id: 'c1' } }, ctx);
    expect(mockProfitabilityCommand).toHaveBeenCalledWith({ auth: 'Bearer tok' }, 'contract_pnl', { id: 'c1' });

    await commercialResolvers.Query.commercialBillingStatement(null, { id: 'a1' }, ctx);
    await commercialResolvers.Mutation.commercialCommand(null, { action: 'transfer_site', input: { id: 'a1' } }, ctx);
    await commercialResolvers.Mutation.commercialCommand(null, { action: 'billing_statement', input: { id: 'a1' } }, ctx);
    expect(mockCommercialCommand).toHaveBeenCalledWith({ auth: 'Bearer tok' }, 'billing_statement', { id: 'a1' });
    expect(mockCommercialCommand).toHaveBeenCalledWith({ auth: 'Bearer tok' }, 'transfer_site', { id: 'a1' });

    for (const field of [
      'inspectionProposals',
      'deviceScanQr',
      'deviceReadings',
      'catalogServiceReports',
      'recurringReconcileSummary',
      'profitabilityContractPnl',
      'commercialBillingStatement',
    ]) {
      expect(typeDefs).toContain(field);
    }
  });

  it('supports type=revenue, productivity, chemicals on analyticsRoutes /reports/export', async () => {
    const layer = (analyticsRoutes as any).stack.find((l: any) => l.route?.path === '/reports/export');
    const handler = layer.route.stack[0].handle;

    mPrisma.invoice.findMany.mockResolvedValueOnce([
      { id: 'inv-1', status: 'paid', totalAmount: 250, job: { customer: { name: 'Acme' } } },
    ]);
    const revRes = mockRes();
    await handler({ query: { type: 'revenue', format: 'csv' } } as any, revRes);
    expect(revRes.attachmentName).toBe('revenue-report.csv');
    expect(revRes.body).toContain('Acme');

    mPrisma.job.findMany.mockResolvedValueOnce([
      { status: 'completed', onSiteTimeMinutes: 45, technician: { user: { email: 'tech@example.com' } } },
    ]);
    const prodRes = mockRes();
    await handler({ query: { type: 'productivity', format: 'csv' } } as any, prodRes);
    expect(prodRes.attachmentName).toBe('productivity-report.csv');
    expect(prodRes.body).toContain('tech@example.com');

    mPrisma.chemicalApplicationLog.findMany.mockResolvedValueOnce([
      { chemicalName: 'Bifenthrin', quantityUsed: 2, unit: 'oz', appliedAt: '2026-12-15', job: { customer: { name: 'Beta' } } },
    ]);
    const chemRes = mockRes();
    await handler({ query: { type: 'chemicals', format: 'csv' } } as any, chemRes);
    expect(chemRes.attachmentName).toBe('chemicals-report.csv');
    expect(chemRes.body).toContain('Bifenthrin');

    const badRes = mockRes();
    await handler({ query: { type: 'unknown', format: 'csv' } } as any, badRes);
    expect(badRes.statusCode).toBe(400);
  });

  it('NotificationCron skips opted-out channels and sends allowed channels', async () => {
    startNotificationCron();
    const callback = (cron.schedule as jest.Mock).mock.calls[0][1];

    mPrisma.notificationQueue.findMany.mockResolvedValueOnce([
      { id: 'n1', customerId: 'c1', channel: 'SMS', contactTarget: '+15551111', messageContent: 'Hi' },
      { id: 'n2', customerId: 'c2', channel: 'EMAIL', contactTarget: 'a@b.com', messageContent: 'Hello' },
    ]);
    mPrisma.notificationPreference.findUnique
      .mockResolvedValueOnce({ smsEnabled: false, emailEnabled: true, voiceEnabled: false })
      .mockResolvedValueOnce({ smsEnabled: true, emailEnabled: true, voiceEnabled: false });

    await callback();

    expect(mockSendSMS).not.toHaveBeenCalled();
    expect(mockSendEmail).toHaveBeenCalledWith('a@b.com', 'Servicing CRM Update', 'Hello', undefined, { customerId: 'c2' });
    expect(mPrisma.notificationQueue.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'n1' }, data: expect.objectContaining({ status: 'skipped', errorLog: 'Opted out' }) })
    );
    expect(mPrisma.notificationQueue.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'n2' }, data: expect.objectContaining({ status: 'completed' }) })
    );
  });

  it('TwilioWebhookController persists SMS opt-out on STOP keyword and returns TwiML confirmation', async () => {
    mPrisma.customerPhone.findMany = jest.fn().mockResolvedValueOnce([
      {
        id: 'phone-1',
        customerId: 'c-stop',
        customer: { user: { tenantId: 't-1' } },
      },
    ]);
    mPrisma.customerPhone.update = jest.fn().mockResolvedValueOnce({});
    mPrisma.contactLog.create.mockResolvedValueOnce({ id: 'log-stop' });
    mPrisma.notificationPreference.upsert.mockResolvedValueOnce({});

    const res = mockRes();
    await TwilioWebhookController.handleInboundSms(
      { body: { From: '+15550001', Body: '  stop  ', To: '+15559999' }, user: { tenantId: 't-1' } } as any,
      res
    );

    expect(mPrisma.notificationPreference.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { customerId: 'c-stop' },
        update: expect.objectContaining({ smsEnabled: false }),
      })
    );
    expect(res.body).toContain('<Response');
  });
});

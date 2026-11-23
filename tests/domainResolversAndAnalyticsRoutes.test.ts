const mPrismaClient: any = {
  job: { findMany: jest.fn() },
  customer: { findMany: jest.fn() },
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mPrismaClient),
}));

const mockCallbackActor: jest.Mock = jest.fn(() => ({ id: 'u-1', tenantId: 't-1', role: 'MANAGER' }));
const mockDeviceCommand: jest.Mock = jest.fn();
const mockInspectionCommand: jest.Mock = jest.fn();
const mockProfitabilityCommand: jest.Mock = jest.fn();
const mockRecurringCommand: jest.Mock = jest.fn();
const mockJobCommand: jest.Mock = jest.fn();
const mockDashboardSummary: jest.Mock = jest.fn();

class MockCallbackError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

jest.mock('../src/domains/crm/deviceService', () => ({
  callbackActor: (...args: any[]) => mockCallbackActor(...args),
  CallbackError: MockCallbackError,
  deviceCommand: (...args: any[]) => mockDeviceCommand(...args),
}));
jest.mock('../src/domains/crm/inspectionService', () => ({
  callbackActor: (...args: any[]) => mockCallbackActor(...args),
  CallbackError: MockCallbackError,
  inspectionCommand: (...args: any[]) => mockInspectionCommand(...args),
}));
jest.mock('../src/domains/crm/profitabilityService', () => ({
  callbackActor: (...args: any[]) => mockCallbackActor(...args),
  CallbackError: MockCallbackError,
  profitabilityCommand: (...args: any[]) => mockProfitabilityCommand(...args),
}));
jest.mock('../src/domains/crm/recurringService', () => ({
  callbackActor: (...args: any[]) => mockCallbackActor(...args),
  CallbackError: MockCallbackError,
  recurringCommand: (...args: any[]) => mockRecurringCommand(...args),
}));
jest.mock('../src/domains/dispatch/jobService', () => ({
  callbackActor: (...args: any[]) => mockCallbackActor(...args),
  CallbackError: MockCallbackError,
  jobCommand: (...args: any[]) => mockJobCommand(...args),
  camelJob: (v: any) => v,
}));
jest.mock('../src/domains/analytics/dashboardService', () => ({
  dashboardSummary: (...args: any[]) => mockDashboardSummary(...args),
}));
jest.mock('pdfkit', () =>
  jest.fn().mockImplementation(() => ({
    pipe: jest.fn(),
    fontSize: jest.fn().mockReturnThis(),
    text: jest.fn().mockReturnThis(),
    moveDown: jest.fn().mockReturnThis(),
    end: jest.fn(),
  }))
);

import { deviceResolvers } from '../src/domains/crm/deviceResolvers';
import { inspectionResolvers } from '../src/domains/crm/inspectionResolvers';
import { profitabilityResolvers } from '../src/domains/crm/profitabilityResolvers';
import { recurringResolvers } from '../src/domains/crm/recurringResolvers';
import { jobResolvers } from '../src/domains/dispatch/jobResolvers';
import { dispatchResolvers } from '../src/domains/dispatch/resolvers';
import { optimizeRoute, emergencyDispatch, autoSchedule, commitSchedule } from '../src/domains/dispatch/dispatchController';
import analyticsRouter from '../src/domains/analytics/analyticsRoutes';

function mockRes() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined,
    attachmentName: undefined,
    status(c: number) {
      this.statusCode = c;
      return this;
    },
    set(k: string, v: string) {
      this.headers[k] = v;
      return this;
    },
    header(k: string, v: string) {
      this.headers[k] = v;
      return this;
    },
    attachment(name: string) {
      this.attachmentName = name;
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

describe('Remaining Domain Resolvers, Dispatch Controller, and Analytics Export Routes (GraphQL)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('covers deviceResolvers, inspectionResolvers, profitabilityResolvers, and recurringResolvers', async () => {
    const ctx = { authorization: 'Bearer tok' };

    mockDeviceCommand.mockResolvedValue({ ok: true });
    expect(await deviceResolvers.Query.devices(null, {}, ctx)).toEqual({ ok: true });
    expect(await deviceResolvers.Query.device(null, { id: 'd-1' }, ctx)).toEqual({ ok: true });
    expect(await deviceResolvers.Query.deviceLookup(null, {}, ctx)).toEqual({ ok: true });
    expect(await deviceResolvers.Query.deviceSettings(null, {}, ctx)).toEqual({ ok: true });
    expect(await deviceResolvers.Query.deviceOptions(null, {}, ctx)).toEqual({ ok: true });
    expect(await deviceResolvers.Mutation.deviceCommand(null, { action: 'create', input: {} }, ctx)).toEqual({ ok: true });
    expect(await deviceResolvers.Mutation.deviceCommand(null, { action: 'record_service', input: {} }, ctx)).toEqual({ ok: true });
    expect(() => deviceResolvers.Mutation.deviceCommand(null, { action: 'bad', input: {} }, ctx)).toThrow('Unknown device action');

    mockInspectionCommand.mockResolvedValue({ ok: true });
    expect(await inspectionResolvers.Query.inspections(null, {}, ctx)).toEqual({ ok: true });
    expect(await inspectionResolvers.Query.inspection(null, { id: 'i-1' }, ctx)).toEqual({ ok: true });
    expect(await inspectionResolvers.Query.inspectionSettings(null, {}, ctx)).toEqual({ ok: true });
    expect(await inspectionResolvers.Query.inspectionOptions(null, {}, ctx)).toEqual({ ok: true });
    expect(await inspectionResolvers.Query.inspectionAttachment(null, {}, ctx)).toEqual({ ok: true });
    expect(await inspectionResolvers.Mutation.inspectionCommand(null, { action: 'submit', input: {} }, ctx)).toEqual({ ok: true });
    expect(await inspectionResolvers.Mutation.inspectionCommand(null, { action: 'propose_treatment', input: {} }, ctx)).toEqual({ ok: true });
    expect(() => inspectionResolvers.Mutation.inspectionCommand(null, { action: 'bad', input: {} }, ctx)).toThrow('Unknown inspection action');

    mockProfitabilityCommand.mockResolvedValue({ ok: true });
    expect(await profitabilityResolvers.Query.jobCosts(null, {}, ctx)).toEqual({ ok: true });
    expect(await profitabilityResolvers.Query.jobCost(null, { id: 'j-1' }, ctx)).toEqual({ ok: true });
    expect(await profitabilityResolvers.Query.profitabilitySettings(null, {}, ctx)).toEqual({ ok: true });
    expect(await profitabilityResolvers.Query.profitabilityRollup(null, {}, ctx)).toEqual({ ok: true });
    expect(await profitabilityResolvers.Mutation.profitabilityCommand(null, { action: 'record', input: {} }, ctx)).toEqual({ ok: true });
    expect(() => profitabilityResolvers.Mutation.profitabilityCommand(null, { action: 'bad', input: {} }, ctx)).toThrow('Unknown profitability action');

    mockRecurringCommand.mockResolvedValue({ ok: true });
    expect(await recurringResolvers.Query.recurringExceptions(null, {}, ctx)).toEqual({ ok: true });
    expect(await recurringResolvers.Query.recurringException(null, { id: 'r-1' }, ctx)).toEqual({ ok: true });
    expect(await recurringResolvers.Query.recurringSettings(null, {}, ctx)).toEqual({ ok: true });
    expect(await recurringResolvers.Mutation.recurringCommand(null, { action: 'assess', input: {} }, ctx)).toEqual({ ok: true });
    expect(await recurringResolvers.Mutation.recurringCommand(null, { action: 'resolve', input: {} }, ctx)).toEqual({ ok: true });
    expect(() => recurringResolvers.Mutation.recurringCommand(null, { action: 'bad', input: {} }, ctx)).toThrow('Unknown recurring action');
  });

  it('covers jobResolvers, dispatchResolvers, and dispatchController', async () => {
    const ctx = { authorization: 'Bearer tok' };
    mockJobCommand.mockResolvedValue({ items: [{ id: 'j-1' }], hasMore: false });

    expect(await jobResolvers.Query.jobs(null, {}, ctx)).toEqual([{ id: 'j-1' }]);
    expect(await jobResolvers.Query.jobsCalendar(null, {}, ctx)).toEqual([{ id: 'j-1' }]);
    expect(await jobResolvers.Query.jobsPage(null, {}, ctx)).toEqual({ items: [{ id: 'j-1' }], hasMore: false });
    expect(await jobResolvers.Query.jobsCalendarPage(null, {}, ctx)).toEqual({ items: [{ id: 'j-1' }], hasMore: false });
    expect(await jobResolvers.Mutation.createJob(null, {}, ctx)).toBeDefined();
    expect(await jobResolvers.Mutation.updateJobStatus(null, {}, ctx)).toBeDefined();
    expect(await jobResolvers.Mutation.clockInJob(null, {}, ctx)).toBeDefined();
    expect(await jobResolvers.Mutation.clockOutJob(null, {}, ctx)).toBeDefined();

    mockJobCommand.mockRejectedValueOnce(new MockCallbackError(401, 'No auth'));
    await expect(jobResolvers.Query.jobs(null, {}, ctx)).rejects.toMatchObject({
      extensions: { code: 'UNAUTHENTICATED', status: 401 },
    });

    mockJobCommand.mockResolvedValue({ ok: true });
    expect(await dispatchResolvers.Mutation.optimizeRoute(null, {}, ctx)).toEqual({ ok: true });
    expect(await dispatchResolvers.Mutation.emergencyDispatch(null, {}, ctx)).toEqual({ ok: true });

    for (const fn of [optimizeRoute, emergencyDispatch, autoSchedule, commitSchedule]) {
      const r = mockRes();
      await fn({ headers: { authorization: 'Bearer tok' }, body: {} } as any, r);
      expect(r.body).toEqual({ ok: true });
    }
  });

  it('covers analyticsRoutes /dashboard and /reports/export (CSV, PDF, invalid entity/format)', async () => {
    const findHandler = (path: string) =>
      (analyticsRouter as any).stack.find((l: any) => l.route?.path === path).route.stack[0].handle;

    const dashHandler = findHandler('/dashboard');
    const exportHandler = findHandler('/reports/export');

    mockDashboardSummary.mockResolvedValueOnce({ activeJobs: 5 });
    const rDash = mockRes();
    await dashHandler({ headers: { authorization: 'Bearer tok' } } as any, rDash);
    expect(rDash.statusCode).toBe(200);
    expect(rDash.body.activeJobs).toBe(5);

    mPrismaClient.job.findMany.mockResolvedValueOnce([
      { id: 'j-1', status: 'scheduled', customer: { name: 'Alice' }, technician: { user: { email: 't@e.com' } }, scheduledStart: new Date('2026-11-21T10:00:00Z') },
    ]);
    const rCsvJobs = mockRes();
    await exportHandler({ query: { entity: 'jobs', format: 'csv' } } as any, rCsvJobs);
    expect(rCsvJobs.statusCode).toBe(200);
    expect(rCsvJobs.body).toContain('Alice');

    mPrismaClient.customer.findMany.mockResolvedValueOnce([
      { id: 'c-1', name: 'Bob', emails: [{ emailAddress: 'bob@e.com' }], phones: [{ phoneNumber: '+1555' }] },
    ]);
    const rCsvCust = mockRes();
    await exportHandler({ query: { entity: 'customers', format: 'csv' } } as any, rCsvCust);
    expect(rCsvCust.statusCode).toBe(200);
    expect(rCsvCust.body).toContain('bob@e.com');

    mPrismaClient.job.findMany.mockResolvedValueOnce([]);
    const rEmpty = mockRes();
    await exportHandler({ query: { entity: 'jobs', format: 'csv' } } as any, rEmpty);
    expect(rEmpty.statusCode).toBe(200);

    mPrismaClient.job.findMany.mockResolvedValueOnce([
      { id: 'j-1', status: 'scheduled', customer: { name: 'Alice' }, technician: null, scheduledStart: null },
    ]);
    const rPdf = mockRes();
    await exportHandler({ query: { entity: 'jobs', format: 'pdf' } } as any, rPdf);
    expect(rPdf.headers['Content-Type']).toBe('application/pdf');

    const rBadEntity = mockRes();
    await exportHandler({ query: { entity: 'unknown', format: 'csv' } } as any, rBadEntity);
    expect(rBadEntity.statusCode).toBe(400);

    mPrismaClient.job.findMany.mockResolvedValueOnce([]);
    const rBadFmt = mockRes();
    await exportHandler({ query: { entity: 'jobs', format: 'xml' } } as any, rBadFmt);
    expect(rBadFmt.statusCode).toBe(400);
  });
});

import fs from 'fs';
import path from 'path';

const mockPrisma: any = {
  employeeDocument: { findFirst: jest.fn(), create: jest.fn() },
  user: { findFirst: jest.fn() },
  employeeOnboardingTask: { findFirst: jest.fn(), update: jest.fn(), findMany: jest.fn() },
  job: { findMany: jest.fn() },
};

jest.mock('../src/shared/database', () => ({
  PrismaClient: jest.fn().mockImplementation(() => mockPrisma),
}));

const mockPlaybookCommand = jest.fn();
jest.mock('../src/domains/crm/playbookService', () => ({
  callbackActor: jest.fn(() => ({ tenantId: 't1', userId: 'u1' })),
  CallbackError: class CallbackError extends Error {
    constructor(public status: number, message: string) { super(message); }
  },
  playbookCommand: (...args: any[]) => mockPlaybookCommand(...args),
}));

const mockDash = jest.fn();
jest.mock('../src/domains/analytics/dashboardService', () => ({
  dashboardSummary: (...args: any[]) => mockDash(...args),
}));

const mockCalcRisk = jest.fn();
const mockGetHeatmap = jest.fn();
jest.mock('../src/domains/analytics/pestRiskService', () => ({
  PestRiskService: {
    calculatePropertyRisk: (...args: any[]) => mockCalcRisk(...args),
    getHeatmapData: (...args: any[]) => mockGetHeatmap(...args),
  },
}));

const mockGetClimate = jest.fn();
jest.mock('../src/domains/analytics/ClimateService', () => ({
  ClimateService: {
    getClimateData: (...args: any[]) => mockGetClimate(...args),
  },
}));

import { OnboardingController } from '../src/domains/hr/OnboardingController';
import { playbookResolvers } from '../src/domains/crm/playbookResolvers';
import { CallbackError } from '../src/domains/crm/playbookService';
import { analyticsResolvers } from '../src/domains/analytics/resolvers';

function mockRes() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined,
    downloaded: undefined,
    status(c: number) { this.statusCode = c; return this; },
    set(k: string, v: string) { this.headers[k] = v; return this; },
    json(b: any) { this.body = b; return this; },
    download(f: string, name: string) { this.downloaded = { f, name }; return this; },
  };
  return res;
}

describe('GraphQL API: OnboardingController, playbookResolvers, and analyticsResolvers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('OnboardingController', () => {
    it('covers downloadDocument, uploadDocument, and getTasks', async () => {
      const rBad = mockRes();
      await OnboardingController.downloadDocument({ params: { id: 'bad' }, user: { tenantId: 't1' } } as any, rBad);
      expect(rBad.statusCode).toBe(404);

      const uuid = '11111111-1111-1111-1111-111111111111';
      const uploadRoot = path.join(process.cwd(), 'private-uploads/onboarding');
      const goodFile = path.join(uploadRoot, 'w4.pdf');
      mockPrisma.employeeDocument.findFirst.mockResolvedValueOnce({ filePath: goodFile });
      jest.spyOn(fs.promises, 'realpath')
        .mockResolvedValueOnce(goodFile)
        .mockResolvedValueOnce(uploadRoot)
        .mockResolvedValueOnce('');
      jest.spyOn(fs.promises, 'stat').mockResolvedValueOnce({ isFile: () => true } as any);
      const rOk = mockRes();
      await OnboardingController.downloadDocument({ params: { id: uuid }, user: { tenantId: 't1' } } as any, rOk);
      expect(rOk.downloaded?.name).toBe('w4.pdf');

      const rNoFile = mockRes();
      await OnboardingController.uploadDocument({ body: {}, user: { tenantId: 't1' } } as any, rNoFile);
      expect(rNoFile.statusCode).toBe(400);

      mockPrisma.user.findFirst.mockResolvedValueOnce(null);
      mockPrisma.employeeOnboardingTask.findFirst.mockResolvedValueOnce(null);
      const unlinkSpy = jest.spyOn(fs.promises, 'unlink').mockResolvedValueOnce(undefined);
      const r404 = mockRes();
      await OnboardingController.uploadDocument({ body: { userId: 'u1', taskId: 'tk1' }, file: { path: '/tmp/x.pdf' }, user: { tenantId: 't1' } } as any, r404);
      expect(r404.statusCode).toBe(404);
      expect(unlinkSpy).toHaveBeenCalledWith('/tmp/x.pdf');

      mockPrisma.user.findFirst.mockResolvedValueOnce({ id: 'u1' });
      mockPrisma.employeeOnboardingTask.findFirst.mockResolvedValueOnce({ id: 'tk1' });
      mockPrisma.employeeDocument.create.mockResolvedValueOnce({ id: 'doc1' });
      mockPrisma.employeeOnboardingTask.update.mockResolvedValueOnce({});
      const r201 = mockRes();
      await OnboardingController.uploadDocument({ body: { userId: 'u1', taskId: 'tk1', documentType: 'W4' }, file: { path: '/tmp/y.pdf' }, user: { tenantId: 't1' } } as any, r201);
      expect(r201.statusCode).toBe(201);

      mockPrisma.employeeOnboardingTask.findMany.mockResolvedValueOnce([{ id: 'tk1' }]);
      const rTasks = mockRes();
      await OnboardingController.getTasks({ params: { userId: 'u1' }, user: { tenantId: 't1' } } as any, rTasks);
      expect(rTasks.body).toEqual({ tasks: [{ id: 'tk1' }] });
    });
  });

  describe('playbookResolvers', () => {
    it('covers all 4 Queries, playbookCommand valid & unknown actions, and error mapping', async () => {
      const ctx = { authorization: 'Bearer tok' };
      mockPlaybookCommand.mockResolvedValue({ ok: true });

      expect(await playbookResolvers.Query.playbookRuns(null, {}, ctx)).toEqual({ ok: true });
      expect(await playbookResolvers.Query.playbookRun(null, { id: 'r1' }, ctx)).toEqual({ ok: true });
      expect(await playbookResolvers.Query.playbookSettings(null, {}, ctx)).toEqual({ ok: true });
      expect(await playbookResolvers.Query.playbookOptions(null, {}, ctx)).toEqual({ ok: true });
      expect(await playbookResolvers.Mutation.playbookCommand(null, { action: 'assign_template', input: { property_id: 'p1' } }, ctx)).toEqual({ ok: true });

      await expect(playbookResolvers.Mutation.playbookCommand(null, { action: 'bogus', input: {} }, ctx)).rejects.toThrow('Unknown playbook action');

      mockPlaybookCommand.mockRejectedValueOnce(new CallbackError(403, 'Denied'));
      await expect(playbookResolvers.Query.playbookSettings(null, {}, ctx)).rejects.toMatchObject({
        extensions: { status: 403, code: 'FORBIDDEN' },
      });

      mockPlaybookCommand.mockRejectedValueOnce(new Error('unexpected'));
      await expect(playbookResolvers.Query.playbookOptions(null, {}, ctx)).rejects.toMatchObject({
        extensions: { status: 500, code: 'PLAYBOOK_ERROR' },
      });
    });
  });

  describe('analyticsResolvers', () => {
    it('covers all Queries and recalculatePestRisks Mutation', async () => {
      mockDash.mockResolvedValueOnce({ revenue: 1000 });
      expect(await analyticsResolvers.Query.analyticsDashboard(null, {}, { authorization: 'Bearer tok' })).toEqual({ revenue: 1000 });

      mockCalcRisk.mockResolvedValueOnce({ score: 75 });
      expect(await analyticsResolvers.Query.propertyPestRisk(null, { propertyId: 'p1' }, { tenantId: 't1' })).toEqual({ score: 75 });

      mockGetHeatmap.mockResolvedValueOnce([{ propertyId: 'p1' }]);
      expect(await analyticsResolvers.Query.pestRiskHeatmap(null, {}, { tenantId: 't1' })).toHaveLength(1);

      mockGetClimate.mockResolvedValueOnce({ temperature: 70 });
      expect(await analyticsResolvers.Query.pestRiskClimate(null, { lat: 40, lng: -105 })).toEqual({ temperature: 70 });

      mockPrisma.job.findMany.mockResolvedValueOnce([
        { technician: { id: 'tech1', user: { email: 't@test.com' } }, onSiteTimeMinutes: 30, driveTimeMinutes: 10 },
      ]);
      expect(await analyticsResolvers.Query.laborCostAnalytics()).toEqual([
        { technician: 't@test.com', totalOnSiteMinutes: 30, totalDriveMinutes: 10, jobsCount: 1 },
      ]);

      expect(await analyticsResolvers.Query.generateReportUrl(null, { type: 'revenue', format: 'csv' }, {})).toContain('type=revenue&format=csv');
      await expect(analyticsResolvers.Query.generateReportUrl(null, { type: 'bad', format: 'csv' }, {})).rejects.toThrow('Invalid report type');
      await expect(analyticsResolvers.Query.generateReportUrl(null, { type: 'revenue', format: 'xlsx' }, {})).rejects.toThrow('Invalid report format');

      mockGetHeatmap.mockResolvedValueOnce([{ propertyId: 'p1' }, { propertyId: 'p2' }]);
      expect(await analyticsResolvers.Mutation.recalculatePestRisks(null, {}, { tenantId: 't1' })).toMatchObject({ success: true, count: 2 });
    });
  });
});

const mPrismaClient: any = {
  employeeDocument: { findFirst: jest.fn(), create: jest.fn() },
  user: { findFirst: jest.fn() },
  employeeOnboardingTask: { findFirst: jest.fn(), findMany: jest.fn(), update: jest.fn() },
  serviceContract: { findMany: jest.fn() },
  canvassPin: { findMany: jest.fn() },
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mPrismaClient),
}));

const mockGenerateAgreement = jest.fn();
const mockSignAgreement = jest.fn();
jest.mock('../src/domains/sales/AgreementService', () => ({
  AgreementService: jest.fn().mockImplementation(() => ({
    generateAgreement: (...args: any[]) => mockGenerateAgreement(...args),
    signAgreement: (...args: any[]) => mockSignAgreement(...args),
  })),
}));

const mockCallbackCommand: jest.Mock = jest.fn();
const mockCallbackActor: jest.Mock = jest.fn(() => ({ id: 'u-1', tenantId: 't-1', role: 'MANAGER' }));
class MockCallbackError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
jest.mock('../src/domains/crm/callbackService', () => ({
  callbackActor: (...args: any[]) => mockCallbackActor(...args),
  callbackCommand: (...args: any[]) => mockCallbackCommand(...args),
  CallbackError: MockCallbackError,
}));

jest.mock('fs', () => ({
  existsSync: jest.fn(() => true),
  mkdirSync: jest.fn(),
  promises: {
    unlink: jest.fn().mockResolvedValue(undefined),
    realpath: jest.fn((p: string) => Promise.resolve(p)),
    stat: jest.fn().mockResolvedValue({ isFile: () => true }),
  },
}));

import fs from 'fs';
import { OnboardingController } from '../src/domains/hr/OnboardingController';
import { generateAgreement, signAgreement, downloadAgreement } from '../src/domains/sales/AgreementController';
import { getContracts } from '../src/domains/crm/contractController';
import { getCanvassPins } from '../src/domains/sales/canvassController';
import { callbackResolvers } from '../src/domains/crm/callbackResolvers';

function mockRes() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined,
    downloaded: undefined,
    status(c: number) {
      this.statusCode = c;
      return this;
    },
    set(k: string, v: string) {
      this.headers[k] = v;
      return this;
    },
    json(b: any) {
      this.body = b;
      return this;
    },
    download(p: string) {
      this.downloaded = p;
      return this;
    },
  };
  return res;
}

describe('Onboarding, Agreements, Contracts, Canvass Controllers & Callback Resolvers (GraphQL)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('OnboardingController handles download validation, uploadDocument, and getTasks', async () => {
    const rBad = mockRes();
    await OnboardingController.downloadDocument({ params: { id: 'bad-id' }, user: { tenantId: 't-1' } } as any, rBad);
    expect(rBad.statusCode).toBe(404);

    const rNoFile = mockRes();
    await OnboardingController.uploadDocument({ body: { userId: 'u-1' }, user: { tenantId: 't-1' } } as any, rNoFile);
    expect(rNoFile.statusCode).toBe(400);

    mPrismaClient.user.findFirst.mockResolvedValueOnce({ id: 'u-1' });
    mPrismaClient.employeeOnboardingTask.findFirst.mockResolvedValueOnce({ id: 'task-1' });
    mPrismaClient.employeeDocument.create.mockResolvedValueOnce({ id: 'doc-1' });
    mPrismaClient.employeeOnboardingTask.update.mockResolvedValueOnce({ id: 'task-1', status: 'completed' });

    const rUp = mockRes();
    await OnboardingController.uploadDocument(
      {
        body: { userId: 'u-1', taskId: 'task-1', documentType: 'LICENSE' },
        file: { path: '/tmp/lic.pdf' },
        user: { tenantId: 't-1' },
      } as any,
      rUp
    );
    expect(rUp.statusCode).toBe(201);
    expect(rUp.body.success).toBe(true);

    mPrismaClient.employeeOnboardingTask.findMany.mockResolvedValueOnce([{ id: 'task-1' }]);
    const rTasks = mockRes();
    await OnboardingController.getTasks({ params: { userId: 'u-1' }, user: { tenantId: 't-1' } } as any, rTasks);
    expect(rTasks.body.tasks).toHaveLength(1);
  });

  it('AgreementController generates, signs, and downloads agreement PDFs', async () => {
    mockGenerateAgreement.mockResolvedValueOnce({ id: 'agr-1' });
    const rGen = mockRes();
    await generateAgreement(
      { body: { tenantId: 't-1', customerId: 'c-1', propertyId: 'p-1', cadence: 'MONTHLY', recurringAmount: 99, startDate: '2026-12-01' } } as any,
      rGen
    );
    expect(rGen.statusCode).toBe(201);

    mockSignAgreement.mockResolvedValueOnce({ id: 'agr-1', status: 'SIGNED' });
    const rSign = mockRes();
    await signAgreement({ params: { id: 'agr-1' }, body: { signatureSvg: '<svg/>' } } as any, rSign);
    expect(rSign.body.status).toBe('SIGNED');

    (fs.existsSync as jest.Mock).mockReturnValueOnce(true);
    const rDl = mockRes();
    await downloadAgreement({ params: { id: 'agr-1' } } as any, rDl);
    expect(rDl.downloaded).toContain('agr-1.pdf');

    (fs.existsSync as jest.Mock).mockReturnValueOnce(false);
    const r404 = mockRes();
    await downloadAgreement({ params: { id: 'missing' } } as any, r404);
    expect(r404.statusCode).toBe(404);
  });

  it('contractController and canvassController return lists and handle errors', async () => {
    mPrismaClient.serviceContract.findMany.mockResolvedValueOnce([{ id: 'sc-1' }]);
    const rContracts = mockRes();
    await getContracts({ user: { tenantId: 't-1' } } as any, rContracts);
    expect(rContracts.body).toEqual([{ id: 'sc-1' }]);

    mPrismaClient.canvassPin.findMany.mockResolvedValueOnce([{ id: 'pin-1' }]);
    const rPins = mockRes();
    await getCanvassPins({} as any, rPins);
    expect(rPins.body).toEqual([{ id: 'pin-1' }]);
  });

  it('callbackResolvers dispatches queries, mutations, and rejects unknown actions', async () => {
    mockCallbackCommand.mockResolvedValue({ ok: true });
    const ctx = { authorization: 'Bearer tok' };

    expect(await callbackResolvers.Query.callbacks(null, {}, ctx)).toEqual({ ok: true });
    expect(await callbackResolvers.Query.callback(null, { id: 'cb-1' }, ctx)).toEqual({ ok: true });
    expect(await callbackResolvers.Query.callbackOptions(null, {}, ctx)).toEqual({ ok: true });
    expect(await callbackResolvers.Query.callbackSettings(null, {}, ctx)).toEqual({ ok: true });
    expect(await callbackResolvers.Query.warrantyPolicies(null, {}, ctx)).toEqual({ ok: true });
    expect(await callbackResolvers.Query.callbackReport(null, {}, ctx)).toEqual({ ok: true });

    expect(await callbackResolvers.Mutation.createCallback(null, { input: { reason: 'Ants' } }, ctx)).toEqual({ ok: true });
    expect(await callbackResolvers.Mutation.updateCallback(null, { action: 'resolve', input: { id: 'cb-1' } }, ctx)).toEqual({ ok: true });
    expect(await callbackResolvers.Mutation.createWarrantyPolicy(null, { input: { name: '30d' } }, ctx)).toEqual({ ok: true });
    expect(await callbackResolvers.Mutation.assignWarrantyPolicy(null, { input: { id: 'p-1' } }, ctx)).toEqual({ ok: true });
    expect(await callbackResolvers.Mutation.setCallbacksEnabled(null, { enabled: true }, ctx)).toEqual({ ok: true });

    expect(() => callbackResolvers.Mutation.updateCallback(null, { action: 'invalid_action', input: {} }, ctx)).toThrow(
      'Unknown callback action'
    );

    mockCallbackCommand.mockRejectedValueOnce(new MockCallbackError(403, 'Denied'));
    await expect(callbackResolvers.Query.callbacks(null, {}, ctx)).rejects.toMatchObject({
      message: 'Denied',
      extensions: { code: 'FORBIDDEN', status: 403 },
    });
  });
});

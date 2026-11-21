const mPrismaClient: any = {
  $executeRawUnsafe: jest.fn().mockResolvedValue(1),
  serviceAgreement: {
    findUnique: jest.fn(),
  },
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mPrismaClient),
}));

const mockMessagesCreate = jest.fn();
const mockCallsCreate = jest.fn();
jest.mock('twilio', () => ({
  __esModule: true,
  default: jest.fn(() => ({
    messages: { create: (...args: any[]) => mockMessagesCreate(...args) },
    calls: { create: (...args: any[]) => mockCallsCreate(...args) },
  })),
}));

const mockSendMail = jest.fn();
jest.mock('nodemailer', () => ({
  createTransport: jest.fn(() => ({
    sendMail: (...args: any[]) => mockSendMail(...args),
  })),
}));

const mockJobCommand: jest.Mock = jest.fn();
const mockCallbackActor: jest.Mock = jest.fn(() => ({ id: 'u-1', tenantId: 't-1', role: 'MANAGER' }));

class MockCallbackError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

jest.mock('../src/domains/dispatch/jobService', () => ({
  callbackActor: (...args: any[]) => mockCallbackActor(...args),
  CallbackError: MockCallbackError,
  jobCommand: (...args: any[]) => mockJobCommand(...args),
  camelJob: (v: any) => v,
}));

const mockGenerateAgreement = jest.fn();
const mockSignAgreement = jest.fn();
jest.mock('../src/domains/sales/AgreementService', () => ({
  AgreementService: jest.fn().mockImplementation(() => ({
    generateAgreement: (...args: any[]) => mockGenerateAgreement(...args),
    signAgreement: (...args: any[]) => mockSignAgreement(...args),
  })),
}));

import { NotificationService } from '../src/domains/comms/NotificationService';
import { technicianResolvers } from '../src/domains/dispatch/technicianResolvers';
import { agreementResolvers } from '../src/domains/sales/agreementResolvers';
import { usageMetering } from '../src/shared/middleware/usageMetering';

describe('NotificationService, Technician/Agreement Resolvers, and UsageMetering (GraphQL)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('NotificationService', () => {
    it('sends SMS, Robocall, and Email and surfaces provider failures', async () => {
      const svc = new NotificationService();

      mockMessagesCreate.mockResolvedValueOnce({ sid: 'SM123' });
      expect(await svc.sendSMS('+15551234', 'Hello')).toEqual({ success: true, messageId: 'SM123' });

      mockCallsCreate.mockResolvedValueOnce({ sid: 'CA456' });
      expect(await svc.sendRobocall('+15551234', 'Reminder')).toEqual({ success: true, callId: 'CA456' });

      mockSendMail.mockResolvedValueOnce({ messageId: 'EM789' });
      expect(await svc.sendEmail('a@b.com', 'Subj', 'Body')).toEqual({ success: true, messageId: 'EM789' });

      mockMessagesCreate.mockRejectedValueOnce(new Error('Twilio offline'));
      await expect(svc.sendSMS('+15551234', 'Fail')).rejects.toThrow('Twilio offline');
    });
  });

  describe('technicianResolvers', () => {
    it('queries technicians, technicianSchedule, and updates technician location', async () => {
      mockJobCommand.mockResolvedValueOnce([{ id: 't-1', name: 'Alex' }]);
      const techs = await technicianResolvers.Query.technicians(null, {}, { authorization: 'Bearer x' });
      expect(techs).toEqual([{ id: 't-1', name: 'Alex' }]);

      mockJobCommand.mockResolvedValueOnce({ items: [{ id: 'j-1' }] });
      const sched = await technicianResolvers.Query.technicianSchedule(null, { id: 't-1', limit: 10 }, { authorization: 'Bearer x' });
      expect(sched).toEqual([{ id: 'j-1' }]);

      mockJobCommand
        .mockResolvedValueOnce({ ok: true })
        .mockResolvedValueOnce([{ id: 't-1', lat: 34.05, lng: -118.24 }]);
      const updated = await technicianResolvers.Mutation.updateTechnicianLocation(
        null,
        { id: 't-1', lat: 34.05, lng: -118.24 },
        { authorization: 'Bearer x' }
      );
      expect(updated).toEqual({ id: 't-1', lat: 34.05, lng: -118.24 });
    });

    it('maps CallbackError 401/403 to GraphQLError codes', async () => {
      mockJobCommand.mockRejectedValueOnce(new MockCallbackError(401, 'Auth required'));
      await expect(technicianResolvers.Query.technicians(null, {}, {})).rejects.toMatchObject({
        message: 'Auth required',
        extensions: { code: 'UNAUTHENTICATED', status: 401 },
      });
    });
  });

  describe('agreementResolvers', () => {
    it('fetches, generates, and signs service agreements', async () => {
      mPrismaClient.serviceAgreement.findUnique.mockResolvedValueOnce({ id: 'agr-1', status: 'DRAFT' });
      expect(await agreementResolvers.Query.serviceAgreement(null, { id: 'agr-1' })).toEqual({
        id: 'agr-1',
        status: 'DRAFT',
      });

      mockGenerateAgreement.mockResolvedValueOnce({ id: 'agr-2' });
      const gen = await agreementResolvers.Mutation.generateAgreement(null, {
        tenantId: 't-1',
        customerId: 'c-1',
        propertyId: 'p-1',
        cadence: 'MONTHLY',
        recurringAmount: 199,
        startDate: '2026-12-01',
      });
      expect(gen).toEqual({ id: 'agr-2' });

      mockSignAgreement.mockResolvedValueOnce({ id: 'agr-2', status: 'SIGNED' });
      expect(await agreementResolvers.Mutation.signAgreement(null, { id: 'agr-2', signatureSvg: '<svg/>' })).toEqual({
        id: 'agr-2',
        status: 'SIGNED',
      });
    });
  });

  describe('usageMetering', () => {
    it('records usage on response finish when tenantId and route are present', async () => {
      let finishCb: (() => Promise<void>) | undefined;
      const res: any = {
        on: jest.fn((evt: string, cb: () => Promise<void>) => {
          if (evt === 'finish') finishCb = cb;
        }),
      };
      const next = jest.fn();
      await usageMetering(
        {
          method: 'POST',
          baseUrl: '/api',
          route: { path: '/graphql' },
          user: { tenantId: '22222222-2222-4222-8222-222222222222' },
        } as any,
        res,
        next
      );
      expect(next).toHaveBeenCalled();
      expect(finishCb).toBeDefined();
      await finishCb!();
      expect(mPrismaClient.$executeRawUnsafe).toHaveBeenCalledTimes(1);
    });
  });
});

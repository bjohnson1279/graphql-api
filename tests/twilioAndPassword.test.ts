const mPrismaClient: any = {
  customerPhone: { findFirst: jest.fn() },
  contactLog: { create: jest.fn() },
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mPrismaClient),
}));

jest.mock('../src/domains/comms/eventBus', () => ({
  eventBus: { broadcast: jest.fn() },
}));

import { TwilioWebhookController } from '../src/domains/comms/TwilioWebhookController';
import { hashPassword, verifyPassword } from '../src/shared/auth/password';
import { eventBus } from '../src/domains/comms/eventBus';

function mockRes() {
  const res: any = {
    statusCode: 200,
    contentType: '',
    body: '',
    status(c: number) {
      this.statusCode = c;
      return this;
    },
    type(t: string) {
      this.contentType = t;
      return this;
    },
    send(b: string) {
      this.body = b;
      return this;
    },
  };
  return res;
}

describe('TwilioWebhookController & Password Hashing (GraphQL)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('handles inbound SMS for known customer and unknown sender', async () => {
    mPrismaClient.customerPhone.findFirst.mockResolvedValueOnce({
      customerId: 'c-1',
      customer: { user: { tenantId: 't-1' } },
    });
    mPrismaClient.contactLog.create.mockResolvedValueOnce({ id: 'log-1', summary: 'Received SMS: Hello' });

    const r1 = mockRes();
    await TwilioWebhookController.handleInboundSms(
      { body: { From: '+15551234', Body: 'Hello', To: '+15559999' }, user: { tenantId: 't-1' } } as any,
      r1
    );
    expect(r1.contentType).toBe('text/xml');
    expect(r1.body).toContain('<Response');
    expect(eventBus.broadcast).toHaveBeenCalledWith('sms_received', { id: 'log-1', summary: 'Received SMS: Hello' }, 't-1');

    mPrismaClient.customerPhone.findFirst.mockResolvedValueOnce(null);
    const r2 = mockRes();
    await TwilioWebhookController.handleInboundSms(
      { body: { From: '+15550000', Body: 'Unknown', To: '+15559999' }, user: { tenantId: 't-1' } } as any,
      r2
    );
    expect(r2.body).toContain('<Response');
  });

  it('handles voice gather digit 1 and invalid digits', async () => {
    const r1 = mockRes();
    await TwilioWebhookController.handleVoiceGather({ body: { Digits: '1' } } as any, r1);
    expect(r1.body).toContain('Connecting you to customer service.');
    expect(r1.body).toContain('<Dial>');

    const r2 = mockRes();
    await TwilioWebhookController.handleVoiceGather({ body: { Digits: '9' } } as any, r2);
    expect(r2.body).toContain('Invalid input. Goodbye.');
  });

  it('hashes and verifies passwords with pbkdf2 and rejects invalid hashes', async () => {
    const hashed = await hashPassword('SuperSecret!123');
    expect(hashed.startsWith('pbkdf2_sha256:600000:')).toBe(true);
    expect(await verifyPassword('SuperSecret!123', hashed)).toBe(true);
    expect(await verifyPassword('WrongPass', hashed)).toBe(false);
    expect(await verifyPassword('SuperSecret!123', 'malformed-hash')).toBe(false);
  });
});

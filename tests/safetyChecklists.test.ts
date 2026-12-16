const mQueryRaw = jest.fn();
jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => ({ $queryRaw: mQueryRaw })),
}));

jest.mock('../src/domains/crm/callbackService', () => ({
  callbackActor: (auth?: string) => ({ tenantId: '11111111-1111-1111-1111-111111111111', id: '22222222-2222-2222-2222-222222222222', auth }),
  CallbackError: class CallbackError extends Error {
    constructor(public status: number, message: string) { super(message); }
  },
}));

import { safetyResolvers } from '../src/domains/crm/safetyResolvers';
import { typeDefs } from '../src/typeDefs';

describe('GraphQL Feature #27 OSHA/EPA Safety Checklists', () => {
  beforeEach(() => jest.clearAllMocks());

  it('exposes safety queries, safetyCommand mutation, and rejects unknown actions', async () => {
    const ctx = { authorization: 'Bearer tok' };
    mQueryRaw.mockResolvedValue([{ result: { ok: true } }]);

    await expect(safetyResolvers.Query.safetyChecklists(null, {}, ctx)).resolves.toEqual({ ok: true });
    await expect(safetyResolvers.Query.jobSafetyLogs(null, { job_id: 'j1' }, ctx)).resolves.toEqual({ ok: true });
    await expect(safetyResolvers.Query.jobSafetyGate(null, { job_id: 'j1' }, ctx)).resolves.toEqual({ ok: true });
    await expect(safetyResolvers.Query.safetyComplianceDashboard(null, {}, ctx)).resolves.toEqual({ ok: true });
    await expect(safetyResolvers.Mutation.safetyCommand(null, { action: 'verify', input: { job_id: 'j1' } }, ctx)).resolves.toEqual({ ok: true });

    expect(() => safetyResolvers.Mutation.safetyCommand(null, { action: 'bad_action', input: {} }, ctx)).toThrow('Unknown safety action');

    for (const field of ['safetyChecklists', 'jobSafetyLogs', 'jobSafetyGate', 'safetyComplianceDashboard', 'safetyCommand']) {
      expect(typeDefs).toContain(field);
    }
  });
});

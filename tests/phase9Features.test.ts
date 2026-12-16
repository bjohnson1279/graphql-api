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

import { phase9Resolvers } from '../src/domains/crm/phase9Resolvers';
import { typeDefs } from '../src/typeDefs';

describe('GraphQL Phase 9 Remaining Features (#26, #30, #31, #32)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('exposes fleet, triage, voip, and offline-sync queries, mutations, and typeDefs', async () => {
    const ctx = { authorization: 'Bearer tok' };
    mQueryRaw.mockResolvedValue([{ result: { ok: true } }]);

    await expect(phase9Resolvers.Query.fleetDashboard(null, {}, ctx)).resolves.toEqual({ ok: true });
    await expect(phase9Resolvers.Query.triageArticles(null, {}, ctx)).resolves.toEqual({ ok: true });
    await expect(phase9Resolvers.Query.voipDialerConfig(null, {}, ctx)).resolves.toEqual({ ok: true });
    await expect(phase9Resolvers.Query.offlineMapPacks(null, {}, ctx)).resolves.toEqual({ ok: true });

    await expect(phase9Resolvers.Mutation.fleetCommand(null, { action: 'create_vehicle', input: { vin: 'V1' } }, ctx)).resolves.toEqual({ ok: true });
    await expect(phase9Resolvers.Mutation.triageCommand(null, { action: 'triage', input: { message: 'hi' } }, ctx)).resolves.toEqual({ ok: true });
    await expect(phase9Resolvers.Mutation.voipCommand(null, { action: 'initiate_call', input: { to_number: '+1555' } }, ctx)).resolves.toEqual({ ok: true });
    await expect(phase9Resolvers.Mutation.offlineSyncCommand(null, { action: 'sync_events', input: { events: [] } }, ctx)).resolves.toEqual({ ok: true });

    expect(() => phase9Resolvers.Mutation.fleetCommand(null, { action: 'bad', input: {} }, ctx)).toThrow('Unknown fleet action');
    expect(() => phase9Resolvers.Mutation.triageCommand(null, { action: 'bad', input: {} }, ctx)).toThrow('Unknown triage action');
    expect(() => phase9Resolvers.Mutation.voipCommand(null, { action: 'bad', input: {} }, ctx)).toThrow('Unknown voip action');
    expect(() => phase9Resolvers.Mutation.offlineSyncCommand(null, { action: 'bad', input: {} }, ctx)).toThrow('Unknown offline_sync action');

    for (const field of ['fleetVehicles', 'fleetDashboard', 'triageArticles', 'voipDialerConfig', 'offlineMapPacks', 'fleetCommand', 'triageCommand', 'voipCommand', 'offlineSyncCommand']) {
      expect(typeDefs).toContain(field);
    }
  });
});

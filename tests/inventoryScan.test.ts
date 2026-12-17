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

import { inventoryScanResolvers } from '../src/domains/crm/inventoryScanResolvers';
import { typeDefs } from '../src/typeDefs';

describe('GraphQL Feature #29 Barcode/QR Material Scanning', () => {
  beforeEach(() => jest.clearAllMocks());

  it('exposes barcode lookup, history, and inventoryScanCommand mutations', async () => {
    const ctx = { authorization: 'Bearer tok' };
    mQueryRaw.mockResolvedValue([{ result: { ok: true } }]);

    await expect(inventoryScanResolvers.Query.inventoryBarcodeLookup(null, { barcode: 'UPC-1' }, ctx)).resolves.toEqual({ ok: true });
    await expect(inventoryScanResolvers.Query.inventoryScanHistory(null, { job_id: 'j1' }, ctx)).resolves.toEqual({ ok: true });
    await expect(inventoryScanResolvers.Mutation.inventoryScanCommand(null, { action: 'assign_barcode', input: { id: 'i1', barcode: 'UPC-1' } }, ctx)).resolves.toEqual({ ok: true });
    await expect(inventoryScanResolvers.Mutation.inventoryScanCommand(null, { action: 'scan_consume', input: { barcode: 'UPC-1', job_id: 'j1', quantity_used: 2 } }, ctx)).resolves.toEqual({ ok: true });

    expect(() => inventoryScanResolvers.Mutation.inventoryScanCommand(null, { action: 'invalid', input: {} }, ctx)).toThrow('Unknown inventory scan action');

    for (const field of ['inventoryBarcodeLookup', 'inventoryScanHistory', 'inventoryScanCommand']) {
      expect(typeDefs).toContain(field);
    }
  });
});

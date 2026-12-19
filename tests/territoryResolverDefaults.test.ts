const db: Record<string, Record<string, jest.Mock>> = {};
const model = (name: string) => (db[name] ??= { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() });
jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => new Proxy({}, { get: (_t, name) => model(String(name)) })),
}));

import { territoryResolvers as r } from '../src/domains/sales/territoryResolvers';

const DEFAULT_TENANT = '00000000-0000-0000-0000-000000000000';
const empty = { id: 't1', name: 'North', quotaTarget: null, canvassPins: [], doNotKnockRecords: [], assignedRep: null };

describe('territory resolvers: defaults and empty data', () => {
  beforeEach(() => Object.values(db).forEach(m => Object.values(m).forEach(fn => fn.mockReset())));

  it('lists territories for the default tenant with zero rates when nothing was knocked', async () => {
    model('territory').findMany.mockResolvedValueOnce([empty]);
    const [t] = await r.Query.territories(null, null, undefined);
    expect(model('territory').findMany.mock.calls[0][0].where).toEqual({ tenantId: DEFAULT_TENANT });
    expect(t.quotaTarget).toBe(0);
    expect(t.stats).toMatchObject({ totalPins: 0, conversionRate: 0, penetrationRate: 0, dnkCount: 0 });
  });

  it('computes conversion, penetration and do-not-knock counts', async () => {
    const pins = [{ status: 'PITCHED' }, { status: 'SOLD' }, { status: 'NOT_HOME', isDoNotKnock: true }, { status: 'NOT_INTERESTED' }];
    model('territory').findMany.mockResolvedValueOnce([{ ...empty, quotaTarget: '5', canvassPins: pins, doNotKnockRecords: [{}] }]);
    const [t] = await r.Query.territories(null, null, { tenantId: 'tenant-1' });
    expect(t.stats).toMatchObject({ totalPins: 4, pitched: 1, sold: 1, conversionRate: 100, penetrationRate: 25, dnkCount: 2 });
  });

  it('returns null or throws for a missing territory and handles an empty quota', async () => {
    model('territory').findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(empty).mockResolvedValueOnce(null).mockResolvedValueOnce(empty);
    expect(await r.Query.territory(null, { id: 'none' })).toBeNull();
    expect((await r.Query.territory(null, { id: 't1' }))?.quotaTarget).toBe(0);
    await expect(r.Query.territoryAnalytics(null, { id: 'none' })).rejects.toThrow('Territory not found');
    expect(await r.Query.territoryAnalytics(null, { id: 't1' })).toMatchObject({ quotaTarget: 0, quotaAttainmentPercent: 100, penetrationRate: 0 });
  });

  it('applies defaults when creating territories and do-not-knock records', async () => {
    model('territory').create.mockResolvedValueOnce({ ...empty, quotaTarget: null });
    expect((await r.Mutation.createTerritory(null, { name: 'North', polygonCoordinates: [] }, undefined)).quotaTarget).toBe(0);
    expect(model('territory').create.mock.calls[0][0].data).toMatchObject({ tenantId: DEFAULT_TENANT, description: null, assignedRepId: null, color: '#3b82f6', quotaTarget: 0 });

    model('doNotKnockRecord').findMany.mockResolvedValueOnce([]);
    await r.Query.doNotKnockRecords(null, null, undefined);
    expect(model('doNotKnockRecord').findMany.mock.calls[0][0].where).toEqual({ tenantId: DEFAULT_TENANT });

    model('doNotKnockRecord').create.mockResolvedValueOnce({ id: 'd1' });
    await r.Mutation.createDoNotKnock(null, { address: '1 Main' }, undefined);
    expect(model('doNotKnockRecord').create.mock.calls[0][0].data).toEqual({ tenantId: DEFAULT_TENANT, address: '1 Main', lat: null, lng: null, reason: 'Customer Request', territoryId: null, expiresAt: null });

    model('territory').update.mockResolvedValueOnce({ ...empty, quotaTarget: null });
    expect((await r.Mutation.updateTerritory(null, { id: 't1', name: 'N' })).quotaTarget).toBe(0);
  });

  it('field resolvers use loaded relations, look up missing ones, or return null', async () => {
    const rep = { id: 'u1' };
    expect(await r.Territory.assignedRep({ assignedRep: rep })).toBe(rep);
    expect(await r.Territory.assignedRep({})).toBeNull();
    model('user').findUnique.mockResolvedValueOnce(rep);
    expect(await r.Territory.assignedRep({ assignedRepId: 'u1' })).toBe(rep);

    expect(await r.Territory.canvassPins({ canvassPins: ['p'] })).toEqual(['p']);
    model('canvassPin').findMany.mockResolvedValueOnce(['q']);
    expect(await r.Territory.canvassPins({ id: 't1' })).toEqual(['q']);
    expect(await r.Territory.doNotKnockRecords({ doNotKnockRecords: ['d'] })).toEqual(['d']);
    model('doNotKnockRecord').findMany.mockResolvedValueOnce(['e']);
    expect(await r.Territory.doNotKnockRecords({ id: 't1' })).toEqual(['e']);

    for (const resolver of [r.DoNotKnockRecord.territory, r.CanvassPin.territory]) {
      expect(await resolver({ territory: empty })).toBe(empty);
      expect(await resolver({})).toBeNull();
      model('territory').findUnique.mockResolvedValueOnce(empty);
      expect(await resolver({ territoryId: 't1' })).toBe(empty);
    }
  });
});

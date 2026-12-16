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

import { pricingResolvers } from '../src/domains/crm/pricingResolvers';
import { typeDefs } from '../src/typeDefs';

describe('GraphQL Feature #28 Dynamic Pricing Engine', () => {
  beforeEach(() => jest.clearAllMocks());

  it('exposes pricingRules, pricingMarginAnalytics, and pricingCommand mutations', async () => {
    const ctx = { authorization: 'Bearer tok' };
    mQueryRaw.mockResolvedValue([{ result: { ok: true } }]);

    await expect(pricingResolvers.Query.pricingRules(null, {}, ctx)).resolves.toEqual({ ok: true });
    await expect(pricingResolvers.Query.pricingMarginAnalytics(null, {}, ctx)).resolves.toEqual({ ok: true });
    await expect(pricingResolvers.Mutation.pricingCommand(null, { action: 'upsert_rule', input: { service_type: 'GENERAL_PEST' } }, ctx)).resolves.toEqual({ ok: true });
    await expect(pricingResolvers.Mutation.pricingCommand(null, { action: 'recommend', input: { service_type: 'GENERAL_PEST', distance_miles: 15 } }, ctx)).resolves.toEqual({ ok: true });

    expect(() => pricingResolvers.Mutation.pricingCommand(null, { action: 'bad_action', input: {} }, ctx)).toThrow('Unknown pricing action');

    for (const field of ['pricingRules', 'pricingMarginAnalytics', 'pricingCommand']) {
      expect(typeDefs).toContain(field);
    }
  });
});

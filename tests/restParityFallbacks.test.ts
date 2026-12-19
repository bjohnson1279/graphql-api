import express from 'express';
import http from 'http';

const resolver = jest.fn();
const proxy = () => new Proxy({}, { get: (_t, name) => (...args: any[]) => resolver(String(name), ...args) });
jest.mock('../src/domains/dispatch/bookingResolvers', () => ({ bookingResolvers: { Query: proxy(), Mutation: proxy() } }));
jest.mock('../src/domains/crm/surveyResolvers', () => ({ surveyResolvers: { Query: proxy(), Mutation: proxy() } }));
jest.mock('../src/domains/dispatch/inventoryResolvers', () => ({ inventoryResolvers: { Query: proxy(), Mutation: proxy() } }));
jest.mock('../src/domains/sales/marketingResolvers', () => ({ marketingResolvers: { Query: proxy(), Mutation: proxy() } }));

import { bookingRestRoutes, surveyRestRoutes, inventoryRestRoutes, marketingRestRoutes } from '../src/shared/restParityRoutes';

// No auth middleware and no JSON body parser: req.user and req.body are both undefined.
async function call(router: express.Router, method: string, path: string) {
  const app = express();
  app.use(router);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as any;
  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, { method });
    return { status: res.status, json: await res.json() };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

const routes: [string, express.Router, string, string, string][] = [
  ['booking slots', bookingRestRoutes, 'GET', '/slots', 'Failed to load booking slots'],
  ['create booking', bookingRestRoutes, 'POST', '/', 'Failed to create booking'],
  ['NPS dashboard', surveyRestRoutes, 'GET', '/nps-dashboard', 'Failed to load NPS dashboard'],
  ['list surveys', surveyRestRoutes, 'GET', '/', 'Failed to list surveys'],
  ['create survey', surveyRestRoutes, 'POST', '/', 'Failed to create survey'],
  ['respond to survey', surveyRestRoutes, 'POST', '/s1/respond', 'Failed to submit survey response'],
  ['list items', inventoryRestRoutes, 'GET', '/items', 'Failed to list inventory items'],
  ['create item', inventoryRestRoutes, 'POST', '/items', 'Failed to create inventory item'],
  ['adjust quantity', inventoryRestRoutes, 'PATCH', '/items/i1/quantity', 'Failed to update inventory quantity'],
  ['list orders', inventoryRestRoutes, 'GET', '/orders', 'Failed to list purchase orders'],
  ['create order', inventoryRestRoutes, 'POST', '/purchase-orders', 'Failed to create purchase order'],
  ['chemical logs', inventoryRestRoutes, 'GET', '/chemical-logs', 'Failed to list chemical logs'],
  ['record chemical log', inventoryRestRoutes, 'POST', '/chemical-logs', 'Failed to record chemical log'],
  ['EPA report', inventoryRestRoutes, 'GET', '/epa-report', 'Failed to generate EPA report'],
  ['list campaigns', marketingRestRoutes, 'GET', '/campaigns', 'Failed to list campaigns'],
  ['load campaign', marketingRestRoutes, 'GET', '/campaigns/c1', 'Failed to load campaign'],
  ['create campaign', marketingRestRoutes, 'POST', '/campaigns', 'Failed to create campaign'],
];

describe('GraphQL REST parity routes without a user, body or query', () => {
  beforeEach(() => resolver.mockReset());

  it.each(routes)('%s falls back to its default error message', async (_name, router, method, path, message) => {
    resolver.mockRejectedValueOnce({});
    expect(await call(router, method, path)).toEqual({ status: 500, json: { error: message } });
  });

  it.each(routes)('%s succeeds with empty defaults', async (_name, router, method, path) => {
    resolver.mockResolvedValueOnce({ ok: true });
    const res = await call(router, method, path);
    expect(res.status).toBeLessThan(300);
  });

  it('passes empty defaults through to the resolvers', async () => {
    resolver.mockResolvedValue({ ok: true });
    await call(bookingRestRoutes, 'GET', '/slots');
    await call(bookingRestRoutes, 'POST', '/');
    await call(inventoryRestRoutes, 'PATCH', '/items/i1/quantity');
    await call(inventoryRestRoutes, 'GET', '/chemical-logs');
    await call(inventoryRestRoutes, 'GET', '/epa-report');
    expect(resolver).toHaveBeenCalledWith('bookingSlots', null, { date: '' });
    expect(resolver).toHaveBeenCalledWith('createBooking', null, { tenantId: undefined });
    expect(resolver).toHaveBeenCalledWith('updateInventoryQuantity', null, { id: 'i1', quantityDelta: 0 });
    expect(resolver).toHaveBeenCalledWith('chemicalLogs', null, { jobId: undefined, technicianId: undefined }, { tenantId: undefined, user: undefined });
    expect(resolver).toHaveBeenCalledWith('epaReport', null, { startDate: undefined, endDate: undefined, chemicalName: undefined });
  });

  it('returns 404 for a missing campaign', async () => {
    resolver.mockResolvedValueOnce(null);
    expect(await call(marketingRestRoutes, 'GET', '/campaigns/none')).toEqual({ status: 404, json: { error: 'Campaign not found' } });
  });
});

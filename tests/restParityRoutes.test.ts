import express from 'express';
import http from 'http';

const mockBookingSlots = jest.fn();
const mockCreateBooking = jest.fn();
const mockNpsDashboard = jest.fn();
const mockSurveys = jest.fn();
const mockCreateSurvey = jest.fn();
const mockSubmitSurveyResponse = jest.fn();
const mockInventoryItems = jest.fn();
const mockCreateInventoryItem = jest.fn();
const mockUpdateInventoryQuantity = jest.fn();
const mockPurchaseOrders = jest.fn();
const mockCreatePurchaseOrder = jest.fn();
const mockChemicalLogs = jest.fn();
const mockRecordChemicalApplication = jest.fn();
const mockEpaReport = jest.fn();
const mockCampaigns = jest.fn();
const mockCampaign = jest.fn();
const mockCreateCampaign = jest.fn();

jest.mock('../src/domains/dispatch/bookingResolvers', () => ({
  bookingResolvers: {
    Query: { bookingSlots: (...a: any[]) => mockBookingSlots(...a) },
    Mutation: { createBooking: (...a: any[]) => mockCreateBooking(...a) },
  },
}));
jest.mock('../src/domains/crm/surveyResolvers', () => ({
  surveyResolvers: {
    Query: {
      npsDashboard: (...a: any[]) => mockNpsDashboard(...a),
      surveys: (...a: any[]) => mockSurveys(...a),
    },
    Mutation: {
      createSurvey: (...a: any[]) => mockCreateSurvey(...a),
      submitSurveyResponse: (...a: any[]) => mockSubmitSurveyResponse(...a),
    },
  },
}));
jest.mock('../src/domains/dispatch/inventoryResolvers', () => ({
  inventoryResolvers: {
    Query: {
      inventoryItems: (...a: any[]) => mockInventoryItems(...a),
      purchaseOrders: (...a: any[]) => mockPurchaseOrders(...a),
      chemicalLogs: (...a: any[]) => mockChemicalLogs(...a),
      epaReport: (...a: any[]) => mockEpaReport(...a),
    },
    Mutation: {
      createInventoryItem: (...a: any[]) => mockCreateInventoryItem(...a),
      updateInventoryQuantity: (...a: any[]) => mockUpdateInventoryQuantity(...a),
      createPurchaseOrder: (...a: any[]) => mockCreatePurchaseOrder(...a),
      recordChemicalApplication: (...a: any[]) => mockRecordChemicalApplication(...a),
    },
  },
}));
jest.mock('../src/domains/sales/marketingResolvers', () => ({
  marketingResolvers: {
    Query: {
      campaigns: (...a: any[]) => mockCampaigns(...a),
      campaign: (...a: any[]) => mockCampaign(...a),
    },
    Mutation: {
      createCampaign: (...a: any[]) => mockCreateCampaign(...a),
    },
  },
}));

import {
  bookingRestRoutes,
  surveyRestRoutes,
  inventoryRestRoutes,
  marketingRestRoutes,
} from '../src/shared/restParityRoutes';

async function invoke(router: express.Router, method: string, path: string, body?: any) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as any).user = { id: 'u1', tenantId: 't1', role: 'MANAGER' };
    next();
  });
  app.use(router);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as any;
  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json() };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

describe('GraphQL REST parity routers (booking, surveys, inventory, marketing)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('bookingRestRoutes: GET /slots, POST /, and error handling', async () => {
    mockBookingSlots.mockResolvedValueOnce([{ time: '08:00', available: true }]);
    expect((await invoke(bookingRestRoutes, 'GET', '/slots?date=2026-12-01')).status).toBe(200);

    mockCreateBooking.mockResolvedValueOnce({ id: 'j1', status: 'scheduled' });
    expect((await invoke(bookingRestRoutes, 'POST', '/', { customerId: 'c1', propertyId: 'p1', date: '2026-12-01', time: '08:00' })).status).toBe(201);

    mockBookingSlots.mockRejectedValueOnce(new Error('fail'));
    expect((await invoke(bookingRestRoutes, 'GET', '/slots')).status).toBe(500);

    mockCreateBooking.mockRejectedValueOnce(new Error('fail'));
    expect((await invoke(bookingRestRoutes, 'POST', '/', {})).status).toBe(500);
  });

  it('surveyRestRoutes: NPS, list, create, respond, and error handling', async () => {
    mockNpsDashboard.mockResolvedValueOnce({ npsScore: 80 });
    expect((await invoke(surveyRestRoutes, 'GET', '/nps-dashboard')).status).toBe(200);

    mockSurveys.mockResolvedValueOnce([{ id: 's1' }]);
    expect((await invoke(surveyRestRoutes, 'GET', '/')).status).toBe(200);

    mockCreateSurvey.mockResolvedValueOnce({ id: 's2' });
    expect((await invoke(surveyRestRoutes, 'POST', '/', { customerId: 'c1' })).status).toBe(201);

    mockSubmitSurveyResponse.mockResolvedValueOnce({ id: 'sr1', npsScore: 10 });
    expect((await invoke(surveyRestRoutes, 'POST', '/s2/respond', { npsScore: 10 })).status).toBe(201);

    mockNpsDashboard.mockRejectedValueOnce(new Error('err'));
    expect((await invoke(surveyRestRoutes, 'GET', '/nps-dashboard')).status).toBe(500);
    mockSurveys.mockRejectedValueOnce(new Error('err'));
    expect((await invoke(surveyRestRoutes, 'GET', '/')).status).toBe(500);
    mockCreateSurvey.mockRejectedValueOnce(new Error('err'));
    expect((await invoke(surveyRestRoutes, 'POST', '/', {})).status).toBe(500);
    mockSubmitSurveyResponse.mockRejectedValueOnce(new Error('err'));
    expect((await invoke(surveyRestRoutes, 'POST', '/s2/respond', {})).status).toBe(500);
  });

  it('inventoryRestRoutes: items, quantity, orders, chemical logs, EPA report, and errors', async () => {
    mockInventoryItems.mockResolvedValueOnce([{ id: 'i1' }]);
    expect((await invoke(inventoryRestRoutes, 'GET', '/items')).status).toBe(200);

    mockCreateInventoryItem.mockResolvedValueOnce({ id: 'i2' });
    expect((await invoke(inventoryRestRoutes, 'POST', '/items', { name: 'Termidor' })).status).toBe(201);

    mockUpdateInventoryQuantity.mockResolvedValueOnce({ id: 'i2', quantity: 5 });
    expect((await invoke(inventoryRestRoutes, 'PATCH', '/items/i2/quantity', { quantityDelta: -2 })).status).toBe(200);

    mockPurchaseOrders.mockResolvedValueOnce([{ id: 'po1' }]);
    expect((await invoke(inventoryRestRoutes, 'GET', '/purchase-orders')).status).toBe(200);

    mockCreatePurchaseOrder.mockResolvedValueOnce({ id: 'po2' });
    expect((await invoke(inventoryRestRoutes, 'POST', '/orders', { itemId: 'i2', quantity: 10 })).status).toBe(201);

    mockChemicalLogs.mockResolvedValueOnce([{ id: 'cl1' }]);
    expect((await invoke(inventoryRestRoutes, 'GET', '/chemical-logs?jobId=j1&technicianId=t1')).status).toBe(200);

    mockRecordChemicalApplication.mockResolvedValueOnce({ success: true });
    expect((await invoke(inventoryRestRoutes, 'POST', '/chemical-logs', { chemicalName: 'Termidor' })).status).toBe(201);

    mockEpaReport.mockResolvedValueOnce({ totalApplications: 1 });
    expect((await invoke(inventoryRestRoutes, 'GET', '/epa-report?startDate=2026-01-01&endDate=2026-12-31&chemicalName=Termidor')).status).toBe(200);

    mockInventoryItems.mockRejectedValueOnce(new Error('e'));
    expect((await invoke(inventoryRestRoutes, 'GET', '/items')).status).toBe(500);
    mockCreateInventoryItem.mockRejectedValueOnce(new Error('e'));
    expect((await invoke(inventoryRestRoutes, 'POST', '/items', {})).status).toBe(500);
    mockUpdateInventoryQuantity.mockRejectedValueOnce(new Error('e'));
    expect((await invoke(inventoryRestRoutes, 'PATCH', '/items/i2/quantity', {})).status).toBe(500);
    mockPurchaseOrders.mockRejectedValueOnce(new Error('e'));
    expect((await invoke(inventoryRestRoutes, 'GET', '/orders')).status).toBe(500);
    mockCreatePurchaseOrder.mockRejectedValueOnce(new Error('e'));
    expect((await invoke(inventoryRestRoutes, 'POST', '/purchase-orders', {})).status).toBe(500);
    mockChemicalLogs.mockRejectedValueOnce(new Error('e'));
    expect((await invoke(inventoryRestRoutes, 'GET', '/chemical-logs')).status).toBe(500);
    mockRecordChemicalApplication.mockRejectedValueOnce(new Error('e'));
    expect((await invoke(inventoryRestRoutes, 'POST', '/chemical-logs', {})).status).toBe(500);
    mockEpaReport.mockRejectedValueOnce(new Error('e'));
    expect((await invoke(inventoryRestRoutes, 'GET', '/epa-report')).status).toBe(500);
  });

  it('marketingRestRoutes: list, get (200 & 404), create, and errors', async () => {
    mockCampaigns.mockResolvedValueOnce([{ id: 'm1' }]);
    expect((await invoke(marketingRestRoutes, 'GET', '/campaigns')).status).toBe(200);

    mockCampaign.mockResolvedValueOnce({ id: 'm1', name: 'Spring' });
    expect((await invoke(marketingRestRoutes, 'GET', '/campaigns/m1')).status).toBe(200);

    mockCampaign.mockResolvedValueOnce(null);
    expect((await invoke(marketingRestRoutes, 'GET', '/campaigns/missing')).status).toBe(404);

    mockCreateCampaign.mockResolvedValueOnce({ id: 'm2' });
    expect((await invoke(marketingRestRoutes, 'POST', '/campaigns', { name: 'Fall' })).status).toBe(201);

    mockCampaigns.mockRejectedValueOnce(new Error('e'));
    expect((await invoke(marketingRestRoutes, 'GET', '/campaigns')).status).toBe(500);
    mockCampaign.mockRejectedValueOnce(new Error('e'));
    expect((await invoke(marketingRestRoutes, 'GET', '/campaigns/m1')).status).toBe(500);
    mockCreateCampaign.mockRejectedValueOnce(new Error('e'));
    expect((await invoke(marketingRestRoutes, 'POST', '/campaigns', {})).status).toBe(500);
  });
});

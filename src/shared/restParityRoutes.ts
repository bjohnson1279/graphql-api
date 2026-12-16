import { Router, Request, Response } from 'express';
import { bookingResolvers } from '../domains/dispatch/bookingResolvers';
import { surveyResolvers } from '../domains/crm/surveyResolvers';
import { inventoryResolvers } from '../domains/dispatch/inventoryResolvers';
import { marketingResolvers } from '../domains/sales/marketingResolvers';
import { scheduleFollowup } from '../domains/sales/followupController';

const tenantContext = (req: Request) => ({
  tenantId: (req as any).user?.tenantId,
  user: (req as any).user,
});

export const bookingRestRoutes = Router();
bookingRestRoutes.get('/slots', async (req: Request, res: Response) => {
  try {
    const slots = await bookingResolvers.Query.bookingSlots(null, { date: String(req.query.date || '') });
    res.json(slots);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load booking slots' });
  }
});
bookingRestRoutes.post('/', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const job = await bookingResolvers.Mutation.createBooking(null, {
      ...body,
      tenantId: (req as any).user?.tenantId || body.tenantId,
    });
    res.status(201).json(job);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to create booking' });
  }
});

export const surveyRestRoutes = Router();
surveyRestRoutes.get('/nps-dashboard', async (_req: Request, res: Response) => {
  try {
    res.json(await surveyResolvers.Query.npsDashboard());
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load NPS dashboard' });
  }
});
surveyRestRoutes.get('/', async (_req: Request, res: Response) => {
  try {
    res.json(await surveyResolvers.Query.surveys());
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to list surveys' });
  }
});
surveyRestRoutes.post('/', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const survey = await surveyResolvers.Mutation.createSurvey(null, {
      ...body,
      tenantId: (req as any).user?.tenantId || body.tenantId,
    });
    res.status(201).json(survey);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to create survey' });
  }
});
surveyRestRoutes.post('/:id/respond', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const result = await surveyResolvers.Mutation.submitSurveyResponse(null, {
      surveyId: String(req.params.id),
      npsScore: body.npsScore,
      comments: body.comments,
    });
    res.status(201).json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to submit survey response' });
  }
});

export const inventoryRestRoutes = Router();
inventoryRestRoutes.get('/items', async (req: Request, res: Response) => {
  try {
    res.json(await inventoryResolvers.Query.inventoryItems(null, null, tenantContext(req)));
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to list inventory items' });
  }
});
inventoryRestRoutes.post('/items', async (req: Request, res: Response) => {
  try {
    res.status(201).json(await inventoryResolvers.Mutation.createInventoryItem(null, req.body || {}, tenantContext(req)));
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to create inventory item' });
  }
});
inventoryRestRoutes.patch('/items/:id/quantity', async (req: Request, res: Response) => {
  try {
    const updated = await inventoryResolvers.Mutation.updateInventoryQuantity(null, {
      id: String(req.params.id),
      quantityDelta: Number(req.body?.quantityDelta ?? 0),
    });
    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to update inventory quantity' });
  }
});
const listOrders = async (req: Request, res: Response) => {
  try {
    res.json(await inventoryResolvers.Query.purchaseOrders(null, null, tenantContext(req)));
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to list purchase orders' });
  }
};
const createOrder = async (req: Request, res: Response) => {
  try {
    res.status(201).json(await inventoryResolvers.Mutation.createPurchaseOrder(null, req.body || {}, tenantContext(req)));
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to create purchase order' });
  }
};
inventoryRestRoutes.get('/orders', listOrders);
inventoryRestRoutes.get('/purchase-orders', listOrders);
inventoryRestRoutes.post('/orders', createOrder);
inventoryRestRoutes.post('/purchase-orders', createOrder);
inventoryRestRoutes.get('/chemical-logs', async (req: Request, res: Response) => {
  try {
    res.json(
      await inventoryResolvers.Query.chemicalLogs(null, {
        jobId: req.query.jobId ? String(req.query.jobId) : undefined,
        technicianId: req.query.technicianId ? String(req.query.technicianId) : undefined,
      }, tenantContext(req))
    );
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to list chemical logs' });
  }
});
inventoryRestRoutes.post('/chemical-logs', async (req: Request, res: Response) => {
  try {
    res.status(201).json(await inventoryResolvers.Mutation.recordChemicalApplication(null, req.body || {}, tenantContext(req)));
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to record chemical log' });
  }
});
inventoryRestRoutes.get('/epa-report', async (req: Request, res: Response) => {
  try {
    res.json(
      await inventoryResolvers.Query.epaReport(null, {
        startDate: req.query.startDate ? String(req.query.startDate) : undefined,
        endDate: req.query.endDate ? String(req.query.endDate) : undefined,
        chemicalName: req.query.chemicalName ? String(req.query.chemicalName) : undefined,
      })
    );
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to generate EPA report' });
  }
});

export const marketingRestRoutes = Router();
marketingRestRoutes.get('/campaigns', async (req: Request, res: Response) => {
  try {
    res.json(await marketingResolvers.Query.campaigns(null, null, tenantContext(req)));
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to list campaigns' });
  }
});
marketingRestRoutes.get('/campaigns/:id', async (req: Request, res: Response) => {
  try {
    const campaign = await marketingResolvers.Query.campaign(null, { id: String(req.params.id) }, tenantContext(req));
    if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
    res.json(campaign);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load campaign' });
  }
});
marketingRestRoutes.post('/campaigns', async (req: Request, res: Response) => {
  try {
    res.status(201).json(await marketingResolvers.Mutation.createCampaign(null, req.body || {}, tenantContext(req)));
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to create campaign' });
  }
});
marketingRestRoutes.post('/followups', scheduleFollowup);

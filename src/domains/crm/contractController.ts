import { Request, Response } from 'express';
import { PrismaClient } from '../../shared/database';

const prisma = new PrismaClient();

export const getContracts = async (req: Request, res: Response) => {
  try {
    const contracts = await prisma.serviceContract.findMany({
      where: { tenantId: (req as any).user.tenantId },
      include: {
        customer: true,
        property: true
      }
    });
    res.json(contracts);
  } catch (error) {
    console.error('Error fetching contracts:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const CADENCES = ['ONE_TIME', 'MONTHLY', 'BI_MONTHLY', 'QUARTERLY', 'SEMI_ANNUALLY', 'ANNUALLY'];
const CONTRACT_WRITERS = ['SUPER_ADMIN', 'MANAGER'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isDate = (value: unknown) => typeof value === 'string' && !Number.isNaN(Date.parse(value));

/** POST /contracts: same rules as FastAPI and Laravel (managers only, customer and property must be the tenant's). */
export const createContract = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!CONTRACT_WRITERS.includes(user?.role)) return res.status(403).json({ error: 'Insufficient permissions' });
    const body = req.body || {};
    const customerId = body.customerId ?? body.customer_id;
    const propertyId = body.propertyId ?? body.property_id;
    const startDate = body.startDate ?? body.start_date;
    const endDate = body.endDate ?? body.end_date;
    const recurringAmount = body.recurringAmount ?? body.recurring_amount;
    const autoRenew = body.autoRenew ?? body.auto_renew;
    if (!UUID.test(String(customerId ?? '')) || !UUID.test(String(propertyId ?? ''))) {
      return res.status(400).json({ error: 'customerId and propertyId must be UUIDs' });
    }
    if (!CADENCES.includes(body.cadence)) return res.status(400).json({ error: `cadence must be one of ${CADENCES.join(', ')}` });
    if (!isDate(startDate)) return res.status(400).json({ error: 'startDate is required' });
    if (endDate != null && !isDate(endDate)) return res.status(400).json({ error: 'endDate must be a date' });
    if (recurringAmount != null && !Number.isFinite(Number(recurringAmount))) {
      return res.status(400).json({ error: 'recurringAmount must be a number' });
    }

    const customer = await prisma.customer.findFirst({ where: { id: customerId, user: { tenantId: user.tenantId } }, select: { id: true } });
    const property = customer && await prisma.property.findFirst({ where: { id: propertyId, customerId }, select: { id: true } });
    if (!customer || !property) return res.status(404).json({ error: 'Customer or property not found' });

    const contract = await prisma.serviceContract.create({
      data: {
        tenantId: user.tenantId,
        customerId,
        propertyId,
        cadence: body.cadence,
        startDate: new Date(startDate),
        endDate: endDate ? new Date(endDate) : null,
        autoRenew: autoRenew == null ? true : Boolean(autoRenew),
        recurringAmount: recurringAmount == null ? null : Number(recurringAmount),
      },
    });
    res.status(201).json(contract);
  } catch (error) {
    console.error('Error creating contract:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

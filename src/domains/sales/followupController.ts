import { Request, Response } from 'express';
import { PrismaClient } from '../../shared/database';

const prisma = new PrismaClient();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** POST /marketing/followups: schedule an automated follow-up for one of the tenant's customers. */
export const scheduleFollowup = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).user?.tenantId;
    const { customerId, campaignId, sequenceType, scheduledDate } = req.body || {};
    if (!UUID.test(String(customerId ?? ''))) return res.status(400).json({ error: 'customerId must be a UUID' });
    if (campaignId != null && !UUID.test(String(campaignId))) return res.status(400).json({ error: 'campaignId must be a UUID' });
    if (typeof sequenceType !== 'string' || !sequenceType.trim() || sequenceType.length > 100) {
      return res.status(400).json({ error: 'sequenceType is required (at most 100 characters)' });
    }
    if (typeof scheduledDate !== 'string' || Number.isNaN(Date.parse(scheduledDate))) {
      return res.status(400).json({ error: 'scheduledDate must be a date' });
    }

    const customer = await prisma.customer.findFirst({ where: { id: customerId, user: { tenantId } }, select: { id: true } });
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    if (campaignId != null) {
      const campaign = await prisma.campaign.findFirst({ where: { id: campaignId, tenantId }, select: { id: true } });
      if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
    }

    const followup = await prisma.automatedFollowup.create({
      data: { tenantId, customerId, campaignId: campaignId ?? null, sequenceType: sequenceType.trim(), scheduledDate: new Date(scheduledDate) },
    });
    res.status(201).json(followup);
  } catch (error) {
    console.error('Error scheduling follow-up:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

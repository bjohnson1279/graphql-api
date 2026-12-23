import { SessionActor } from '../../shared/auth/session';
import { Request, Response } from 'express';
import { PrismaClient } from '../../shared/database';
import { PrismaCustomerRepository } from '../../infrastructure/crm/PrismaCustomerRepository';
import { GetCustomerProfileUseCase } from '../../application/crm/GetCustomerProfileUseCase';

const prisma = new PrismaClient();
const customerRepository = new PrismaCustomerRepository(prisma);
const getCustomerProfileUseCase = new GetCustomerProfileUseCase(customerRepository);

export const getCustomers = async (req: Request, res: Response) => {
  try {
    const tenantId = ((req as any).user as SessionActor).tenantId;
    const customers = await prisma.customer.findMany({
      where: { user: { tenantId } },
      include: {
        user: { select: { id: true, tenantId: true, email: true, role: true } },
        properties: true
      }
    });
    res.json(customers);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getCustomer = async (req: Request<{ id: string }>, res: Response) => {
  try {
    const { id } = req.params;
    const customer = await prisma.customer.findFirst({
      where: { id, user: { tenantId: ((req as any).user as SessionActor).tenantId } },
      include: {
        user: { select: { id: true, tenantId: true, email: true, role: true } },
        properties: true,
        contracts: true,
        jobs: {
          orderBy: { scheduledStart: 'asc' }
        },
        contactLogs: {
          include: { user: { select: { id: true, tenantId: true, email: true, role: true } } },
          orderBy: { chronologicalTimestamp: 'desc' }
        },
        internalNotes: {
          include: { author: { select: { id: true, tenantId: true, email: true, role: true } } },
          orderBy: { createdAt: 'desc' }
        }
      }
    });
    if (!customer) {
      return res.status(404).json({ error: 'Not found' });
    }
    res.json(customer);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

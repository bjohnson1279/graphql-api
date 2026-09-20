import { PrismaClient } from '@prisma/client';
import { eventBus } from '../services/eventBus';

const prisma = new PrismaClient();

export const jobResolvers = {
  Query: {
    jobs: async (_: any, args: any) => {
      const { status } = args;
      const where = status ? { status: status.toLowerCase() } : {};
      return await prisma.job.findMany({
        where,
        include: {
          customer: true,
          property: true,
          technician: true
        }
      });
    },
  },
  Mutation: {
    createJob: async (_: any, args: any) => {
      const { tenantId, customerId, propertyId, scheduledStart } = args;
      const job = await prisma.job.create({
        data: {
          tenantId,
          customerId,
          propertyId,
          scheduledStart,
          status: 'draft'
        }
      });
      eventBus.broadcast('job_assigned', job);
      return job;
    },
    updateJobStatus: async (_: any, args: any) => {
      const { id, status } = args;
      const job = await prisma.job.update({
        where: { id },
        data: { status: status.toLowerCase() }
      });
      eventBus.broadcast('job_assigned', job);
      return job;
    }
  }
};

import { PrismaClient } from '@prisma/client';
import { eventBus } from '../comms/eventBus';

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
    jobsCalendar: async (_: any, args: any) => {
      const { customerId } = args;
      const whereClause: any = {
        scheduledStart: { not: null },
      };
      if (customerId) {
        whereClause.customerId = customerId;
      }
      const jobs = await prisma.job.findMany({
        where: whereClause,
        include: {
          customer: true,
          property: true,
        }
      });

      return jobs.map(job => {
        let color = '#3b82f6';
        if (job.status === 'completed' || job.status === 'invoiced') color = '#10b981';
        if (job.status === 'in_progress') color = '#f59e0b';
        if (job.status === 'cancelled') color = '#ef4444';
        
        return {
          id: job.id,
          title: `${job.customer.name} - ${job.property.address}`,
          start: job.scheduledStart,
          end: job.scheduledEnd || new Date(job.scheduledStart!.getTime() + 60 * 60 * 1000),
          status: job.status,
          color
        };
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
    },
    clockInJob: async (_: any, args: any) => {
      const { id } = args;
      const job = await prisma.job.update({
        where: { id },
        data: {
          actualArrival: new Date(),
          status: 'in_progress'
        }
      });
      eventBus.broadcast('job_assigned', job);
      return job;
    },
    clockOutJob: async (_: any, args: any) => {
      const { id } = args;
      const job = await prisma.job.findUnique({ where: { id } });
      if (!job) throw new Error('Job not found');
      
      const actualDeparture = new Date();
      let onSiteTimeMinutes = 0;
      if (job.actualArrival) {
        const diffMs = actualDeparture.getTime() - job.actualArrival.getTime();
        onSiteTimeMinutes = Math.floor(diffMs / 60000);
      }

      const updated = await prisma.job.update({
        where: { id },
        data: {
          actualDeparture,
          onSiteTimeMinutes,
          status: 'completed'
        }
      });
      return updated;
    }
  }
};

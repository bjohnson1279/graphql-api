import { PrismaClient } from '../../shared/database';
const prisma = new PrismaClient();

export const bookingResolvers = {
  Query: {
    bookingSlots: async (_: any, { date }: { date: string }) => {
      const slots = ["08:00", "10:00", "12:00", "14:00"];
      return slots.map(time => ({ time, available: true }));
    }
  },
  Mutation: {
    createBooking: async (_: any, { tenantId, customerId, propertyId, date, time, notes }: any) => {
      const startDt = new Date(`${date}T${time}:00Z`);
      const endDt = new Date(startDt.getTime() + 2 * 60 * 60 * 1000);
      return await prisma.job.create({
        data: {
          tenantId,
          customerId,
          propertyId,
          status: 'scheduled',
          scheduledStart: startDt,
          scheduledEnd: endDt
        }
      });
    }
  }
};

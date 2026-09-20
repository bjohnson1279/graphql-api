import { PrismaClient } from '@prisma/client';
import { eventBus } from '../services/eventBus';

const prisma = new PrismaClient();

export const technicianResolvers = {
  Query: {
    technicians: async () => {
      return await prisma.technician.findMany({
        include: { user: true }
      });
    },
    technicianSchedule: async (_: any, { id }: { id: string }) => {
      return await prisma.job.findMany({
        where: {
          technicianId: id,
          status: { notIn: ['completed', 'cancelled'] } // Match Prisma schema casing
        },
        include: {
          customer: true,
          property: true
        },
        orderBy: { scheduledStart: 'asc' }
      });
    }
  },
  Mutation: {
    updateTechnicianLocation: async (_: any, { id, lat, lng }: { id: string, lat: number, lng: number }) => {
      const updatedTech = await prisma.technician.update({
        where: { id },
        data: {
          currentLocationLat: lat,
          currentLocationLng: lng
        }
      });
      eventBus.broadcast('tech_updated', updatedTech);
      return updatedTech;
    }
  }
};

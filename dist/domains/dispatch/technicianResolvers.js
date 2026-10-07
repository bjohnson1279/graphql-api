"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.technicianResolvers = void 0;
const client_1 = require("@prisma/client");
const eventBus_1 = require("../comms/eventBus");
const prisma = new client_1.PrismaClient();
exports.technicianResolvers = {
    Query: {
        technicians: async () => {
            return await prisma.technician.findMany({
                include: { user: true }
            });
        },
        technicianSchedule: async (_, { id }) => {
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
        updateTechnicianLocation: async (_, { id, lat, lng }) => {
            const updatedTech = await prisma.technician.update({
                where: { id },
                data: {
                    currentLocationLat: lat,
                    currentLocationLng: lng
                }
            });
            eventBus_1.eventBus.broadcast('tech_updated', updatedTech);
            return updatedTech;
        }
    }
};

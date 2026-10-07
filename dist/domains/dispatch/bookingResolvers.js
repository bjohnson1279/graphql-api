"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.bookingResolvers = void 0;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
exports.bookingResolvers = {
    Query: {
        bookingSlots: async (_, { date }) => {
            const slots = ["08:00", "10:00", "12:00", "14:00"];
            return slots.map(time => ({ time, available: true }));
        }
    },
    Mutation: {
        createBooking: async (_, { tenantId, customerId, propertyId, date, time, notes }) => {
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

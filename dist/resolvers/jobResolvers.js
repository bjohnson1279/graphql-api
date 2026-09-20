"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.jobResolvers = void 0;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
exports.jobResolvers = {
    Query: {
        jobs: async (_, args) => {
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
        createJob: async (_, args) => {
            const { tenantId, customerId, propertyId, scheduledStart } = args;
            return await prisma.job.create({
                data: {
                    tenantId,
                    customerId,
                    propertyId,
                    scheduledStart,
                    status: 'draft'
                }
            });
        },
        updateJobStatus: async (_, args) => {
            const { id, status } = args;
            return await prisma.job.update({
                where: { id },
                data: { status: status.toLowerCase() }
            });
        }
    }
};

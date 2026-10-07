"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.marketingResolvers = void 0;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
exports.marketingResolvers = {
    Query: {
        campaigns: async (_, __, context) => {
            return prisma.campaign.findMany({
                where: { tenantId: context.tenantId },
            });
        },
        campaign: async (_, { id }, context) => {
            return prisma.campaign.findUnique({
                where: { id, tenantId: context.tenantId },
            });
        },
    },
    Mutation: {
        createCampaign: async (_, args, context) => {
            return prisma.campaign.create({
                data: {
                    tenantId: context.tenantId,
                    name: args.name,
                    status: 'draft',
                    budget: args.budget,
                    startDate: args.startDate,
                    endDate: args.endDate,
                },
            });
        },
    },
};

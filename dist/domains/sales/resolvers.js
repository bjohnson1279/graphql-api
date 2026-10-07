"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.canvassResolvers = void 0;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
exports.canvassResolvers = {
    Query: {
        canvassPins: async () => {
            return await prisma.canvassPin.findMany({
                include: {
                    salesRep: true
                }
            });
        }
    },
    Mutation: {
        createCanvassPin: async (_, { salesRepId, lat, lng, status }) => {
            return await prisma.canvassPin.create({
                data: {
                    salesRepId,
                    lat,
                    lng,
                    status,
                    tenantId: '00000000-0000-0000-0000-000000000000'
                }
            });
        },
        logContact: async (_, { customerId, channel, direction, summary }) => {
            return await prisma.contactLog.create({
                data: {
                    customerId,
                    channel,
                    direction,
                    summary,
                    userId: '00000000-0000-0000-0000-000000000000', // placeholder for current user
                    tenantId: '00000000-0000-0000-0000-000000000000'
                }
            });
        }
    }
};

"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.surveyResolvers = void 0;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
exports.surveyResolvers = {
    Query: {
        surveys: async () => {
            return await prisma.survey.findMany({
                include: { response: true, customer: true },
                orderBy: { sentAt: 'desc' },
                take: 100
            });
        },
        npsDashboard: async () => {
            const responses = await prisma.surveyResponse.findMany({
                where: { npsScore: { not: null } }
            });
            const scores = responses.map(r => r.npsScore);
            const total = scores.length;
            const promoters = scores.filter(s => s >= 9).length;
            const passives = scores.filter(s => s >= 7 && s <= 8).length;
            const detractors = scores.filter(s => s <= 6).length;
            const npsScore = total > 0 ? Math.round(((promoters - detractors) / total) * 100) : 0;
            const avgScore = total > 0 ? Number((scores.reduce((a, b) => a + b, 0) / total).toFixed(1)) : 0;
            return { npsScore, avgScore, total, promoters, passives, detractors };
        }
    },
    Mutation: {
        createSurvey: async (_, { tenantId, customerId, jobId, technicianId }) => {
            return await prisma.survey.create({
                data: {
                    tenantId, customerId,
                    jobId: jobId || null,
                    technicianId: technicianId || null,
                    status: 'sent',
                    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
                }
            });
        },
        submitSurveyResponse: async (_, { surveyId, npsScore, comments }) => {
            const response = await prisma.surveyResponse.create({
                data: { surveyId, npsScore, comments: comments || null }
            });
            await prisma.survey.update({ where: { id: surveyId }, data: { status: 'completed' } });
            return response;
        }
    }
};

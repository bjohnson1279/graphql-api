"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hrResolvers = void 0;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
exports.hrResolvers = {
    Query: {
        staffDirectory: async () => {
            return await prisma.user.findMany({
                where: {
                    role: { not: 'CUSTOMER' }
                },
                include: {
                    certifications: {
                        include: { course: true }
                    },
                    commissions: true
                },
                orderBy: { email: 'asc' }
            });
        },
        trainingCourses: async () => {
            return await prisma.trainingCourse.findMany();
        },
        onboardingTasks: async (_, { userId }) => {
            return await prisma.employeeOnboardingTask.findMany({
                where: { userId },
                include: { checklist: true, documents: true }
            });
        }
    },
    Mutation: {
        assignCertification: async (_, { userId, courseId, expiresAt }) => {
            return await prisma.employeeCertification.create({
                data: {
                    userId,
                    courseId,
                    completedAt: new Date(),
                    expiresAt: expiresAt ? new Date(expiresAt) : null,
                    status: 'active'
                },
                include: { course: true }
            });
        }
    }
};

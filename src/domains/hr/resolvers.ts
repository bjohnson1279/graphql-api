import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const hrResolvers = {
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
    onboardingTasks: async (_: any, { userId }: { userId: string }) => {
      return await prisma.employeeOnboardingTask.findMany({
        where: { userId },
        include: { checklist: true, documents: true }
      });
    }
  },
  Mutation: {
    assignCertification: async (_: any, { userId, courseId, expiresAt }: any) => {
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

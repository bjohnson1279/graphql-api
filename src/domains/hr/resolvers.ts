import { PrismaClient } from '../../shared/database';

const prisma = new PrismaClient();

export const hrResolvers = {
  Query: {
    staffDirectory: async (_: any, args: any, context: any) => {
      return await prisma.user.findMany({
        where: {
          tenantId: context.actor.tenantId, role: { not: 'CUSTOMER' }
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
    trainingCourses: async (_: any, args: any, context: any) => {
      return await prisma.trainingCourse.findMany({ where: { tenantId: context.actor.tenantId } });
    },
    onboardingTasks: async (_: any, { userId }: { userId: string }, context: any) => {
      return await prisma.employeeOnboardingTask.findMany({
        where: { userId, user: { tenantId: context.actor.tenantId } },
        include: { checklist: true, documents: true }
      });
    }
  },
  Mutation: {
    assignCertification: async (_: any, { userId, courseId, expiresAt }: any, context: any) => {
      const tenantId = context.actor.tenantId;
      if (!await prisma.user.findFirst({ where: { id: userId, tenantId }, select: { id: true } }) || !await prisma.trainingCourse.findFirst({ where: { id: courseId, tenantId }, select: { id: true } })) throw new Error('User or course not found');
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

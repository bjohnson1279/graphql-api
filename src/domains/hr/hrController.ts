import { Request, Response } from 'express';
import { PrismaClient } from '../../shared/database';

const prisma = new PrismaClient();

export const getStaff = async (req: Request, res: Response) => {
  try {
    const staff = await prisma.user.findMany({
      where: {
        tenantId: (req as any).user.tenantId,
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
    res.json(staff.map(({ passwordHash: _passwordHash, ...user }) => user));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getCourses = async (req: Request, res: Response) => {
  try {
    const courses = await prisma.trainingCourse.findMany({ where: { tenantId: (req as any).user.tenantId } });
    res.json(courses);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const assignCertification = async (req: Request, res: Response) => {
  try {
    const { userId, courseId, expiresAt } = req.body;
    const tenantId = (req as any).user.tenantId;
    const user = await prisma.user.findFirst({ where: { id: userId, tenantId }, select: { id: true } });
    const course = await prisma.trainingCourse.findFirst({ where: { id: courseId, tenantId }, select: { id: true } });
    if (!user || !course) return res.status(404).json({ error: 'User or course not found' });
    const cert = await prisma.employeeCertification.create({
      data: {
        userId,
        courseId,
        completedAt: new Date(),
        expiresAt: expiresAt ? new Date(expiresAt) : null,
        status: 'active'
      },
      include: { course: true }
    });
    res.status(201).json(cert);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

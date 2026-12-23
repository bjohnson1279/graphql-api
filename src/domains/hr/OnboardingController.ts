import { Request, Response } from 'express';
import { PrismaClient } from '../../shared/database';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

const prisma = new PrismaClient();

// Configure multer for local file storage (can be swapped for S3 later)
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = path.join(process.cwd(), 'private-uploads/onboarding');
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

export const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024, files: 1 } });

export class OnboardingController {
  

  static async downloadDocument(req: Request, res: Response) {
    try {
      const id = String((req.params as any).id);
      if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(404).json({ error: 'Document not found' });
      const document = await prisma.employeeDocument.findFirst({ where: { id, user: { tenantId: (req as any).user.tenantId } }, select: { filePath: true } });
      if (!document) return res.status(404).json({ error: 'Document not found' });
      const file = await fs.promises.realpath(document.filePath);
      const roots = await Promise.all(['private-uploads/onboarding','uploads/onboarding'].map(root => fs.promises.realpath(path.join(process.cwd(), root)).catch(() => '')));
      if (!roots.some(root => root && file.startsWith(root + path.sep)) || !(await fs.promises.stat(file)).isFile()) return res.status(404).json({ error: 'Document not found' });
      res.set('Cache-Control','no-store'); return res.download(file, path.basename(file));
    } catch { return res.status(404).json({ error: 'Document not found' }); }
  }
  static async uploadDocument(req: Request, res: Response) {
    try {
      const { userId, taskId, documentType } = req.body;
      const file = req.file;

      if (!file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }

      const owner = await prisma.user.findFirst({ where: { id: userId, tenantId: (req as any).user.tenantId }, select: { id: true } });
      const task = !taskId || await prisma.employeeOnboardingTask.findFirst({ where: { id: taskId, userId, user: { tenantId: (req as any).user.tenantId } }, select: { id: true } });
      if (!owner || !task) { await fs.promises.unlink(file.path); return res.status(404).json({ error: 'User or task not found' }); }
      const document = await prisma.employeeDocument.create({
        data: {
          userId,
          taskId: taskId || null,
          documentType,
          filePath: file.path
        }
      });

      if (taskId) {
        await prisma.employeeOnboardingTask.update({
          where: { id: taskId },
          data: { status: 'completed', completedAt: new Date() }
        });
      }

      res.status(201).json({ success: true, document });
    } catch (error) {
      console.error('Error uploading document:', error);
      res.status(500).json({ error: 'Failed to upload document' });
    }
  }

  static async getTasks(req: Request<{ userId: string }>, res: Response) {
    try {
      const { userId } = req.params;
      const tasks = await prisma.employeeOnboardingTask.findMany({
        where: { userId, user: { tenantId: (req as any).user.tenantId } },
        include: { checklist: true, documents: true }
      });
      res.json({ tasks });
    } catch (error) {
      console.error('Error fetching tasks:', error);
      res.status(500).json({ error: 'Failed to fetch tasks' });
    }
  }
}

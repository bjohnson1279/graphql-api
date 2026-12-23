import { Router } from 'express';
import multer from 'multer';
import { PrismaClient } from '../../shared/database';
import path from 'path';
import fs from 'fs';
import { randomUUID } from 'crypto';

const router = Router();
const prisma = new PrismaClient();

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const directory = path.join(process.cwd(), 'uploads/photos');
    fs.mkdir(directory, { recursive: true }, error => cb(error, directory));
  },
  filename: (req, file, cb) => {
    cb(null, randomUUID() + path.extname(file.originalname).replace(/[^.a-zA-Z0-9]/g, '').slice(0, 12));
  }
});
const upload = multer({ storage });

router.post<{ id: string }>('/:id/photos', upload.single('photo'), async (req, res) => {
  try {
    const propertyId = req.params.id;
    const { jobId, caption, tags } = req.body;
    
    if (!req.file) {
      return res.status(400).json({ error: 'No photo uploaded' });
    }

    const photo = await prisma.propertyPhoto.create({
      data: {
        propertyId,
        jobId: jobId || null,
        url: `/uploads/photos/${req.file.filename}`,
        caption: caption || null,
        tags: tags ? JSON.parse(tags) : null,
      }
    });
    
    res.status(201).json(photo);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to upload photo' });
  }
});

router.get('/:id/photos', async (req, res) => {
  try {
    const propertyId = req.params.id;
    const photos = await prisma.propertyPhoto.findMany({
      where: { propertyId },
      orderBy: { uploadedAt: 'desc' }
    });
    res.json(photos);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to retrieve photos' });
  }
});

export default router;

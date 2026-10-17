import { dashboardSummary } from './dashboardService';
import { Router, Request, Response } from 'express';
import { PrismaClient } from '../../shared/database';
import PDFDocument from 'pdfkit';

const router = Router();
const prisma = new PrismaClient();
router.get('/dashboard',async(req:Request,res:Response)=>{
 try {res.set('Cache-Control','no-store').json(await dashboardSummary(req.headers.authorization));}
 catch(error:any){res.status(error.status||500).json({error:error.status?error.message:'Dashboard unavailable'});}
});

router.get('/reports/export', async (req: Request, res: Response): Promise<any> => {
  try {
    const { format = 'csv', entity = 'jobs' } = req.query;

    let data: any[] = [];
    if (entity === 'jobs') {
      const jobs = await prisma.job.findMany({ include: { customer: true, technician: { include: { user: true }} }, take: 100 });
      data = jobs.map(j => ({
        ID: j.id,
        Status: j.status,
        Customer: j.customer?.name || 'N/A',
        Technician: j.technician?.user?.email || 'Unassigned',
        ScheduledStart: j.scheduledStart ? j.scheduledStart.toISOString() : 'N/A'
      }));
    } else if (entity === 'customers') {
      const customers = await prisma.customer.findMany({ include: { emails: true, phones: true }, take: 100 });
      data = customers.map(c => ({
        ID: c.id,
        Name: c.name,
        Email: c.emails?.[0]?.emailAddress || 'N/A',
        Phone: c.phones?.[0]?.phoneNumber || 'N/A'
      }));
    } else {
      return res.status(400).json({ error: 'Unsupported entity type' });
    }

    if (format === 'csv') {
      if (data.length === 0) {
        res.header('Content-Type', 'text/csv');
        res.attachment(`${entity}-report.csv`);
        return res.send('');
      }
      const headers = Object.keys(data[0]).join(',') + '\n';
      const rows = data.map(obj => Object.values(obj).map(v => `"${v}"`).join(',')).join('\n');
      res.header('Content-Type', 'text/csv');
      res.attachment(`${entity}-report.csv`);
      return res.send(headers + rows);
    } else if (format === 'pdf') {
      const doc = new PDFDocument();
      res.header('Content-Type', 'application/pdf');
      res.attachment(`${entity}-report.pdf`);
      doc.pipe(res);

      doc.fontSize(20).text(`${entity.toString().toUpperCase()} Report`, { align: 'center' });
      doc.moveDown();
      
      data.forEach(item => {
        doc.fontSize(12).text(JSON.stringify(item, null, 2));
        doc.moveDown();
      });

      doc.end();
    } else {
      res.status(400).json({ error: 'Unsupported format type. Use csv or pdf' });
    }
  } catch (error) {
    console.error('Error generating report:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;

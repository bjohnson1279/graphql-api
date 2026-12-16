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
    const { format = 'csv', type, entity } = req.query;
    const reportType = String(type || entity || 'jobs');

    let data: any[] = [];
    if (reportType === 'jobs') {
      const jobs = await prisma.job.findMany({ include: { customer: true, technician: { include: { user: true }} }, take: 100 });
      data = jobs.map(j => ({
        ID: j.id,
        Status: j.status,
        Customer: j.customer?.name || 'N/A',
        Technician: j.technician?.user?.email || 'Unassigned',
        ScheduledStart: j.scheduledStart ? j.scheduledStart.toISOString() : 'N/A'
      }));
    } else if (reportType === 'customers') {
      const customers = await prisma.customer.findMany({ include: { emails: true, phones: true }, take: 100 });
      data = customers.map(c => ({
        ID: c.id,
        Name: c.name,
        Email: c.emails?.[0]?.emailAddress || 'N/A',
        Phone: c.phones?.[0]?.phoneNumber || 'N/A'
      }));
    } else if (reportType === 'productivity') {
      const jobs = await prisma.job.findMany({ include: { technician: { include: { user: true } } }, take: 500 });
      const stats: Record<string, { Technician: string; Completed: number; TotalOnSiteMinutes: number }> = {};
      jobs.forEach(j => {
        if (j.technician?.user?.email) {
          const email = j.technician.user.email;
          if (!stats[email]) stats[email] = { Technician: email, Completed: 0, TotalOnSiteMinutes: 0 };
          if (j.status === 'completed') {
            stats[email].Completed += 1;
            stats[email].TotalOnSiteMinutes += j.onSiteTimeMinutes || 0;
          }
        }
      });
      data = Object.values(stats);
    } else if (reportType === 'revenue') {
      const invoices = await prisma.invoice.findMany({ include: { job: { include: { customer: true } } }, take: 500 });
      data = invoices.map(i => ({
        InvoiceID: i.id,
        Status: i.status,
        Customer: i.job?.customer?.name || 'Unknown',
        Amount: i.totalAmount
      }));
    } else if (reportType === 'chemicals') {
      const usage = await prisma.chemicalApplicationLog.findMany({ include: { inventoryItem: true, job: { include: { customer: true } } }, take: 500 });
      data = usage.map(u => ({
        Chemical: u.chemicalName,
        Quantity: u.quantityUsed,
        Unit: u.unit,
        AppliedAt: u.appliedAt,
        Customer: u.job?.customer?.name || 'Unknown'
      }));
    } else if (reportType === 'churn') {
      const scores = await prisma.customerHealthScore.findMany({ include: { customer: true }, take: 500 });
      data = scores.map((s: any) => ({
        Customer: s.customer?.name || s.customerId,
        Score: s.score,
        RiskLevel: s.riskLevel,
        CalculatedAt: s.calculatedAt
      }));
    } else if (reportType === 'territory') {
      const territories = await prisma.territory.findMany({ take: 500 });
      data = territories.map((t: any) => ({
        Territory: t.name,
        Active: t.isActive,
        QuotaTarget: t.quotaTarget ?? 0
      }));
    } else {
      return res.status(400).json({ error: 'Unsupported report type. Use revenue, productivity, chemicals, churn, territory, jobs, or customers.' });
    }

    if (format === 'csv') {
      if (data.length === 0) {
        res.header('Content-Type', 'text/csv');
        res.attachment(`${reportType}-report.csv`);
        return res.send('');
      }
      const headers = Object.keys(data[0]).join(',') + '\n';
      const rows = data.map(obj => Object.values(obj).map(v => `"${v}"`).join(',')).join('\n');
      res.header('Content-Type', 'text/csv');
      res.attachment(`${reportType}-report.csv`);
      return res.send(headers + rows);
    } else if (format === 'pdf') {
      const doc = new PDFDocument();
      res.header('Content-Type', 'application/pdf');
      res.attachment(`${reportType}-report.pdf`);
      doc.pipe(res);

      doc.fontSize(20).text(`${reportType.toUpperCase()} Report`, { align: 'center' });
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

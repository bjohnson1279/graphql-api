"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const client_1 = require("@prisma/client");
const pdfkit_1 = __importDefault(require("pdfkit"));
const router = (0, express_1.Router)();
const prisma = new client_1.PrismaClient();
router.get('/reports/export', async (req, res) => {
    try {
        const { format = 'csv', entity = 'jobs' } = req.query;
        let data = [];
        if (entity === 'jobs') {
            const jobs = await prisma.job.findMany({ include: { customer: true, technician: { include: { user: true } } }, take: 100 });
            data = jobs.map(j => ({
                ID: j.id,
                Status: j.status,
                Customer: j.customer?.name || 'N/A',
                Technician: j.technician?.user?.email || 'Unassigned',
                ScheduledStart: j.scheduledStart ? j.scheduledStart.toISOString() : 'N/A'
            }));
        }
        else if (entity === 'customers') {
            const customers = await prisma.customer.findMany({ include: { emails: true, phones: true }, take: 100 });
            data = customers.map(c => ({
                ID: c.id,
                Name: c.name,
                Email: c.emails?.[0]?.emailAddress || 'N/A',
                Phone: c.phones?.[0]?.phoneNumber || 'N/A'
            }));
        }
        else {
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
        }
        else if (format === 'pdf') {
            const doc = new pdfkit_1.default();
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
        }
        else {
            res.status(400).json({ error: 'Unsupported format type. Use csv or pdf' });
        }
    }
    catch (error) {
        console.error('Error generating report:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});
exports.default = router;

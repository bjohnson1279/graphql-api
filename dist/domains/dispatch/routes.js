"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
const router = (0, express_1.Router)();
router.post('/auto-schedule', async (req, res) => {
    try {
        const unassignedJobs = await prisma.job.findMany({ where: { technicianId: null, status: 'draft' } });
        const techs = await prisma.technician.findMany({ where: { status: 'available' } });
        const schedule = unassignedJobs.map((job, idx) => ({
            jobId: job.id,
            technicianId: techs[idx % techs.length]?.id || null,
            estimatedDriveTimeMins: 15
        }));
        res.json(schedule);
    }
    catch (err) {
        res.status(500).json({ error: 'Failed' });
    }
});
router.post('/commit-schedule', async (req, res) => {
    try {
        const { schedule } = req.body;
        for (const item of schedule) {
            if (item.technicianId) {
                await prisma.job.update({
                    where: { id: item.jobId },
                    data: { technicianId: item.technicianId, status: 'scheduled' }
                });
            }
        }
        res.json({ success: true });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed' });
    }
});
exports.default = router;

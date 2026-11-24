import { Router } from 'express';
import { getJobs, getJobsCalendar, updateJob, createJob, clockIn, clockOut, recordSignature, getSignature } from './jobController';

const router = Router();

router.get('/', getJobs);
router.get('/calendar', getJobsCalendar);
router.post('/', createJob);
router.patch('/:id', updateJob);
router.post('/:id/clock-in', clockIn);
router.post('/:id/clock-out', clockOut);
router.post('/:id/signature', recordSignature);
router.get('/:id/signature', getSignature);

export default router;

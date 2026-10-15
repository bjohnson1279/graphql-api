import { Router } from 'express';
import { autoSchedule,commitSchedule } from './dispatchController';
const router=Router();
router.post('/auto-schedule',autoSchedule);
router.post('/commit-schedule',commitSchedule);
export default router;

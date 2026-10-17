import { Router } from 'express';
import { getTechnicians, getTechnicianSchedule } from './technicianController';

const router = Router();
router.get('/', getTechnicians);
router.get('/:id/schedule', getTechnicianSchedule);
export default router;

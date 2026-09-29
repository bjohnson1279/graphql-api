import { Router } from 'express';
import { getTechnicians } from './technicianController';

const router = Router();
router.get('/', getTechnicians);
export default router;

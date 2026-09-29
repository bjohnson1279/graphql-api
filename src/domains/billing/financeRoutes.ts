import { Router } from 'express';
import { getFinancialReport } from './financeController';

const router = Router();
router.get('/report', getFinancialReport);
export default router;

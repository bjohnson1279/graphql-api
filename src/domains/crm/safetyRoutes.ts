import { Router } from 'express';
import { callbackActor, CallbackError, safetyCommand } from './safetyService';

const router = Router();
const route = (method: 'get' | 'post', url: string, action: string) =>
  router[method](url, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      res.json(await safetyCommand(callbackActor(req.headers.authorization), action, { ...(method === 'get' ? req.query : req.body), ...req.params }));
    } catch (error) {
      const e = error instanceof CallbackError ? error : new CallbackError(500, 'Safety checklist request failed');
      res.status(e.status).json({ error: e.message });
    }
  });

route('get', '/checklists', 'list_checklists');
route('post', '/checklists', 'create_checklist');
route('post', '/checklists/:id/retire', 'retire_checklist');
route('get', '/logs', 'list_logs');
route('get', '/jobs/:job_id/logs', 'list_logs');
route('post', '/jobs/:job_id/verify', 'verify');
route('get', '/jobs/:job_id/gate', 'job_gate');
route('get', '/compliance-dashboard', 'compliance_dashboard');

export default router;

import { Router } from 'express';
import { callbackActor, CallbackError, safetyCommand } from './safetyService';

// Feature #27: OSHA/EPA safety checklists. The JSON body limit for this prefix is raised in
// index.ts because PPE photos are data URLs of up to 2 MB.
const router = Router();
const route = (method: 'get' | 'post', url: string, action: string) =>
  router[method](url, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      res.json(
        await safetyCommand(callbackActor(req.headers.authorization), action, {
          ...(method === 'get' ? req.query : req.body),
          ...req.params,
        })
      );
    } catch (error) {
      const e = error instanceof CallbackError ? error : new CallbackError(500, 'Safety request failed');
      res.status(e.status).json({ error: e.message });
    }
  });

route('get', '/checklists', 'checklists');
route('post', '/checklists', 'save_checklist');
route('post', '/checklists/:id', 'save_checklist');
route('get', '/jobs/:job_id/requirements', 'requirements');
route('post', '/jobs/:job_id/logs', 'submit');
route('get', '/logs', 'logs');
route('get', '/logs/:id', 'log');
route('get', '/summary', 'summary');

export default router;

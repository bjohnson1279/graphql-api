import { Router } from 'express';
import { callbackActor, CallbackError, visitCalendarCommand } from './visitCalendarService';

// Feature #24: projected recurring visits and visit reminder settings.
const router = Router();
const route = (method: 'get' | 'put', url: string, action: string) =>
  router[method](url, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      res.json(await visitCalendarCommand(callbackActor(req.headers.authorization), action, { ...(method === 'get' ? req.query : req.body) }));
    } catch (error) {
      const e = error instanceof CallbackError ? error : new CallbackError(500, 'Visit calendar request failed');
      res.status(e.status).json({ error: e.message });
    }
  });

route('get', '/projected', 'projected');
route('get', '/settings', 'settings');
route('put', '/settings', 'save_settings');

export default router;

import { Router } from 'express';
import { callbackActor, CallbackError, pricingCommand } from './pricingService';

const router = Router();
const route = (method: 'get' | 'post', url: string, action: string) =>
  router[method](url, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      res.json(await pricingCommand(callbackActor(req.headers.authorization), action, { ...(method === 'get' ? req.query : req.body), ...req.params }));
    } catch (error) {
      const e = error instanceof CallbackError ? error : new CallbackError(500, 'Pricing request failed');
      res.status(e.status).json({ error: e.message });
    }
  });

route('get', '/rules', 'list_rules');
route('post', '/rules', 'upsert_rule');
route('post', '/recommend', 'recommend');
route('get', '/margin-analytics', 'margin_analytics');

export default router;

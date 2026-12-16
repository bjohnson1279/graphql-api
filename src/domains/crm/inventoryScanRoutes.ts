import { Router } from 'express';
import { callbackActor, CallbackError, inventoryScanCommand } from './inventoryScanService';

const router = Router();
const route = (method: 'get' | 'post', url: string, action: string) =>
  router[method](url, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      res.json(await inventoryScanCommand(callbackActor(req.headers.authorization), action, { ...(method === 'get' ? req.query : req.body), ...req.params }));
    } catch (error) {
      const e = error instanceof CallbackError ? error : new CallbackError(500, 'Inventory scan request failed');
      res.status(e.status).json({ error: e.message });
    }
  });

route('post', '/items/:id/barcode', 'assign_barcode');
route('get', '/lookup', 'lookup_barcode');
route('post', '/consume', 'scan_consume');
route('get', '/history', 'list_scans');

export default router;

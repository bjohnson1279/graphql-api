import { Router } from 'express';
import { callbackActor, callbackCommand, CallbackError } from './callbackService';

const routes = Router();
routes.get('/events',async (req,res) => {
  try {
    const first = await callbackCommand(callbackActor(req.headers.authorization),'list');
    res.setHeader('Content-Type','text/event-stream'); res.setHeader('Cache-Control','no-cache'); res.setHeader('X-Accel-Buffering','no');
    let last = JSON.stringify(first); let running = false;
    res.write(`event: callbacks\ndata: ${last}\n\n`);
    const timer = setInterval(async () => {
      if (running) return; running = true;
      try {
        const value = JSON.stringify(await callbackCommand(callbackActor(req.headers.authorization),'list'));
        if (value !== last) { last=value; res.write(`event: callbacks\ndata: ${value}\n\n`); }
        else res.write(': keepalive\n\n');
      } catch { clearInterval(timer); res.end(); }
      finally { running = false; }
    },15000);
    res.on('close',() => clearInterval(timer));
  } catch (error) {
    const e = error instanceof CallbackError ? error : new CallbackError(500,'Callback stream failed');
    res.status(e.status).json({error:e.message});
  }
});
const route = (method: 'get' | 'post', path: string, action: string) => routes[method](path, async (req, res) => {
  try {
    const actor = callbackActor(req.headers.authorization);
    const body = { ...(method === 'get' ? req.query : req.body), ...req.params };
    res.json(await callbackCommand(actor, action, body));
  } catch (error) {
    const e = error instanceof CallbackError ? error : new CallbackError(500, 'Callback operation failed');
    res.status(e.status).json({ error: e.message });
  }
});
route('get', '/settings', 'settings'); route('post', '/settings', 'settings');
route('get', '/options', 'options'); route('get', '/policies', 'policies');
route('get', '/report', 'report');
route('post', '/policies', 'create_policy'); route('post', '/policies/assign', 'assign_policy');
route('get', '/', 'list'); route('post', '/', 'create'); route('get', '/:id', 'get');
route('get', '/:id/attachments/:attachment_id', 'attachment_get');
for (const [path, action] of Object.entries({ 'assess-coverage': 'assess', decision: 'decision', quotes: 'quote', visits: 'visit', 'visit-cost': 'visit_cost', 'visit-update': 'visit_update', outcome: 'outcome', resolution: 'resolve', reopen: 'reopen', cancel: 'cancel', reply: 'reply', 'accept-quote': 'accept_quote', attachments: 'attachment' })) route('post', `/:id/${path}`, action);
export default routes;

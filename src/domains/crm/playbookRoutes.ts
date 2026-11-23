import { Router } from 'express';
import { callbackActor, CallbackError, playbookCommand } from './playbookService';

const router = Router();
const route = (method: 'get' | 'post', url: string, action: string) =>
  router[method](url, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      res.json(
        await playbookCommand(callbackActor(req.headers.authorization), action, {
          ...(method === 'get' ? req.query : req.body),
          ...req.params,
        })
      );
    } catch (error) {
      const e = error instanceof CallbackError ? error : new CallbackError(500, 'Playbook request failed');
      res.status(e.status).json({ error: e.message });
    }
  });

route('get', '/settings', 'settings');
route('post', '/settings', 'settings');
route('get', '/options', 'options');
route('get', '/completion-check', 'completion_check');
route('post', '/briefs', 'save_brief');
route('post', '/templates', 'publish_template');
route('post', '/templates/retire', 'retire_template');
route('post', '/assignments', 'assign_template');
route('get', '/', 'list');
route('post', '/', 'start_run');
route('get', '/:id', 'get');
for (const action of ['acknowledge', 'save_run', 'submit', 'review']) {
  route('post', '/:id/' + action, action);
}

export default router;

import { Router } from 'express';
import {callbackActor,CallbackError,commercialCommand} from './commercialService';
const router=Router();
const route=(method:'get'|'post',url:string,action:string)=>router[method](url,async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 try{res.json(await commercialCommand(callbackActor(req.headers.authorization),action,{...(method==='get'?req.query:req.body),...req.params}));}
 catch(error){const e=error instanceof CallbackError?error:new CallbackError(500,'Commercial request failed');res.status(e.status).json({error:e.message});}
});
route('get','/settings','settings_read');
route('post','/settings','settings');
route('get','/options','options');
route('get','/','list');
route('post','/','create');
route('get','/:id','get');
route('post','/:id','update');
route('post','/:id/archive','archive');
route('post','/:id/reopen','reopen');
route('get','/:id/sites','sites');
route('post','/:id/sites','link_site');
route('get','/:id/sites/:site_id','site_get');
route('post','/:id/sites/:site_id','update_site');
route('post','/:id/sites/:site_id/archive','archive_site');
route('post','/:id/sites/:site_id/reopen','reopen_site');
route('post','/:id/sites/:site_id/transfer','transfer_site');
route('get','/:id/contacts','contacts');
route('post','/:id/contacts','save_contact');
route('post','/:id/contacts/:contact_id','save_contact');
route('post','/:id/contacts/:contact_id/archive','archive_contact');
route('get','/:id/events','events');
route('get','/:id/summary','summary');
route('get','/:id/billing-statement','billing_statement');
export default router;

import { Router } from 'express';
import {callbackActor,CallbackError,recurringCommand} from './recurringService';
const router=Router();
const route=(method:'get'|'post',url:string,action:string)=>router[method](url,async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 try{res.json(await recurringCommand(callbackActor(req.headers.authorization),action,{...(method==='get'?req.query:req.body),...req.params}));}
 catch(error){const e=error instanceof CallbackError?error:new CallbackError(500,'Recurring request failed');res.status(e.status).json({error:e.message});}
});
route('get','/settings','settings_read');route('post','/settings','settings');route('post','/assess','assess');route('get','/reconcile-summary','reconcile_summary');route('get','/','list');route('get','/:id','get');route('post','/:id/resolve','resolve');route('post','/:id/generate_missing_job','generate_missing_job');
export default router;

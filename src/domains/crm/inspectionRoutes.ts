import { Router } from 'express';
import { callbackActor, CallbackError, inspectionCommand } from './inspectionService';
const router=Router();
const route=(method:'get'|'post',url:string,action:string)=>router[method](url,async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 try {res.json(await inspectionCommand(callbackActor(req.headers.authorization),action,{...(method==='get'?req.query:req.body),...req.params}));}
 catch(error){const e=error instanceof CallbackError?error:new CallbackError(500,'Inspection operation failed');res.status(e.status).json({error:e.message});}
});
route('get','/settings','settings');route('post','/settings','settings');route('get','/options','options');
route('get','/','list');route('post','/','create');route('get','/:id','get');
route('get','/:id/attachments/:attachment_id','attachment_get');
route('get','/:id/proposals','list_proposals');
for(const action of ['start','save','submit','review','cancel','attachment','propose_treatment','record_consent','decline_proposal'])route('post','/:id/'+action,action);
export default router;

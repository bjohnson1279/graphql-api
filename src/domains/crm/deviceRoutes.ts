import { Router } from 'express';
import {callbackActor,CallbackError,deviceCommand} from './deviceService';
const router=Router();
const route=(method:'get'|'post',url:string,action:string)=>router[method](url,async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 try{res.json(await deviceCommand(callbackActor(req.headers.authorization),action,{...(method==='get'?req.query:req.body),...req.params}));}
 catch(error){const e=error instanceof CallbackError?error:new CallbackError(500,'Device request failed');res.status(e.status).json({error:e.message});}
});
route('get','/settings','settings');route('post','/settings','settings');route('get','/options','options');route('get','/lookup','lookup');route('get','/scan','scan_qr');
route('get','/','list');route('post','/','create');route('get','/:id','get');route('get','/:id/readings','list_readings');
for(const action of ['install','relocate','retire','replace','record_service','assign_qr'])route('post','/:id/'+action,action);
export default router;

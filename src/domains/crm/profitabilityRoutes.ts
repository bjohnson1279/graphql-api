import { Router } from 'express';
import {callbackActor,CallbackError,profitabilityCommand} from './profitabilityService';
const router=Router();
const route=(method:'get'|'post',url:string,action:string)=>router[method](url,async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 try{res.json(await profitabilityCommand(callbackActor(req.headers.authorization),action,{...(method==='get'?req.query:req.body),...req.params}));}
 catch(error){const e=error instanceof CallbackError?error:new CallbackError(500,'Profitability request failed');res.status(e.status).json({error:e.message});}
});
route('get','/settings','settings_read');route('post','/settings','settings');route('post','/policies','policy');route('get','/rollup','rollup');route('get','/pnl','contract_pnl');route('get','/contracts/:id/pnl','contract_pnl');route('get','/','list');route('get','/:id','get');route('post','/:id/costs','record');
export default router;

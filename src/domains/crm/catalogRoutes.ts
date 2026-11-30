import {Router} from 'express';
import {callbackActor,CallbackError,catalogCommand} from './catalogService';
const router=Router();
const route=(method:'get'|'post',url:string,action:string)=>router[method](url,async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 try{res.json(await catalogCommand(callbackActor(req.headers.authorization),action,{...(method==='get'?req.query:req.body),...req.params}));}
 catch(error){const e=error instanceof CallbackError?error:new CallbackError(500,'Catalog request failed');res.status(e.status).json({error:e.message});}
});
route('get','/settings','settings');route('post','/settings','settings');route('get','/options','options');route('get','/compliance-summary','compliance_summary');
route('get','/service-reports','list_service_reports');route('post','/service-reports','generate_service_report');route('post','/service-reports/:id/publish','publish_service_report');
route('get','/','list');route('post','/','create');route('get','/:id','get');route('get','/:id/documents/:document_id','document_get');
for(const action of ['save','document','remove_document','submit','activate','reject','withdraw','next_version'])route('post','/:id/'+action,action);
export default router;

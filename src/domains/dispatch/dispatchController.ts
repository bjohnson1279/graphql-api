import { Request, Response } from 'express';
import { callbackActor, CallbackError, jobCommand, camelJob } from './jobService';
const handler=(action:string)=>async(req:Request,reply:Response)=>{
 try { return reply.json(camelJob(await jobCommand(callbackActor(req.headers.authorization),action,req.body as any))); }
 catch(error) { const e=error instanceof CallbackError?error:new CallbackError(500,'Dispatch operation failed');return reply.status(e.status).json({error:e.message}); }
};
export const optimizeRoute=handler('optimize');
export const emergencyDispatch=handler('emergency');
export const autoSchedule=handler('auto_schedule');
export const commitSchedule=handler('commit_schedule');

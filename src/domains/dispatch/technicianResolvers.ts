import { GraphQLError } from 'graphql';
import { callbackActor, CallbackError, jobCommand, camelJob } from './jobService';
async function run(ctx:any,action:string,body:any={}) {
 try { return camelJob(await jobCommand(callbackActor(ctx?.authorization),action,body)); }
 catch(error) {
  const e=error instanceof CallbackError?error:new CallbackError(500,'Technician operation failed');
  throw new GraphQLError(e.message,{extensions:{code:e.status===401?'UNAUTHENTICATED':e.status===403?'FORBIDDEN':'JOB_ERROR',status:e.status}});
 }
}
export const technicianResolvers={
 Query:{
  technicians:(_:unknown,args:any,ctx:any)=>run(ctx,'technicians'),
  technicianSchedule:async(_:unknown,{id}:any,ctx:any)=>(await run(ctx,'list',{technician_id:id})).filter((j:any)=>!['completed','cancelled'].includes(j.status))
 },
 Mutation:{
  updateTechnicianLocation:async(_:unknown,args:any,ctx:any)=>{
   await run(ctx,'location',args);
   return (await run(ctx,'technicians')).find((t:any)=>t.id===args.id);
  }
 }
};

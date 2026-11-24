import { GraphQLError } from 'graphql';
import { callbackActor, CallbackError, jobCommand, camelJob } from './jobService';
async function run(ctx: {authorization?:string},action:string,args:any,paged=false) {
  try {
    const value=await jobCommand(callbackActor(ctx?.authorization),action,args);
    return camelJob(['list','calendar'].includes(action)&&!paged?value.items:value);
  } catch(error) {
    const e=error instanceof CallbackError?error:new CallbackError(500,'Job operation failed');
    throw new GraphQLError(e.message,{extensions:{code:e.status===401?'UNAUTHENTICATED':e.status===403?'FORBIDDEN':'JOB_ERROR',status:e.status}});
  }
}
export const jobResolvers = {
 Query: {
  jobs: (_:unknown,args:any,ctx:any)=>run(ctx,'list',args),
  jobsCalendar: (_:unknown,args:any,ctx:any)=>run(ctx,'calendar',args),
  jobsPage: (_:unknown,args:any,ctx:any)=>run(ctx,'list',args,true),
  jobsCalendarPage: (_:unknown,args:any,ctx:any)=>run(ctx,'calendar',args,true),
  jobSignature: (_:unknown,args:any,ctx:any)=>run(ctx,'get_signature',args)
 },
 Mutation: {
  createJob: (_:unknown,args:any,ctx:any)=>run(ctx,'create',args),
  updateJobStatus: (_:unknown,args:any,ctx:any)=>run(ctx,'update',args),
  clockInJob: (_:unknown,args:any,ctx:any)=>run(ctx,'clock_in',args),
  clockOutJob: (_:unknown,args:any,ctx:any)=>run(ctx,'clock_out',args),
  recordJobSignature: (_:unknown,args:any,ctx:any)=>run(ctx,'record_signature',args)
 }
};

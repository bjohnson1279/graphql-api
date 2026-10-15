import { GraphQLError } from 'graphql';
import { callbackActor, CallbackError, jobCommand, camelJob, jobCalendar } from './jobService';
async function run(ctx: {authorization?:string},action:string,args:any,calendar=false) {
  try {
    const value=await jobCommand(callbackActor(ctx?.authorization),action,args);
    return calendar?jobCalendar(value):camelJob(value);
  } catch(error) {
    const e=error instanceof CallbackError?error:new CallbackError(500,'Job operation failed');
    throw new GraphQLError(e.message,{extensions:{code:e.status===401?'UNAUTHENTICATED':e.status===403?'FORBIDDEN':'JOB_ERROR',status:e.status}});
  }
}
export const jobResolvers = {
 Query: {
  jobs: (_:unknown,args:any,ctx:any)=>run(ctx,'list',args),
  jobsCalendar: (_:unknown,args:any,ctx:any)=>run(ctx,'list',args,true)
 },
 Mutation: {
  createJob: (_:unknown,args:any,ctx:any)=>run(ctx,'create',args),
  updateJobStatus: (_:unknown,args:any,ctx:any)=>run(ctx,'update',args),
  clockInJob: (_:unknown,args:any,ctx:any)=>run(ctx,'clock_in',args),
  clockOutJob: (_:unknown,args:any,ctx:any)=>run(ctx,'clock_out',args)
 }
};

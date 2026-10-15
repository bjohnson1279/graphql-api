import { GraphQLError } from 'graphql';
import { callbackActor, CallbackError, jobCommand, camelJob } from './jobService';
async function run(ctx:any,action:string,args:any) {
 try {return camelJob(await jobCommand(callbackActor(ctx?.authorization),action,args));}
 catch(error) {const e=error instanceof CallbackError?error:new CallbackError(500,'Dispatch operation failed');throw new GraphQLError(e.message,{extensions:{status:e.status,code:e.status===401?'UNAUTHENTICATED':e.status===403?'FORBIDDEN':'JOB_ERROR'}});}
}
export const dispatchResolvers={Mutation:{
 optimizeRoute:(_:unknown,args:any,ctx:any)=>run(ctx,'optimize',args),
 emergencyDispatch:(_:unknown,args:any,ctx:any)=>run(ctx,'emergency',args)
}};

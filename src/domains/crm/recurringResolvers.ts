import {GraphQLError} from 'graphql';
import {callbackActor,CallbackError,recurringCommand} from './recurringService';
async function run(ctx:{authorization?:string},action:string,input:Record<string,unknown>){
 try{return await recurringCommand(callbackActor(ctx?.authorization),action,input);}
 catch(error){const e=error instanceof CallbackError?error:new CallbackError(500,'Recurring request failed');throw new GraphQLError(e.message,{extensions:{status:e.status,code:e.status===401?'UNAUTHENTICATED':e.status===403?'FORBIDDEN':'RECURRING_ERROR'}});}
}
export const recurringResolvers={
 Query:{recurringExceptions:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'list',args),recurringException:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'get',args),recurringSettings:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'settings_read',args),recurringReconcileSummary:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'reconcile_summary',args)},
 Mutation:{recurringCommand:(_:unknown,{action,input}:{action:string,input:Record<string,unknown>},ctx:{authorization?:string})=>{if(!['settings','assess','resolve','generate_missing_job'].includes(action))throw new GraphQLError('Unknown recurring action');return run(ctx,action,input);}}
};

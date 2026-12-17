import { GraphQLError } from 'graphql';
import { callbackActor, CallbackError, inspectionCommand } from './inspectionService';
async function run(ctx:{authorization?:string},action:string,input:Record<string,unknown>) {
 try{return await inspectionCommand(callbackActor(ctx?.authorization),action,input);}
 catch(error){const e=error instanceof CallbackError?error:new CallbackError(500,'Inspection operation failed');throw new GraphQLError(e.message,{extensions:{status:e.status,code:e.status===401?'UNAUTHENTICATED':e.status===403?'FORBIDDEN':'INSPECTION_ERROR'}});}
}
export const inspectionResolvers={
 Query:{inspections:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'list',args),inspection:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'get',args),inspectionSettings:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'settings',args),inspectionOptions:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'options',args),inspectionAttachment:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'attachment_get',args),inspectionProposals:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'list_proposals',args)},
 Mutation:{inspectionCommand:(_:unknown,{action,input}:{action:string,input:Record<string,unknown>},ctx:{authorization?:string})=>{
  if(!['settings','create','start','save','submit','review','cancel','attachment','propose_treatment','record_consent','decline_proposal'].includes(action))throw new GraphQLError('Unknown inspection action');return run(ctx,action,input);
 }}
};

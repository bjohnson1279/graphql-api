import {GraphQLError} from 'graphql';
import {callbackActor,CallbackError,commercialCommand} from './commercialService';
async function run(ctx:{authorization?:string},action:string,input:Record<string,unknown>){
 try{return await commercialCommand(callbackActor(ctx?.authorization),action,input);}
 catch(error){const e=error instanceof CallbackError?error:new CallbackError(500,'Commercial request failed');throw new GraphQLError(e.message,{extensions:{status:e.status,code:e.status===401?'UNAUTHENTICATED':e.status===403?'FORBIDDEN':'COMMERCIAL_ERROR'}});}
}
export const commercialResolvers={
 Query:{commercialAccounts:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'list',args),commercialAccount:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'get',args),commercialAccountSummary:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'summary',args),commercialSettings:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'settings_read',args),commercialSites:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'sites',args),commercialSite:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'site_get',args),commercialContacts:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'contacts',args),commercialEvents:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'events',args),commercialOptions:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'options',args)},
 Mutation:{commercialCommand:(_:unknown,{action,input}:{action:string,input:Record<string,unknown>},ctx:{authorization?:string})=>{if(!['settings','create','update','archive','reopen','link_site','update_site','archive_site','reopen_site','save_contact','archive_contact','summary'].includes(action))throw new GraphQLError('Unknown commercial action');return run(ctx,action,input);}}
};

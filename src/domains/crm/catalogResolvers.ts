import {GraphQLError} from 'graphql';
import {callbackActor,CallbackError,catalogCommand} from './catalogService';
async function run(ctx:{authorization?:string},action:string,input:Record<string,unknown>){
 try{return await catalogCommand(callbackActor(ctx?.authorization),action,input);}
 catch(error){const e=error instanceof CallbackError?error:new CallbackError(500,'Catalog request failed');throw new GraphQLError(e.message,{extensions:{status:e.status,code:e.status===401?'UNAUTHENTICATED':e.status===403?'FORBIDDEN':'CATALOG_ERROR'}});}
}
export const catalogResolvers={
 Query:{catalogProducts:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'list',args),catalogProduct:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'get',args),catalogDocument:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'document_get',args),catalogSettings:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'settings',args),catalogOptions:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'options',args),catalogComplianceSummary:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'compliance_summary',args),catalogServiceReports:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'list_service_reports',args)},
 Mutation:{catalogCommand:(_:unknown,{action,input}:{action:string,input:Record<string,unknown>},ctx:{authorization?:string})=>{if(!['settings','create','save','document','remove_document','submit','activate','reject','withdraw','next_version','compliance_summary','generate_service_report','publish_service_report'].includes(action))throw new GraphQLError('Unknown catalog action');return run(ctx,action,input);}}
};

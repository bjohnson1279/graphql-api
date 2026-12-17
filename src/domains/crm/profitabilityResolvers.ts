import {GraphQLError} from 'graphql';
import {callbackActor,CallbackError,profitabilityCommand} from './profitabilityService';
async function run(ctx:{authorization?:string},action:string,input:Record<string,unknown>){
 try{return await profitabilityCommand(callbackActor(ctx?.authorization),action,input);}
 catch(error){const e=error instanceof CallbackError?error:new CallbackError(500,'Profitability request failed');throw new GraphQLError(e.message,{extensions:{status:e.status,code:e.status===401?'UNAUTHENTICATED':e.status===403?'FORBIDDEN':'PROFITABILITY_ERROR'}});}
}
export const profitabilityResolvers={
 Query:{jobCosts:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'list',args),jobCost:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'get',args),profitabilitySettings:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'settings_read',args),profitabilityRollup:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'rollup',args),profitabilityContractPnl:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'contract_pnl',args)},
 Mutation:{profitabilityCommand:(_:unknown,{action,input}:{action:string,input:Record<string,unknown>},ctx:{authorization?:string})=>{if(!['settings','policy','record','rollup','contract_pnl'].includes(action))throw new GraphQLError('Unknown profitability action');return run(ctx,action,input);}}
};

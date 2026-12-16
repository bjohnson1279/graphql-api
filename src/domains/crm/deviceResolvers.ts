import {GraphQLError} from 'graphql';
import {callbackActor,CallbackError,deviceCommand} from './deviceService';
async function run(ctx:{authorization?:string},action:string,input:Record<string,unknown>){
 try{return await deviceCommand(callbackActor(ctx?.authorization),action,input);}
 catch(error){const e=error instanceof CallbackError?error:new CallbackError(500,'Device request failed');throw new GraphQLError(e.message,{extensions:{status:e.status,code:e.status===401?'UNAUTHENTICATED':e.status===403?'FORBIDDEN':'DEVICE_ERROR'}});}
}
export const deviceResolvers={
 Query:{devices:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'list',args),device:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'get',args),deviceLookup:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'lookup',args),deviceSettings:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'settings',args),deviceOptions:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'options',args),deviceScanQr:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'scan_qr',args),deviceReadings:(_:unknown,args:Record<string,unknown>,ctx:{authorization?:string})=>run(ctx,'list_readings',args)},
 Mutation:{deviceCommand:(_:unknown,{action,input}:{action:string,input:Record<string,unknown>},ctx:{authorization?:string})=>{if(!['settings','create','install','relocate','retire','replace','record_service','assign_qr'].includes(action))throw new GraphQLError('Unknown device action');return run(ctx,action,input);}}
};

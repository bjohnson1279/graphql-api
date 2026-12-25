import { Response } from 'express';
import {
  ApiGatewayManagementApiClient,
  PostToConnectionCommand,
} from '@aws-sdk/client-apigatewaymanagementapi';
import {
  DynamoDBClient,
  QueryCommand,
  PutItemCommand,
  DeleteItemCommand,
} from '@aws-sdk/client-dynamodb';

export interface EventBusDeps {
  dynamoClient?: DynamoDBClient;
  apiGwClient?: ApiGatewayManagementApiClient;
}

class EventBus {
  private clients = new Map<Response, string>();
  private dynamoClient?: DynamoDBClient;
  private apiGwClient?: ApiGatewayManagementApiClient;

  configureForTest(deps: EventBusDeps) {
    this.dynamoClient = deps.dynamoClient;
    this.apiGwClient = deps.apiGwClient;
  }

  private getDynamo(): DynamoDBClient {
    return (this.dynamoClient ||= new DynamoDBClient({ region: process.env.AWS_REGION || 'us-east-1' }));
  }

  private getApiGw(): ApiGatewayManagementApiClient {
    const endpoint = process.env.WS_API_ENDPOINT;
    if (!endpoint) throw new Error('WS_API_ENDPOINT is required when EVENT_BUS_DRIVER=apigw-ws');
    return (this.apiGwClient ||= new ApiGatewayManagementApiClient({
      region: process.env.AWS_REGION || 'us-east-1',
      endpoint,
    }));
  }

  addClient(res: Response, tenantId: string) {
    if (tenantId) this.clients.set(res, tenantId);
  }

  removeClient(res: Response) {
    this.clients.delete(res);
  }

  async registerWebSocketConnection(connectionId: string, tenantId: string, userId?: string) {
    const table = process.env.WS_CONNECTIONS_TABLE;
    if (!table) throw new Error('WS_CONNECTIONS_TABLE is required');
    const ttl = Math.floor(Date.now() / 1000) + 60 * 60 * 12;
    await this.getDynamo().send(
      new PutItemCommand({
        TableName: table,
        Item: {
          tenantId: { S: tenantId },
          connectionId: { S: connectionId },
          ...(userId ? { userId: { S: userId } } : {}),
          ttl: { N: String(ttl) },
        },
      })
    );
  }

  async unregisterWebSocketConnection(connectionId: string, tenantId: string) {
    const table = process.env.WS_CONNECTIONS_TABLE;
    if (!table) return;
    await this.getDynamo().send(
      new DeleteItemCommand({
        TableName: table,
        Key: { tenantId: { S: tenantId }, connectionId: { S: connectionId } },
      })
    );
  }

  broadcast(event: string, data: any, tenantId?: string): void | Promise<void> {
    if (!tenantId) return;
    if ((process.env.EVENT_BUS_DRIVER || 'memory').toLowerCase() === 'apigw-ws') {
      return this.broadcastWebSocket(tenantId, JSON.stringify({ type: event, payload: data }));
    }
    this.clients.forEach((tenant, client) => {
      if (tenant === tenantId) client.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    });
  }

  private async broadcastWebSocket(tenantId: string, serializedData: string): Promise<void> {
    const table = process.env.WS_CONNECTIONS_TABLE;
    if (!table) return;
    const dynamo = this.getDynamo();
    const apiGw = this.getApiGw();

    const query = await dynamo.send(
      new QueryCommand({
        TableName: table,
        KeyConditionExpression: 'tenantId = :t',
        ExpressionAttributeValues: { ':t': { S: tenantId } },
      })
    );

    const items = query.Items || [];
    await Promise.all(
      items.map(async (item) => {
        const connectionId = item.connectionId?.S;
        if (!connectionId) return;
        try {
          await apiGw.send(
            new PostToConnectionCommand({
              ConnectionId: connectionId,
              Data: Buffer.from(serializedData, 'utf8'),
            })
          );
        } catch (err: any) {
          const status = err?.$metadata?.httpStatusCode;
          if (status === 410 || err?.name === 'GoneException') {
            await this.unregisterWebSocketConnection(connectionId, tenantId).catch(() => {});
          } else {
            console.error(`WebSocket post failed for ${connectionId}:`, err);
          }
        }
      })
    );
  }
}

export const eventBus = new EventBus();

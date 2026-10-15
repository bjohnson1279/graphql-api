import { Response } from 'express';
class EventBus {
  private clients = new Map<Response, string>();
  addClient(res: Response, tenantId: string) { if (tenantId) this.clients.set(res, tenantId); }
  removeClient(res: Response) { this.clients.delete(res); }
  broadcast(event: string, data: any, tenantId?: string) {
    if (!tenantId) return;
    this.clients.forEach((tenant, client) => { if (tenant === tenantId) client.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); });
  }
}
export const eventBus = new EventBus();

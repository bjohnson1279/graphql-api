import { Response } from 'express';

class EventBus {
  private clients: Response[] = [];

  addClient(res: Response) {
    this.clients.push(res);
  }

  removeClient(res: Response) {
    this.clients = this.clients.filter(client => client !== res);
  }

  broadcast(event: string, data: any) {
    this.clients.forEach(client => {
      client.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    });
  }
}

export const eventBus = new EventBus();

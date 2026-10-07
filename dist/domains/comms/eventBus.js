"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.eventBus = void 0;
class EventBus {
    clients = [];
    addClient(res) {
        this.clients.push(res);
    }
    removeClient(res) {
        this.clients = this.clients.filter(client => client !== res);
    }
    broadcast(event, data) {
        this.clients.forEach(client => {
            client.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        });
    }
}
exports.eventBus = new EventBus();

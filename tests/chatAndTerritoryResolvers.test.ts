const mPrismaClient: any = {
  cannedResponse: { findMany: jest.fn(), create: jest.fn(), delete: jest.fn() },
  customer: { findFirst: jest.fn() },
  chatConversation: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
  chatMessage: { create: jest.fn(), updateMany: jest.fn() },
  contactLog: { create: jest.fn() },
  user: { findFirst: jest.fn(), findUnique: jest.fn() },
  territory: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() },
  doNotKnockRecord: { findMany: jest.fn(), create: jest.fn(), delete: jest.fn() },
  canvassPin: { findMany: jest.fn() },
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mPrismaClient),
}));

const mockCatalogCommand: jest.Mock = jest.fn();
const mockCommercialCommand: jest.Mock = jest.fn();
const mockCallbackActor: jest.Mock = jest.fn(() => ({ id: 'u-1', tenantId: 't-1', role: 'MANAGER' }));
class MockCallbackError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

jest.mock('../src/domains/crm/catalogService', () => ({
  callbackActor: (...args: any[]) => mockCallbackActor(...args),
  CallbackError: MockCallbackError,
  catalogCommand: (...args: any[]) => mockCatalogCommand(...args),
}));

jest.mock('../src/domains/crm/commercialService', () => ({
  callbackActor: (...args: any[]) => mockCallbackActor(...args),
  CallbackError: MockCallbackError,
  commercialCommand: (...args: any[]) => mockCommercialCommand(...args),
}));

import { chatResolvers } from '../src/domains/comms/chatResolvers';
import { territoryResolvers } from '../src/domains/sales/territoryResolvers';
import { catalogResolvers } from '../src/domains/crm/catalogResolvers';
import { commercialResolvers } from '../src/domains/crm/commercialResolvers';

describe('Chat, Territory, Catalog, and Commercial Resolvers (GraphQL)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('chatResolvers', () => {
    const ctx = { actor: { id: 'u-1', tenantId: 't-1', role: 'MANAGER' } };

    it('lists cannedResponses, creates conversation with initialMessage, sends message, and updates status', async () => {
      mPrismaClient.cannedResponse.findMany.mockResolvedValueOnce([{ id: 'cr-1', shortcut: '/hi' }]);
      expect(await chatResolvers.Query.cannedResponses(null, {}, ctx)).toHaveLength(1);

      mPrismaClient.customer.findFirst.mockResolvedValueOnce({ id: 'c-1', name: 'Alice' });
      mPrismaClient.chatConversation.create.mockResolvedValueOnce({
        id: 'conv-1',
        customerId: 'c-1',
        status: 'WAITING_ON_AGENT',
        messages: [],
      });
      mPrismaClient.chatMessage.create.mockResolvedValueOnce({ id: 'msg-1', messageText: 'Need help' });
      mPrismaClient.contactLog.create.mockResolvedValueOnce({ id: 'cl-1' });

      const created = await chatResolvers.Mutation.createChatConversation(
        null,
        { customerId: 'c-1', subject: 'Billing', initialMessage: '  Need help  ', senderType: 'CUSTOMER' },
        ctx
      );
      expect(created.id).toBe('conv-1');
      expect(created.messages).toHaveLength(1);

      mPrismaClient.customer.findFirst.mockResolvedValueOnce(null);
      await expect(chatResolvers.Mutation.createChatConversation(null, { customerId: 'missing' }, ctx)).rejects.toThrow(
        'Customer not found'
      );

      mPrismaClient.chatConversation.findFirst.mockResolvedValueOnce({
        id: 'conv-1',
        customerId: 'c-1',
        status: 'RESOLVED',
        assignedCsrId: null,
        customer: { name: 'Alice' },
      });
      mPrismaClient.chatMessage.create.mockResolvedValueOnce({ id: 'msg-2', messageText: 'On it' });
      mPrismaClient.chatConversation.update.mockResolvedValueOnce({ id: 'conv-1', status: 'OPEN' });
      mPrismaClient.contactLog.create.mockResolvedValueOnce({ id: 'cl-2' });

      const sent = await chatResolvers.Mutation.sendChatMessage(
        null,
        { conversationId: 'conv-1', senderType: 'CSR', senderId: 'u-1', messageText: 'On it' },
        ctx
      );
      expect(sent.id).toBe('msg-2');

      mPrismaClient.chatConversation.findFirst.mockResolvedValueOnce(null);
      await expect(
        chatResolvers.Mutation.sendChatMessage(null, { conversationId: 'missing', messageText: 'Hi' }, ctx)
      ).rejects.toThrow('Conversation not found');

      mPrismaClient.user.findFirst.mockResolvedValueOnce({ id: 'u-2' });
      mPrismaClient.chatConversation.update.mockResolvedValueOnce({ id: 'conv-1', status: 'RESOLVED' });
      const updated = await chatResolvers.Mutation.updateChatConversationStatus(
        null,
        { id: 'conv-1', status: 'RESOLVED', assignedCsrId: 'u-2' },
        ctx
      );
      expect(updated.status).toBe('RESOLVED');

      mPrismaClient.user.findFirst.mockResolvedValueOnce(null);
      await expect(
        chatResolvers.Mutation.updateChatConversationStatus(null, { id: 'conv-1', assignedCsrId: 'bad-user' }, ctx)
      ).rejects.toThrow('Assignee not found');
    });
  });

  describe('territoryResolvers', () => {
    const ctx = { tenantId: 't-1' };

    it('covers territory, territoryAnalytics, doNotKnockRecords, CRUD mutations, and field resolvers', async () => {
      const terr = {
        id: 'terr-1',
        name: 'North Zone',
        quotaTarget: 10,
        assignedRep: { id: 'u-1' },
        canvassPins: [
          { status: 'SOLD' },
          { status: 'PITCHED' },
          { status: 'NOT_HOME' },
          { status: 'NOT_INTERESTED' },
        ],
        doNotKnockRecords: [{ id: 'dnk-1' }],
      };

      mPrismaClient.territory.findUnique.mockResolvedValueOnce(terr).mockResolvedValueOnce(null);
      expect((await territoryResolvers.Query.territory(null, { id: 'terr-1' }))?.quotaTarget).toBe(10);
      expect(await territoryResolvers.Query.territory(null, { id: 'missing' })).toBeNull();

      mPrismaClient.territory.findUnique.mockResolvedValueOnce(terr).mockResolvedValueOnce(null);
      const analytics = await territoryResolvers.Query.territoryAnalytics(null, { id: 'terr-1' });
      expect(analytics.dealsClosed).toBe(1);
      expect(analytics.totalDoorsKnocked).toBe(4);
      expect(analytics.penetrationRate).toBe(25);
      await expect(territoryResolvers.Query.territoryAnalytics(null, { id: 'missing' })).rejects.toThrow(
        'Territory not found'
      );

      mPrismaClient.doNotKnockRecord.findMany.mockResolvedValueOnce([{ id: 'dnk-1' }]);
      expect(await territoryResolvers.Query.doNotKnockRecords(null, {}, ctx)).toHaveLength(1);

      mPrismaClient.territory.create.mockResolvedValueOnce({ id: 'terr-2', name: 'South', quotaTarget: 500 });
      expect((await territoryResolvers.Mutation.createTerritory(null, { name: 'South', polygonCoordinates: [] }, ctx)).quotaTarget).toBe(500);

      mPrismaClient.territory.update.mockResolvedValueOnce({ id: 'terr-2', name: 'South Updated', quotaTarget: 600 });
      expect((await territoryResolvers.Mutation.updateTerritory(null, { id: 'terr-2', name: 'South Updated' })).quotaTarget).toBe(600);

      mPrismaClient.territory.delete.mockResolvedValueOnce({});
      expect(await territoryResolvers.Mutation.deleteTerritory(null, { id: 'terr-2' })).toBe(true);

      mPrismaClient.doNotKnockRecord.create.mockResolvedValueOnce({ id: 'dnk-2', address: '99 No Way' });
      expect((await territoryResolvers.Mutation.createDoNotKnock(null, { address: '99 No Way' }, ctx)).id).toBe('dnk-2');

      mPrismaClient.doNotKnockRecord.delete.mockResolvedValueOnce({});
      expect(await territoryResolvers.Mutation.deleteDoNotKnock(null, { id: 'dnk-2' })).toBe(true);

      // Field resolvers
      mPrismaClient.user.findUnique.mockResolvedValueOnce({ id: 'u-1' });
      expect(await territoryResolvers.Territory.assignedRep({ assignedRepId: 'u-1' })).toEqual({ id: 'u-1' });
      expect(await territoryResolvers.Territory.assignedRep({})).toBeNull();

      mPrismaClient.canvassPin.findMany.mockResolvedValueOnce([{ id: 'p-1' }]);
      expect(await territoryResolvers.Territory.canvassPins({ id: 'terr-1' })).toHaveLength(1);

      mPrismaClient.doNotKnockRecord.findMany.mockResolvedValueOnce([{ id: 'd-1' }]);
      expect(await territoryResolvers.Territory.doNotKnockRecords({ id: 'terr-1' })).toHaveLength(1);

      mPrismaClient.territory.findUnique.mockResolvedValueOnce({ id: 'terr-1' });
      expect(await territoryResolvers.DoNotKnockRecord.territory({ territoryId: 'terr-1' })).toEqual({ id: 'terr-1' });
      expect(await territoryResolvers.DoNotKnockRecord.territory({})).toBeNull();

      mPrismaClient.territory.findUnique.mockResolvedValueOnce({ id: 'terr-1' });
      expect(await territoryResolvers.CanvassPin.territory({ territoryId: 'terr-1' })).toEqual({ id: 'terr-1' });
      expect(await territoryResolvers.CanvassPin.territory({})).toBeNull();
    });
  });

  describe('catalogResolvers & commercialResolvers', () => {
    it('dispatches catalog and commercial queries/mutations and rejects unknown actions', async () => {
      mockCatalogCommand.mockResolvedValue({ ok: true });
      const ctx = { authorization: 'Bearer tok' };
      expect(await catalogResolvers.Query.catalogProducts(null, {}, ctx)).toEqual({ ok: true });
      expect(await catalogResolvers.Query.catalogProduct(null, { id: '1' }, ctx)).toEqual({ ok: true });
      expect(await catalogResolvers.Query.catalogDocument(null, { id: '1' }, ctx)).toEqual({ ok: true });
      expect(await catalogResolvers.Query.catalogSettings(null, {}, ctx)).toEqual({ ok: true });
      expect(await catalogResolvers.Query.catalogOptions(null, {}, ctx)).toEqual({ ok: true });
      expect(await catalogResolvers.Mutation.catalogCommand(null, { action: 'create', input: {} }, ctx)).toEqual({ ok: true });
      expect(() => catalogResolvers.Mutation.catalogCommand(null, { action: 'bad', input: {} }, ctx)).toThrow(
        'Unknown catalog action'
      );

      mockCommercialCommand.mockResolvedValue({ ok: true });
      expect(await commercialResolvers.Query.commercialAccounts(null, {}, ctx)).toEqual({ ok: true });
      expect(await commercialResolvers.Query.commercialAccount(null, { id: '1' }, ctx)).toEqual({ ok: true });
      expect(await commercialResolvers.Query.commercialSettings(null, {}, ctx)).toEqual({ ok: true });
      expect(await commercialResolvers.Query.commercialSites(null, {}, ctx)).toEqual({ ok: true });
      expect(await commercialResolvers.Query.commercialSite(null, { id: '1' }, ctx)).toEqual({ ok: true });
      expect(await commercialResolvers.Query.commercialContacts(null, {}, ctx)).toEqual({ ok: true });
      expect(await commercialResolvers.Query.commercialEvents(null, {}, ctx)).toEqual({ ok: true });
      expect(await commercialResolvers.Query.commercialOptions(null, {}, ctx)).toEqual({ ok: true });
      expect(await commercialResolvers.Mutation.commercialCommand(null, { action: 'create', input: {} }, ctx)).toEqual({ ok: true });
      expect(() => commercialResolvers.Mutation.commercialCommand(null, { action: 'bad', input: {} }, ctx)).toThrow(
        'Unknown commercial action'
      );
    });
  });
});

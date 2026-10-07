"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.chatResolvers = void 0;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
exports.chatResolvers = {
    Query: {
        chatConversations: async (_, args, context) => {
            const tenantId = context?.tenantId || '3fa85f64-5717-4562-b3fc-2c963f66afa6';
            const where = { tenantId };
            if (args.status && args.status !== 'ALL') {
                where.status = args.status;
            }
            if (args.customerId) {
                where.customerId = args.customerId;
            }
            if (args.assignedCsrId) {
                where.assignedCsrId = args.assignedCsrId;
            }
            const conversations = await prisma.chatConversation.findMany({
                where,
                include: {
                    customer: true,
                    assignedCsr: true,
                    messages: {
                        orderBy: { createdAt: 'asc' }
                    }
                },
                orderBy: { lastMessageAt: 'desc' }
            });
            return Promise.all(conversations.map(async (conv) => {
                const unreadCount = await prisma.chatMessage.count({
                    where: {
                        conversationId: conv.id,
                        isRead: false,
                        senderType: 'CUSTOMER'
                    }
                });
                return {
                    ...conv,
                    unreadCount
                };
            }));
        },
        chatConversation: async (_, { id }, context) => {
            const tenantId = context?.tenantId || '3fa85f64-5717-4562-b3fc-2c963f66afa6';
            const conversation = await prisma.chatConversation.findFirst({
                where: { id, tenantId },
                include: {
                    customer: true,
                    assignedCsr: true,
                    messages: {
                        orderBy: { createdAt: 'asc' }
                    }
                }
            });
            if (!conversation)
                return null;
            // Mark incoming customer messages as read
            await prisma.chatMessage.updateMany({
                where: {
                    conversationId: id,
                    isRead: false,
                    senderType: 'CUSTOMER'
                },
                data: { isRead: true }
            });
            return {
                ...conversation,
                unreadCount: 0
            };
        },
        cannedResponses: async (_, __, context) => {
            const tenantId = context?.tenantId || '3fa85f64-5717-4562-b3fc-2c963f66afa6';
            return prisma.cannedResponse.findMany({
                where: { tenantId },
                orderBy: { shortcut: 'asc' }
            });
        }
    },
    Mutation: {
        createChatConversation: async (_, args, context) => {
            const tenantId = context?.tenantId || '3fa85f64-5717-4562-b3fc-2c963f66afa6';
            const customer = await prisma.customer.findUnique({ where: { id: args.customerId } });
            if (!customer)
                throw new Error('Customer not found');
            const conversation = await prisma.chatConversation.create({
                data: {
                    tenantId,
                    customerId: args.customerId,
                    subject: args.subject || 'General Customer Inquiry',
                    status: 'WAITING_ON_AGENT',
                    lastMessageAt: new Date()
                },
                include: {
                    customer: true,
                    assignedCsr: true,
                    messages: true
                }
            });
            if (args.initialMessage) {
                const msg = await prisma.chatMessage.create({
                    data: {
                        tenantId,
                        conversationId: conversation.id,
                        senderType: args.senderType || 'CUSTOMER',
                        senderName: args.senderName || customer.name,
                        messageText: args.initialMessage.trim()
                    }
                });
                // Persist to contact_logs
                await prisma.contactLog.create({
                    data: {
                        tenantId,
                        customerId: args.customerId,
                        channel: 'CHAT',
                        direction: args.senderType === 'CUSTOMER' ? 'INBOUND' : 'OUTBOUND',
                        summary: args.initialMessage.trim()
                    }
                });
                conversation.messages = [msg];
            }
            return {
                ...conversation,
                unreadCount: 0
            };
        },
        sendChatMessage: async (_, args, context) => {
            const tenantId = context?.tenantId || '3fa85f64-5717-4562-b3fc-2c963f66afa6';
            const conversation = await prisma.chatConversation.findFirst({
                where: { id: args.conversationId, tenantId },
                include: { customer: true }
            });
            if (!conversation)
                throw new Error('Conversation not found');
            const senderType = args.senderType || 'CSR';
            const message = await prisma.chatMessage.create({
                data: {
                    tenantId,
                    conversationId: args.conversationId,
                    senderType,
                    senderId: args.senderId || null,
                    senderName: args.senderName || (senderType === 'CSR' ? 'Customer Support' : conversation.customer.name),
                    messageText: args.messageText.trim()
                }
            });
            // Update conversation status and lastMessageAt
            const newStatus = senderType === 'CUSTOMER' ? 'WAITING_ON_AGENT' : 'WAITING_ON_CUSTOMER';
            await prisma.chatConversation.update({
                where: { id: args.conversationId },
                data: {
                    lastMessageAt: new Date(),
                    status: conversation.status === 'RESOLVED' ? 'OPEN' : newStatus,
                    assignedCsrId: (senderType === 'CSR' && args.senderId && !conversation.assignedCsrId) ? args.senderId : conversation.assignedCsrId
                }
            });
            // Persist to contact_logs
            await prisma.contactLog.create({
                data: {
                    tenantId,
                    customerId: conversation.customerId,
                    userId: senderType === 'CSR' ? args.senderId : null,
                    channel: 'CHAT',
                    direction: senderType === 'CUSTOMER' ? 'INBOUND' : 'OUTBOUND',
                    summary: args.messageText.trim()
                }
            });
            return message;
        },
        updateChatConversationStatus: async (_, args, context) => {
            const tenantId = context?.tenantId || '3fa85f64-5717-4562-b3fc-2c963f66afa6';
            const data = { updatedAt: new Date() };
            if (args.status)
                data.status = args.status;
            if (args.assignedCsrId !== undefined)
                data.assignedCsrId = args.assignedCsrId;
            return prisma.chatConversation.update({
                where: { id: args.id, tenantId },
                data,
                include: {
                    customer: true,
                    assignedCsr: true,
                    messages: {
                        orderBy: { createdAt: 'asc' }
                    }
                }
            });
        },
        createCannedResponse: async (_, args, context) => {
            const tenantId = context?.tenantId || '3fa85f64-5717-4562-b3fc-2c963f66afa6';
            const shortcut = args.shortcut.startsWith('/') ? args.shortcut : `/${args.shortcut}`;
            return prisma.cannedResponse.create({
                data: {
                    tenantId,
                    shortcut,
                    title: args.title,
                    category: args.category || 'GENERAL',
                    content: args.content
                }
            });
        }
    }
};

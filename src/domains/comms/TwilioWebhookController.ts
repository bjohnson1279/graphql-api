import { Request, Response } from 'express';
import { PrismaClient } from '../../shared/database';
import twilio from 'twilio';
import { eventBus } from './eventBus';

const prisma = new PrismaClient();

const STOP_KEYWORDS = new Set(['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT']);

export class TwilioWebhookController {
  
  static async handleInboundSms(req: Request, res: Response) {
    const { From, Body, To } = req.body; // Twilio sends form-urlencoded data
    
    try {
      // Find customer by phone number
      const customerPhone = await prisma.customerPhone.findFirst({
        where: { phoneNumber: From, customer: { user: { tenantId: (req as any).user.tenantId } } },
        include: { 
          customer: {
            include: { user: true }
          }
        }
      });

      const isStop = STOP_KEYWORDS.has(String(Body || '').trim().toUpperCase());
      const twiml = new twilio.twiml.MessagingResponse();

      if (customerPhone && customerPhone.customer.user) {
        // Log the inbound SMS to contact_logs
        const log = await prisma.contactLog.create({
          data: {
            tenantId: customerPhone.customer.user.tenantId,
            customerId: customerPhone.customerId,
            channel: 'SMS',
            direction: 'INBOUND',
            summary: `Received SMS: ${Body}`
          }
        });

        if (isStop && (prisma as any).notificationPreference?.upsert) {
          await (prisma as any).notificationPreference.upsert({
            where: { customerId: customerPhone.customerId },
            update: { smsEnabled: false, optOutTimestamp: new Date() },
            create: { customerId: customerPhone.customerId, smsEnabled: false, optOutTimestamp: new Date() }
          });
          twiml.message('You have been unsubscribed from SMS notifications.');
        }

        eventBus.broadcast('sms_received', log, (req as any).user.tenantId);
      } else {
        eventBus.broadcast('sms_received', { From, Body, To }, (req as any).user.tenantId);
      }

      res.type('text/xml').send(twiml.toString());
    } catch (error) {
      console.error('Error handling inbound SMS:', error);
      res.status(500).send('Internal Server Error');
    }
  }

  static async handleVoiceGather(req: Request, res: Response) {
    const { Digits } = req.body;
    const twiml = new twilio.twiml.VoiceResponse();

    if (Digits === '1') {
      twiml.say('Connecting you to customer service.');
      twiml.dial(process.env.CUSTOMER_SERVICE_NUMBER || '+18005550199');
    } else {
      twiml.say('Invalid input. Goodbye.');
    }

    res.type('text/xml').send(twiml.toString());
  }
}

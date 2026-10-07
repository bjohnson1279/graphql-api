"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationService = void 0;
const twilio_1 = __importDefault(require("twilio"));
const nodemailer = __importStar(require("nodemailer"));
class NotificationService {
    twilioClient;
    transporter;
    constructor() {
        this.twilioClient = (0, twilio_1.default)(process.env.TWILIO_ACCOUNT_SID || 'AC_mock', process.env.TWILIO_AUTH_TOKEN || 'mock_token');
        this.transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST || 'localhost',
            port: Number(process.env.SMTP_PORT) || 1025,
            secure: false,
            auth: {
                user: process.env.SMTP_USER || 'user',
                pass: process.env.SMTP_PASS || 'pass',
            },
        });
    }
    async sendSMS(to, body) {
        try {
            const message = await this.twilioClient.messages.create({
                body,
                from: process.env.TWILIO_PHONE_NUMBER || '+1234567890',
                to,
            });
            return { success: true, messageId: message.sid };
        }
        catch (error) {
            console.error('Failed to send SMS:', error);
            throw error;
        }
    }
    async sendRobocall(to, message) {
        try {
            // Build TwiML for the IVR
            // <Gather> allows the user to press '1' to connect to Customer Service
            const twiml = `
        <Response>
          <Gather numDigits="1" action="/api/webhooks/twilio/voice-gather">
            <Say>${message}. Press 1 to connect to customer service.</Say>
          </Gather>
          <Say>We didn't receive any input. Goodbye!</Say>
        </Response>
      `;
            const call = await this.twilioClient.calls.create({
                twiml,
                to,
                from: process.env.TWILIO_PHONE_NUMBER || '+1234567890',
            });
            return { success: true, callId: call.sid };
        }
        catch (error) {
            console.error('Failed to send Robocall:', error);
            throw error;
        }
    }
    async sendEmail(to, subject, text, html) {
        try {
            const info = await this.transporter.sendMail({
                from: `"Servicing CRM" <${process.env.SMTP_FROM || 'noreply@crm.local'}>`,
                to,
                subject,
                text,
                html,
            });
            return { success: true, messageId: info.messageId };
        }
        catch (error) {
            console.error('Failed to send Email:', error);
            throw error;
        }
    }
}
exports.NotificationService = NotificationService;

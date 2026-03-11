import { NotificationService } from '../../../src/shared/notifications/notification-service';
import {
    INotificationChannel,
    NotificationChannelType,
    RenderedMessage,
    SendResult,
} from '../../../src/shared/notifications/types';

// ─────────────────────────────────────────────
//  Test helpers
// ─────────────────────────────────────────────

class MockChannel implements INotificationChannel {
    public sentMessages: Array<{ recipient: string; message: RenderedMessage }> = [];
    public shouldFail = false;
    private type: NotificationChannelType;

    constructor(type: NotificationChannelType) {
        this.type = type;
    }

    getChannelType() { return this.type; }
    validateRecipient(r: string) { return r.includes('@') || r.startsWith('+'); }

    async send(recipient: string, message: RenderedMessage): Promise<SendResult> {
        this.sentMessages.push({ recipient, message });
        if (this.shouldFail) {
            return { success: false, channel: this.type, recipient, sentAt: new Date().toISOString(), error: 'Mock failure' };
        }
        return { success: true, messageId: 'mock-msg-id', channel: this.type, recipient, sentAt: new Date().toISOString() };
    }
}

// ─────────────────────────────────────────────
//  Tests
// ─────────────────────────────────────────────

describe('NotificationService', () => {
    let service: NotificationService;
    let emailChannel: MockChannel;
    let whatsappChannel: MockChannel;

    beforeEach(() => {
        service = new NotificationService(null); // no Prisma in unit tests
        emailChannel = new MockChannel('email');
        whatsappChannel = new MockChannel('whatsapp');
        service.registerChannel(emailChannel);
        service.registerChannel(whatsappChannel);
    });

    // ── Built-in templates ──────────────────────────────────────────────────────

    it('loads all 3 built-in templates on init', () => {
        const list = service.listTemplates();
        const ids = list.map((t) => t.id);
        expect(ids).toContain('welcome-email');
        expect(ids).toContain('payment-confirmation');
        expect(ids).toContain('session-booking-confirmation');
    });

    // ── Channel management ──────────────────────────────────────────────────────

    it('registers and reports available channels', () => {
        const channels = service.getRegisteredChannels();
        expect(channels).toContain('email');
        expect(channels).toContain('whatsapp');
    });

    // ── send() ──────────────────────────────────────────────────────────────────

    it('sends an email and returns success result', async () => {
        const result = await service.send({
            channel: 'email',
            recipient: 'user@example.com',
            templateId: 'welcome-email',
            data: { firstName: 'Test', lastName: 'User', loginUrl: 'https://mindhelpbyus.com' },
        });

        expect(result.success).toBe(true);
        expect(result.channel).toBe('email');
        expect(emailChannel.sentMessages).toHaveLength(1);
        expect(emailChannel.sentMessages[0].message.subject).toContain('Test');
    });

    it('returns failure when channel is not registered', async () => {
        const result = await service.send({
            channel: 'sms' as any,
            recipient: '+911234567890',
            templateId: 'welcome-email',
            data: { firstName: 'T', lastName: 'U', loginUrl: 'http://x' },
        });

        expect(result.success).toBe(false);
        expect(result.error).toContain('not registered');
    });

    it('propagates channel-level failure gracefully', async () => {
        emailChannel.shouldFail = true;
        const result = await service.send({
            channel: 'email',
            recipient: 'fail@example.com',
            templateId: 'welcome-email',
            data: { firstName: 'F', lastName: 'U', loginUrl: 'http://x' },
        });

        expect(result.success).toBe(false);
        expect(result.error).toBe('Mock failure');
    });

    it('returns failure when template id is unknown', async () => {
        const result = await service.send({
            channel: 'email',
            recipient: 'user@example.com',
            templateId: 'ghost-template',
            data: {},
        });

        expect(result.success).toBe(false);
        expect(result.error).toContain('not found');
    });

    // ── sendMultiChannel() ──────────────────────────────────────────────────────

    it('sends to multiple channels and returns all results', async () => {
        const results = await service.sendMultiChannel({
            channels: ['email', 'whatsapp'],
            recipient: 'user@example.com',
            templateId: 'session-booking-confirmation',
            data: {
                firstName: 'Ana',
                therapistName: 'Dr. X',
                sessionDate: '10 Mar',
                sessionTime: '3 PM',
                sessionType: 'Video',
                meetingLink: 'https://meet.x',
                duration: 50,
            },
        });

        expect(results).toHaveLength(2);
        expect(results.every((r) => r.success)).toBe(true);
        expect(emailChannel.sentMessages).toHaveLength(1);
        expect(whatsappChannel.sentMessages).toHaveLength(1);
    });

    it('returns partial success for multi-channel when one channel fails', async () => {
        whatsappChannel.shouldFail = true;

        const results = await service.sendMultiChannel({
            channels: ['email', 'whatsapp'],
            recipient: 'test@example.com',
            templateId: 'welcome-email',
            data: { firstName: 'X', lastName: 'Y', loginUrl: 'http://x' },
        });

        expect(results[0].success).toBe(true);  // email
        expect(results[1].success).toBe(false); // whatsapp
    });
});

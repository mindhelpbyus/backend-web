import { EmailChannel } from '../../../src/shared/notifications/channels/email-channel';

// ── Helpers ──────────────────────────────────────────────────────────────────

// We test the class independently of SESClient by mocking the module
jest.mock('@aws-sdk/client-ses', () => {
    const mockSend = jest.fn();
    const MockSESClient = jest.fn().mockImplementation(() => ({ send: mockSend }));
    const MockSendEmailCommand = jest.fn().mockImplementation((input) => ({ input }));
    return {
        SESClient: MockSESClient,
        SendEmailCommand: MockSendEmailCommand,
        __mockSend: mockSend,
    };
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { __mockSend } = require('@aws-sdk/client-ses');

function makeChannel() {
    return new EmailChannel({
        region: 'ap-south-1',
        fromEmail: 'noreply@mindhelpbyus.com',
        fromName: 'MindHelp',
    });
}

// ─────────────────────────────────────────────
//  Tests
// ─────────────────────────────────────────────

describe('EmailChannel', () => {
    beforeEach(() => {
        __mockSend.mockReset();
    });

    // ── validateRecipient ──────────────────────────────────────────────────────

    it('accepts valid email addresses', () => {
        const ch = makeChannel();
        expect(ch.validateRecipient('user@example.com')).toBe(true);
        expect(ch.validateRecipient('first.last+tag@sub.domain.org')).toBe(true);
    });

    it('rejects invalid email addresses', () => {
        const ch = makeChannel();
        expect(ch.validateRecipient('')).toBe(false);
        expect(ch.validateRecipient('not-an-email')).toBe(false);
        expect(ch.validateRecipient('+919876543210')).toBe(false);
    });

    // ── send() ─────────────────────────────────────────────────────────────────

    it('returns success result after a successful SES send', async () => {
        __mockSend.mockResolvedValue({ MessageId: 'ses-msg-001' });

        const ch = makeChannel();
        const result = await ch.send(
            'user@example.com',
            {
                subject: 'Hello World',
                bodyHtml: '<p>Hello</p>',
                bodyText: 'Hello',
            }
        );

        expect(result.success).toBe(true);
        expect(result.messageId).toBe('ses-msg-001');
        expect(result.channel).toBe('email');
        expect(result.recipient).toBe('user@example.com');
    });

    it('returns failure result when SES throws', async () => {
        __mockSend.mockRejectedValue(new Error('SES rate limit exceeded'));

        const ch = makeChannel();
        const result = await ch.send(
            'user@example.com',
            { bodyText: 'Hi' }
        );

        expect(result.success).toBe(false);
        expect(result.error).toContain('rate limit');
    });

    it('returns failure (no SES call) for invalid recipient', async () => {
        const ch = makeChannel();
        const result = await ch.send('bad-email', { bodyText: 'Hi' });

        expect(result.success).toBe(false);
        expect(result.error).toContain('Invalid email address');
        expect(__mockSend).not.toHaveBeenCalled();
    });

    it('uses plain-text subject "(No Subject)" when subject is missing', async () => {
        __mockSend.mockResolvedValue({ MessageId: 'x' });

        const ch = makeChannel();
        await ch.send('user@example.com', { bodyText: 'Hi' });

        const cmdArg = __mockSend.mock.calls[0][0];
        expect(cmdArg.input.Message.Subject.Data).toBe('(No Subject)');
    });
});

import { WhatsAppChannel } from '../../../src/shared/notifications/channels/whatsapp-channel';

// ── Mock axios ────────────────────────────────────────────────────────────────
// Use a shared object reference that's safe across Jest hoisting.

const axiosMock = {
    post: jest.fn(),
};

jest.mock('axios', () => ({
    create: jest.fn(() => axiosMock),
    isAxiosError: jest.fn().mockReturnValue(false),
}));

// ─────────────────────────────────────────────
//  Helpers
// ─────────────────────────────────────────────

function makeChannel() {
    return new WhatsAppChannel({
        phoneNumberId: '12345678',
        accessToken: 'test-token',
    });
}

// ─────────────────────────────────────────────
//  Tests
// ─────────────────────────────────────────────

describe('WhatsAppChannel', () => {
    beforeEach(() => {
        axiosMock.post.mockReset();
    });

    // ── validateRecipient ──────────────────────────────────────────────────────

    it('accepts valid E.164 phone numbers', () => {
        const ch = makeChannel();
        expect(ch.validateRecipient('+919876543210')).toBe(true);
        expect(ch.validateRecipient('+14155551234')).toBe(true);
        expect(ch.validateRecipient('+447700900000')).toBe(true);
    });

    it('rejects numbers that are not E.164', () => {
        const ch = makeChannel();
        expect(ch.validateRecipient('9876543210')).toBe(false);       // no +
        expect(ch.validateRecipient('+1')).toBe(false);               // too short
        expect(ch.validateRecipient('user@example.com')).toBe(false); // email
        expect(ch.validateRecipient('')).toBe(false);
    });

    // ── send() — text message ──────────────────────────────────────────────────

    it('sends a plain text message and returns success', async () => {
        axiosMock.post.mockResolvedValue({ data: { messages: [{ id: 'wa-msg-001' }] } });

        const ch = makeChannel();
        const result = await ch.send(
            '+919876543210',
            { bodyText: 'Hello from MindHelp!' }
        );

        expect(result.success).toBe(true);
        expect(result.messageId).toBe('wa-msg-001');
        expect(result.channel).toBe('whatsapp');

        const postBody = axiosMock.post.mock.calls[0][1];
        expect(postBody.type).toBe('text');
        expect(postBody.to).toBe('919876543210');  // + stripped
        expect(postBody.text.body).toBe('Hello from MindHelp!');
    });

    // ── send() — template message ──────────────────────────────────────────────

    it('sends a template message when whatsappTemplateName + params are provided', async () => {
        axiosMock.post.mockResolvedValue({ data: { messages: [{ id: 'wa-tpl-001' }] } });

        const ch = makeChannel();
        const result = await ch.send(
            '+919876543210',
            {
                bodyText: 'fallback',
                whatsappTemplateName: 'welcome_email',
                whatsappTemplateParams: ['Priya', 'https://mindhelpbyus.com'],
            }
        );

        expect(result.success).toBe(true);
        const postBody = axiosMock.post.mock.calls[0][1];
        expect(postBody.type).toBe('template');
        expect(postBody.template.name).toBe('welcome_email');
        expect(postBody.template.components[0].parameters[0].text).toBe('Priya');
    });

    // ── send() — failures ─────────────────────────────────────────────────────

    it('returns failure for invalid phone number without calling API', async () => {
        const ch = makeChannel();
        const result = await ch.send('bad-number', { bodyText: 'Hi' });

        expect(result.success).toBe(false);
        expect(result.error).toContain('Invalid WhatsApp recipient');
        expect(axiosMock.post).not.toHaveBeenCalled();
    });

    it('returns failure when Meta API throws', async () => {
        axiosMock.post.mockRejectedValue(new Error('Network error'));

        const ch = makeChannel();
        const result = await ch.send('+919876543210', { bodyText: 'Hi' });

        expect(result.success).toBe(false);
        expect(result.error).toContain('Network error');
    });
});

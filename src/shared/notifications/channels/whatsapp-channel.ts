import axios, { AxiosInstance } from 'axios';
import {
    INotificationChannel,
    NotificationChannelType,
    NotificationChannelOptions,
    RenderedMessage,
    SendResult,
    WhatsAppChannelConfig,
} from '../types';

// ─────────────────────────────────────────────
//  WhatsApp Channel — Meta Cloud API
//  Docs: https://developers.facebook.com/docs/whatsapp/cloud-api
// ─────────────────────────────────────────────

interface MetaTextMessagePayload {
    messaging_product: 'whatsapp';
    to: string;
    type: 'text';
    text: { body: string };
}

interface MetaTemplateMessagePayload {
    messaging_product: 'whatsapp';
    to: string;
    type: 'template';
    template: {
        name: string;
        language: { code: string };
        components?: Array<{
            type: 'body';
            parameters: Array<{ type: 'text'; text: string }>;
        }>;
    };
}

export class WhatsAppChannel implements INotificationChannel {
    private client: AxiosInstance;
    private phoneNumberId: string;

    constructor(config: WhatsAppChannelConfig) {
        this.phoneNumberId = config.phoneNumberId;
        const apiVersion = config.apiVersion ?? 'v18.0';

        this.client = axios.create({
            baseURL: `https://graph.facebook.com/${apiVersion}`,
            headers: {
                Authorization: `Bearer ${config.accessToken}`,
                'Content-Type': 'application/json',
            },
        });
    }

    getChannelType(): NotificationChannelType {
        return 'whatsapp';
    }

    /**
     * Validate E.164 phone number format, e.g. +919876543210
     */
    validateRecipient(recipient: string): boolean {
        const e164Regex = /^\+[1-9]\d{6,14}$/;
        return e164Regex.test(recipient);
    }

    async send(
        recipient: string,
        message: RenderedMessage,
        options?: NotificationChannelOptions
    ): Promise<SendResult> {
        if (!this.validateRecipient(recipient)) {
            return {
                success: false,
                channel: 'whatsapp',
                recipient,
                sentAt: new Date().toISOString(),
                error: `Invalid WhatsApp recipient. Must be E.164 format (e.g. +919876543210). Got: ${recipient}`,
            };
        }

        // Strip leading + for Meta API
        const normalizedRecipient = recipient.replace(/^\+/, '');

        try {
            // ── Option A: Use a pre-approved Meta template ───────────────────
            if (message.whatsappTemplateName && message.whatsappTemplateParams?.length) {
                const payload: MetaTemplateMessagePayload = {
                    messaging_product: 'whatsapp',
                    to: normalizedRecipient,
                    type: 'template',
                    template: {
                        name: message.whatsappTemplateName,
                        language: { code: options?.languageCode as string ?? 'en_US' },
                        components: [
                            {
                                type: 'body',
                                parameters: message.whatsappTemplateParams.map((text) => ({
                                    type: 'text',
                                    text,
                                })),
                            },
                        ],
                    },
                };

                const response = await this.client.post(
                    `/${this.phoneNumberId}/messages`,
                    payload
                );

                const messageId = response.data?.messages?.[0]?.id as string | undefined;
                console.log(`[WhatsAppChannel] Template message sent to ${recipient}, id: ${messageId}`);

                return {
                    success: true,
                    messageId,
                    channel: 'whatsapp',
                    recipient,
                    sentAt: new Date().toISOString(),
                };
            }

            // ── Option B: Plain text (only valid for replies within 24h window) ─
            const payload: MetaTextMessagePayload = {
                messaging_product: 'whatsapp',
                to: normalizedRecipient,
                type: 'text',
                text: { body: message.bodyText },
            };

            const response = await this.client.post(
                `/${this.phoneNumberId}/messages`,
                payload
            );

            const messageId = response.data?.messages?.[0]?.id as string | undefined;
            console.log(`[WhatsAppChannel] Text message sent to ${recipient}, id: ${messageId}`);

            return {
                success: true,
                messageId,
                channel: 'whatsapp',
                recipient,
                sentAt: new Date().toISOString(),
            };
        } catch (error) {
            const errorMessage =
                axios.isAxiosError(error)
                    ? JSON.stringify(error.response?.data ?? error.message)
                    : error instanceof Error
                        ? error.message
                        : String(error);

            console.error(`[WhatsAppChannel] Failed to send to ${recipient}:`, errorMessage);

            return {
                success: false,
                channel: 'whatsapp',
                recipient,
                sentAt: new Date().toISOString(),
                error: errorMessage,
            };
        }
    }
}

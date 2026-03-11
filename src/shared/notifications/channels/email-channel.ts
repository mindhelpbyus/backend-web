import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import {
    INotificationChannel,
    NotificationChannelType,
    NotificationChannelOptions,
    RenderedMessage,
    SendResult,
    EmailChannelConfig,
} from '../types';

// ─────────────────────────────────────────────
//  Email Channel — AWS SES
// ─────────────────────────────────────────────

export class EmailChannel implements INotificationChannel {
    private client: SESClient;
    private fromEmail: string;
    private fromName: string;

    constructor(config: EmailChannelConfig) {
        this.fromEmail = config.fromEmail;
        this.fromName = config.fromName;
        this.client = new SESClient({ region: config.region });
    }

    getChannelType(): NotificationChannelType {
        return 'email';
    }

    /** Validate a basic email format */
    validateRecipient(recipient: string): boolean {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(recipient);
    }

    async send(
        recipient: string,
        message: RenderedMessage,
        _options?: NotificationChannelOptions
    ): Promise<SendResult> {
        if (!this.validateRecipient(recipient)) {
            return {
                success: false,
                channel: 'email',
                recipient,
                sentAt: new Date().toISOString(),
                error: `Invalid email address: ${recipient}`,
            };
        }

        const fromAddress = this.fromName
            ? `${this.fromName} <${this.fromEmail}>`
            : this.fromEmail;

        const command = new SendEmailCommand({
            Source: fromAddress,
            Destination: {
                ToAddresses: [recipient],
            },
            Message: {
                Subject: {
                    Data: message.subject ?? '(No Subject)',
                    Charset: 'UTF-8',
                },
                Body: {
                    ...(message.bodyHtml
                        ? {
                            Html: {
                                Data: message.bodyHtml,
                                Charset: 'UTF-8',
                            },
                        }
                        : {}),
                    Text: {
                        Data: message.bodyText,
                        Charset: 'UTF-8',
                    },
                },
            },
        });

        try {
            const response = await this.client.send(command);
            console.log(`[EmailChannel] Sent to ${recipient}, MessageId: ${response.MessageId}`);

            return {
                success: true,
                messageId: response.MessageId,
                channel: 'email',
                recipient,
                sentAt: new Date().toISOString(),
            };
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            console.error(`[EmailChannel] Failed to send to ${recipient}:`, errorMessage);

            return {
                success: false,
                channel: 'email',
                recipient,
                sentAt: new Date().toISOString(),
                error: errorMessage,
            };
        }
    }
}

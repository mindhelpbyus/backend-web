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
        console.log(`📧 [EmailChannel] send() called for recipient: ${recipient}`);
        console.log(`📧 [EmailChannel] SES Region: ${this.client.config.region}`);
        
        if (!this.validateRecipient(recipient)) {
            console.error(`📧 [EmailChannel] Invalid email address: ${recipient}`);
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

        console.log(`📧 [EmailChannel] From address: ${fromAddress}`);
        console.log(`📧 [EmailChannel] Subject: ${message.subject}`);
        console.log(`📧 [EmailChannel] Has HTML body: ${!!message.bodyHtml}`);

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
            console.log(`📧 [EmailChannel] Sending email via AWS SES to ${recipient}...`);
            const response = await this.client.send(command);
            console.log(`✅ [EmailChannel] SUCCESS - Email sent to ${recipient}, MessageId: ${response.MessageId}`);

            return {
                success: true,
                messageId: response.MessageId,
                channel: 'email',
                recipient,
                sentAt: new Date().toISOString(),
            };
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            const errorCode = error instanceof Error && 'Code' in error ? (error as any).Code : 'UNKNOWN';
            
            console.error(`❌ [EmailChannel] FAILED to send to ${recipient}`);
            console.error(`❌ [EmailChannel] Error Code: ${errorCode}`);
            console.error(`❌ [EmailChannel] Error Message: ${errorMessage}`);
            console.error(`❌ [EmailChannel] Full Error:`, JSON.stringify(error, null, 2));

            return {
                success: false,
                channel: 'email',
                recipient,
                sentAt: new Date().toISOString(),
                error: `${errorCode}: ${errorMessage}`,
            };
        }
    }
}

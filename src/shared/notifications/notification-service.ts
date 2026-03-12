import { PrismaClient } from '@prisma/client';
import {
    INotificationChannel,
    NotificationChannelType,
    NotificationRequest,
    MultiChannelNotificationRequest,
    SendResult,
} from './types';
import { TemplateEngine } from './template-engine';
import { registerDefaultTemplates } from './templates';

// ─────────────────────────────────────────────
//  Notification Service (Orchestrator)
//  Uses the Strategy Pattern: channels are
//  plugged in at runtime via registerChannel().
// ─────────────────────────────────────────────

export class NotificationService {
    private channels: Map<NotificationChannelType, INotificationChannel> = new Map();
    readonly templateEngine: TemplateEngine;
    private prisma: PrismaClient | null;

    /**
     * @param prisma  - Optional Prisma client for logging. Pass null to disable DB logging.
     */
    constructor(prisma: PrismaClient | null = null) {
        this.templateEngine = new TemplateEngine();
        this.prisma = prisma;

        // Register all built-in templates
        registerDefaultTemplates(this.templateEngine);
    }

    // ── Channel Management ─────────────────────────

    /**
     * Register a notification channel. Can be called multiple times to add
     * new channels (e.g. SMS) without modifying this class.
     */
    registerChannel(channel: INotificationChannel): void {
        this.channels.set(channel.getChannelType(), channel);
        console.log(`[NotificationService] Registered channel: ${channel.getChannelType()}`);
    }

    getRegisteredChannels(): NotificationChannelType[] {
        return Array.from(this.channels.keys());
    }

    // ── Send ───────────────────────────────────────

    /**
     * Send a notification via a single channel.
     */
    async send(request: NotificationRequest): Promise<SendResult> {
        const { channel, recipient, templateId, data, userId, channelOptions } = request;

        console.log(`📧 [NotificationService] send() called - Channel: ${channel}, Recipient: ${recipient}, Template: ${templateId}`);

        // Get the channel strategy
        const channelStrategy = this.channels.get(channel);
        if (!channelStrategy) {
            const result: SendResult = {
                success: false,
                channel,
                recipient,
                sentAt: new Date().toISOString(),
                error: `Channel "${channel}" is not registered. Registered channels: ${this.getRegisteredChannels().join(', ')}`,
            };
            console.error(`❌ [NotificationService] Channel not registered: ${channel}`);
            await this.logResult(userId, templateId, result);
            return result;
        }

        // Render the template
        let rendered;
        try {
            console.log(`📧 [NotificationService] Rendering template: ${templateId}`);
            rendered = this.templateEngine.render(templateId, data);
            console.log(`✅ [NotificationService] Template rendered successfully`);
        } catch (err) {
            const result: SendResult = {
                success: false,
                channel,
                recipient,
                sentAt: new Date().toISOString(),
                error: err instanceof Error ? err.message : String(err),
            };
            console.error(`❌ [NotificationService] Template rendering failed:`, err);
            await this.logResult(userId, templateId, result);
            return result;
        }

        // Dispatch to channel
        console.log(`📧 [NotificationService] Dispatching to channel: ${channel}`);
        const result = await channelStrategy.send(recipient, rendered, channelOptions);

        // Persist log
        await this.logResult(userId, templateId, result, rendered.subject);

        console.log(`📧 [NotificationService] Send result:`, JSON.stringify(result));
        return result;
    }

    /**
     * Send the same notification via multiple channels simultaneously.
     * Returns results for all channels.
     */
    async sendMultiChannel(
        request: MultiChannelNotificationRequest
    ): Promise<SendResult[]> {
        const { channels, ...rest } = request;

        const results = await Promise.allSettled(
            channels.map((channel) =>
                this.send({ ...rest, channel })
            )
        );

        return results.map((r) =>
            r.status === 'fulfilled'
                ? r.value
                : {
                    success: false,
                    channel: 'email' as NotificationChannelType, // fallback
                    recipient: rest.recipient,
                    sentAt: new Date().toISOString(),
                    error: r.reason instanceof Error ? r.reason.message : String(r.reason),
                }
        );
    }

    // ── Template Management Pass-throughs ──────────

    listTemplates() {
        return this.templateEngine.listTemplates();
    }

    // ── Private Helpers ────────────────────────────

    private async logResult(
        userId: number | undefined,
        templateId: string | undefined,
        result: SendResult,
        subject?: string
    ): Promise<void> {
        if (!this.prisma) return;

        try {
            await (this.prisma as any).notificationLog.create({
                data: {
                    userId: userId ?? null,
                    channel: result.channel,
                    templateId: templateId ?? null,
                    recipient: result.recipient,
                    subject: subject ?? null,
                    status: result.success ? 'sent' : 'failed',
                    externalMsgId: result.messageId ?? null,
                    errorMessage: result.error ?? null,
                    metadata: {
                        sentAt: result.sentAt,
                    },
                },
            });
        } catch (err) {
            // Logging should NEVER break the send flow
            console.error('[NotificationService] Failed to write notification log:', err);
        }
    }
}

// ─────────────────────────────────────────────
//  Notification Service — Core Types
// ─────────────────────────────────────────────

export type NotificationChannelType = 'email' | 'whatsapp' | 'sms' | 'push';

export type NotificationStatus = 'pending' | 'sent' | 'delivered' | 'failed';

// ── Rendered Message ──────────────────────────

export interface RenderedMessage {
    /** E-mail subject line (null for WhatsApp/SMS) */
    subject?: string;
    /** Full HTML body */
    bodyHtml?: string;
    /** Plain-text fallback or WhatsApp / SMS body */
    bodyText: string;
    /** Pre-approved WhatsApp template name (Meta requirement) */
    whatsappTemplateName?: string;
    /** Ordered parameter values for a WhatsApp template */
    whatsappTemplateParams?: string[];
}

// ── Template ─────────────────────────────────

export interface NotificationTemplateDefinition {
    /** Unique machine-readable id, e.g. "welcome-email" */
    id: string;
    /** Human-readable display name */
    name: string;
    /** Which channel(s) this template supports */
    channel: NotificationChannelType | 'all';
    /** Handlebars-style subject template, e.g. "Welcome, {{firstName}}!" */
    subject?: string;
    /** Handlebars-style HTML body (email) */
    bodyHtml?: string;
    /** Handlebars-style plain text body (all channels) */
    bodyText: string;
    /** List of expected variable names for documentation / validation */
    variables: string[];
}

// ── Channel Interface (Strategy Pattern) ─────

export interface SendResult {
    success: boolean;
    messageId?: string;
    channel: NotificationChannelType;
    recipient: string;
    sentAt: string;
    error?: string;
}

export interface NotificationChannelOptions {
    /** Additional channel-specific options */
    [key: string]: unknown;
}

export interface INotificationChannel {
    /** Unique identifier for this channel */
    getChannelType(): NotificationChannelType;

    /** Validate that the recipient address/number is well-formed */
    validateRecipient(recipient: string): boolean;

    /** Send a message; receives the already-rendered RenderedMessage */
    send(
        recipient: string,
        message: RenderedMessage,
        options?: NotificationChannelOptions
    ): Promise<SendResult>;
}

// ── Notification Request ──────────────────────

export interface NotificationRequest {
    /** Target channel */
    channel: NotificationChannelType;
    /** Email address or E.164 phone number */
    recipient: string;
    /** Id of the registered template to use */
    templateId: string;
    /** Key-value map of template variable values */
    data: Record<string, string | number>;
    /** Optional: log against a database user id */
    userId?: number;
    /** Pass-through channel options */
    channelOptions?: NotificationChannelOptions;
}

export interface MultiChannelNotificationRequest
    extends Omit<NotificationRequest, 'channel'> {
    channels: NotificationChannelType[];
}

// ── Notification Service Config ───────────────

export interface EmailChannelConfig {
    region: string;
    fromEmail: string;
    fromName: string;
}

export interface WhatsAppChannelConfig {
    phoneNumberId: string;
    accessToken: string;
    /** Meta Graph API version, defaults to v18.0 */
    apiVersion?: string;
}

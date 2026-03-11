// ─────────────────────────────────────────────
//  Notifications Module — Barrel Export
// ─────────────────────────────────────────────

// Core
export { NotificationService } from './notification-service';
export { TemplateEngine } from './template-engine';

// Channels
export { EmailChannel } from './channels/email-channel';
export { WhatsAppChannel } from './channels/whatsapp-channel';

// Templates
export { registerDefaultTemplates } from './templates';
export { welcomeEmailTemplate } from './templates/welcome-email';
export { paymentConfirmationTemplate } from './templates/payment-confirmation';
export { sessionBookingConfirmationTemplate } from './templates/session-booking-confirmation';

// Types
export type {
    INotificationChannel,
    NotificationChannelType,
    NotificationChannelOptions,
    NotificationRequest,
    MultiChannelNotificationRequest,
    RenderedMessage,
    SendResult,
    NotificationStatus,
    NotificationTemplateDefinition,
    EmailChannelConfig,
    WhatsAppChannelConfig,
} from './types';

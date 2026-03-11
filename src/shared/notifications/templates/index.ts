import { TemplateEngine } from '../template-engine';
import { welcomeEmailTemplate } from './welcome-email';
import { paymentConfirmationTemplate } from './payment-confirmation';
import { sessionBookingConfirmationTemplate } from './session-booking-confirmation';

/**
 * Register all built-in templates into the provided TemplateEngine instance.
 * Call this once during NotificationService initialisation.
 */
export function registerDefaultTemplates(engine: TemplateEngine): void {
    engine.registerTemplate(welcomeEmailTemplate);
    engine.registerTemplate(paymentConfirmationTemplate);
    engine.registerTemplate(sessionBookingConfirmationTemplate);
}

export { welcomeEmailTemplate } from './welcome-email';
export { paymentConfirmationTemplate } from './payment-confirmation';
export { sessionBookingConfirmationTemplate } from './session-booking-confirmation';

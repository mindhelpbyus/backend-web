import { TemplateEngine } from '../../../src/shared/notifications/template-engine';
import { welcomeEmailTemplate } from '../../../src/shared/notifications/templates/welcome-email';
import { paymentConfirmationTemplate } from '../../../src/shared/notifications/templates/payment-confirmation';
import { sessionBookingConfirmationTemplate } from '../../../src/shared/notifications/templates/session-booking-confirmation';

describe('TemplateEngine', () => {
    let engine: TemplateEngine;

    beforeEach(() => {
        engine = new TemplateEngine();
        engine.registerTemplate(welcomeEmailTemplate);
        engine.registerTemplate(paymentConfirmationTemplate);
        engine.registerTemplate(sessionBookingConfirmationTemplate);
    });

    // ── Registration ────────────────────────────────────────────────────────────

    it('registers a template and makes it retrievable by id', () => {
        const tpl = engine.getTemplate('welcome-email');
        expect(tpl).toBeDefined();
        expect(tpl?.name).toBe('Welcome Email');
    });

    it('lists all registered templates without body content', () => {
        const list = engine.listTemplates();
        expect(list.length).toBe(3);
        expect(list.some((t) => t.id === 'payment-confirmation')).toBe(true);
        // Should NOT include body fields
        expect((list[0] as any).bodyText).toBeUndefined();
    });

    // ── Rendering ───────────────────────────────────────────────────────────────

    it('substitutes all {{variable}} tokens in subject and body', () => {
        const result = engine.render('welcome-email', {
            firstName: 'Priya',
            lastName: 'Kumar',
            loginUrl: 'https://mindhelpbyus.com/login',
        });
        expect(result.subject).toBe('Welcome to MindHelp, Priya! 🌿');
        expect(result.bodyText).toContain('Hi Priya,');
        expect(result.bodyText).toContain('https://mindhelpbyus.com/login');
        expect(result.bodyHtml).toContain('Welcome, Priya!');
    });

    it('replaces number variables (amount) properly', () => {
        const result = engine.render('payment-confirmation', {
            firstName: 'Arjun',
            amount: 1500,
            currency: 'INR',
            transactionId: 'pay_Abc123',
            appointmentDate: '15 March 2026, 10:00 AM',
            therapistName: 'Dr. Nair',
            sessionFees: 1200,
            gst: 216,
            serviceCharge: 84,
        });
        expect(result.subject).toContain('INR 1500');
        expect(result.bodyText).toContain('pay_Abc123');
        expect(result.bodyText).toContain('Dr. Nair');
        expect(result.bodyHtml).toContain('1500');
    });

    it('renders session booking template correctly', () => {
        const result = engine.render('session-booking-confirmation', {
            firstName: 'Meena',
            therapistName: 'Dr. Singh',
            sessionDate: '20 March 2026',
            sessionTime: '3:00 PM IST',
            sessionType: 'Video',
            meetingLink: 'https://meet.mindhelpbyus.com/abc',
            duration: 50,
        });
        expect(result.subject).toContain('Dr. Singh');
        expect(result.bodyText).toContain('https://meet.mindhelpbyus.com/abc');
        expect(result.bodyHtml).toContain('20 March 2026');
    });

    it('logs a warning (but does not throw) for missing variables', () => {
        const consoleSpy = jest.spyOn(console, 'warn').mockImplementation(() => { });
        // Missing several required variables
        const result = engine.render('welcome-email', { firstName: 'Sam' } as any);
        expect(consoleSpy).toHaveBeenCalled();
        // Missing variables should be replaced with empty string
        expect(result.bodyText).not.toContain('{{lastName}}');
        consoleSpy.mockRestore();
    });

    it('throws when template id is not found', () => {
        expect(() => engine.render('non-existent-template', {})).toThrow(
            /Template not found/
        );
    });

    // ── Runtime Registration ────────────────────────────────────────────────────

    it('allows registering a custom template at runtime', () => {
        engine.registerTemplate({
            id: 'custom-reminder',
            name: 'Appointment Reminder',
            channel: 'whatsapp',
            variables: ['clientName', 'time'],
            bodyText: 'Hi {{clientName}}, reminder for your session at {{time}}.',
        });

        const result = engine.render('custom-reminder', {
            clientName: 'Rahul',
            time: '5:00 PM',
        });
        expect(result.bodyText).toBe('Hi Rahul, reminder for your session at 5:00 PM.');
    });

    // ── renderRaw ───────────────────────────────────────────────────────────────

    it('renderRaw works without prior template registration', () => {
        const result = engine.renderRaw(
            {
                subject: 'Hello {{name}}',
                bodyText: 'Your code is {{code}}.',
            },
            { name: 'Dev', code: 12345 }
        );
        expect(result.subject).toBe('Hello Dev');
        expect(result.bodyText).toBe('Your code is 12345.');
    });
});

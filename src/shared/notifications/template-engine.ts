import {
    NotificationTemplateDefinition,
    RenderedMessage,
} from './types';

// ─────────────────────────────────────────────
//  Template Engine
//  Variable syntax: {{variableName}}
// ─────────────────────────────────────────────

export class TemplateEngine {
    private templates: Map<string, NotificationTemplateDefinition> = new Map();

    /**
     * Register a template definition. Overwrites if id already exists.
     */
    registerTemplate(template: NotificationTemplateDefinition): void {
        this.templates.set(template.id, template);
        console.log(`[TemplateEngine] Registered template: ${template.id}`);
    }

    /**
     * Look up a template by id.
     */
    getTemplate(id: string): NotificationTemplateDefinition | undefined {
        return this.templates.get(id);
    }

    /**
     * List all registered templates (metadata only, no body).
     */
    listTemplates(): Omit<NotificationTemplateDefinition, 'bodyHtml' | 'bodyText'>[] {
        return Array.from(this.templates.values()).map(
            ({ id, name, channel, subject, variables }) => ({
                id,
                name,
                channel,
                subject,
                variables,
            })
        );
    }

    /**
     * Render a template with the given data. Replaces {{variable}} tokens.
     * Missing variables are left as empty strings (with a warning).
     */
    render(
        templateId: string,
        data: Record<string, string | number>
    ): RenderedMessage {
        const template = this.templates.get(templateId);

        if (!template) {
            throw new Error(
                `[TemplateEngine] Template not found: "${templateId}". ` +
                `Available: ${Array.from(this.templates.keys()).join(', ')}`
            );
        }

        // Warn about missing variables
        for (const variable of template.variables) {
            if (data[variable] === undefined || data[variable] === null) {
                console.warn(
                    `[TemplateEngine] Template "${templateId}" expected variable "{{${variable}}}" but it was not provided.`
                );
            }
        }

        const replacer = (str: string): string =>
            str.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
                const value = data[key];
                return value !== undefined && value !== null ? String(value) : '';
            });

        return {
            subject: template.subject ? replacer(template.subject) : undefined,
            bodyHtml: template.bodyHtml ? replacer(template.bodyHtml) : undefined,
            bodyText: replacer(template.bodyText),
            whatsappTemplateName: template.id,        // used as WhatsApp template name hint
        };
    }

    /**
     * Convenience: render from an inline template definition (no prior registration needed).
     */
    renderRaw(
        template: Pick<NotificationTemplateDefinition, 'subject' | 'bodyHtml' | 'bodyText'>,
        data: Record<string, string | number>
    ): RenderedMessage {
        const replacer = (str: string): string =>
            str.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
                const value = data[key];
                return value !== undefined && value !== null ? String(value) : '';
            });

        return {
            subject: template.subject ? replacer(template.subject) : undefined,
            bodyHtml: template.bodyHtml ? replacer(template.bodyHtml) : undefined,
            bodyText: replacer(template.bodyText),
        };
    }
}

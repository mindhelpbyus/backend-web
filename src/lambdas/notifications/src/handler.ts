import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { PrismaClient } from '@prisma/client';
import {
    NotificationService,
    EmailChannel,
    WhatsAppChannel,
    NotificationRequest,
    MultiChannelNotificationRequest,
    NotificationTemplateDefinition,
    NotificationChannelType,
} from '../../../shared/notifications';

// ─────────────────────────────────────────────
//  Bootstrap — created once per Lambda container
// ─────────────────────────────────────────────

const prisma = new PrismaClient();

function buildNotificationService(): NotificationService {
    const service = new NotificationService(prisma);

    // ── Email Channel ──────────────────────────
    const sesRegion = process.env.SES_REGION ?? 'ap-south-1';
    const sesFromEmail = process.env.SES_FROM_EMAIL ?? 'noreply@bedrockhealthsolutions.com';
    const sesFromName = process.env.SES_FROM_NAME ?? 'MindHelp';

    service.registerChannel(
        new EmailChannel({
            region: sesRegion,
            fromEmail: sesFromEmail,
            fromName: sesFromName,
        })
    );

    // ── WhatsApp Channel (only if configured) ─
    const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const waToken = process.env.WHATSAPP_ACCESS_TOKEN;

    if (waPhoneId && waToken) {
        service.registerChannel(
            new WhatsAppChannel({
                phoneNumberId: waPhoneId,
                accessToken: waToken,
            })
        );
    } else {
        console.warn('[Notifications] WhatsApp channel not configured (WHATSAPP_PHONE_NUMBER_ID / WHATSAPP_ACCESS_TOKEN missing).');
    }

    return service;
}

// Singleton — reuse across warm invocations
let notificationService: NotificationService | null = null;

function getNotificationService(): NotificationService {
    if (!notificationService) {
        notificationService = buildNotificationService();
    }
    return notificationService;
}

// ─────────────────────────────────────────────
//  Helpers
// ─────────────────────────────────────────────

function json(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
    return {
        statusCode,
        headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify(body),
    };
}

function okJson(data: unknown): APIGatewayProxyResultV2 {
    return json(200, { success: true, data });
}

function errJson(statusCode: number, error: string, detail?: string): APIGatewayProxyResultV2 {
    return json(statusCode, { success: false, error, ...(detail ? { detail } : {}) });
}

// ─────────────────────────────────────────────
//  Lambda Handler
// ─────────────────────────────────────────────

export const handler = async (
    event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> => {
    const path = event.rawPath ?? event.requestContext?.http?.path ?? '/';
    const method = (event.requestContext?.http?.method ?? 'GET').toUpperCase();

    console.log(`[Notifications] ${method} ${path}`);

    const svc = getNotificationService();

    try {
        // ── POST /notifications/send ─────────────────────────────────────
        if (path === '/notifications/send' && method === 'POST') {
            let body: Partial<NotificationRequest>;
            try {
                body = event.body ? JSON.parse(event.body) : {};
            } catch {
                return errJson(400, 'Invalid JSON body');
            }

            const { channel, recipient, templateId, data, userId, channelOptions } = body;
            if (!channel || !recipient || !templateId || !data) {
                return errJson(400, 'Missing required fields', 'channel, recipient, templateId, and data are required');
            }

            const result = await svc.send({
                channel: channel as NotificationChannelType,
                recipient,
                templateId,
                data,
                userId,
                channelOptions,
            });

            return json(result.success ? 200 : 502, { success: result.success, data: result });
        }

        // ── POST /notifications/send-multi ───────────────────────────────
        if (path === '/notifications/send-multi' && method === 'POST') {
            let body: Partial<MultiChannelNotificationRequest>;
            try {
                body = event.body ? JSON.parse(event.body) : {};
            } catch {
                return errJson(400, 'Invalid JSON body');
            }

            const { channels, recipient, templateId, data, userId } = body;
            if (!channels?.length || !recipient || !templateId || !data) {
                return errJson(400, 'Missing required fields', 'channels[], recipient, templateId, and data are required');
            }

            const results = await svc.sendMultiChannel({
                channels: channels as NotificationChannelType[],
                recipient,
                templateId,
                data,
                userId,
            });

            const allOk = results.every((r) => r.success);
            return json(allOk ? 200 : 207, { success: allOk, data: results });
        }

        // ── GET /notifications/templates ─────────────────────────────────
        if (path === '/notifications/templates' && method === 'GET') {
            // Also include any DB-stored templates
            const dbTemplates = await (prisma as any).notificationTemplate.findMany({
                where: { isActive: true },
            });

            const builtInTemplates = svc.listTemplates().map((t) => ({ ...t, source: 'built-in' }));
            const customTemplates = dbTemplates.map((t: any) => ({
                id: t.id,
                name: t.name,
                channel: t.channel,
                subject: t.subject,
                variables: t.variables,
                source: 'custom',
            }));

            return okJson({ builtIn: builtInTemplates, custom: customTemplates });
        }

        // ── POST /notifications/templates ────────────────────────────────
        if (path === '/notifications/templates' && method === 'POST') {
            let body: Partial<NotificationTemplateDefinition>;
            try {
                body = event.body ? JSON.parse(event.body) : {};
            } catch {
                return errJson(400, 'Invalid JSON body');
            }

            const { id, name, channel, subject, bodyHtml, bodyText, variables } = body;
            if (!id || !name || !channel || !bodyText) {
                return errJson(400, 'Missing required fields', 'id, name, channel, and bodyText are required');
            }

            // Save to DB and also register in engine (live effect for this container)
            const template = await (prisma as any).notificationTemplate.upsert({
                where: { name },
                update: { subject, bodyHtml, bodyText, variables: variables ?? [], channel, isActive: true },
                create: { id, name, channel, subject, bodyHtml, bodyText, variables: variables ?? [] },
            });

            svc.templateEngine.registerTemplate({
                id: template.id,
                name: template.name,
                channel: template.channel,
                subject: template.subject,
                bodyHtml: template.bodyHtml,
                bodyText: template.bodyText,
                variables: template.variables,
            });

            return json(201, { success: true, data: template });
        }

        // ── PUT /notifications/templates/{id} ────────────────────────────
        const templateMatch = path.match(/^\/notifications\/templates\/([^/]+)$/);
        if (templateMatch && method === 'PUT') {
            const templateId = templateMatch[1];
            let body: Partial<NotificationTemplateDefinition>;
            try {
                body = event.body ? JSON.parse(event.body) : {};
            } catch {
                return errJson(400, 'Invalid JSON body');
            }

            const { name, channel, subject, bodyHtml, bodyText, variables } = body;

            const updated = await (prisma as any).notificationTemplate.update({
                where: { id: templateId },
                data: {
                    ...(name ? { name } : {}),
                    ...(channel ? { channel } : {}),
                    ...(subject ? { subject } : {}),
                    ...(bodyHtml ? { bodyHtml } : {}),
                    ...(bodyText ? { bodyText } : {}),
                    ...(variables ? { variables } : {}),
                },
            });

            // Re-register in the template engine
            svc.templateEngine.registerTemplate({
                id: updated.id,
                name: updated.name,
                channel: updated.channel,
                subject: updated.subject,
                bodyHtml: updated.bodyHtml,
                bodyText: updated.bodyText,
                variables: updated.variables,
            });

            return okJson(updated);
        }

        // ── DELETE /notifications/templates/{id} ─────────────────────────
        if (templateMatch && method === 'DELETE') {
            const templateId = templateMatch[1];

            await (prisma as any).notificationTemplate.update({
                where: { id: templateId },
                data: { isActive: false },
            });

            return okJson({ message: `Template "${templateId}" deactivated.` });
        }

        // ── GET /notifications/logs ──────────────────────────────────────
        if (path === '/notifications/logs' && method === 'GET') {
            const q = event.queryStringParameters ?? {};
            const page = parseInt(q.page ?? '1', 10);
            const pageSize = parseInt(q.pageSize ?? '20', 10);
            const skip = (page - 1) * pageSize;

            const where: Record<string, unknown> = {};
            if (q.channel) where.channel = q.channel;
            if (q.status) where.status = q.status;
            if (q.userId) where.userId = parseInt(q.userId, 10);

            const [logs, total] = await Promise.all([
                (prisma as any).notificationLog.findMany({
                    where,
                    orderBy: { createdAt: 'desc' },
                    skip,
                    take: pageSize,
                }),
                (prisma as any).notificationLog.count({ where }),
            ]);

            return okJson({ items: logs, total, page, pageSize, totalPages: Math.ceil(total / pageSize) });
        }

        // ── GET /notifications/logs/{id} ─────────────────────────────────
        const logMatch = path.match(/^\/notifications\/logs\/(\d+)$/);
        if (logMatch && method === 'GET') {
            const logId = parseInt(logMatch[1], 10);
            const log = await (prisma as any).notificationLog.findUnique({ where: { id: logId } });

            if (!log) return errJson(404, 'Notification log not found');
            return okJson(log);
        }

        // ── 404 ──────────────────────────────────────────────────────────
        return errJson(404, 'Route not found', `${method} ${path} is not a valid notifications endpoint`);

    } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error('[Notifications] Unhandled error:', msg);
        return errJson(500, 'Internal server error', msg);
    }
};

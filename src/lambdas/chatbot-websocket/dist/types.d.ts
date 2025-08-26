export interface WebSocketEvent {
    requestContext: {
        connectionId: string;
        routeKey: string;
        eventType: string;
        apiId: string;
        stage: string;
        domainName: string;
    };
    body?: string;
    isBase64Encoded: boolean;
}
export interface WebSocketResponse {
    statusCode: number;
    body?: string;
}
export interface ChatMessage {
    id: string;
    sessionId: string;
    connectionId: string;
    message: string;
    sender: 'user' | 'bot';
    timestamp: string;
    metadata?: {
        intent?: string;
        confidence?: number;
        extractedData?: any;
    };
}
export interface ChatSession {
    sessionId: string;
    connectionId: string;
    startTime: string;
    lastActivity: string;
    status: 'active' | 'inactive' | 'ended';
    messages: ChatMessage[];
    intakeData: IntakeData;
}
export interface IntakeData {
    currentConcerns?: {
        primaryConcern?: string;
        symptoms?: string[];
        severity?: number;
        duration?: string;
    };
    mentalHealthHistory?: {
        previousTherapy?: boolean;
        previousMedication?: boolean;
        hospitalizations?: boolean;
        familyHistory?: boolean;
    };
    currentSupport?: {
        supportSystem?: string[];
        copingStrategies?: string[];
    };
    goals?: {
        shortTerm?: string[];
        longTerm?: string[];
    };
    preferences?: {
        therapyType?: string;
        communicationStyle?: string;
        availability?: string[];
    };
}
export interface BedrockNovaResponse {
    message: string;
    intent: string;
    confidence: number;
    extractedData?: Partial<IntakeData>;
    nextQuestions?: string[];
    shouldScheduleAppointment?: boolean;
}
export interface ConnectionInfo {
    connectionId: string;
    sessionId?: string;
    connectedAt: string;
    lastActivity: string;
    status: 'connected' | 'disconnected';
}
//# sourceMappingURL=types.d.ts.map
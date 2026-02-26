import { APIGatewayProxyResultV2 } from 'aws-lambda';
export interface ExtendedAPIGatewayProxyResultV2 extends Omit<APIGatewayProxyResultV2, 'body'> {
    statusCode: number;
    body: string;
    headers?: {
        [header: string]: boolean | number | string;
    };
}
export interface AuthenticatedUser {
    therapistId?: string;
    clientId?: string;
    email: string;
    role?: string;
}
export type AppointmentStatus = 'initiated' | 'scheduled' | 'confirmed' | 'in-progress' | 'completed' | 'cancelled' | 'no-show';
export interface Appointment {
    id: number;
    therapistId: number;
    clientId?: number;
    startTime: Date;
    endTime: Date;
    type: string;
    status: AppointmentStatus;
    notes?: string;
    videoRoomUrl?: string;
    videoRoomId?: string;
    paymentTransactionId?: string;
    cancelledAt?: Date;
    cancelledBy?: number;
    cancellationReason?: string;
    createdAt: Date;
    updatedAt: Date;
}
export interface AppointmentCreateRequest {
    therapistId: string;
    clientId?: string;
    startTime: string;
    endTime: string;
    type?: string;
    notes?: string;
}
export interface AppointmentUpdateRequest {
    status?: AppointmentStatus;
    startTime?: string;
    endTime?: string;
    type?: string;
    notes?: string;
    videoRoomUrl?: string;
    videoRoomId?: string;
    cancellationReason?: string;
}
export interface AppointmentFilters {
    status?: AppointmentStatus | AppointmentStatus[];
    startTime?: string;
    endTime?: string;
    clientId?: string;
    therapistId?: string;
}

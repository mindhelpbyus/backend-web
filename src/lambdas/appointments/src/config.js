"use strict";
/**
 * Appointments Lambda Configuration
 * Uses Prisma ORM with PostgreSQL exclusively
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getConfig = void 0;
const getConfig = () => {
    return {
        region: process.env.AWS_REGION || process.env.REGION || 'us-east-1',
        environment: process.env.NODE_ENV || 'development',
        databaseUrl: process.env.DATABASE_URL,
    };
};
exports.getConfig = getConfig;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY29uZmlnLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiY29uZmlnLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7QUFBQTs7O0dBR0c7OztBQUVJLE1BQU0sU0FBUyxHQUFHLEdBQUcsRUFBRTtJQUM1QixPQUFPO1FBQ0wsTUFBTSxFQUFFLE9BQU8sQ0FBQyxHQUFHLENBQUMsVUFBVSxJQUFJLE9BQU8sQ0FBQyxHQUFHLENBQUMsTUFBTSxJQUFJLFdBQVc7UUFDbkUsV0FBVyxFQUFFLE9BQU8sQ0FBQyxHQUFHLENBQUMsUUFBUSxJQUFJLGFBQWE7UUFDbEQsV0FBVyxFQUFFLE9BQU8sQ0FBQyxHQUFHLENBQUMsWUFBWTtLQUN0QyxDQUFDO0FBQ0osQ0FBQyxDQUFDO0FBTlcsUUFBQSxTQUFTLGFBTXBCIiwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBBcHBvaW50bWVudHMgTGFtYmRhIENvbmZpZ3VyYXRpb25cbiAqIFVzZXMgUHJpc21hIE9STSB3aXRoIFBvc3RncmVTUUwgZXhjbHVzaXZlbHlcbiAqL1xuXG5leHBvcnQgY29uc3QgZ2V0Q29uZmlnID0gKCkgPT4ge1xuICByZXR1cm4ge1xuICAgIHJlZ2lvbjogcHJvY2Vzcy5lbnYuQVdTX1JFR0lPTiB8fCBwcm9jZXNzLmVudi5SRUdJT04gfHwgJ3VzLWVhc3QtMScsXG4gICAgZW52aXJvbm1lbnQ6IHByb2Nlc3MuZW52Lk5PREVfRU5WIHx8ICdkZXZlbG9wbWVudCcsXG4gICAgZGF0YWJhc2VVcmw6IHByb2Nlc3MuZW52LkRBVEFCQVNFX1VSTCxcbiAgfTtcbn07XG4iXX0=
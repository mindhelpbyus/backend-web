#!/usr/bin/env node
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
require("source-map-support/register");
const cdk = __importStar(require("aws-cdk-lib"));
const database_stack_1 = require("../lib/database-stack");
const api_stack_1 = require("../lib/api-stack");
const monitoring_stack_1 = require("../lib/monitoring-stack");
const environment_1 = require("../config/environment");
const app = new cdk.App();
// Get environment from context or default to 'dev'
const environment = app.node.tryGetContext('environment') || process.env.ENVIRONMENT || 'dev';
const config = (0, environment_1.getEnvironmentConfig)(environment);
// Create environment object for CDK
const env = {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION || config.region,
};
// Create stack name prefix
const stackPrefix = `telehealth-${environment}`;
// Create database stack first (other stacks depend on it)
const databaseStack = new database_stack_1.DatabaseStack(app, `${stackPrefix}-database`, {
    env,
    environment,
    config,
    description: `Telehealth Database Stack - ${environment.toUpperCase()} environment`,
});
// Create API stack (depends on database)
const apiStack = new api_stack_1.ApiStack(app, `${stackPrefix}-api`, {
    env,
    environment,
    config,
    databaseStack,
    description: `Telehealth API Stack - ${environment.toUpperCase()} environment`,
});
// Create monitoring stack (depends on API stack)
const monitoringStack = new monitoring_stack_1.MonitoringStack(app, `${stackPrefix}-monitoring`, {
    env,
    environment,
    config,
    apiStack,
    description: `Telehealth Monitoring Stack - ${environment.toUpperCase()} environment`,
});
// Add common tags to all stacks
const commonTags = {
    Project: 'Telehealth',
    Environment: environment,
    ManagedBy: 'CDK',
    Owner: 'TelehealthTeam',
};
Object.entries(commonTags).forEach(([key, value]) => {
    cdk.Tags.of(databaseStack).add(key, value);
    cdk.Tags.of(apiStack).add(key, value);
    cdk.Tags.of(monitoringStack).add(key, value);
});
app.synth();
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGVsZWhlYWx0aC5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbIi4uLy4uL2Jpbi90ZWxlaGVhbHRoLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0FBQ0EsdUNBQXFDO0FBQ3JDLGlEQUFtQztBQUVuQywwREFBc0Q7QUFDdEQsZ0RBQTRDO0FBQzVDLDhEQUEwRDtBQUMxRCx1REFBNkQ7QUFFN0QsTUFBTSxHQUFHLEdBQUcsSUFBSSxHQUFHLENBQUMsR0FBRyxFQUFFLENBQUM7QUFFMUIsbURBQW1EO0FBQ25ELE1BQU0sV0FBVyxHQUFHLEdBQUcsQ0FBQyxJQUFJLENBQUMsYUFBYSxDQUFDLGFBQWEsQ0FBQyxJQUFJLE9BQU8sQ0FBQyxHQUFHLENBQUMsV0FBVyxJQUFJLEtBQUssQ0FBQztBQUM5RixNQUFNLE1BQU0sR0FBRyxJQUFBLGtDQUFvQixFQUFDLFdBQVcsQ0FBQyxDQUFDO0FBRWpELG9DQUFvQztBQUNwQyxNQUFNLEdBQUcsR0FBb0I7SUFDM0IsT0FBTyxFQUFFLE9BQU8sQ0FBQyxHQUFHLENBQUMsbUJBQW1CO0lBQ3hDLE1BQU0sRUFBRSxPQUFPLENBQUMsR0FBRyxDQUFDLGtCQUFrQixJQUFJLE1BQU0sQ0FBQyxNQUFNO0NBQ3hELENBQUM7QUFFRiwyQkFBMkI7QUFDM0IsTUFBTSxXQUFXLEdBQUcsY0FBYyxXQUFXLEVBQUUsQ0FBQztBQUVoRCwwREFBMEQ7QUFDMUQsTUFBTSxhQUFhLEdBQUcsSUFBSSw4QkFBYSxDQUFDLEdBQUcsRUFBRSxHQUFHLFdBQVcsV0FBVyxFQUFFO0lBQ3RFLEdBQUc7SUFDSCxXQUFXO0lBQ1gsTUFBTTtJQUNOLFdBQVcsRUFBRSwrQkFBK0IsV0FBVyxDQUFDLFdBQVcsRUFBRSxjQUFjO0NBQ3BGLENBQUMsQ0FBQztBQUVILHlDQUF5QztBQUN6QyxNQUFNLFFBQVEsR0FBRyxJQUFJLG9CQUFRLENBQUMsR0FBRyxFQUFFLEdBQUcsV0FBVyxNQUFNLEVBQUU7SUFDdkQsR0FBRztJQUNILFdBQVc7SUFDWCxNQUFNO0lBQ04sYUFBYTtJQUNiLFdBQVcsRUFBRSwwQkFBMEIsV0FBVyxDQUFDLFdBQVcsRUFBRSxjQUFjO0NBQy9FLENBQUMsQ0FBQztBQUVILGlEQUFpRDtBQUNqRCxNQUFNLGVBQWUsR0FBRyxJQUFJLGtDQUFlLENBQUMsR0FBRyxFQUFFLEdBQUcsV0FBVyxhQUFhLEVBQUU7SUFDNUUsR0FBRztJQUNILFdBQVc7SUFDWCxNQUFNO0lBQ04sUUFBUTtJQUNSLFdBQVcsRUFBRSxpQ0FBaUMsV0FBVyxDQUFDLFdBQVcsRUFBRSxjQUFjO0NBQ3RGLENBQUMsQ0FBQztBQUVILGdDQUFnQztBQUNoQyxNQUFNLFVBQVUsR0FBRztJQUNqQixPQUFPLEVBQUUsWUFBWTtJQUNyQixXQUFXLEVBQUUsV0FBVztJQUN4QixTQUFTLEVBQUUsS0FBSztJQUNoQixLQUFLLEVBQUUsZ0JBQWdCO0NBQ3hCLENBQUM7QUFFRixNQUFNLENBQUMsT0FBTyxDQUFDLFVBQVUsQ0FBQyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsR0FBRyxFQUFFLEtBQUssQ0FBQyxFQUFFLEVBQUU7SUFDbEQsR0FBRyxDQUFDLElBQUksQ0FBQyxFQUFFLENBQUMsYUFBYSxDQUFDLENBQUMsR0FBRyxDQUFDLEdBQUcsRUFBRSxLQUFLLENBQUMsQ0FBQztJQUMzQyxHQUFHLENBQUMsSUFBSSxDQUFDLEVBQUUsQ0FBQyxRQUFRLENBQUMsQ0FBQyxHQUFHLENBQUMsR0FBRyxFQUFFLEtBQUssQ0FBQyxDQUFDO0lBQ3RDLEdBQUcsQ0FBQyxJQUFJLENBQUMsRUFBRSxDQUFDLGVBQWUsQ0FBQyxDQUFDLEdBQUcsQ0FBQyxHQUFHLEVBQUUsS0FBSyxDQUFDLENBQUM7QUFDL0MsQ0FBQyxDQUFDLENBQUM7QUFFSCxHQUFHLENBQUMsS0FBSyxFQUFFLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyIjIS91c3IvYmluL2VudiBub2RlXG5pbXBvcnQgJ3NvdXJjZS1tYXAtc3VwcG9ydC9yZWdpc3Rlcic7XG5pbXBvcnQgKiBhcyBjZGsgZnJvbSAnYXdzLWNkay1saWInO1xuaW1wb3J0IHsgVGVsZWhlYWx0aFN0YWNrIH0gZnJvbSAnLi4vbGliL3RlbGVoZWFsdGgtc3RhY2snO1xuaW1wb3J0IHsgRGF0YWJhc2VTdGFjayB9IGZyb20gJy4uL2xpYi9kYXRhYmFzZS1zdGFjayc7XG5pbXBvcnQgeyBBcGlTdGFjayB9IGZyb20gJy4uL2xpYi9hcGktc3RhY2snO1xuaW1wb3J0IHsgTW9uaXRvcmluZ1N0YWNrIH0gZnJvbSAnLi4vbGliL21vbml0b3Jpbmctc3RhY2snO1xuaW1wb3J0IHsgZ2V0RW52aXJvbm1lbnRDb25maWcgfSBmcm9tICcuLi9jb25maWcvZW52aXJvbm1lbnQnO1xuXG5jb25zdCBhcHAgPSBuZXcgY2RrLkFwcCgpO1xuXG4vLyBHZXQgZW52aXJvbm1lbnQgZnJvbSBjb250ZXh0IG9yIGRlZmF1bHQgdG8gJ2RldidcbmNvbnN0IGVudmlyb25tZW50ID0gYXBwLm5vZGUudHJ5R2V0Q29udGV4dCgnZW52aXJvbm1lbnQnKSB8fCBwcm9jZXNzLmVudi5FTlZJUk9OTUVOVCB8fCAnZGV2JztcbmNvbnN0IGNvbmZpZyA9IGdldEVudmlyb25tZW50Q29uZmlnKGVudmlyb25tZW50KTtcblxuLy8gQ3JlYXRlIGVudmlyb25tZW50IG9iamVjdCBmb3IgQ0RLXG5jb25zdCBlbnY6IGNkay5FbnZpcm9ubWVudCA9IHtcbiAgYWNjb3VudDogcHJvY2Vzcy5lbnYuQ0RLX0RFRkFVTFRfQUNDT1VOVCxcbiAgcmVnaW9uOiBwcm9jZXNzLmVudi5DREtfREVGQVVMVF9SRUdJT04gfHwgY29uZmlnLnJlZ2lvbixcbn07XG5cbi8vIENyZWF0ZSBzdGFjayBuYW1lIHByZWZpeFxuY29uc3Qgc3RhY2tQcmVmaXggPSBgdGVsZWhlYWx0aC0ke2Vudmlyb25tZW50fWA7XG5cbi8vIENyZWF0ZSBkYXRhYmFzZSBzdGFjayBmaXJzdCAob3RoZXIgc3RhY2tzIGRlcGVuZCBvbiBpdClcbmNvbnN0IGRhdGFiYXNlU3RhY2sgPSBuZXcgRGF0YWJhc2VTdGFjayhhcHAsIGAke3N0YWNrUHJlZml4fS1kYXRhYmFzZWAsIHtcbiAgZW52LFxuICBlbnZpcm9ubWVudCxcbiAgY29uZmlnLFxuICBkZXNjcmlwdGlvbjogYFRlbGVoZWFsdGggRGF0YWJhc2UgU3RhY2sgLSAke2Vudmlyb25tZW50LnRvVXBwZXJDYXNlKCl9IGVudmlyb25tZW50YCxcbn0pO1xuXG4vLyBDcmVhdGUgQVBJIHN0YWNrIChkZXBlbmRzIG9uIGRhdGFiYXNlKVxuY29uc3QgYXBpU3RhY2sgPSBuZXcgQXBpU3RhY2soYXBwLCBgJHtzdGFja1ByZWZpeH0tYXBpYCwge1xuICBlbnYsXG4gIGVudmlyb25tZW50LFxuICBjb25maWcsXG4gIGRhdGFiYXNlU3RhY2ssXG4gIGRlc2NyaXB0aW9uOiBgVGVsZWhlYWx0aCBBUEkgU3RhY2sgLSAke2Vudmlyb25tZW50LnRvVXBwZXJDYXNlKCl9IGVudmlyb25tZW50YCxcbn0pO1xuXG4vLyBDcmVhdGUgbW9uaXRvcmluZyBzdGFjayAoZGVwZW5kcyBvbiBBUEkgc3RhY2spXG5jb25zdCBtb25pdG9yaW5nU3RhY2sgPSBuZXcgTW9uaXRvcmluZ1N0YWNrKGFwcCwgYCR7c3RhY2tQcmVmaXh9LW1vbml0b3JpbmdgLCB7XG4gIGVudixcbiAgZW52aXJvbm1lbnQsXG4gIGNvbmZpZyxcbiAgYXBpU3RhY2ssXG4gIGRlc2NyaXB0aW9uOiBgVGVsZWhlYWx0aCBNb25pdG9yaW5nIFN0YWNrIC0gJHtlbnZpcm9ubWVudC50b1VwcGVyQ2FzZSgpfSBlbnZpcm9ubWVudGAsXG59KTtcblxuLy8gQWRkIGNvbW1vbiB0YWdzIHRvIGFsbCBzdGFja3NcbmNvbnN0IGNvbW1vblRhZ3MgPSB7XG4gIFByb2plY3Q6ICdUZWxlaGVhbHRoJyxcbiAgRW52aXJvbm1lbnQ6IGVudmlyb25tZW50LFxuICBNYW5hZ2VkQnk6ICdDREsnLFxuICBPd25lcjogJ1RlbGVoZWFsdGhUZWFtJyxcbn07XG5cbk9iamVjdC5lbnRyaWVzKGNvbW1vblRhZ3MpLmZvckVhY2goKFtrZXksIHZhbHVlXSkgPT4ge1xuICBjZGsuVGFncy5vZihkYXRhYmFzZVN0YWNrKS5hZGQoa2V5LCB2YWx1ZSk7XG4gIGNkay5UYWdzLm9mKGFwaVN0YWNrKS5hZGQoa2V5LCB2YWx1ZSk7XG4gIGNkay5UYWdzLm9mKG1vbml0b3JpbmdTdGFjaykuYWRkKGtleSwgdmFsdWUpO1xufSk7XG5cbmFwcC5zeW50aCgpOyJdfQ==
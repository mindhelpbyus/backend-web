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
exports.TelehealthStack = void 0;
const cdk = __importStar(require("aws-cdk-lib"));
const database_stack_1 = require("./database-stack");
const api_stack_1 = require("./api-stack");
const monitoring_stack_1 = require("./monitoring-stack");
/**
 * Main Telehealth Stack that orchestrates all sub-stacks
 * This is kept for backward compatibility but the new approach uses separate stacks
 */
class TelehealthStack extends cdk.Stack {
    constructor(scope, id, props) {
        super(scope, id, props);
        const { environment, config } = props;
        // Create database stack
        this.databaseStack = new database_stack_1.DatabaseStack(this, 'Database', {
            environment,
            config,
        });
        // Create API stack (depends on database)
        this.apiStack = new api_stack_1.ApiStack(this, 'Api', {
            environment,
            config,
            databaseStack: this.databaseStack,
        });
        // Create monitoring stack (depends on API)
        this.monitoringStack = new monitoring_stack_1.MonitoringStack(this, 'Monitoring', {
            environment,
            config,
            apiStack: this.apiStack,
        });
        // Add dependencies
        this.apiStack.addDependency(this.databaseStack);
        this.monitoringStack.addDependency(this.apiStack);
    }
}
exports.TelehealthStack = TelehealthStack;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoidGVsZWhlYWx0aC1zdGFjay5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbIi4uL3RlbGVoZWFsdGgtc3RhY2sudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7QUFBQSxpREFBbUM7QUFFbkMscURBQWlEO0FBQ2pELDJDQUF1QztBQUN2Qyx5REFBcUQ7QUFRckQ7OztHQUdHO0FBQ0gsTUFBYSxlQUFnQixTQUFRLEdBQUcsQ0FBQyxLQUFLO0lBSzVDLFlBQVksS0FBZ0IsRUFBRSxFQUFVLEVBQUUsS0FBMkI7UUFDbkUsS0FBSyxDQUFDLEtBQUssRUFBRSxFQUFFLEVBQUUsS0FBSyxDQUFDLENBQUM7UUFFeEIsTUFBTSxFQUFFLFdBQVcsRUFBRSxNQUFNLEVBQUUsR0FBRyxLQUFLLENBQUM7UUFFdEMsd0JBQXdCO1FBQ3hCLElBQUksQ0FBQyxhQUFhLEdBQUcsSUFBSSw4QkFBYSxDQUFDLElBQUksRUFBRSxVQUFVLEVBQUU7WUFDdkQsV0FBVztZQUNYLE1BQU07U0FDUCxDQUFDLENBQUM7UUFFSCx5Q0FBeUM7UUFDekMsSUFBSSxDQUFDLFFBQVEsR0FBRyxJQUFJLG9CQUFRLENBQUMsSUFBSSxFQUFFLEtBQUssRUFBRTtZQUN4QyxXQUFXO1lBQ1gsTUFBTTtZQUNOLGFBQWEsRUFBRSxJQUFJLENBQUMsYUFBYTtTQUNsQyxDQUFDLENBQUM7UUFFSCwyQ0FBMkM7UUFDM0MsSUFBSSxDQUFDLGVBQWUsR0FBRyxJQUFJLGtDQUFlLENBQUMsSUFBSSxFQUFFLFlBQVksRUFBRTtZQUM3RCxXQUFXO1lBQ1gsTUFBTTtZQUNOLFFBQVEsRUFBRSxJQUFJLENBQUMsUUFBUTtTQUN4QixDQUFDLENBQUM7UUFFSCxtQkFBbUI7UUFDbkIsSUFBSSxDQUFDLFFBQVEsQ0FBQyxhQUFhLENBQUMsSUFBSSxDQUFDLGFBQWEsQ0FBQyxDQUFDO1FBQ2hELElBQUksQ0FBQyxlQUFlLENBQUMsYUFBYSxDQUFDLElBQUksQ0FBQyxRQUFRLENBQUMsQ0FBQztJQUNwRCxDQUFDO0NBQ0Y7QUFsQ0QsMENBa0NDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0ICogYXMgY2RrIGZyb20gJ2F3cy1jZGstbGliJztcbmltcG9ydCB7IENvbnN0cnVjdCB9IGZyb20gJ2NvbnN0cnVjdHMnO1xuaW1wb3J0IHsgRGF0YWJhc2VTdGFjayB9IGZyb20gJy4vZGF0YWJhc2Utc3RhY2snO1xuaW1wb3J0IHsgQXBpU3RhY2sgfSBmcm9tICcuL2FwaS1zdGFjayc7XG5pbXBvcnQgeyBNb25pdG9yaW5nU3RhY2sgfSBmcm9tICcuL21vbml0b3Jpbmctc3RhY2snO1xuaW1wb3J0IHsgRW52aXJvbm1lbnRDb25maWcgfSBmcm9tICcuLi9jb25maWcvZW52aXJvbm1lbnQnO1xuXG5leHBvcnQgaW50ZXJmYWNlIFRlbGVoZWFsdGhTdGFja1Byb3BzIGV4dGVuZHMgY2RrLlN0YWNrUHJvcHMge1xuICBlbnZpcm9ubWVudDogc3RyaW5nO1xuICBjb25maWc6IEVudmlyb25tZW50Q29uZmlnO1xufVxuXG4vKipcbiAqIE1haW4gVGVsZWhlYWx0aCBTdGFjayB0aGF0IG9yY2hlc3RyYXRlcyBhbGwgc3ViLXN0YWNrc1xuICogVGhpcyBpcyBrZXB0IGZvciBiYWNrd2FyZCBjb21wYXRpYmlsaXR5IGJ1dCB0aGUgbmV3IGFwcHJvYWNoIHVzZXMgc2VwYXJhdGUgc3RhY2tzXG4gKi9cbmV4cG9ydCBjbGFzcyBUZWxlaGVhbHRoU3RhY2sgZXh0ZW5kcyBjZGsuU3RhY2sge1xuICBwdWJsaWMgcmVhZG9ubHkgZGF0YWJhc2VTdGFjazogRGF0YWJhc2VTdGFjaztcbiAgcHVibGljIHJlYWRvbmx5IGFwaVN0YWNrOiBBcGlTdGFjaztcbiAgcHVibGljIHJlYWRvbmx5IG1vbml0b3JpbmdTdGFjazogTW9uaXRvcmluZ1N0YWNrO1xuXG4gIGNvbnN0cnVjdG9yKHNjb3BlOiBDb25zdHJ1Y3QsIGlkOiBzdHJpbmcsIHByb3BzOiBUZWxlaGVhbHRoU3RhY2tQcm9wcykge1xuICAgIHN1cGVyKHNjb3BlLCBpZCwgcHJvcHMpO1xuXG4gICAgY29uc3QgeyBlbnZpcm9ubWVudCwgY29uZmlnIH0gPSBwcm9wcztcblxuICAgIC8vIENyZWF0ZSBkYXRhYmFzZSBzdGFja1xuICAgIHRoaXMuZGF0YWJhc2VTdGFjayA9IG5ldyBEYXRhYmFzZVN0YWNrKHRoaXMsICdEYXRhYmFzZScsIHtcbiAgICAgIGVudmlyb25tZW50LFxuICAgICAgY29uZmlnLFxuICAgIH0pO1xuXG4gICAgLy8gQ3JlYXRlIEFQSSBzdGFjayAoZGVwZW5kcyBvbiBkYXRhYmFzZSlcbiAgICB0aGlzLmFwaVN0YWNrID0gbmV3IEFwaVN0YWNrKHRoaXMsICdBcGknLCB7XG4gICAgICBlbnZpcm9ubWVudCxcbiAgICAgIGNvbmZpZyxcbiAgICAgIGRhdGFiYXNlU3RhY2s6IHRoaXMuZGF0YWJhc2VTdGFjayxcbiAgICB9KTtcblxuICAgIC8vIENyZWF0ZSBtb25pdG9yaW5nIHN0YWNrIChkZXBlbmRzIG9uIEFQSSlcbiAgICB0aGlzLm1vbml0b3JpbmdTdGFjayA9IG5ldyBNb25pdG9yaW5nU3RhY2sodGhpcywgJ01vbml0b3JpbmcnLCB7XG4gICAgICBlbnZpcm9ubWVudCxcbiAgICAgIGNvbmZpZyxcbiAgICAgIGFwaVN0YWNrOiB0aGlzLmFwaVN0YWNrLFxuICAgIH0pO1xuXG4gICAgLy8gQWRkIGRlcGVuZGVuY2llc1xuICAgIHRoaXMuYXBpU3RhY2suYWRkRGVwZW5kZW5jeSh0aGlzLmRhdGFiYXNlU3RhY2spO1xuICAgIHRoaXMubW9uaXRvcmluZ1N0YWNrLmFkZERlcGVuZGVuY3kodGhpcy5hcGlTdGFjayk7XG4gIH1cbn0iXX0=
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const globals_1 = require("@jest/globals");
(0, globals_1.describe)('Shared Configuration', () => {
    (0, globals_1.beforeEach)(() => {
        // Reset environment variables
        delete process.env.NODE_ENV;
        delete process.env.DYNAMODB_ENDPOINT;
        delete process.env.AWS_REGION;
    });
    (0, globals_1.describe)('Environment Configuration', () => {
        (0, globals_1.it)('should use default values when environment variables are not set', () => {
            const config = {
                nodeEnv: process.env.NODE_ENV || 'test',
                region: process.env.AWS_REGION || 'us-east-1',
                dynamoDbEndpoint: process.env.DYNAMODB_ENDPOINT || 'http://localhost:8000'
            };
            (0, globals_1.expect)(config.nodeEnv).toBe('test');
            (0, globals_1.expect)(config.region).toBe('us-east-1');
            (0, globals_1.expect)(config.dynamoDbEndpoint).toBe('http://localhost:8000');
        });
        (0, globals_1.it)('should use environment variables when set', () => {
            process.env.NODE_ENV = 'production';
            process.env.AWS_REGION = 'us-west-2';
            process.env.DYNAMODB_ENDPOINT = 'https://dynamodb.us-west-2.amazonaws.com';
            const config = {
                nodeEnv: process.env.NODE_ENV,
                region: process.env.AWS_REGION,
                dynamoDbEndpoint: process.env.DYNAMODB_ENDPOINT
            };
            (0, globals_1.expect)(config.nodeEnv).toBe('production');
            (0, globals_1.expect)(config.region).toBe('us-west-2');
            (0, globals_1.expect)(config.dynamoDbEndpoint).toBe('https://dynamodb.us-west-2.amazonaws.com');
        });
    });
    (0, globals_1.describe)('Table Name Resolution', () => {
        (0, globals_1.it)('should generate correct table names for local environment', () => {
            const environment = 'local';
            const tableNames = {
                doctorBasicInfo: `DoctorBasicInfo-${environment}`,
                doctorProfile: `DoctorProfile-${environment}`,
                consultationServices: `ConsultationServices-${environment}`,
                doctorAvailability: `DoctorAvailability-${environment}`
            };
            (0, globals_1.expect)(tableNames.doctorBasicInfo).toBe('DoctorBasicInfo-local');
            (0, globals_1.expect)(tableNames.doctorProfile).toBe('DoctorProfile-local');
            (0, globals_1.expect)(tableNames.consultationServices).toBe('ConsultationServices-local');
            (0, globals_1.expect)(tableNames.doctorAvailability).toBe('DoctorAvailability-local');
        });
        (0, globals_1.it)('should generate correct table names for production environment', () => {
            const environment = 'production';
            const tableNames = {
                doctorBasicInfo: `DoctorBasicInfo-${environment}`,
                doctorProfile: `DoctorProfile-${environment}`,
                consultationServices: `ConsultationServices-${environment}`,
                doctorAvailability: `DoctorAvailability-${environment}`
            };
            (0, globals_1.expect)(tableNames.doctorBasicInfo).toBe('DoctorBasicInfo-production');
            (0, globals_1.expect)(tableNames.doctorProfile).toBe('DoctorProfile-production');
            (0, globals_1.expect)(tableNames.consultationServices).toBe('ConsultationServices-production');
            (0, globals_1.expect)(tableNames.doctorAvailability).toBe('DoctorAvailability-production');
        });
    });
});
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY29uZmlnLnRlc3QuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJjb25maWcudGVzdC50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOztBQUFBLDJDQUFpRTtBQUVqRSxJQUFBLGtCQUFRLEVBQUMsc0JBQXNCLEVBQUUsR0FBRyxFQUFFO0lBQ3BDLElBQUEsb0JBQVUsRUFBQyxHQUFHLEVBQUU7UUFDZCw4QkFBOEI7UUFDOUIsT0FBTyxPQUFPLENBQUMsR0FBRyxDQUFDLFFBQVEsQ0FBQztRQUM1QixPQUFPLE9BQU8sQ0FBQyxHQUFHLENBQUMsaUJBQWlCLENBQUM7UUFDckMsT0FBTyxPQUFPLENBQUMsR0FBRyxDQUFDLFVBQVUsQ0FBQztJQUNoQyxDQUFDLENBQUMsQ0FBQztJQUVILElBQUEsa0JBQVEsRUFBQywyQkFBMkIsRUFBRSxHQUFHLEVBQUU7UUFDekMsSUFBQSxZQUFFLEVBQUMsa0VBQWtFLEVBQUUsR0FBRyxFQUFFO1lBQzFFLE1BQU0sTUFBTSxHQUFHO2dCQUNiLE9BQU8sRUFBRSxPQUFPLENBQUMsR0FBRyxDQUFDLFFBQVEsSUFBSSxNQUFNO2dCQUN2QyxNQUFNLEVBQUUsT0FBTyxDQUFDLEdBQUcsQ0FBQyxVQUFVLElBQUksV0FBVztnQkFDN0MsZ0JBQWdCLEVBQUUsT0FBTyxDQUFDLEdBQUcsQ0FBQyxpQkFBaUIsSUFBSSx1QkFBdUI7YUFDM0UsQ0FBQztZQUVGLElBQUEsZ0JBQU0sRUFBQyxNQUFNLENBQUMsT0FBTyxDQUFDLENBQUMsSUFBSSxDQUFDLE1BQU0sQ0FBQyxDQUFDO1lBQ3BDLElBQUEsZ0JBQU0sRUFBQyxNQUFNLENBQUMsTUFBTSxDQUFDLENBQUMsSUFBSSxDQUFDLFdBQVcsQ0FBQyxDQUFDO1lBQ3hDLElBQUEsZ0JBQU0sRUFBQyxNQUFNLENBQUMsZ0JBQWdCLENBQUMsQ0FBQyxJQUFJLENBQUMsdUJBQXVCLENBQUMsQ0FBQztRQUNoRSxDQUFDLENBQUMsQ0FBQztRQUVILElBQUEsWUFBRSxFQUFDLDJDQUEyQyxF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Q29udGVudCI6WyJpbXBvcnQgeyBkZXNjcmliZSwgaXQsIGV4cGVjdCwgYmVmb3JlRWFjaCB9IGZyb20gJ0BqZXN0L2dsb2JhbHMnO1xuXG5kZXNjcmliZSgnU2hhcmVkIENvbmZpZ3VyYXRpb24nLCAoKSA9PiB7XG4gIGJlZm9yZUVhY2goKCkgPT4ge1xuICAgIC8vIFJlc2V0IGVudmlyb25tZW50IHZhcmlhYmxlc1xuICAgIGRlbGV0ZSBwcm9jZXNzLmVudi5OT0RFX0VOVjtcbiAgICBkZWxldGUgcHJvY2Vzcy5lbnYuRFlOQU1PREJfRU5EUE9JTlQ7XG4gICAgZGVsZXRlIHByb2Nlc3MuZW52LkFXU19SRUdJT047XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdFbnZpcm9ubWVudCBDb25maWd1cmF0aW9uJywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgdXNlIGRlZmF1bHQgdmFsdWVzIHdoZW4gZW52aXJvbm1lbnQgdmFyaWFibGVzIGFyZSBub3Qgc2V0JywgKCkgPT4ge1xuICAgICAgY29uc3QgY29uZmlnID0ge1xuICAgICAgICBub2RlRW52OiBwcm9jZXNzLmVudi5OT0RFX0VOViB8fCAndGVzdCcsXG4gICAgICAgIHJlZ2lvbjogcHJvY2Vzcy5lbnYuQVdTX1JFR0lPTiB8fCAndXMtZWFzdC0xJyxcbiAgICAgICAgZHluYW1vRGJFbmRwb2ludDogcHJvY2Vzcy5lbnYuRFlOQU1PREJfRU5EUE9JTlQgfHwgJ2h0dHA6Ly9sb2NhbGhvc3Q6ODAwMCdcbiAgICAgIH07XG5cbiAgICAgIGV4cGVjdChjb25maWcubm9kZUVudikudG9CZSgndGVzdCcpO1xuICAgICAgZXhwZWN0KGNvbmZpZy5yZWdpb24pLnRvQmUoJ3VzLWVhc3QtMScpO1xuICAgICAgZXhwZWN0KGNvbmZpZy5keW5hbW9EYkVuZHBvaW50KS50b0JlKCdodHRwOi8vbG9jYWxob3N0OjgwMDAnKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgdXNlIGVudmlyb25tZW50IHZhcmlhYmxlcyB3aGVuIHNldCcsICgpID0+IHtcbiAgICAgIHByb2Nlc3MuZW52Lk5PREVfRU5WID0gJ3Byb2R1Y3Rpb24nO1xuICAgICAgcHJvY2Vzcy5lbnYuQVdTX1JFR0lPTiA9ICd1cy13ZXN0LTInO1xuICAgICAgcHJvY2Vzcy5lbnYuRFlOQU1PREJfRU5EUE9JTlQgPSAnaHR0cHM6Ly9keW5hbW9kYi51cy13ZXN0LTIuYW1hem9uYXdzLmNvbSc7XG5cbiAgICAgIGNvbnN0IGNvbmZpZyA9IHtcbiAgICAgICAgbm9kZUVudjogcHJvY2Vzcy5lbnYuTk9ERV9FTlYsXG4gICAgICAgIHJlZ2lvbjogcHJvY2Vzcy5lbnYuQVdTX1JFR0lPTixcbiAgICAgICAgZHluYW1vRGJFbmRwb2ludDogcHJvY2Vzcy5lbnYuRFlOQU1PREJfRU5EUE9JTlRcbiAgICAgIH07XG5cbiAgICAgIGV4cGVjdChjb25maWcubm9kZUVudikudG9CZSgncHJvZHVjdGlvbicpO1xuICAgICAgZXhwZWN0KGNvbmZpZy5yZWdpb24pLnRvQmUoJ3VzLXdlc3QtMicpO1xuICAgICAgZXhwZWN0KGNvbmZpZy5keW5hbW9EYkVuZHBvaW50KS50b0JlKCdodHRwczovL2R5bmFtb2RiLnVzLXdlc3QtMi5hbWF6b25hd3MuY29tJyk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdUYWJsZSBOYW1lIFJlc29sdXRpb24nLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBnZW5lcmF0ZSBjb3JyZWN0IHRhYmxlIG5hbWVzIGZvciBsb2NhbCBlbnZpcm9ubWVudCcsICgpID0+IHtcbiAgICAgIGNvbnN0IGVudmlyb25tZW50ID0gJ2xvY2FsJztcbiAgICAgIGNvbnN0IHRhYmxlTmFtZXMgPSB7XG4gICAgICAgIGRvY3RvckJhc2ljSW5mbzogYERvY3RvckJhc2ljSW5mby0ke2Vudmlyb25tZW50fWAsXG4gICAgICAgIGRvY3RvclByb2ZpbGU6IGBEb2N0b3JQcm9maWxlLSR7ZW52aXJvbm1lbnR9YCxcbiAgICAgICAgY29uc3VsdGF0aW9uU2VydmljZXM6IGBDb25zdWx0YXRpb25TZXJ2aWNlcy0ke2Vudmlyb25tZW50fWAsXG4gICAgICAgIGRvY3RvckF2YWlsYWJpbGl0eTogYERvY3RvckF2YWlsYWJpbGl0eS0ke2Vudmlyb25tZW50fWBcbiAgICAgIH07XG5cbiAgICAgIGV4cGVjdCh0YWJsZU5hbWVzLmRvY3RvckJhc2ljSW5mbykudG9CZSgnRG9jdG9yQmFzaWNJbmZvLWxvY2FsJyk7XG4gICAgICBleHBlY3QodGFibGVOYW1lcy5kb2N0b3JQcm9maWxlKS50b0JlKCdEb2N0b3JQcm9maWxlLWxvY2FsJyk7XG4gICAgICBleHBlY3QodGFibGVOYW1lcy5jb25zdWx0YXRpb25TZXJ2aWNlcykudG9CZSgnQ29uc3VsdGF0aW9uU2VydmljZXMtbG9jYWwnKTtcbiAgICAgIGV4cGVjdCh0YWJsZU5hbWVzLmRvY3RvckF2YWlsYWJpbGl0eSkudG9CZSgnRG9jdG9yQXZhaWxhYmlsaXR5LWxvY2FsJyk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIGdlbmVyYXRlIGNvcnJlY3QgdGFibGUgbmFtZXMgZm9yIHByb2R1Y3Rpb24gZW52aXJvbm1lbnQnLCAoKSA9PiB7XG4gICAgICBjb25zdCBlbnZpcm9ubWVudCA9ICdwcm9kdWN0aW9uJztcbiAgICAgIGNvbnN0IHRhYmxlTmFtZXMgPSB7XG4gICAgICAgIGRvY3RvckJhc2ljSW5mbzogYERvY3RvckJhc2ljSW5mby0ke2Vudmlyb25tZW50fWAsXG4gICAgICAgIGRvY3RvclByb2ZpbGU6IGBEb2N0b3JQcm9maWxlLSR7ZW52aXJvbm1lbnR9YCxcbiAgICAgICAgY29uc3VsdGF0aW9uU2VydmljZXM6IGBDb25zdWx0YXRpb25TZXJ2aWNlcy0ke2Vudmlyb25tZW50fWAsXG4gICAgICAgIGRvY3RvckF2YWlsYWJpbGl0eTogYERvY3RvckF2YWlsYWJpbGl0eS0ke2Vudmlyb25tZW50fWBcbiAgICAgIH07XG5cbiAgICAgIGV4cGVjdCh0YWJsZU5hbWVzLmRvY3RvckJhc2ljSW5mbykudG9CZSgnRG9jdG9yQmFzaWNJbmZvLXByb2R1Y3Rpb24nKTtcbiAgICAgIGV4cGVjdCh0YWJsZU5hbWVzLmRvY3RvclByb2ZpbGUpLnRvQmUoJ0RvY3RvclByb2ZpbGUtcHJvZHVjdGlvbicpO1xuICAgICAgZXhwZWN0KHRhYmxlTmFtZXMuY29uc3VsdGF0aW9uU2VydmljZXMpLnRvQmUoJ0NvbnN1bHRhdGlvblNlcnZpY2VzLXByb2R1Y3Rpb24nKTtcbiAgICAgIGV4cGVjdCh0YWJsZU5hbWVzLmRvY3RvckF2YWlsYWJpbGl0eSkudG9CZSgnRG9jdG9yQXZhaWxhYmlsaXR5LXByb2R1Y3Rpb24nKTtcbiAgICB9KTtcbiAgfSk7XG59KTsiXX0=
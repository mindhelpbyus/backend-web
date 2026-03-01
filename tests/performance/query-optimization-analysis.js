"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.QueryOptimizationAnalysis = void 0;
class QueryOptimizationAnalysis {
    constructor() {
        this.queries = [];
        this.initializeQueries();
    }
    initializeQueries() {
        // Doctor queries
        this.queries.push({
            queryName: 'Find Doctor by ID',
            description: 'Retrieve a single doctor by primary key',
            estimatedComplexity: 'O(1)',
            indexRequirements: ['Primary Key: doctorId'],
            optimizationTips: [
                'Use primary key lookup - already optimal',
                'Ensure connection pooling is enabled',
                'Consider caching frequently accessed doctors'
            ],
            expectedPerformance: {
                minMs: 5,
                maxMs: 20,
                avgMs: 10
            }
        });
        this.queries.push({
            queryName: 'List All Doctors',
            description: 'Retrieve all doctors with pagination',
            estimatedComplexity: 'O(n)',
            indexRequirements: [
                'Primary Key: doctorId',
                'Index on: createdAt (for sorting)',
                'Index on: isActive (for filtering)'
            ],
            optimizationTips: [
                'Implement pagination with LIMIT and OFFSET',
                'Add index on createdAt for sorting',
                'Add index on isActive for filtering',
                'Consider materialized view for frequently accessed lists',
                'Use connection pooling for concurrent requests'
            ],
            expectedPerformance: {
                minMs: 50,
                maxMs: 500,
                avgMs: 150
            }
        });
        this.queries.push({
            queryName: 'Search Doctors by Specialization',
            description: 'Find doctors with specific specialization',
            estimatedComplexity: 'O(n)',
            indexRequirements: [
                'Index on: specialization',
                'Composite Index: (specialization, isActive)'
            ],
            optimizationTips: [
                'Add index on specialization column',
                'Use composite index for specialization + isActive',
                'Implement query result caching',
                'Consider full-text search for complex queries'
            ],
            expectedPerformance: {
                minMs: 20,
                maxMs: 200,
                avgMs: 60
            }
        });
        this.queries.push({
            queryName: 'Search Doctors by Languages',
            description: 'Find doctors speaking specific languages',
            estimatedComplexity: 'O(n)',
            indexRequirements: [
                'Index on: languagesSpoken (array/JSON)',
                'Full-text search index for language queries'
            ],
            optimizationTips: [
                'Use GIN index for array/JSON columns',
                'Implement full-text search for language queries',
                'Consider denormalizing languages to separate table',
                'Cache language-based searches'
            ],
            expectedPerformance: {
                minMs: 30,
                maxMs: 300,
                avgMs: 100
            }
        });
        // Appointment queries
        this.queries.push({
            queryName: 'Find Appointments by Doctor and Date Range',
            description: 'Retrieve appointments for a doctor within date range',
            estimatedComplexity: 'O(log n)',
            indexRequirements: [
                'Composite Index: (therapistId, startTime)',
                'Index on: startTime (for range queries)'
            ],
            optimizationTips: [
                'Create composite index on (therapistId, startTime)',
                'Use range query optimization',
                'Implement query result caching for common date ranges',
                'Consider partitioning by date for large datasets'
            ],
            expectedPerformance: {
                minMs: 10,
                maxMs: 100,
                avgMs: 30
            }
        });
        this.queries.push({
            queryName: 'Check Appointment Conflicts',
            description: 'Detect scheduling conflicts for a time slot',
            estimatedComplexity: 'O(log n)',
            indexRequirements: [
                'Composite Index: (therapistId, startTime, endTime)',
                'Index on: status (for filtering active appointments)'
            ],
            optimizationTips: [
                'Create composite index on (therapistId, startTime, endTime)',
                'Filter by status = "scheduled" or "confirmed"',
                'Use prepared statements for conflict detection',
                'Consider caching available time slots'
            ],
            expectedPerformance: {
                minMs: 5,
                maxMs: 50,
                avgMs: 15
            }
        });
        // Clinical notes queries
        this.queries.push({
            queryName: 'Find Clinical Notes by Client',
            description: 'Retrieve all clinical notes for a specific client',
            estimatedComplexity: 'O(log n)',
            indexRequirements: [
                'Composite Index: (clientId, createdAt)',
                'Index on: noteType (for filtering)'
            ],
            optimizationTips: [
                'Create composite index on (clientId, createdAt)',
                'Implement pagination for large note collections',
                'Add index on noteType for filtering',
                'Consider archiving old notes to separate table'
            ],
            expectedPerformance: {
                minMs: 15,
                maxMs: 150,
                avgMs: 50
            }
        });
        this.queries.push({
            queryName: 'Search Clinical Notes by Content',
            description: 'Full-text search in clinical note content',
            estimatedComplexity: 'O(n)',
            indexRequirements: [
                'Full-text search index on: content',
                'Index on: clientId (for filtering)'
            ],
            optimizationTips: [
                'Implement full-text search index on content',
                'Use trigram index for partial matching',
                'Combine with clientId filter for better performance',
                'Consider Elasticsearch for complex search scenarios'
            ],
            expectedPerformance: {
                minMs: 50,
                maxMs: 500,
                avgMs: 200
            }
        });
        // User/Profile queries
        this.queries.push({
            queryName: 'Find User with Profile',
            description: 'Retrieve user with associated profile (therapist or client)',
            estimatedComplexity: 'O(1)',
            indexRequirements: [
                'Primary Key: userId',
                'Foreign Key Index: therapistProfile.userId or clientProfile.userId'
            ],
            optimizationTips: [
                'Use JOIN with proper indexes',
                'Ensure foreign key indexes exist',
                'Consider eager loading for frequently accessed profiles',
                'Implement query result caching'
            ],
            expectedPerformance: {
                minMs: 10,
                maxMs: 50,
                avgMs: 20
            }
        });
        this.queries.push({
            queryName: 'Find Clients by Therapist',
            description: 'Retrieve all clients assigned to a therapist',
            estimatedComplexity: 'O(log n)',
            indexRequirements: [
                'Index on: clientProfile.assignedTherapistId',
                'Composite Index: (assignedTherapistId, isActive)'
            ],
            optimizationTips: [
                'Create index on assignedTherapistId',
                'Use composite index for active clients',
                'Implement pagination for large client lists',
                'Cache therapist-client relationships'
            ],
            expectedPerformance: {
                minMs: 20,
                maxMs: 200,
                avgMs: 60
            }
        });
    }
    generateReport() {
        const recommendations = this.generateRecommendations();
        const indexingStrategy = this.generateIndexingStrategy();
        return {
            timestamp: new Date().toISOString(),
            queries: this.queries,
            recommendations,
            indexingStrategy
        };
    }
    generateRecommendations() {
        return [
            '1. PRIMARY INDEXES: Ensure all primary keys have indexes (automatically created)',
            '2. FOREIGN KEYS: Create indexes on all foreign key columns for JOIN performance',
            '3. SEARCH COLUMNS: Index columns used in WHERE clauses (specialization, status, etc.)',
            '4. SORT COLUMNS: Index columns used in ORDER BY (createdAt, startTime, etc.)',
            '5. COMPOSITE INDEXES: Create composite indexes for common filter + sort combinations',
            '6. RANGE QUERIES: Use B-tree indexes for range queries (date ranges, time slots)',
            '7. ARRAY/JSON: Use GIN indexes for array and JSON columns (languages, specialties)',
            '8. FULL-TEXT: Implement full-text search indexes for content search (clinical notes)',
            '9. PARTITIONING: Consider table partitioning by date for very large tables',
            '10. STATISTICS: Regularly update table statistics for query optimizer',
            '11. QUERY PLANS: Analyze EXPLAIN plans for slow queries',
            '12. CACHING: Implement application-level caching for frequently accessed data',
            '13. CONNECTION POOLING: Use RDS Proxy for efficient connection management',
            '14. MONITORING: Monitor slow query logs and query performance metrics'
        ];
    }
    generateIndexingStrategy() {
        return `
RECOMMENDED INDEXING STRATEGY FOR BEDROCKHEALTH SCHEMA:

1. USERS TABLE:
   - PRIMARY: id (automatic)
   - SEARCH: email (unique), role, organizationId
   - COMPOSITE: (organizationId, role, isActive)

2. THERAPIST_PROFILES TABLE:
   - PRIMARY: id (automatic)
   - FOREIGN: userId (for JOIN with users)
   - SEARCH: specialization, languages (GIN index for array)
   - COMPOSITE: (userId, isActive)

3. CLIENT_PROFILES TABLE:
   - PRIMARY: id (automatic)
   - FOREIGN: userId, assignedTherapistId
   - SEARCH: assignedTherapistId, medicalHistoryStatus
   - COMPOSITE: (assignedTherapistId, isActive)

4. APPOINTMENTS TABLE:
   - PRIMARY: id (automatic)
   - FOREIGN: therapistId, clientId
   - SEARCH: status, appointmentType
   - RANGE: startTime, endTime
   - COMPOSITE: (therapistId, startTime, endTime)
   - COMPOSITE: (clientId, startTime)
   - COMPOSITE: (status, startTime)

5. CLINICAL_NOTES TABLE:
   - PRIMARY: id (automatic)
   - FOREIGN: clientId, therapistId
   - SEARCH: noteType, status
   - FULL-TEXT: content (for search)
   - COMPOSITE: (clientId, createdAt)
   - COMPOSITE: (therapistId, createdAt)

6. ORGANIZATIONS TABLE:
   - PRIMARY: id (automatic)
   - SEARCH: name, status

PERFORMANCE TARGETS:
- Single record lookup: < 10ms
- List with pagination: < 100ms
- Complex search: < 200ms
- Concurrent operations (20 parallel): < 500ms
- Data consistency (write-read): < 50ms
    `;
    }
    printReport(report) {
        console.log('\n' + '='.repeat(80));
        console.log('🔍 QUERY OPTIMIZATION ANALYSIS REPORT');
        console.log('='.repeat(80));
        console.log(`Generated: ${report.timestamp}\n`);
        console.log('📊 QUERY ANALYSIS:\n');
        for (const query of report.queries) {
            console.log(`Query: ${query.queryName}`);
            console.log(`  Description: ${query.description}`);
            console.log(`  Complexity: ${query.estimatedComplexity}`);
            console.log(`  Expected Performance: ${query.expectedPerformance.minMs}-${query.expectedPerformance.maxMs}ms (avg: ${query.expectedPerformance.avgMs}ms)`);
            console.log(`  Index Requirements:`);
            for (const index of query.indexRequirements) {
                console.log(`    - ${index}`);
            }
            console.log(`  Optimization Tips:`);
            for (const tip of query.optimizationTips) {
                console.log(`    - ${tip}`);
            }
            console.log();
        }
        console.log('\n📋 RECOMMENDATIONS:\n');
        for (const rec of report.recommendations) {
            console.log(`  ${rec}`);
        }
        console.log('\n' + report.indexingStrategy);
        console.log('\n' + '='.repeat(80));
        console.log('✅ Query Optimization Analysis Complete');
        console.log('='.repeat(80));
    }
}
exports.QueryOptimizationAnalysis = QueryOptimizationAnalysis;
// Run analysis if executed directly
if (require.main === module) {
    const analysis = new QueryOptimizationAnalysis();
    const report = analysis.generateReport();
    analysis.printReport(report);
}
exports.default = QueryOptimizationAnalysis;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicXVlcnktb3B0aW1pemF0aW9uLWFuYWx5c2lzLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsicXVlcnktb3B0aW1pemF0aW9uLWFuYWx5c2lzLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7OztBQXNCQSxNQUFhLHlCQUF5QjtJQUdwQztRQUZRLFlBQU8sR0FBb0IsRUFBRSxDQUFDO1FBR3BDLElBQUksQ0FBQyxpQkFBaUIsRUFBRSxDQUFDO0lBQzNCLENBQUM7SUFFTyxpQkFBaUI7UUFDdkIsaUJBQWlCO1FBQ2pCLElBQUksQ0FBQyxPQUFPLENBQUMsSUFBSSxDQUFDO1lBQ2hCLFNBQVMsRUFBRSxtQkFBbUI7WUFDOUIsV0FBVyxFQUFFLHlDQUF5QztZQUN0RCxtQkFBbUIsRUFBRSxNQUFNO1lBQzNCLGlCQUFpQixFQUFFLENBQUMsdUJBQXVCLENBQUM7WUFDNUMsZ0JBQWdCLEVBQUU7Z0JBQ2hCLDBDQUEwQztnQkFDMUMsc0NBQXNDO2dCQUN0Qyw4Q0FBOEM7YUFDL0M7WUFDRCxtQkFBbUIsRUFBRTtnQkFDbkIsS0FBSyxFQUFFLENBQUM7Z0JBQ1IsS0FBSyxFQUFFLEVBQUU7Z0JBQ1QsS0FBSyxFQUFFLEVBQUU7YUFDVjtTQUNGLENBQUMsQ0FBQztRQUVILElBQUksQ0FBQyxPQUFPLENBQUMsSUFBSSxDQUFDO1lBQ2hCLFNBQVMsRUFBRSxrQkFBa0I7WUFDN0IsV0FBVyxFQUFFLHNDQUFzQztZQUNuRCxtQkFBbUIsRUFBRSxNQUFNO1lBQzNCLGlCQUFpQixFQUFFO2dCQUNqQix1QkFBdUI7Z0JBQ3ZCLG1DQUFtQztnQkFDbkMsb0NBQW9DO2FBQ3JDO1lBQ0QsZ0JBQWdCLEVBQUU7Z0JBQ2hCLDRDQUE0QztnQkFDNUMsb0NBQW9DO2dCQUNwQyxxQ0FBcUM7Z0JBQ3JDLDBEQUEwRDtnQkFDMUQsZ0RBQWdEO2FBQ2pEO1lBQ0QsbUJBQW1CLEVBQUU7Z0JBQ25CLEtBQUssRUFBRSxFQUFFO2dCQUNULEtBQUssRUFBRSxHQUFHO2dCQUNWLEtBQUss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LENBQUMsQ0FBQztRQUMxQixDQUFDO1FBRUQsT0FBTyxDQUFDLEdBQUcsQ0FBQyxJQUFJLEdBQUcsTUFBTSxDQUFDLGdCQUFnQixDQUFDLENBQUM7UUFFNUMsT0FBTyxDQUFDLEdBQUcsQ0FBQyxJQUFJLEdBQUcsR0FBRyxDQUFDLE1BQU0sQ0FBQyxFQUFFLENBQUMsQ0FBQyxDQUFDO1FBQ25DLE9BQU8sQ0FBQyxHQUFHLENBQUMsd0NBQXdDLENBQUMsQ0FBQztRQUN0RCxPQUFPLENBQUMsR0FBRyxDQUFDLEdBQUcsQ0FBQyxNQUFNLENBQUMsRUFBRSxDQUFDLENBQUMsQ0FBQztJQUM5QixDQUFDO0NBQ0Y7QUFqVkQsOERBaVZDO0FBRUQsb0NBQW9DO0FBQ3BDLElBQUksT0FBTyxDQUFDLElBQUksS0FBSyxNQUFNLEVBQUUsQ0FBQztJQUM1QixNQUFNLFFBQVEsR0FBRyxJQUFJLHlCQUF5QixFQUFFLENBQUM7SUFDakQsTUFBTSxNQUFNLEdBQUcsUUFBUSxDQUFDLGNBQWMsRUFBRSxDQUFDO0lBQ3pDLFFBQVEsQ0FBQyxXQUFXLENBQUMsTUFBTSxDQUFDLENBQUM7QUFDL0IsQ0FBQztBQUVELGtCQUFlLHlCQUF5QixDQUFDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0IHsgcGVyZm9ybWFuY2UgfSBmcm9tICdwZXJmX2hvb2tzJztcblxuaW50ZXJmYWNlIFF1ZXJ5QW5hbHlzaXMge1xuICBxdWVyeU5hbWU6IHN0cmluZztcbiAgZGVzY3JpcHRpb246IHN0cmluZztcbiAgZXN0aW1hdGVkQ29tcGxleGl0eTogc3RyaW5nO1xuICBpbmRleFJlcXVpcmVtZW50czogc3RyaW5nW107XG4gIG9wdGltaXphdGlvblRpcHM6IHN0cmluZ1tdO1xuICBleHBlY3RlZFBlcmZvcm1hbmNlOiB7XG4gICAgbWluTXM6IG51bWJlcjtcbiAgICBtYXhNczogbnVtYmVyO1xuICAgIGF2Z01zOiBudW1iZXI7XG4gIH07XG59XG5cbmludGVyZmFjZSBPcHRpbWl6YXRpb25SZXBvcnQge1xuICB0aW1lc3RhbXA6IHN0cmluZztcbiAgcXVlcmllczogUXVlcnlBbmFseXNpc1tdO1xuICByZWNvbW1lbmRhdGlvbnM6IHN0cmluZ1tdO1xuICBpbmRleGluZ1N0cmF0ZWd5OiBzdHJpbmc7XG59XG5cbmV4cG9ydCBjbGFzcyBRdWVyeU9wdGltaXphdGlvbkFuYWx5c2lzIHtcbiAgcHJpdmF0ZSBxdWVyaWVzOiBRdWVyeUFuYWx5c2lzW10gPSBbXTtcblxuICBjb25zdHJ1Y3RvcigpIHtcbiAgICB0aGlzLmluaXRpYWxpemVRdWVyaWVzKCk7XG4gIH1cblxuICBwcml2YXRlIGluaXRpYWxpemVRdWVyaWVzKCk6IHZvaWQge1xuICAgIC8vIERvY3RvciBxdWVyaWVzXG4gICAgdGhpcy5xdWVyaWVzLnB1c2goe1xuICAgICAgcXVlcnlOYW1lOiAnRmluZCBEb2N0b3IgYnkgSUQnLFxuICAgICAgZGVzY3JpcHRpb246ICdSZXRyaWV2ZSBhIHNpbmdsZSBkb2N0b3IgYnkgcHJpbWFyeSBrZXknLFxuICAgICAgZXN0aW1hdGVkQ29tcGxleGl0eTogJ08oMSknLFxuICAgICAgaW5kZXhSZXF1aXJlbWVudHM6IFsnUHJpbWFyeSBLZXk6IGRvY3RvcklkJ10sXG4gICAgICBvcHRpbWl6YXRpb25UaXBzOiBbXG4gICAgICAgICdVc2UgcHJpbWFyeSBrZXkgbG9va3VwIC0gYWxyZWFkeSBvcHRpbWFsJyxcbiAgICAgICAgJ0Vuc3VyZSBjb25uZWN0aW9uIHBvb2xpbmcgaXMgZW5hYmxlZCcsXG4gICAgICAgICdDb25zaWRlciBjYWNoaW5nIGZyZXF1ZW50bHkgYWNjZXNzZWQgZG9jdG9ycydcbiAgICAgIF0sXG4gICAgICBleHBlY3RlZFBlcmZvcm1hbmNlOiB7XG4gICAgICAgIG1pbk1zOiA1LFxuICAgICAgICBtYXhNczogMjAsXG4gICAgICAgIGF2Z01zOiAxMFxuICAgICAgfVxuICAgIH0pO1xuXG4gICAgdGhpcy5xdWVyaWVzLnB1c2goe1xuICAgICAgcXVlcnlOYW1lOiAnTGlzdCBBbGwgRG9jdG9ycycsXG4gICAgICBkZXNjcmlwdGlvbjogJ1JldHJpZXZlIGFsbCBkb2N0b3JzIHdpdGggcGFnaW5hdGlvbicsXG4gICAgICBlc3RpbWF0ZWRDb21wbGV4aXR5OiAnTyhuKScsXG4gICAgICBpbmRleFJlcXVpcmVtZW50czogW1xuICAgICAgICAnUHJpbWFyeSBLZXk6IGRvY3RvcklkJyxcbiAgICAgICAgJ0luZGV4IG9uOiBjcmVhdGVkQXQgKGZvciBzb3J0aW5nKScsXG4gICAgICAgICdJbmRleCBvbjogaXNBY3RpdmUgKGZvciBmaWx0ZXJpbmcpJ1xuICAgICAgXSxcbiAgICAgIG9wdGltaXphdGlvblRpcHM6IFtcbiAgICAgICAgJ0ltcGxlbWVudCBwYWdpbmF0aW9uIHdpdGggTElNSVQgYW5kIE9GRlNFVCcsXG4gICAgICAgICdBZGQgaW5kZXggb24gY3JlYXRlZEF0IGZvciBzb3J0aW5nJyxcbiAgICAgICAgJ0FkZCBpbmRleCBvbiBpc0FjdGl2ZSBmb3IgZmlsdGVyaW5nJyxcbiAgICAgICAgJ0NvbnNpZGVyIG1hdGVyaWFsaXplZCB2aWV3IGZvciBmcmVxdWVudGx5IGFjY2Vzc2VkIGxpc3RzJyxcbiAgICAgICAgJ1VzZSBjb25uZWN0aW9uIHBvb2xpbmcgZm9yIGNvbmN1cnJlbnQgcmVxdWVzdHMnXG4gICAgICBdLFxuICAgICAgZXhwZWN0ZWRQZXJmb3JtYW5jZToge1xuICAgICAgICBtaW5NczogNTAsXG4gICAgICAgIG1heE1zOiA1MDAsXG4gICAgICAgIGF2Z01zOiAxNTBcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIHRoaXMucXVlcmllcy5wdXNoKHtcbiAgICAgIHF1ZXJ5TmFtZTogJ1NlYXJjaCBEb2N0b3JzIGJ5IFNwZWNpYWxpemF0aW9uJyxcbiAgICAgIGRlc2NyaXB0aW9uOiAnRmluZCBkb2N0b3JzIHdpdGggc3BlY2lmaWMgc3BlY2lhbGl6YXRpb24nLFxuICAgICAgZXN0aW1hdGVkQ29tcGxleGl0eTogJ08obiknLFxuICAgICAgaW5kZXhSZXF1aXJlbWVudHM6IFtcbiAgICAgICAgJ0luZGV4IG9uOiBzcGVjaWFsaXphdGlvbicsXG4gICAgICAgICdDb21wb3NpdGUgSW5kZXg6IChzcGVjaWFsaXphdGlvbiwgaXNBY3RpdmUpJ1xuICAgICAgXSxcbiAgICAgIG9wdGltaXphdGlvblRpcHM6IFtcbiAgICAgICAgJ0FkZCBpbmRleCBvbiBzcGVjaWFsaXphdGlvbiBjb2x1bW4nLFxuICAgICAgICAnVXNlIGNvbXBvc2l0ZSBpbmRleCBmb3Igc3BlY2lhbGl6YXRpb24gKyBpc0FjdGl2ZScsXG4gICAgICAgICdJbXBsZW1lbnQgcXVlcnkgcmVzdWx0IGNhY2hpbmcnLFxuICAgICAgICAnQ29uc2lkZXIgZnVsbC10ZXh0IHNlYXJjaCBmb3IgY29tcGxleCBxdWVyaWVzJ1xuICAgICAgXSxcbiAgICAgIGV4cGVjdGVkUGVyZm9ybWFuY2U6IHtcbiAgICAgICAgbWluTXM6IDIwLFxuICAgICAgICBtYXhNczogMjAwLFxuICAgICAgICBhdmdNczogNjBcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIHRoaXMucXVlcmllcy5wdXNoKHtcbiAgICAgIHF1ZXJ5TmFtZTogJ1NlYXJjaCBEb2N0b3JzIGJ5IExhbmd1YWdlcycsXG4gICAgICBkZXNjcmlwdGlvbjogJ0ZpbmQgZG9jdG9ycyBzcGVha2luZyBzcGVjaWZpYyBsYW5ndWFnZXMnLFxuICAgICAgZXN0aW1hdGVkQ29tcGxleGl0eTogJ08obiknLFxuICAgICAgaW5kZXhSZXF1aXJlbWVudHM6IFtcbiAgICAgICAgJ0luZGV4IG9uOiBsYW5ndWFnZXNTcG9rZW4gKGFycmF5L0pTT04pJyxcbiAgICAgICAgJ0Z1bGwtdGV4dCBzZWFyY2ggaW5kZXggZm9yIGxhbmd1YWdlIHF1ZXJpZXMnXG4gICAgICBdLFxuICAgICAgb3B0aW1pemF0aW9uVGlwczogW1xuICAgICAgICAnVXNlIEdJTiBpbmRleCBmb3IgYXJyYXkvSlNPTiBjb2x1bW5zJyxcbiAgICAgICAgJ0ltcGxlbWVudCBmdWxsLXRleHQgc2VhcmNoIGZvciBsYW5ndWFnZSBxdWVyaWVzJyxcbiAgICAgICAgJ0NvbnNpZGVyIGRlbm9ybWFsaXppbmcgbGFuZ3VhZ2VzIHRvIHNlcGFyYXRlIHRhYmxlJyxcbiAgICAgICAgJ0NhY2hlIGxhbmd1YWdlLWJhc2VkIHNlYXJjaGVzJ1xuICAgICAgXSxcbiAgICAgIGV4cGVjdGVkUGVyZm9ybWFuY2U6IHtcbiAgICAgICAgbWluTXM6IDMwLFxuICAgICAgICBtYXhNczogMzAwLFxuICAgICAgICBhdmdNczogMTAwXG4gICAgICB9XG4gICAgfSk7XG5cbiAgICAvLyBBcHBvaW50bWVudCBxdWVyaWVzXG4gICAgdGhpcy5xdWVyaWVzLnB1c2goe1xuICAgICAgcXVlcnlOYW1lOiAnRmluZCBBcHBvaW50bWVudHMgYnkgRG9jdG9yIGFuZCBEYXRlIFJhbmdlJyxcbiAgICAgIGRlc2NyaXB0aW9uOiAnUmV0cmlldmUgYXBwb2ludG1lbnRzIGZvciBhIGRvY3RvciB3aXRoaW4gZGF0ZSByYW5nZScsXG4gICAgICBlc3RpbWF0ZWRDb21wbGV4aXR5OiAnTyhsb2cgbiknLFxuICAgICAgaW5kZXhSZXF1aXJlbWVudHM6IFtcbiAgICAgICAgJ0NvbXBvc2l0ZSBJbmRleDogKHRoZXJhcGlzdElkLCBzdGFydFRpbWUpJyxcbiAgICAgICAgJ0luZGV4IG9uOiBzdGFydFRpbWUgKGZvciByYW5nZSBxdWVyaWVzKSdcbiAgICAgIF0sXG4gICAgICBvcHRpbWl6YXRpb25UaXBzOiBbXG4gICAgICAgICdDcmVhdGUgY29tcG9zaXRlIGluZGV4IG9uICh0aGVyYXBpc3RJZCwgc3RhcnRUaW1lKScsXG4gICAgICAgICdVc2UgcmFuZ2UgcXVlcnkgb3B0aW1pemF0aW9uJyxcbiAgICAgICAgJ0ltcGxlbWVudCBxdWVyeSByZXN1bHQgY2FjaGluZyBmb3IgY29tbW9uIGRhdGUgcmFuZ2VzJyxcbiAgICAgICAgJ0NvbnNpZGVyIHBhcnRpdGlvbmluZyBieSBkYXRlIGZvciBsYXJnZSBkYXRhc2V0cydcbiAgICAgIF0sXG4gICAgICBleHBlY3RlZFBlcmZvcm1hbmNlOiB7XG4gICAgICAgIG1pbk1zOiAxMCxcbiAgICAgICAgbWF4TXM6IDEwMCxcbiAgICAgICAgYXZnTXM6IDMwXG4gICAgICB9XG4gICAgfSk7XG5cbiAgICB0aGlzLnF1ZXJpZXMucHVzaCh7XG4gICAgICBxdWVyeU5hbWU6ICdDaGVjayBBcHBvaW50bWVudCBDb25mbGljdHMnLFxuICAgICAgZGVzY3JpcHRpb246ICdEZXRlY3Qgc2NoZWR1bGluZyBjb25mbGljdHMgZm9yIGEgdGltZSBzbG90JyxcbiAgICAgIGVzdGltYXRlZENvbXBsZXhpdHk6ICdPKGxvZyBuKScsXG4gICAgICBpbmRleFJlcXVpcmVtZW50czogW1xuICAgICAgICAnQ29tcG9zaXRlIEluZGV4OiAodGhlcmFwaXN0SWQsIHN0YXJ0VGltZSwgZW5kVGltZSknLFxuICAgICAgICAnSW5kZXggb246IHN0YXR1cyAoZm9yIGZpbHRlcmluZyBhY3RpdmUgYXBwb2ludG1lbnRzKSdcbiAgICAgIF0sXG4gICAgICBvcHRpbWl6YXRpb25UaXBzOiBbXG4gICAgICAgICdDcmVhdGUgY29tcG9zaXRlIGluZGV4IG9uICh0aGVyYXBpc3RJZCwgc3RhcnRUaW1lLCBlbmRUaW1lKScsXG4gICAgICAgICdGaWx0ZXIgYnkgc3RhdHVzID0gXCJzY2hlZHVsZWRcIiBvciBcImNvbmZpcm1lZFwiJyxcbiAgICAgICAgJ1VzZSBwcmVwYXJlZCBzdGF0ZW1lbnRzIGZvciBjb25mbGljdCBkZXRlY3Rpb24nLFxuICAgICAgICAnQ29uc2lkZXIgY2FjaGluZyBhdmFpbGFibGUgdGltZSBzbG90cydcbiAgICAgIF0sXG4gICAgICBleHBlY3RlZFBlcmZvcm1hbmNlOiB7XG4gICAgICAgIG1pbk1zOiA1LFxuICAgICAgICBtYXhNczogNTAsXG4gICAgICAgIGF2Z01zOiAxNVxuICAgICAgfVxuICAgIH0pO1xuXG4gICAgLy8gQ2xpbmljYWwgbm90ZXMgcXVlcmllc1xuICAgIHRoaXMucXVlcmllcy5wdXNoKHtcbiAgICAgIHF1ZXJ5TmFtZTogJ0ZpbmQgQ2xpbmljYWwgTm90ZXMgYnkgQ2xpZW50JyxcbiAgICAgIGRlc2NyaXB0aW9uOiAnUmV0cmlldmUgYWxsIGNsaW5pY2FsIG5vdGVzIGZvciBhIHNwZWNpZmljIGNsaWVudCcsXG4gICAgICBlc3RpbWF0ZWRDb21wbGV4aXR5OiAnTyhsb2cgbiknLFxuICAgICAgaW5kZXhSZXF1aXJlbWVudHM6IFtcbiAgICAgICAgJ0NvbXBvc2l0ZSBJbmRleDogKGNsaWVudElkLCBjcmVhdGVkQXQpJyxcbiAgICAgICAgJ0luZGV4IG9uOiBub3RlVHlwZSAoZm9yIGZpbHRlcmluZyknXG4gICAgICBdLFxuICAgICAgb3B0aW1pemF0aW9uVGlwczogW1xuICAgICAgICAnQ3JlYXRlIGNvbXBvc2l0ZSBpbmRleCBvbiAoY2xpZW50SWQsIGNyZWF0ZWRBdCknLFxuICAgICAgICAnSW1wbGVtZW50IHBhZ2luYXRpb24gZm9yIGxhcmdlIG5vdGUgY29sbGVjdGlvbnMnLFxuICAgICAgICAnQWRkIGluZGV4IG9uIG5vdGVUeXBlIGZvciBmaWx0ZXJpbmcnLFxuICAgICAgICAnQ29uc2lkZXIgYXJjaGl2aW5nIG9sZCBub3RlcyB0byBzZXBhcmF0ZSB0YWJsZSdcbiAgICAgIF0sXG4gICAgICBleHBlY3RlZFBlcmZvcm1hbmNlOiB7XG4gICAgICAgIG1pbk1zOiAxNSxcbiAgICAgICAgbWF4TXM6IDE1MCxcbiAgICAgICAgYXZnTXM6IDUwXG4gICAgICB9XG4gICAgfSk7XG5cbiAgICB0aGlzLnF1ZXJpZXMucHVzaCh7XG4gICAgICBxdWVyeU5hbWU6ICdTZWFyY2ggQ2xpbmljYWwgTm90ZXMgYnkgQ29udGVudCcsXG4gICAgICBkZXNjcmlwdGlvbjogJ0Z1bGwtdGV4dCBzZWFyY2ggaW4gY2xpbmljYWwgbm90ZSBjb250ZW50JyxcbiAgICAgIGVzdGltYXRlZENvbXBsZXhpdHk6ICdPKG4pJyxcbiAgICAgIGluZGV4UmVxdWlyZW1lbnRzOiBbXG4gICAgICAgICdGdWxsLXRleHQgc2VhcmNoIGluZGV4IG9uOiBjb250ZW50JyxcbiAgICAgICAgJ0luZGV4IG9uOiBjbGllbnRJZCAoZm9yIGZpbHRlcmluZyknXG4gICAgICBdLFxuICAgICAgb3B0aW1pemF0aW9uVGlwczogW1xuICAgICAgICAnSW1wbGVtZW50IGZ1bGwtdGV4dCBzZWFyY2ggaW5kZXggb24gY29udGVudCcsXG4gICAgICAgICdVc2UgdHJpZ3JhbSBpbmRleCBmb3IgcGFydGlhbCBtYXRjaGluZycsXG4gICAgICAgICdDb21iaW5lIHdpdGggY2xpZW50SWQgZmlsdGVyIGZvciBiZXR0ZXIgcGVyZm9ybWFuY2UnLFxuICAgICAgICAnQ29uc2lkZXIgRWxhc3RpY3NlYXJjaCBmb3IgY29tcGxleCBzZWFyY2ggc2NlbmFyaW9zJ1xuICAgICAgXSxcbiAgICAgIGV4cGVjdGVkUGVyZm9ybWFuY2U6IHtcbiAgICAgICAgbWluTXM6IDUwLFxuICAgICAgICBtYXhNczogNTAwLFxuICAgICAgICBhdmdNczogMjAwXG4gICAgICB9XG4gICAgfSk7XG5cbiAgICAvLyBVc2VyL1Byb2ZpbGUgcXVlcmllc1xuICAgIHRoaXMucXVlcmllcy5wdXNoKHtcbiAgICAgIHF1ZXJ5TmFtZTogJ0ZpbmQgVXNlciB3aXRoIFByb2ZpbGUnLFxuICAgICAgZGVzY3JpcHRpb246ICdSZXRyaWV2ZSB1c2VyIHdpdGggYXNzb2NpYXRlZCBwcm9maWxlICh0aGVyYXBpc3Qgb3IgY2xpZW50KScsXG4gICAgICBlc3RpbWF0ZWRDb21wbGV4aXR5OiAnTygxKScsXG4gICAgICBpbmRleFJlcXVpcmVtZW50czogW1xuICAgICAgICAnUHJpbWFyeSBLZXk6IHVzZXJJZCcsXG4gICAgICAgICdGb3JlaWduIEtleSBJbmRleDogdGhlcmFwaXN0UHJvZmlsZS51c2VySWQgb3IgY2xpZW50UHJvZmlsZS51c2VySWQnXG4gICAgICBdLFxuICAgICAgb3B0aW1pemF0aW9uVGlwczogW1xuICAgICAgICAnVXNlIEpPSU4gd2l0aCBwcm9wZXIgaW5kZXhlcycsXG4gICAgICAgICdFbnN1cmUgZm9yZWlnbiBrZXkgaW5kZXhlcyBleGlzdCcsXG4gICAgICAgICdDb25zaWRlciBlYWdlciBsb2FkaW5nIGZvciBmcmVxdWVudGx5IGFjY2Vzc2VkIHByb2ZpbGVzJyxcbiAgICAgICAgJ0ltcGxlbWVudCBxdWVyeSByZXN1bHQgY2FjaGluZydcbiAgICAgIF0sXG4gICAgICBleHBlY3RlZFBlcmZvcm1hbmNlOiB7XG4gICAgICAgIG1pbk1zOiAxMCxcbiAgICAgICAgbWF4TXM6IDUwLFxuICAgICAgICBhdmdNczogMjBcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIHRoaXMucXVlcmllcy5wdXNoKHtcbiAgICAgIHF1ZXJ5TmFtZTogJ0ZpbmQgQ2xpZW50cyBieSBUaGVyYXBpc3QnLFxuICAgICAgZGVzY3JpcHRpb246ICdSZXRyaWV2ZSBhbGwgY2xpZW50cyBhc3NpZ25lZCB0byBhIHRoZXJhcGlzdCcsXG4gICAgICBlc3RpbWF0ZWRDb21wbGV4aXR5OiAnTyhsb2cgbiknLFxuICAgICAgaW5kZXhSZXF1aXJlbWVudHM6IFtcbiAgICAgICAgJ0luZGV4IG9uOiBjbGllbnRQcm9maWxlLmFzc2lnbmVkVGhlcmFwaXN0SWQnLFxuICAgICAgICAnQ29tcG9zaXRlIEluZGV4OiAoYXNzaWduZWRUaGVyYXBpc3RJZCwgaXNBY3RpdmUpJ1xuICAgICAgXSxcbiAgICAgIG9wdGltaXphdGlvblRpcHM6IFtcbiAgICAgICAgJ0NyZWF0ZSBpbmRleCBvbiBhc3NpZ25lZFRoZXJhcGlzdElkJyxcbiAgICAgICAgJ1VzZSBjb21wb3NpdGUgaW5kZXggZm9yIGFjdGl2ZSBjbGllbnRzJyxcbiAgICAgICAgJ0ltcGxlbWVudCBwYWdpbmF0aW9uIGZvciBsYXJnZSBjbGllbnQgbGlzdHMnLFxuICAgICAgICAnQ2FjaGUgdGhlcmFwaXN0LWNsaWVudCByZWxhdGlvbnNoaXBzJ1xuICAgICAgXSxcbiAgICAgIGV4cGVjdGVkUGVyZm9ybWFuY2U6IHtcbiAgICAgICAgbWluTXM6IDIwLFxuICAgICAgICBtYXhNczogMjAwLFxuICAgICAgICBhdmdNczogNjBcbiAgICAgIH1cbiAgICB9KTtcbiAgfVxuXG4gIGdlbmVyYXRlUmVwb3J0KCk6IE9wdGltaXphdGlvblJlcG9ydCB7XG4gICAgY29uc3QgcmVjb21tZW5kYXRpb25zID0gdGhpcy5nZW5lcmF0ZVJlY29tbWVuZGF0aW9ucygpO1xuICAgIGNvbnN0IGluZGV4aW5nU3RyYXRlZ3kgPSB0aGlzLmdlbmVyYXRlSW5kZXhpbmdTdHJhdGVneSgpO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpLFxuICAgICAgcXVlcmllczogdGhpcy5xdWVyaWVzLFxuICAgICAgcmVjb21tZW5kYXRpb25zLFxuICAgICAgaW5kZXhpbmdTdHJhdGVneVxuICAgIH07XG4gIH1cblxuICBwcml2YXRlIGdlbmVyYXRlUmVjb21tZW5kYXRpb25zKCk6IHN0cmluZ1tdIHtcbiAgICByZXR1cm4gW1xuICAgICAgJzEuIFBSSU1BUlkgSU5ERVhFUzogRW5zdXJlIGFsbCBwcmltYXJ5IGtleXMgaGF2ZSBpbmRleGVzIChhdXRvbWF0aWNhbGx5IGNyZWF0ZWQpJyxcbiAgICAgICcyLiBGT1JFSUdOIEtFWVM6IENyZWF0ZSBpbmRleGVzIG9uIGFsbCBmb3JlaWduIGtleSBjb2x1bW5zIGZvciBKT0lOIHBlcmZvcm1hbmNlJyxcbiAgICAgICczLiBTRUFSQ0ggQ09MVU1OUzogSW5kZXggY29sdW1ucyB1c2VkIGluIFdIRVJFIGNsYXVzZXMgKHNwZWNpYWxpemF0aW9uLCBzdGF0dXMsIGV0Yy4pJyxcbiAgICAgICc0LiBTT1JUIENPTFVNTlM6IEluZGV4IGNvbHVtbnMgdXNlZCBpbiBPUkRFUiBCWSAoY3JlYXRlZEF0LCBzdGFydFRpbWUsIGV0Yy4pJyxcbiAgICAgICc1LiBDT01QT1NJVEUgSU5ERVhFUzogQ3JlYXRlIGNvbXBvc2l0ZSBpbmRleGVzIGZvciBjb21tb24gZmlsdGVyICsgc29ydCBjb21iaW5hdGlvbnMnLFxuICAgICAgJzYuIFJBTkdFIFFVRVJJRVM6IFVzZSBCLXRyZWUgaW5kZXhlcyBmb3IgcmFuZ2UgcXVlcmllcyAoZGF0ZSByYW5nZXMsIHRpbWUgc2xvdHMpJyxcbiAgICAgICc3LiBBUlJBWS9KU09OOiBVc2UgR0lOIGluZGV4ZXMgZm9yIGFycmF5IGFuZCBKU09OIGNvbHVtbnMgKGxhbmd1YWdlcywgc3BlY2lhbHRpZXMpJyxcbiAgICAgICc4LiBGVUxMLVRFWFQ6IEltcGxlbWVudCBmdWxsLXRleHQgc2VhcmNoIGluZGV4ZXMgZm9yIGNvbnRlbnQgc2VhcmNoIChjbGluaWNhbCBub3RlcyknLFxuICAgICAgJzkuIFBBUlRJVElPTklORzogQ29uc2lkZXIgdGFibGUgcGFydGl0aW9uaW5nIGJ5IGRhdGUgZm9yIHZlcnkgbGFyZ2UgdGFibGVzJyxcbiAgICAgICcxMC4gU1RBVElTVElDUzogUmVndWxhcmx5IHVwZGF0ZSB0YWJsZSBzdGF0aXN0aWNzIGZvciBxdWVyeSBvcHRpbWl6ZXInLFxuICAgICAgJzExLiBRVUVSWSBQTEFOUzogQW5hbHl6ZSBFWFBMQUlOIHBsYW5zIGZvciBzbG93IHF1ZXJpZXMnLFxuICAgICAgJzEyLiBDQUNISU5HOiBJbXBsZW1lbnQgYXBwbGljYXRpb24tbGV2ZWwgY2FjaGluZyBmb3IgZnJlcXVlbnRseSBhY2Nlc3NlZCBkYXRhJyxcbiAgICAgICcxMy4gQ09OTkVDVElPTiBQT09MSU5HOiBVc2UgUkRTIFByb3h5IGZvciBlZmZpY2llbnQgY29ubmVjdGlvbiBtYW5hZ2VtZW50JyxcbiAgICAgICcxNC4gTU9OSVRPUklORzogTW9uaXRvciBzbG93IHF1ZXJ5IGxvZ3MgYW5kIHF1ZXJ5IHBlcmZvcm1hbmNlIG1ldHJpY3MnXG4gICAgXTtcbiAgfVxuXG4gIHByaXZhdGUgZ2VuZXJhdGVJbmRleGluZ1N0cmF0ZWd5KCk6IHN0cmluZyB7XG4gICAgcmV0dXJuIGBcblJFQ09NTUVOREVEIElOREVYSU5HIFNUUkFURUdZIEZPUiBCRURST0NLSEVBTFRIIFNDSEVNQTpcblxuMS4gVVNFUlMgVEFCTEU6XG4gICAtIFBSSU1BUlk6IGlkIChhdXRvbWF0aWMpXG4gICAtIFNFQVJDSDogZW1haWwgKHVuaXF1ZSksIHJvbGUsIG9yZ2FuaXphdGlvbklkXG4gICAtIENPTVBPU0lURTogKG9yZ2FuaXphdGlvbklkLCByb2xlLCBpc0FjdGl2ZSlcblxuMi4gVEhFUkFQSVNUX1BST0ZJTEVTIFRBQkxFOlxuICAgLSBQUklNQVJZOiBpZCAoYXV0b21hdGljKVxuICAgLSBGT1JFSUdOOiB1c2VySWQgKGZvciBKT0lOIHdpdGggdXNlcnMpXG4gICAtIFNFQVJDSDogc3BlY2lhbGl6YXRpb24sIGxhbmd1YWdlcyAoR0lOIGluZGV4IGZvciBhcnJheSlcbiAgIC0gQ09NUE9TSVRFOiAodXNlcklkLCBpc0FjdGl2ZSlcblxuMy4gQ0xJRU5UX1BST0ZJTEVTIFRBQkxFOlxuICAgLSBQUklNQVJZOiBpZCAoYXV0b21hdGljKVxuICAgLSBGT1JFSUdOOiB1c2VySWQsIGFzc2lnbmVkVGhlcmFwaXN0SWRcbiAgIC0gU0VBUkNIOiBhc3NpZ25lZFRoZXJhcGlzdElkLCBtZWRpY2FsSGlzdG9yeVN0YXR1c1xuICAgLSBDT01QT1NJVEU6IChhc3NpZ25lZFRoZXJhcGlzdElkLCBpc0FjdGl2ZSlcblxuNC4gQVBQT0lOVE1FTlRTIFRBQkxFOlxuICAgLSBQUklNQVJZOiBpZCAoYXV0b21hdGljKVxuICAgLSBGT1JFSUdOOiB0aGVyYXBpc3RJZCwgY2xpZW50SWRcbiAgIC0gU0VBUkNIOiBzdGF0dXMsIGFwcG9pbnRtZW50VHlwZVxuICAgLSBSQU5HRTogc3RhcnRUaW1lLCBlbmRUaW1lXG4gICAtIENPTVBPU0lURTogKHRoZXJhcGlzdElkLCBzdGFydFRpbWUsIGVuZFRpbWUpXG4gICAtIENPTVBPU0lURTogKGNsaWVudElkLCBzdGFydFRpbWUpXG4gICAtIENPTVBPU0lURTogKHN0YXR1cywgc3RhcnRUaW1lKVxuXG41LiBDTElOSUNBTF9OT1RFUyBUQUJMRTpcbiAgIC0gUFJJTUFSWTogaWQgKGF1dG9tYXRpYylcbiAgIC0gRk9SRUlHTjogY2xpZW50SWQsIHRoZXJhcGlzdElkXG4gICAtIFNFQVJDSDogbm90ZVR5cGUsIHN0YXR1c1xuICAgLSBGVUxMLVRFWFQ6IGNvbnRlbnQgKGZvciBzZWFyY2gpXG4gICAtIENPTVBPU0lURTogKGNsaWVudElkLCBjcmVhdGVkQXQpXG4gICAtIENPTVBPU0lURTogKHRoZXJhcGlzdElkLCBjcmVhdGVkQXQpXG5cbjYuIE9SR0FOSVpBVElPTlMgVEFCTEU6XG4gICAtIFBSSU1BUlk6IGlkIChhdXRvbWF0aWMpXG4gICAtIFNFQVJDSDogbmFtZSwgc3RhdHVzXG5cblBFUkZPUk1BTkNFIFRBUkdFVFM6XG4tIFNpbmdsZSByZWNvcmQgbG9va3VwOiA8IDEwbXNcbi0gTGlzdCB3aXRoIHBhZ2luYXRpb246IDwgMTAwbXNcbi0gQ29tcGxleCBzZWFyY2g6IDwgMjAwbXNcbi0gQ29uY3VycmVudCBvcGVyYXRpb25zICgyMCBwYXJhbGxlbCk6IDwgNTAwbXNcbi0gRGF0YSBjb25zaXN0ZW5jeSAod3JpdGUtcmVhZCk6IDwgNTBtc1xuICAgIGA7XG4gIH1cblxuICBwcmludFJlcG9ydChyZXBvcnQ6IE9wdGltaXphdGlvblJlcG9ydCk6IHZvaWQge1xuICAgIGNvbnNvbGUubG9nKCdcXG4nICsgJz0nLnJlcGVhdCg4MCkpO1xuICAgIGNvbnNvbGUubG9nKCfwn5SNIFFVRVJZIE9QVElNSVpBVElPTiBBTkFMWVNJUyBSRVBPUlQnKTtcbiAgICBjb25zb2xlLmxvZygnPScucmVwZWF0KDgwKSk7XG4gICAgY29uc29sZS5sb2coYEdlbmVyYXRlZDogJHtyZXBvcnQudGltZXN0YW1wfVxcbmApO1xuXG4gICAgY29uc29sZS5sb2coJ/Cfk4ogUVVFUlkgQU5BTFlTSVM6XFxuJyk7XG4gICAgZm9yIChjb25zdCBxdWVyeSBvZiByZXBvcnQucXVlcmllcykge1xuICAgICAgY29uc29sZS5sb2coYFF1ZXJ5OiAke3F1ZXJ5LnF1ZXJ5TmFtZX1gKTtcbiAgICAgIGNvbnNvbGUubG9nKGAgIERlc2NyaXB0aW9uOiAke3F1ZXJ5LmRlc2NyaXB0aW9ufWApO1xuICAgICAgY29uc29sZS5sb2coYCAgQ29tcGxleGl0eTogJHtxdWVyeS5lc3RpbWF0ZWRDb21wbGV4aXR5fWApO1xuICAgICAgY29uc29sZS5sb2coYCAgRXhwZWN0ZWQgUGVyZm9ybWFuY2U6ICR7cXVlcnkuZXhwZWN0ZWRQZXJmb3JtYW5jZS5taW5Nc30tJHtxdWVyeS5leHBlY3RlZFBlcmZvcm1hbmNlLm1heE1zfW1zIChhdmc6ICR7cXVlcnkuZXhwZWN0ZWRQZXJmb3JtYW5jZS5hdmdNc31tcylgKTtcbiAgICAgIGNvbnNvbGUubG9nKGAgIEluZGV4IFJlcXVpcmVtZW50czpgKTtcbiAgICAgIGZvciAoY29uc3QgaW5kZXggb2YgcXVlcnkuaW5kZXhSZXF1aXJlbWVudHMpIHtcbiAgICAgICAgY29uc29sZS5sb2coYCAgICAtICR7aW5kZXh9YCk7XG4gICAgICB9XG4gICAgICBjb25zb2xlLmxvZyhgICBPcHRpbWl6YXRpb24gVGlwczpgKTtcbiAgICAgIGZvciAoY29uc3QgdGlwIG9mIHF1ZXJ5Lm9wdGltaXphdGlvblRpcHMpIHtcbiAgICAgICAgY29uc29sZS5sb2coYCAgICAtICR7dGlwfWApO1xuICAgICAgfVxuICAgICAgY29uc29sZS5sb2coKTtcbiAgICB9XG5cbiAgICBjb25zb2xlLmxvZygnXFxu8J+TiyBSRUNPTU1FTkRBVElPTlM6XFxuJyk7XG4gICAgZm9yIChjb25zdCByZWMgb2YgcmVwb3J0LnJlY29tbWVuZGF0aW9ucykge1xuICAgICAgY29uc29sZS5sb2coYCAgJHtyZWN9YCk7XG4gICAgfVxuXG4gICAgY29uc29sZS5sb2coJ1xcbicgKyByZXBvcnQuaW5kZXhpbmdTdHJhdGVneSk7XG5cbiAgICBjb25zb2xlLmxvZygnXFxuJyArICc9Jy5yZXBlYXQoODApKTtcbiAgICBjb25zb2xlLmxvZygn4pyFIFF1ZXJ5IE9wdGltaXphdGlvbiBBbmFseXNpcyBDb21wbGV0ZScpO1xuICAgIGNvbnNvbGUubG9nKCc9Jy5yZXBlYXQoODApKTtcbiAgfVxufVxuXG4vLyBSdW4gYW5hbHlzaXMgaWYgZXhlY3V0ZWQgZGlyZWN0bHlcbmlmIChyZXF1aXJlLm1haW4gPT09IG1vZHVsZSkge1xuICBjb25zdCBhbmFseXNpcyA9IG5ldyBRdWVyeU9wdGltaXphdGlvbkFuYWx5c2lzKCk7XG4gIGNvbnN0IHJlcG9ydCA9IGFuYWx5c2lzLmdlbmVyYXRlUmVwb3J0KCk7XG4gIGFuYWx5c2lzLnByaW50UmVwb3J0KHJlcG9ydCk7XG59XG5cbmV4cG9ydCBkZWZhdWx0IFF1ZXJ5T3B0aW1pemF0aW9uQW5hbHlzaXM7XG4iXX0=
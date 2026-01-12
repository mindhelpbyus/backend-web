#!/bin/bash

# CloudWatch Monitoring and Alerting Setup Script
# This script sets up CloudWatch dashboards, metrics, and alarms for production monitoring

set -e

# Configuration
REGION=${AWS_REGION:-us-east-1}
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
SNS_CRITICAL_TOPIC="arn:aws:sns:${REGION}:${ACCOUNT_ID}:bedrockhealth-critical"
SNS_WARNINGS_TOPIC="arn:aws:sns:${REGION}:${ACCOUNT_ID}:bedrockhealth-warnings"
RDS_INSTANCE="bedrockhealth-prod"
RDS_PROXY="bedrockhealth-proxy"

echo "Setting up CloudWatch monitoring and alerting..."
echo "Region: $REGION"
echo "Account: $ACCOUNT_ID"

# Create SNS topics if they don't exist
echo "Creating SNS topics..."
aws sns create-topic --name bedrockhealth-critical --region $REGION 2>/dev/null || true
aws sns create-topic --name bedrockhealth-warnings --region $REGION 2>/dev/null || true

# Subscribe to SNS topics (replace with actual email)
echo "Note: Subscribe to SNS topics for alerts:"
echo "  Critical: $SNS_CRITICAL_TOPIC"
echo "  Warnings: $SNS_WARNINGS_TOPIC"

# Create CloudWatch Dashboard
echo "Creating CloudWatch dashboard..."
aws cloudwatch put-dashboard \
  --dashboard-name BedrockHealthProduction \
  --dashboard-body '{
    "widgets": [
      {
        "type": "metric",
        "properties": {
          "metrics": [
            ["AWS/Lambda", "Invocations", {"stat": "Sum"}],
            ["AWS/Lambda", "Errors", {"stat": "Sum"}],
            ["AWS/Lambda", "Duration", {"stat": "Average"}],
            ["AWS/RDS", "CPUUtilization", {"stat": "Average"}],
            ["AWS/RDS", "DatabaseConnections", {"stat": "Average"}]
          ],
          "period": 60,
          "stat": "Average",
          "region": "'$REGION'",
          "title": "System Health Overview",
          "yAxis": {"left": {"min": 0}}
        }
      },
      {
        "type": "metric",
        "properties": {
          "metrics": [
            ["AWS/Lambda", "Errors", {"stat": "Sum"}],
            ["AWS/Lambda", "Throttles", {"stat": "Sum"}]
          ],
          "period": 60,
          "stat": "Sum",
          "region": "'$REGION'",
          "title": "Lambda Error Rate"
        }
      },
      {
        "type": "metric",
        "properties": {
          "metrics": [
            ["AWS/RDS", "ReadLatency", {"stat": "Average"}],
            ["AWS/RDS", "WriteLatency", {"stat": "Average"}]
          ],
          "period": 60,
          "stat": "Average",
          "region": "'$REGION'",
          "title": "Database Latency (ms)"
        }
      },
      {
        "type": "metric",
        "properties": {
          "metrics": [
            ["AWS/Lambda", "Duration", {"stat": "p99"}],
            ["AWS/Lambda", "Duration", {"stat": "p95"}],
            ["AWS/Lambda", "Duration", {"stat": "Average"}]
          ],
          "period": 60,
          "stat": "Average",
          "region": "'$REGION'",
          "title": "API Latency Distribution (ms)"
        }
      },
      {
        "type": "metric",
        "properties": {
          "metrics": [
            ["AWS/RDS", "CPUUtilization", {"stat": "Average"}],
            ["AWS/RDS", "DatabaseConnections", {"stat": "Average"}],
            ["AWS/RDS", "FreeableMemory", {"stat": "Average"}]
          ],
          "period": 60,
          "stat": "Average",
          "region": "'$REGION'",
          "title": "RDS Resource Utilization"
        }
      },
      {
        "type": "log",
        "properties": {
          "query": "fields @timestamp, @message, @duration | filter @message like /error/i | stats count() as error_count",
          "region": "'$REGION'",
          "title": "Recent Errors"
        }
      }
    ]
  }' \
  --region $REGION

echo "Dashboard created successfully"

# Create Critical Alarms
echo "Creating critical alarms..."

# High Error Rate
aws cloudwatch put-metric-alarm \
  --alarm-name bedrockhealth-high-error-rate \
  --alarm-description "Alert when Lambda error rate exceeds 5%" \
  --metric-name Errors \
  --namespace AWS/Lambda \
  --statistic Sum \
  --period 300 \
  --threshold 50 \
  --comparison-operator GreaterThanThreshold \
  --evaluation-periods 2 \
  --alarm-actions $SNS_CRITICAL_TOPIC \
  --region $REGION

# High Latency
aws cloudwatch put-metric-alarm \
  --alarm-name bedrockhealth-high-latency \
  --alarm-description "Alert when p99 latency exceeds 500ms" \
  --metric-name Duration \
  --namespace AWS/Lambda \
  --statistic p99 \
  --period 300 \
  --threshold 500 \
  --comparison-operator GreaterThanThreshold \
  --evaluation-periods 2 \
  --alarm-actions $SNS_CRITICAL_TOPIC \
  --region $REGION

# Database Connection Pool Exhaustion
aws cloudwatch put-metric-alarm \
  --alarm-name bedrockhealth-db-connection-exhaustion \
  --alarm-description "Alert when database connections exceed 80" \
  --metric-name DatabaseConnections \
  --namespace AWS/RDS \
  --dimensions Name=DBInstanceIdentifier,Value=$RDS_INSTANCE \
  --statistic Average \
  --period 300 \
  --threshold 80 \
  --comparison-operator GreaterThanThreshold \
  --evaluation-periods 1 \
  --alarm-actions $SNS_CRITICAL_TOPIC \
  --region $REGION

# RDS CPU Utilization
aws cloudwatch put-metric-alarm \
  --alarm-name bedrockhealth-rds-high-cpu \
  --alarm-description "Alert when RDS CPU exceeds 80%" \
  --metric-name CPUUtilization \
  --namespace AWS/RDS \
  --dimensions Name=DBInstanceIdentifier,Value=$RDS_INSTANCE \
  --statistic Average \
  --period 300 \
  --threshold 80 \
  --comparison-operator GreaterThanThreshold \
  --evaluation-periods 2 \
  --alarm-actions $SNS_CRITICAL_TOPIC \
  --region $REGION

# RDS Storage Space
aws cloudwatch put-metric-alarm \
  --alarm-name bedrockhealth-rds-low-storage \
  --alarm-description "Alert when RDS free storage is below 10GB" \
  --metric-name FreeStorageSpace \
  --namespace AWS/RDS \
  --dimensions Name=DBInstanceIdentifier,Value=$RDS_INSTANCE \
  --statistic Average \
  --period 300 \
  --threshold 10737418240 \
  --comparison-operator LessThanThreshold \
  --evaluation-periods 1 \
  --alarm-actions $SNS_CRITICAL_TOPIC \
  --region $REGION

echo "Critical alarms created successfully"

# Create Warning Alarms
echo "Creating warning alarms..."

# Elevated Error Rate
aws cloudwatch put-metric-alarm \
  --alarm-name bedrockhealth-elevated-error-rate \
  --alarm-description "Alert when Lambda error rate exceeds 1%" \
  --metric-name Errors \
  --namespace AWS/Lambda \
  --statistic Sum \
  --period 300 \
  --threshold 10 \
  --comparison-operator GreaterThanThreshold \
  --evaluation-periods 3 \
  --alarm-actions $SNS_WARNINGS_TOPIC \
  --region $REGION

# Elevated Latency
aws cloudwatch put-metric-alarm \
  --alarm-name bedrockhealth-elevated-latency \
  --alarm-description "Alert when p95 latency exceeds 300ms" \
  --metric-name Duration \
  --namespace AWS/Lambda \
  --statistic p95 \
  --period 300 \
  --threshold 300 \
  --comparison-operator GreaterThanThreshold \
  --evaluation-periods 3 \
  --alarm-actions $SNS_WARNINGS_TOPIC \
  --region $REGION

# RDS CPU Utilization Warning
aws cloudwatch put-metric-alarm \
  --alarm-name bedrockhealth-rds-cpu-warning \
  --alarm-description "Alert when RDS CPU exceeds 60%" \
  --metric-name CPUUtilization \
  --namespace AWS/RDS \
  --dimensions Name=DBInstanceIdentifier,Value=$RDS_INSTANCE \
  --statistic Average \
  --period 300 \
  --threshold 60 \
  --comparison-operator GreaterThanThreshold \
  --evaluation-periods 3 \
  --alarm-actions $SNS_WARNINGS_TOPIC \
  --region $REGION

# Database Connections Warning
aws cloudwatch put-metric-alarm \
  --alarm-name bedrockhealth-db-connections-warning \
  --alarm-description "Alert when database connections exceed 60" \
  --metric-name DatabaseConnections \
  --namespace AWS/RDS \
  --dimensions Name=DBInstanceIdentifier,Value=$RDS_INSTANCE \
  --statistic Average \
  --period 300 \
  --threshold 60 \
  --comparison-operator GreaterThanThreshold \
  --evaluation-periods 2 \
  --alarm-actions $SNS_WARNINGS_TOPIC \
  --region $REGION

echo "Warning alarms created successfully"

# Create Log Groups and Metric Filters
echo "Creating log groups and metric filters..."

# Create log group for database operations
aws logs create-log-group \
  --log-group-name /bedrockhealth/database-operations \
  --region $REGION 2>/dev/null || true

# Create metric filter for database errors
aws logs put-metric-filter \
  --log-group-name /bedrockhealth/database-operations \
  --filter-name DatabaseErrors \
  --filter-pattern "[time, request_id, level = ERROR*, ...]" \
  --metric-transformations metricName=DatabaseErrors,metricNamespace=BedrockHealth/Database,metricValue=1 \
  --region $REGION

# Create log group for API operations
aws logs create-log-group \
  --log-group-name /bedrockhealth/api-operations \
  --region $REGION 2>/dev/null || true

# Create metric filter for API errors
aws logs put-metric-filter \
  --log-group-name /bedrockhealth/api-operations \
  --filter-name APIErrors \
  --filter-pattern "[time, request_id, level = ERROR*, ...]" \
  --metric-transformations metricName=APIErrors,metricNamespace=BedrockHealth/API,metricValue=1 \
  --region $REGION

echo "Log groups and metric filters created successfully"

# Create Log Insights Queries
echo "Creating CloudWatch Insights queries..."

cat > /tmp/log-insights-queries.json << 'EOF'
{
  "queries": [
    {
      "name": "Error Rate by Endpoint",
      "query": "fields @timestamp, @message, endpoint, statusCode | filter statusCode >= 400 | stats count() as error_count by endpoint | sort error_count desc"
    },
    {
      "name": "Latency Distribution",
      "query": "fields @timestamp, @duration | stats pct(@duration, 50) as p50, pct(@duration, 95) as p95, pct(@duration, 99) as p99"
    },
    {
      "name": "Database Operation Performance",
      "query": "fields @timestamp, operation, duration, success | filter ispresent(operation) | stats avg(duration) as avg_duration, max(duration) as max_duration, count() as count by operation | sort avg_duration desc"
    },
    {
      "name": "Transformation Errors",
      "query": "fields @timestamp, @message, transformationType | filter @message like /transformation error/i | stats count() as error_count by transformationType"
    },
    {
      "name": "Connection Pool Issues",
      "query": "fields @timestamp, @message | filter @message like /connection pool|connection timeout|connection refused/i | stats count() as issue_count"
    }
  ]
}
EOF

echo "Log Insights queries saved to /tmp/log-insights-queries.json"

# Summary
echo ""
echo "=========================================="
echo "CloudWatch Monitoring Setup Complete"
echo "=========================================="
echo ""
echo "Dashboard: https://console.aws.amazon.com/cloudwatch/home?region=$REGION#dashboards:name=BedrockHealthProduction"
echo ""
echo "Critical Alarms:"
echo "  - bedrockhealth-high-error-rate"
echo "  - bedrockhealth-high-latency"
echo "  - bedrockhealth-db-connection-exhaustion"
echo "  - bedrockhealth-rds-high-cpu"
echo "  - bedrockhealth-rds-low-storage"
echo ""
echo "Warning Alarms:"
echo "  - bedrockhealth-elevated-error-rate"
echo "  - bedrockhealth-elevated-latency"
echo "  - bedrockhealth-rds-cpu-warning"
echo "  - bedrockhealth-db-connections-warning"
echo ""
echo "Next Steps:"
echo "  1. Subscribe to SNS topics for alerts"
echo "  2. Configure PagerDuty integration"
echo "  3. Test alarms with sample data"
echo "  4. Review dashboard and adjust thresholds as needed"
echo ""

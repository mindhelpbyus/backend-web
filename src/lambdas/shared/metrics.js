/**
 * Shared Metrics Module
 * Provides CloudWatch metrics publishing functionality
 */

const { PutMetricDataCommand } = require('@aws-sdk/client-cloudwatch');
const { getCloudWatchClient } = require('./aws-clients');
const { config } = require('./config');

/**
 * Publish CloudWatch metric
 * 
 * @param {string} metricName - Name of the metric
 * @param {number} value - Metric value
 * @param {object} dimensions - Additional dimensions (key-value pairs)
 * @returns {Promise<void>}
 */
async function publishMetric(metricName, value, dimensions = {}) {
  try {
    const cloudwatchClient = getCloudWatchClient();
    
    const metricData = {
      MetricName: metricName,
      Value: value,
      Unit: 'Count',
      Timestamp: new Date(),
      Dimensions: [
        {
          Name: 'Environment',
          Value: config.environment,
        },
        ...Object.entries(dimensions).map(([name, value]) => ({
          Name: name,
          Value: String(value),
        })),
      ],
    };
    
    await cloudwatchClient.send(new PutMetricDataCommand({
      Namespace: config.cloudWatch.namespace,
      MetricData: [metricData],
    }));
  } catch (error) {
    console.error('Error publishing metric:', {
      metricName,
      error: error.message,
    });
    // Don't throw - metrics are non-critical
  }
}

/**
 * Publish multiple metrics at once
 * 
 * @param {Array<{name: string, value: number, dimensions?: object}>} metrics - Array of metrics
 * @returns {Promise<void>}
 */
async function publishMetrics(metrics) {
  try {
    const cloudwatchClient = getCloudWatchClient();
    
    const metricData = metrics.map(metric => ({
      MetricName: metric.name,
      Value: metric.value,
      Unit: 'Count',
      Timestamp: new Date(),
      Dimensions: [
        {
          Name: 'Environment',
          Value: config.environment,
        },
        ...Object.entries(metric.dimensions || {}).map(([name, value]) => ({
          Name: name,
          Value: String(value),
        })),
      ],
    }));
    
    await cloudwatchClient.send(new PutMetricDataCommand({
      Namespace: config.cloudWatch.namespace,
      MetricData: metricData,
    }));
  } catch (error) {
    console.error('Error publishing metrics:', {
      count: metrics.length,
      error: error.message,
    });
    // Don't throw - metrics are non-critical
  }
}

module.exports = {
  publishMetric,
  publishMetrics,
};

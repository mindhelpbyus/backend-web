# RDS Instance Selection Guide

## Current Configuration

The CDK template currently uses:

```python
instance_type=ec2.InstanceType.of(
    ec2.InstanceClass.BURSTABLE3,
    ec2.InstanceSize.MEDIUM  # db.t3.medium
)
```

**Instance Type**: `db.t3.medium`

---

## Instance Specifications

### db.t3.medium Specs
- **vCPUs**: 2
- **Memory**: 4 GB RAM
- **Network Performance**: Up to 5 Gigabit
- **EBS Bandwidth**: Up to 2,085 Mbps
- **Max Connections**: ~400 (PostgreSQL default formula: (RAM in MB / 9) - 10)
- **Baseline CPU Performance**: 20% per vCPU
- **CPU Credits**: Burstable to 100% when needed
- **Cost**: ~$60-70/month (us-east-1, Multi-AZ)

---

## Why db.t3.medium Was Chosen

### 1. **Burstable Performance (T3 Class)**
- **Cost-Effective**: T3 instances are 20-40% cheaper than comparable M-class instances
- **CPU Credits**: Accumulate credits during low usage, burst during high traffic
- **Ideal for**: Applications with variable workloads (typical for healthcare apps)
- **Baseline**: 20% CPU per vCPU is sufficient for most CRUD operations

### 2. **Right-Sized for Initial Deployment**
- **Medium Size**: Balances cost and performance
- **4 GB RAM**: Adequate for:
  - PostgreSQL shared buffers (typically 25% of RAM = 1 GB)
  - Connection pooling via RDS Proxy
  - Query caching
  - 10-50 concurrent users comfortably

### 3. **Multi-AZ Configuration**
- **High Availability**: Automatic failover to standby in another AZ
- **Durability**: Synchronous replication to standby
- **Maintenance**: Zero-downtime patching and upgrades
- **Cost**: 2x the single-AZ price (worth it for production)

### 4. **Storage Autoscaling**
- **Initial**: 20 GB (sufficient for initial data)
- **Max**: 100 GB (automatic scaling as data grows)
- **No Downtime**: Scaling happens automatically
- **Cost**: Pay only for what you use (~$0.115/GB-month)

---

## How to Choose the Right Instance Type

### Decision Matrix

| Workload Characteristic | Recommended Instance Class | Size Range |
|------------------------|---------------------------|------------|
| Development/Testing | T3 (Burstable) | micro, small |
| Low-traffic production (<100 users) | T3 (Burstable) | small, medium |
| Medium-traffic production (100-500 users) | T3 or M6g (General Purpose) | medium, large |
| High-traffic production (500-2000 users) | M6g (General Purpose) | large, xlarge |
| Very high traffic (2000+ users) | M6g or R6g (Memory Optimized) | xlarge, 2xlarge+ |
| Analytics/Reporting heavy | R6g (Memory Optimized) | large+ |
| Consistent high CPU usage | M6g (General Purpose) | medium+ |

### Instance Classes Explained

#### T3 - Burstable Performance
- **Best for**: Variable workloads, dev/test, small-medium production
- **Pros**: Cost-effective, good for most use cases
- **Cons**: CPU throttling if credits exhausted
- **Examples**: db.t3.micro, db.t3.small, db.t3.medium, db.t3.large

#### M6g - General Purpose (ARM-based Graviton2)
- **Best for**: Consistent workloads, medium-large production
- **Pros**: 40% better price/performance than M5, consistent CPU
- **Cons**: More expensive than T3
- **Examples**: db.m6g.large, db.m6g.xlarge, db.m6g.2xlarge

#### R6g - Memory Optimized (ARM-based Graviton2)
- **Best for**: Memory-intensive workloads, large datasets, caching
- **Pros**: More RAM per vCPU, better for complex queries
- **Cons**: Most expensive option
- **Examples**: db.r6g.large, db.r6g.xlarge, db.r6g.2xlarge

---

## Sizing Recommendations for This Application

### Based on Prisma Schema Analysis

Your application has:
- **7 main tables**: Organization, User, TherapistProfile, ClientProfile, Appointment, ClinicalNote, Review
- **Expected data volume**: 
  - 100-500 therapists
  - 1,000-10,000 clients
  - 10,000-100,000 appointments/year
  - 10,000-100,000 clinical notes/year

### Recommended Instances by Stage

#### Development/Staging
```python
instance_type=ec2.InstanceType.of(
    ec2.InstanceClass.BURSTABLE3,
    ec2.InstanceSize.SMALL  # db.t3.small
)
# Cost: ~$30/month (Multi-AZ)
# Specs: 2 vCPU, 2 GB RAM
# Good for: <10 concurrent users, testing
```

#### Production (Current - Good Choice)
```python
instance_type=ec2.InstanceType.of(
    ec2.InstanceClass.BURSTABLE3,
    ec2.InstanceSize.MEDIUM  # db.t3.medium
)
# Cost: ~$60-70/month (Multi-AZ)
# Specs: 2 vCPU, 4 GB RAM
# Good for: 50-200 concurrent users
```

#### Production (High Traffic)
```python
instance_type=ec2.InstanceType.of(
    ec2.InstanceClass.BURSTABLE3,
    ec2.InstanceSize.LARGE  # db.t3.large
)
# Cost: ~$120-140/month (Multi-AZ)
# Specs: 2 vCPU, 8 GB RAM
# Good for: 200-500 concurrent users
```

#### Production (Very High Traffic)
```python
instance_type=ec2.InstanceType.of(
    ec2.InstanceClass.MEMORY6_GRAVITON,  # M6g
    ec2.InstanceSize.LARGE  # db.m6g.large
)
# Cost: ~$180-200/month (Multi-AZ)
# Specs: 2 vCPU, 8 GB RAM, consistent performance
# Good for: 500-1000 concurrent users
```

---

## How to Change Instance Type

### Option 1: Update CDK Code (Recommended)

```python
# In backend_stack.py, find the RDS instance definition and change:

# For development
instance_type=ec2.InstanceType.of(
    ec2.InstanceClass.BURSTABLE3,
    ec2.InstanceSize.SMALL
)

# For production with consistent traffic
instance_type=ec2.InstanceType.of(
    ec2.InstanceClass.MEMORY6_GRAVITON,
    ec2.InstanceSize.LARGE
)

# Then deploy
cdk deploy
```

### Option 2: AWS Console (Quick Change)

1. Go to RDS Console
2. Select your database instance
3. Click "Modify"
4. Change "DB instance class"
5. Choose "Apply immediately" or "During maintenance window"
6. Confirm changes

**Note**: Changing instance type requires a brief downtime (5-10 minutes) unless using blue/green deployment.

### Option 3: AWS CLI

```bash
aws rds modify-db-instance \
    --db-instance-identifier telehealth-rds \
    --db-instance-class db.t3.large \
    --apply-immediately
```

---

## Performance Monitoring

### Key Metrics to Watch

1. **CPU Utilization**
   - **Target**: <70% average
   - **Action if >80%**: Consider upgrading instance size
   - **T3 Specific**: Monitor CPU credit balance

2. **Database Connections**
   - **Target**: <80% of max connections
   - **Action if >80%**: Check for connection leaks or increase instance size
   - **With RDS Proxy**: Should rarely be an issue

3. **Free Memory**
   - **Target**: >20% free
   - **Action if <20%**: Consider memory-optimized instance (R6g)

4. **Read/Write IOPS**
   - **Target**: <80% of provisioned IOPS
   - **Action if >80%**: Increase storage or switch to Provisioned IOPS

5. **Storage Space**
   - **Target**: <80% used
   - **Action**: Autoscaling handles this automatically

### CloudWatch Alarms (Already Configured)

```python
# CPU Alarm
cloudwatch.Alarm(
    self, "RDSCPUAlarm",
    metric=rds_instance.metric_cpu_utilization(),
    threshold=80,  # 80% CPU
    evaluation_periods=2
)

# Connections Alarm
cloudwatch.Alarm(
    self, "RDSConnectionsAlarm",
    metric=rds_instance.metric_database_connections(),
    threshold=80,  # 80 connections
    evaluation_periods=2
)

# Storage Alarm
cloudwatch.Alarm(
    self, "RDSStorageAlarm",
    metric=rds_instance.metric_free_storage_space(),
    threshold=5 * 1024 * 1024 * 1024,  # 5 GB
    evaluation_periods=2
)
```

---

## Cost Optimization Tips

### 1. **Use T3 for Variable Workloads**
- Healthcare apps typically have peak hours (9 AM - 5 PM)
- T3 instances accumulate credits during off-hours
- Can burst during peak hours without extra cost

### 2. **Right-Size Based on Actual Usage**
- Start with db.t3.medium
- Monitor for 2-4 weeks
- Downgrade to db.t3.small if CPU <30% and connections <50
- Upgrade to db.t3.large if CPU >70% or connections >300

### 3. **Use Reserved Instances for Production**
- 1-year commitment: 30-40% savings
- 3-year commitment: 50-60% savings
- Only for stable production workloads

### 4. **Consider Graviton2 (M6g/R6g) for Cost Savings**
- 40% better price/performance than Intel-based instances
- Same or better performance at lower cost
- ARM-based (compatible with PostgreSQL)

### 5. **Optimize Storage Costs**
- Use gp3 storage (default) instead of gp2
- gp3: $0.08/GB-month (3000 IOPS baseline)
- gp2: $0.10/GB-month (3 IOPS per GB)

---

## Connection Pooling with RDS Proxy

### Why RDS Proxy Matters for Instance Sizing

```python
rds_proxy = rds.DatabaseProxy(
    self, "TelehealthRDSProxy",
    max_connections_percent=90,  # Use up to 90% of max connections
    max_idle_connections_percent=50  # Keep up to 50% idle
)
```

**Benefits**:
1. **Reduces Connection Overhead**: Lambda functions share connections
2. **Prevents Connection Exhaustion**: Pools connections efficiently
3. **Allows Smaller Instance**: Can handle more Lambda invocations with fewer DB connections
4. **Faster Lambda Execution**: No connection setup time

**Impact on Sizing**:
- Without RDS Proxy: Need larger instance for connection capacity
- With RDS Proxy: Can use smaller instance, proxy handles connection pooling
- **Recommendation**: db.t3.medium with RDS Proxy ≈ db.t3.large without proxy

---

## Migration Path

### Phase 1: Start Small (Current)
- **Instance**: db.t3.medium
- **Users**: 0-200 concurrent
- **Cost**: ~$60-70/month
- **Duration**: 3-6 months

### Phase 2: Scale Up
- **Instance**: db.t3.large or db.m6g.large
- **Users**: 200-500 concurrent
- **Cost**: ~$120-200/month
- **Trigger**: CPU >70% for 1 week or connections >300

### Phase 3: Optimize
- **Instance**: db.m6g.xlarge or db.r6g.large
- **Users**: 500-1000 concurrent
- **Cost**: ~$300-400/month
- **Trigger**: Consistent high traffic, complex queries

### Phase 4: Enterprise Scale
- **Instance**: db.r6g.xlarge or larger
- **Users**: 1000+ concurrent
- **Cost**: $500+/month
- **Consider**: Read replicas, Aurora PostgreSQL

---

## Alternative: Amazon Aurora PostgreSQL

### When to Consider Aurora

If you need:
- **Higher availability**: 99.99% SLA (vs 99.95% for RDS Multi-AZ)
- **Better scalability**: Up to 15 read replicas
- **Faster failover**: <30 seconds (vs 1-2 minutes for RDS)
- **Global database**: Multi-region replication
- **Serverless option**: Auto-scaling based on load

### Aurora Serverless v2

```python
# Alternative configuration for Aurora Serverless v2
cluster = rds.ServerlessCluster(
    self, "TelehealthAuroraCluster",
    engine=rds.DatabaseClusterEngine.aurora_postgres(
        version=rds.AuroraPostgresEngineVersion.VER_15_2
    ),
    scaling=rds.ServerlessScalingOptions(
        min_capacity=rds.AuroraCapacityUnit.ACU_2,  # 2 ACU = ~4 GB RAM
        max_capacity=rds.AuroraCapacityUnit.ACU_16,  # 16 ACU = ~32 GB RAM
        auto_pause=Duration.minutes(10)  # Pause after 10 min of inactivity
    )
)
```

**Pros**:
- Auto-scales based on load
- Pay only for what you use
- No manual instance sizing

**Cons**:
- More expensive per ACU than RDS instances
- Cold start latency if paused
- More complex pricing model

---

## Summary & Recommendations

### Current Configuration: ✅ Good Choice
- **db.t3.medium** is appropriate for initial production deployment
- Balances cost (~$60-70/month) with performance
- Handles 50-200 concurrent users comfortably
- RDS Proxy maximizes connection efficiency

### When to Upgrade
- **CPU >70%** for sustained periods (1+ weeks)
- **Connections >300** regularly
- **Query latency** increasing noticeably
- **User complaints** about slow performance

### Recommended Upgrade Path
1. **Current**: db.t3.medium (2 vCPU, 4 GB RAM)
2. **Next**: db.t3.large (2 vCPU, 8 GB RAM) - 2x RAM
3. **Then**: db.m6g.large (2 vCPU, 8 GB RAM) - Consistent CPU
4. **Finally**: db.m6g.xlarge (4 vCPU, 16 GB RAM) - 2x everything

### Cost-Saving Tips
1. Monitor actual usage for 2-4 weeks before upgrading
2. Use Reserved Instances for 30-60% savings
3. Consider Graviton2 instances (M6g/R6g) for better price/performance
4. Keep RDS Proxy enabled for efficient connection pooling
5. Use storage autoscaling to avoid over-provisioning

---

## Quick Reference

### Instance Type Syntax
```python
instance_type=ec2.InstanceType.of(
    ec2.InstanceClass.BURSTABLE3,      # T3 class
    ec2.InstanceSize.MEDIUM            # Size
)
```

### Common Instance Classes
- `BURSTABLE3` → T3 (cost-effective, variable workloads)
- `MEMORY6_GRAVITON` → M6g (general purpose, ARM)
- `MEMORY_OPTIMIZED6_GRAVITON` → R6g (memory-intensive, ARM)

### Common Instance Sizes
- `MICRO` → .micro (1 vCPU, 1 GB RAM)
- `SMALL` → .small (1 vCPU, 2 GB RAM)
- `MEDIUM` → .medium (2 vCPU, 4 GB RAM)
- `LARGE` → .large (2 vCPU, 8 GB RAM)
- `XLARGE` → .xlarge (4 vCPU, 16 GB RAM)
- `XLARGE2` → .2xlarge (8 vCPU, 32 GB RAM)

---

## Additional Resources

- [AWS RDS Instance Types](https://aws.amazon.com/rds/instance-types/)
- [AWS RDS Pricing](https://aws.amazon.com/rds/postgresql/pricing/)
- [RDS Best Practices](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_BestPractices.html)
- [PostgreSQL Connection Limits](https://www.postgresql.org/docs/current/runtime-config-connection.html)
- [AWS Graviton2 Performance](https://aws.amazon.com/ec2/graviton/)

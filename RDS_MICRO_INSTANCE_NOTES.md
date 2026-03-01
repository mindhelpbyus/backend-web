# RDS Micro Instance Configuration

## Updated Configuration

Changed from **db.t3.medium** to **db.t3.micro** for minimal cost.

```python
instance_type=ec2.InstanceType.of(
    ec2.InstanceClass.BURSTABLE3,
    ec2.InstanceSize.MICRO  # db.t3.micro - cheapest option
)
```

---

## Cost Comparison

| Instance Type | vCPU | RAM | Cost (Single-AZ) | Cost (Multi-AZ) | Monthly Savings |
|--------------|------|-----|------------------|-----------------|-----------------|
| db.t3.micro  | 2    | 1 GB | ~$15/month | ~$30/month | Baseline |
| db.t3.small  | 2    | 2 GB | ~$30/month | ~$60/month | -$30/month |
| db.t3.medium | 2    | 4 GB | ~$60/month | ~$120/month | -$90/month |

**Cost Savings**: ~$90/month (75% reduction) compared to db.t3.medium

---

## Specifications

### db.t3.micro
- **vCPUs**: 2
- **Memory**: 1 GB RAM
- **Network**: Up to 5 Gigabit
- **Max Connections**: ~80-100 (PostgreSQL formula: (RAM in MB / 9) - 10)
- **Baseline CPU**: 10% per vCPU (20% total)
- **CPU Credits**: Burstable to 100% when needed
- **Storage**: 20 GB → 100 GB (autoscaling)

---

## Limitations & Considerations

### ⚠️ Important Limitations

1. **Low Memory (1 GB)**
   - Limited buffer cache
   - Frequent disk I/O for queries
   - May struggle with complex queries or large result sets

2. **Connection Limit (~80-100)**
   - With RDS Proxy: Should be manageable
   - Without RDS Proxy: Would be problematic for Lambda
   - Monitor connection count closely

3. **CPU Credits**
   - Only 10% baseline CPU per vCPU
   - Credits accumulate slowly
   - Can exhaust credits under sustained load
   - Monitor CPU credit balance

4. **Performance**
   - Suitable for: Development, testing, very light production
   - Not suitable for: Production with >10-20 concurrent users
   - Query performance will be slower than larger instances

### ✅ Mitigating Factors

1. **RDS Proxy Enabled**
   - Connection pooling reduces connection overhead
   - Makes micro instance more viable
   - Prevents connection exhaustion

2. **Multi-AZ Enabled**
   - High availability maintained
   - Automatic failover still works
   - No compromise on reliability

3. **Storage Autoscaling**
   - Can grow to 100 GB as needed
   - No storage limitations

4. **Burstable Performance**
   - Can handle occasional traffic spikes
   - Good for variable workloads

---

## Recommended Use Cases

### ✅ Good For:
- **Development environments**
- **Testing/staging**
- **Proof of concept**
- **Very low traffic applications** (<10 concurrent users)
- **Cost-sensitive projects**
- **Learning/experimentation**

### ❌ Not Recommended For:
- **Production with >20 concurrent users**
- **High-traffic applications**
- **Complex analytical queries**
- **Large datasets (>10 GB)**
- **Mission-critical applications**
- **Applications requiring consistent performance**

---

## Performance Expectations

### Expected Performance
- **Concurrent Users**: 5-15 comfortably
- **Queries per Second**: 50-100 simple queries
- **Response Time**: 100-500ms for simple queries
- **Complex Queries**: May timeout or be very slow

### Bottlenecks
1. **Memory**: Will be the first bottleneck
2. **CPU Credits**: May exhaust under sustained load
3. **Connections**: 80-100 max (RDS Proxy helps)

---

## Monitoring (Updated Thresholds)

### CloudWatch Alarms Adjusted

```python
# CPU Alarm - Higher threshold for micro instance
threshold=85,  # 85% (was 80%)
evaluation_periods=3,  # 3 periods (was 2) - avoid false alarms

# Connections Alarm - Lower threshold for micro instance
threshold=60,  # 60 connections (was 80)
evaluation_periods=3,  # 3 periods (was 2)
```

### Key Metrics to Monitor

1. **CPU Credit Balance**
   - **Critical**: Monitor this closely
   - **Action if <100**: CPU is being throttled
   - **Solution**: Upgrade instance or reduce load

2. **CPU Utilization**
   - **Target**: <70% average
   - **Alarm**: >85% for 15 minutes
   - **Action**: Upgrade to db.t3.small

3. **Database Connections**
   - **Target**: <60 connections
   - **Alarm**: >60 for 15 minutes
   - **Max**: ~80-100 connections

4. **Free Memory**
   - **Target**: >200 MB free
   - **Action if <100 MB**: Queries will be very slow

5. **Read/Write Latency**
   - **Target**: <50ms
   - **Expected**: 50-200ms (higher than larger instances)

---

## Upgrade Path

### When to Upgrade

Upgrade to **db.t3.small** if:
- CPU utilization >70% for sustained periods
- CPU credit balance consistently <100
- Database connections >60 regularly
- Query latency >500ms
- User complaints about performance
- More than 15-20 concurrent users

### Upgrade Command

```python
# In backend_stack.py, change:
instance_type=ec2.InstanceType.of(
    ec2.InstanceClass.BURSTABLE3,
    ec2.InstanceSize.SMALL  # Upgrade to db.t3.small (2x RAM)
)

# Then deploy
cdk deploy
```

**Downtime**: 5-10 minutes during instance modification

---

## Cost Optimization Tips

### 1. Single-AZ for Dev/Test
```python
multi_az=False,  # Single-AZ for development
```
**Savings**: 50% reduction (~$15/month instead of ~$30/month)

### 2. Reduce Backup Retention
```python
backup_retention=Duration.days(1),  # Minimum retention
```
**Savings**: Minimal, but reduces storage costs

### 3. Disable Deletion Protection for Dev
```python
deletion_protection=False,  # Allow deletion for dev/test
```
**Savings**: No cost savings, but easier cleanup

### 4. Use Smaller Storage
```python
allocated_storage=10,  # 10 GB initial (minimum is 20 GB for PostgreSQL)
max_allocated_storage=50,  # Lower max
```
**Savings**: ~$1-2/month

---

## Example Dev/Test Configuration

For absolute minimal cost in development:

```python
rds_instance = rds.DatabaseInstance(
    self, "TelehealthRDS",
    engine=rds.DatabaseInstanceEngine.postgres(
        version=rds.PostgresEngineVersion.VER_15_4
    ),
    instance_type=ec2.InstanceType.of(
        ec2.InstanceClass.BURSTABLE3,
        ec2.InstanceSize.MICRO  # Cheapest instance
    ),
    vpc=vpc,
    vpc_subnets=ec2.SubnetSelection(
        subnet_type=ec2.SubnetType.PRIVATE_ISOLATED
    ),
    security_groups=[rds_security_group],
    credentials=rds.Credentials.from_secret(db_credentials),
    database_name="bedrockhealth",
    allocated_storage=20,  # Minimum for PostgreSQL
    max_allocated_storage=50,  # Lower max
    storage_encrypted=True,
    multi_az=False,  # Single-AZ for dev (50% cost savings)
    backup_retention=Duration.days(1),  # Minimum retention
    deletion_protection=False,  # Allow deletion
    removal_policy=RemovalPolicy.DESTROY,  # Delete on stack deletion
    cloudwatch_logs_exports=["postgresql"],
    parameter_group=rds_parameter_group,
    publicly_accessible=False
)
```

**Total Cost**: ~$15-20/month (Single-AZ)

---

## Production Recommendation

⚠️ **Warning**: db.t3.micro is NOT recommended for production use.

For production, minimum recommended instance:
- **db.t3.small** (~$60/month Multi-AZ) - Light production
- **db.t3.medium** (~$120/month Multi-AZ) - Standard production
- **db.t3.large** (~$240/month Multi-AZ) - High traffic production

---

## Summary

### Current Configuration
- ✅ **Instance**: db.t3.micro (2 vCPU, 1 GB RAM)
- ✅ **Cost**: ~$30/month (Multi-AZ)
- ✅ **Savings**: ~$90/month vs db.t3.medium
- ✅ **RDS Proxy**: Enabled (helps with connection pooling)
- ✅ **Multi-AZ**: Enabled (high availability)
- ✅ **Autoscaling**: 20 GB → 100 GB

### Best For
- Development and testing
- Proof of concept
- Very low traffic (<10 concurrent users)
- Cost-sensitive projects

### Monitor Closely
- CPU credit balance
- Database connections
- Query latency
- Memory usage

### Upgrade When
- More than 15-20 concurrent users
- CPU credits exhausted
- Query latency >500ms
- Connections >60

---

## Quick Reference

| Metric | Target | Alarm Threshold | Action |
|--------|--------|-----------------|--------|
| CPU Utilization | <70% | >85% for 15 min | Upgrade to small |
| CPU Credits | >100 | <50 | Upgrade to small |
| Connections | <60 | >60 for 15 min | Check for leaks |
| Free Memory | >200 MB | <100 MB | Upgrade to small |
| Query Latency | <200ms | >500ms | Optimize or upgrade |

---

## Next Steps

1. ✅ Deploy with micro instance
2. ⏳ Monitor performance for 1-2 weeks
3. ⏳ Check CPU credit balance daily
4. ⏳ Monitor connection count
5. ⏳ Upgrade to db.t3.small if needed

**Remember**: This is a cost-optimized configuration. Be prepared to upgrade if performance becomes an issue.

#!/usr/bin/env node

/**
 * Environment Loader Utility
 * Loads environment variables from the unified local.env file
 * This can be used by scripts and Lambda functions for consistent configuration
 */

const fs = require('fs');
const path = require('path');

function loadEnvironment(envFile = 'local.env') {
    const envPath = path.resolve(process.cwd(), envFile);
    
    if (!fs.existsSync(envPath)) {
        console.warn(`Environment file not found: ${envPath}`);
        return;
    }
    
    try {
        const envContent = fs.readFileSync(envPath, 'utf8');
        const lines = envContent.split('\n');
        
        for (const line of lines) {
            // Skip empty lines and comments
            if (!line.trim() || line.trim().startsWith('#')) {
                continue;
            }
            
            // Parse key=value pairs
            const equalIndex = line.indexOf('=');
            if (equalIndex === -1) {
                continue;
            }
            
            const key = line.substring(0, equalIndex).trim();
            const value = line.substring(equalIndex + 1).trim();
            
            // Only set if not already defined (allow override)
            if (!process.env[key]) {
                process.env[key] = value;
            }
        }
        
        console.log(`✅ Loaded environment from: ${envPath}`);
    } catch (error) {
        console.error(`❌ Failed to load environment from ${envPath}:`, error.message);
    }
}

// Auto-load if this script is run directly
if (require.main === module) {
    const args = process.argv.slice(2);
    const showFlag = args.includes('--show');
    const envFile = args.find(arg => !arg.startsWith('--')) || 'local.env';
    
    loadEnvironment(envFile);
    
    // Display loaded environment variables (for debugging)
    if (showFlag) {
        console.log('\nLoaded Environment Variables:');
        const envVars = Object.keys(process.env)
            .filter(key => !key.startsWith('npm_') && !key.startsWith('_'))
            .sort();
        
        for (const key of envVars) {
            console.log(`  ${key}=${process.env[key]}`);
        }
    }
}

module.exports = { loadEnvironment };
#!/usr/bin/env ts-node
/**
 * Main entry point for starting the local development environment
 * This script provides a comprehensive startup experience with proper error handling
 */
interface CLIOptions {
    action: 'start' | 'stop' | 'restart' | 'status' | 'logs';
    verbose: boolean;
    skipHealthChecks: boolean;
    skipTestData: boolean;
}
declare function parseArguments(): CLIOptions;
declare function displayHelp(): void;
declare function main(): Promise<void>;
export { main, parseArguments, displayHelp };

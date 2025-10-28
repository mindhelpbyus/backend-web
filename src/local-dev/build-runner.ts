import { BuildManager, BuildConfig } from './build-manager';
import path from 'path';

async function main() {
  const args = process.argv.slice(2);
  const rootDir = process.cwd();
  
  const config: BuildConfig = {
    rootDir,
    lambdaDirs: [],
    outputDir: 'dist',
    watchMode: args.includes('--watch'),
    parallelBuilds: !args.includes('--sequential'),
    maxParallelBuilds: parseInt(args.find(arg => arg.startsWith('--max-parallel='))?.split('=')[1] || '4'),
    enableValidation: !args.includes('--no-validation'),
    enableReporting: !args.includes('--no-reporting')
  };

  const buildManager = new BuildManager(config);
  
  // Set up event listeners
  buildManager.on('buildComplete', (result) => {
    if (result.success) {
      console.log(`✅ ${result.functionName} built successfully in ${result.buildTime}ms`);
      if (result.warnings.length > 0) {
        console.log(`⚠️  Warnings for ${result.functionName}:`);
        result.warnings.forEach((warning: string) => console.log(`   ${warning}`));
      }
    } else {
      console.log(`❌ ${result.functionName} build failed in ${result.buildTime}ms`);
      result.errors.forEach((error: string) => console.log(`   ${error}`));
    }
  });

  buildManager.on('buildValidated', (validation: any) => {
    if (!validation.isValid) {
      console.log(`⚠️  Validation issues for ${validation.functionName} (score: ${validation.score}%)`);
      const errors = validation.checks.filter((c: any) => c.severity === 'error' && !c.passed);
      errors.forEach((check: any) => console.log(`   ❌ ${check.message}`));
    }
  });

  try {
    await buildManager.initialize();
    
    const incremental = args.includes('--incremental');
    const functionsArg = args.find(arg => arg.startsWith('--functions='));
    
    let results;
    
    if (functionsArg) {
      const functionNames = functionsArg.split('=')[1].split(',').map(s => s.trim());
      console.log(`Building specific functions: ${functionNames.join(', ')}`);
      results = [];
      for (const name of functionNames) {
        results.push(await buildManager.buildFunction(name));
      }
    } else if (incremental) {
      console.log('Building modified functions only...');
      results = await buildManager.buildModified();
    } else {
      console.log('Building all functions...');
      results = await buildManager.buildAll();
    }
    
    // Summary
    const successful = results.filter(r => r.success).length;
    const failed = results.filter(r => !r.success).length;
    const totalTime = results.reduce((sum, r) => sum + r.buildTime, 0);
    
    console.log('\n📊 Build Summary:');
    console.log(`   Total functions: ${results.length}`);
    console.log(`   Successful: ${successful}`);
    console.log(`   Failed: ${failed}`);
    console.log(`   Total time: ${totalTime}ms`);
    
    if (failed > 0) {
      console.log('\n❌ Failed builds:');
      results.filter(r => !r.success).forEach(result => {
        console.log(`   ${result.functionName}: ${result.errors[0] || 'Unknown error'}`);
      });
      process.exit(1);
    }
    
    console.log('\n✅ All builds completed successfully!');
    
  } catch (error) {
    console.error('Build process failed:', error);
    process.exit(1);
  }
}

main().catch(console.error);
const chokidar = require('chokidar');
const { spawn } = require('child_process');
const path = require('path');

// Configuration
const WATCH_DIR = path.join(__dirname, 'src', 'lambdas');
const BUILD_CMD = path.join(__dirname, 'scripts', 'build-all.sh');
const RUNNER_SCRIPT = 'local-lambda-runner.js';

let runnerProcess = null;
let isBuilding = false;

// Function to start the Local Lambda Runner
const startRunner = () => {
    if (runnerProcess) {
        console.log('Stopping current runner...');
        runnerProcess.kill();
    }

    console.log('🚀 Starting Local Lambda Runner...');

    // Kill anything on port 3000 first
    try {
        require('child_process').execSync('lsof -ti :3000 | xargs kill -9 2>/dev/null || true');
    } catch (e) {
        // Ignore errors if no process found
    }

    runnerProcess = spawn('node', [RUNNER_SCRIPT], {
        stdio: 'inherit',
        env: process.env
    });

    runnerProcess.on('close', (code) => {
        if (code !== 0 && code !== null) {
            console.error(`Runner exited with code ${code}`);
        }
    });
};

// Function to rebuild Lambdas (uses build-all.sh instead of SAM)
const runBuild = () => {
    if (isBuilding) return;
    isBuilding = true;

    console.log('\n📦 Changes detected! Rebuilding Lambdas...');

    const build = spawn(BUILD_CMD, [], {
        stdio: 'inherit',
        env: process.env
    });

    build.on('close', (code) => {
        isBuilding = false;
        if (code === 0) {
            console.log('✅ Build successful!');
            startRunner();
        } else {
            console.error('❌ Build failed! Fix errors to restart runner.');
        }
    });
};

// Initialize Watcher
console.log(`👀 Watching for changes in ${WATCH_DIR}...`);

const watcher = chokidar.watch(WATCH_DIR, {
    ignored: /(^|[\/\\])\.|dist|node_modules/, // ignore dotfiles, dist, node_modules
    persistent: true,
    ignoreInitial: true
});

watcher.on('all', (event, filePath) => {
    // Only rebuild on source file changes
    if (filePath.endsWith('.ts') || filePath.endsWith('.js')) {
        console.log(`\nFile ${event}: ${filePath}`);
        runBuild();
    }
});

// Initial start (no build — run `npm run build` first or run with existing dist/)
startRunner();

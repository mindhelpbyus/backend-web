const chokidar = require('chokidar');
const { spawn } = require('child_process');
const path = require('path');

// Configuration
const WATCH_DIR = path.join(__dirname, 'src', 'lambdas');
const BUILD_CMD = 'sam';
const BUILD_ARGS = ['build', '--template-file', 'template.yaml'];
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

// Function to run SAM Build
const runBuild = () => {
    if (isBuilding) return;
    isBuilding = true;

    console.log('\n📦 Changes detected! Running SAM Build...');

    const build = spawn(BUILD_CMD, BUILD_ARGS, {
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
    ignored: /(^|[\/\\])\../, // ignore dotfiles
    persistent: true,
    ignoreInitial: true
});

watcher.on('all', (event, path) => {
    console.log(`\nFile ${event}: ${path}`);
    runBuild();
});

// Initial start
startRunner();

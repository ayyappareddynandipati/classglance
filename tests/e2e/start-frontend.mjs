// Builds the production frontend pointed at the QA backend and serves it on http://localhost:4180.
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(here, '../../frontend');
const outDir = path.join(here, '.qa-data', 'dist');
const env = { ...process.env, VITE_API_URL: 'http://127.0.0.1:8010' };
const vite = path.join(frontend, 'node_modules', 'vite', 'bin', 'vite.js');

const build = spawnSync(process.execPath, [vite, 'build', '--outDir', outDir, '--emptyOutDir'], {
    cwd: frontend,
    env,
    stdio: 'inherit',
});
if (build.status !== 0) process.exit(build.status ?? 1);
const server = spawn(process.execPath, [vite, 'preview', '--outDir', outDir, '--port', '4180', '--strictPort'], {
    cwd: frontend,
    env,
    stdio: 'inherit',
});
const stop = () => server.kill();
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
server.on('exit', (code) => process.exit(code ?? 0));

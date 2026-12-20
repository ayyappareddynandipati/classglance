// Starts the FastAPI backend for the QA suite on a throwaway SQLite database
// (tests/e2e/.qa-data/qa.db) with the read-only live demo turned on. Never touches backend/attendance.db.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const backend = path.resolve(here, '../../backend');
const dataDir = path.join(here, '.qa-data');
const db = path.join(dataDir, 'qa.db');
mkdirSync(dataDir, { recursive: true });
rmSync(db, { force: true });

const python = path.join(backend, 'venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const env = {
    ...process.env,
    DATABASE_URL: `sqlite:///${db.replace(/\\/g, '/')}`,
    DEMO_MODE: 'true',
    DEMO_REFRESH_KEY: 'qa-refresh-key',
    SECRET_KEY: 'qa-secret-key-not-for-production',
    ADMIN_USERNAME: 'admin',
    ADMIN_PASSWORD: 'qa-admin-pass',
    CORS_ORIGINS: 'http://localhost:4180,http://127.0.0.1:4180',
};
// The first admin login normally forces a password change (verified by hand in the QA run);
// mark the throwaway admin as already set up so tests can sign in repeatably.
const markAdminReady = [
    '-c',
    "from app.core.database import SessionLocal; from app.models.models import User; db=SessionLocal(); " +
        "db.query(User).filter(User.username=='admin').update({'first_login': 0}); db.commit()",
];
for (const args of [['-m', 'alembic', 'upgrade', 'head'], ['app/create_initial_data.py'], markAdminReady, ['-m', 'app.demo.seed']]) {
    const r = spawnSync(python, args, { cwd: backend, env, stdio: 'inherit' });
    if (r.status !== 0) process.exit(r.status ?? 1);
}
const server = spawn(python, ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8010'], {
    cwd: backend,
    env,
    stdio: 'inherit',
});
const stop = () => server.kill();
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
server.on('exit', (code) => process.exit(code ?? 0));

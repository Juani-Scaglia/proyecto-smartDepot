// Corre los tests del servicio contra MySQL (usa la base "reposicion_test", nunca la real).
import { spawnSync } from 'node:child_process';

const r = spawnSync(process.execPath,
  ['--disable-warning=ExperimentalWarning', '--test', 'test/servicio.test.js'],
  { stdio: 'inherit', env: { ...process.env, TEST_DB: 'mysql' } });
process.exit(r.status ?? 1);

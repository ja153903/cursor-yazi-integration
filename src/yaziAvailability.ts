import { execFileSync } from 'node:child_process';

export function isYaziAvailable(env: NodeJS.ProcessEnv = process.env): boolean {
  try {
    execFileSync('yazi', ['--version'], { env, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

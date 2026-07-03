import { execFileSync } from 'node:child_process';

export function isYaziAvailable(env: NodeJS.ProcessEnv = process.env): boolean {
  try {
    execFileSync('yazi', ['--version'], { env, stdio: 'ignore' });
    return true;
  } catch {
    // Fall through to the login-shell fallback below.
  }

  // The extension host's own PATH (e.g. when launched from the macOS Dock)
  // may lack Homebrew paths that a login shell picks up via rc/profile
  // files. The actual yazi launch happens in a real integrated terminal
  // which does source those files, so retry through a login shell before
  // concluding yazi is unavailable.
  try {
    const shell = env.SHELL || '/bin/zsh';
    const output = execFileSync(shell, ['-lic', 'command -v yazi'], { env, stdio: 'pipe' });
    return output.toString().trim().length > 0;
  } catch {
    return false;
  }
}

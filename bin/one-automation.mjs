#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import lintStaged from 'lint-staged';

const require = createRequire(import.meta.url);
const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const preCommitHookTemplatePath = path.join(packageRoot, 'hooks', 'pre-commit');
const prettierConfigPath = path.join(packageRoot, 'prettier.config.mjs');
const prettierIgnorePath = path.join(packageRoot, 'prettier.ignore');
const lintStagedConfigPath = path.join(packageRoot, 'lint-staged.config.mjs');

function getNpmCommand() {
  return process.platform === 'win32' ? 'npm.cmd' : 'npm';
}

function runProcess(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
  });

  return result.status ?? 1;
}

function readPackageJson(repoRoot) {
  const packageJsonPath = path.join(repoRoot, 'package.json');

  if (!fs.existsSync(packageJsonPath)) {
    return null;
  }

  return JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
}

function ensureExecutable(filePath) {
  try {
    fs.chmodSync(filePath, 0o755);
  } catch {
    // Windows does not require chmod for git hooks.
  }
}

function installGitHooks() {
  const repoRoot = process.cwd();
  const gitDirectory = path.join(repoRoot, '.git');

  if (!fs.existsSync(gitDirectory)) {
    console.warn(
      '[one-automation] Skipping git hook installation because no .git directory was found.',
    );
    return 0;
  }

  const huskyDirectory = path.join(repoRoot, '.husky');
  const preCommitHookPath = path.join(huskyDirectory, 'pre-commit');

  fs.mkdirSync(huskyDirectory, { recursive: true });
  const hookContents = `${fs.readFileSync(preCommitHookTemplatePath, 'utf8').trimEnd()}\n`;
  fs.writeFileSync(preCommitHookPath, hookContents, 'utf8');
  ensureExecutable(preCommitHookPath);

  const gitConfigStatus = runProcess('git', ['config', 'core.hooksPath', '.husky'], repoRoot);

  if (gitConfigStatus !== 0) {
    console.error('[one-automation] Failed to set core.hooksPath to .husky.');
    return gitConfigStatus;
  }

  console.log('[one-automation] Installed centralized pre-commit hook in .husky/pre-commit.');
  return 0;
}

async function runPreCommit() {
  const repoRoot = process.cwd();
  const lintStagedPassed = await lintStaged({
    configPath: lintStagedConfigPath,
    cwd: repoRoot,
  });

  if (!lintStagedPassed) {
    return 1;
  }

  const packageJson = readPackageJson(repoRoot);

  if (packageJson?.scripts?.typecheck) {
    const typecheckStatus = runProcess(getNpmCommand(), ['run', 'typecheck'], repoRoot);

    if (typecheckStatus !== 0) {
      return typecheckStatus;
    }
  }

  return 0;
}

function formatFiles(formatMode, rawTargets) {
  const prettierBinPath = require.resolve('prettier/bin/prettier.cjs');
  const targets = rawTargets.length > 0 ? rawTargets : ['.'];
  const prettierArgs = [
    prettierBinPath,
    formatMode,
    '--config',
    prettierConfigPath,
    '--ignore-path',
    prettierIgnorePath,
    ...targets,
  ];

  return runProcess(process.execPath, prettierArgs, process.cwd());
}

async function main() {
  const [command, ...args] = process.argv.slice(2);

  if (command === 'install-git-hooks') {
    process.exitCode = installGitHooks();
    return;
  }

  if (command === 'run-pre-commit') {
    process.exitCode = await runPreCommit();
    return;
  }

  if (command === 'format') {
    const formatMode = args[0];
    const targets = args.slice(1);

    if (formatMode !== '--write' && formatMode !== '--check') {
      console.error('[one-automation] Use "one-automation format --write <files>" or --check.');
      process.exitCode = 1;
      return;
    }

    process.exitCode = formatFiles(formatMode, targets);
    return;
  }

  console.error(
    '[one-automation] Unknown command. Supported commands: install-git-hooks, run-pre-commit, format.',
  );
  process.exitCode = 1;
}

await main();

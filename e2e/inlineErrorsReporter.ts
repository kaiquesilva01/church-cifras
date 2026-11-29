import type { FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';

// Playwright error text carries terminal colour codes.
// eslint-disable-next-line no-control-regex
const ANSI = /\x1b\[[0-9;]*m/g;
const STACK_LINES = 8;

/**
 * Prints each failure as soon as its test ends (title, message, first stack lines). The default
 * summary only comes at the end of the run, so a job cancelled by a timeout would show nothing.
 */
export default class InlineErrorsReporter implements Reporter {
  onTestEnd(test: TestCase, result: TestResult): void {
    if (result.status !== 'failed' && result.status !== 'timedOut') return;
    const attempt = result.retry > 0 ? ` (retry #${result.retry})` : '';
    const lines = [
      `FAILED [${test.parent.project()?.name ?? '?'}] ${test.location.file}:${test.location.line} › ${test.title}${attempt} — ${result.status} after ${result.duration} ms`,
    ];
    for (const error of result.errors) {
      const text = (error.message ?? String(error.value ?? 'erro sem mensagem')).replace(ANSI, '');
      lines.push(...text.split('\n').slice(0, 12));
      const stack = (error.stack ?? '').replace(ANSI, '').split('\n');
      lines.push(...stack.slice(0, STACK_LINES));
    }
    process.stdout.write(`${lines.join('\n')}\n`);
  }

  onEnd(result: FullResult): void {
    process.stdout.write(`E2E run finished: ${result.status}\n`);
  }
}

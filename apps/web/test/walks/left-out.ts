import type { FullResult, Reporter, Suite } from '@playwright/test/reporter';

/** Playwright counts a walk that is left out as neither red nor green, and a run with one is green. Here such a run is red. */
export default class LeftOut implements Reporter {
  #all: Suite | undefined;

  printsToStdio(): boolean {
    return false;   // the list of the walks is shown by the other reporter
  }

  onBegin(_config: unknown, all: Suite): void {
    this.#all = all;
  }

  async onEnd(): Promise<{ status: FullResult['status'] } | undefined> {
    const leftOut = (this.#all?.allTests() ?? []).filter((one) => one.outcome() === 'skipped');
    for (const one of leftOut) console.error(`Left out, and so not checked: ${one.title} (${one.location.file}:${one.location.line})`);
    return leftOut.length ? { status: 'failed' } : undefined;
  }
}

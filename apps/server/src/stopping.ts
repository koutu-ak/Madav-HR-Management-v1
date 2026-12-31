/** Ends the process cleanly when it is told to stop (Ctrl+C, or the computer it runs on). What takes too long is cut off. */
export function whenStopped(close: () => Promise<void>, limit = 10000): void {
  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    setTimeout(() => {
      console.error('It did not stop in time, and is cut off.');
      process.exit(1);
    }, limit).unref();
    close().then(() => process.exit(0), (fault: unknown) => {
      console.error(fault);
      process.exit(1);
    });
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

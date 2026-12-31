/** The server's log: one short line at a time. It takes a sentence of ours, and never a fault itself, whose text can carry what somebody typed. */
export interface Log {
  info(line: string): void;
  warn(line: string): void;
  error(line: string): void;
}

export function openLog(on = true, write: (text: string) => void = (text) => { process.stdout.write(text); }): Log {
  const at = (level: keyof Log) => (line: string) => {
    if (on) write(`${JSON.stringify({ time: new Date().toISOString(), level, line })}\n`);
  };
  return { info: at('info'), warn: at('warn'), error: at('error') };
}

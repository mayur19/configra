// Errors for parts of the system that are still on the task list. The task
// ID points at docs/TASKS.md so a failing check says what to build next.

export class NotImplemented extends Error {
  readonly task: string;
  constructor(task: string, what: string) {
    super(`${what} is not implemented yet (${task})`);
    this.name = "NotImplemented";
    this.task = task;
  }
}

export function notImplemented(task: string, what: string): never {
  throw new NotImplemented(task, what);
}

export function isNotImplemented(err: unknown): err is NotImplemented {
  return err instanceof NotImplemented;
}

import { toast } from "svelte-sonner";

/** A translated headline, plus the server's explanation when it sent one. */
export function toastError(title: string, err: unknown) {
  console.error(err);
  // Remote functions reject with an HttpError, which carries its message on `body`.
  const error = err as { body?: { message?: string }; message?: string } | undefined;
  const message = error?.body?.message ?? error?.message;
  const useful = message && message !== title;
  toast.error(title, { description: useful ? message : undefined });
}

/** Runs an action, reporting failure to the user. True when it succeeded. */
export async function attempt(failure: string, action: () => Promise<unknown>) {
  try {
    await action();
    return true;
  } catch (err) {
    toastError(failure, err);
    return false;
  }
}

import { toast } from "svelte-sonner";

/** A translated headline, plus the server's explanation when it sent one. */
export function toastError(title: string, err: unknown) {
  console.error(err);
  const message = err instanceof Error ? err.message : undefined;
  const useful = message && message !== title && message !== "Error";
  toast.error(title, { description: useful ? message : undefined });
}

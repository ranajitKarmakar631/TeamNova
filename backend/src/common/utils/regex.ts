/**
 * Escapes all RegExp metacharacters in a user-supplied string so it can be safely
 * passed to MongoDB `$regex` or `new RegExp(...)` without ReDoS or pattern injection.
 */
export function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}


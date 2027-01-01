import type { GameVariableValue } from "./types.js";

/**
 * Replaces `{variable}` and `{item:<id>}` placeholders with runtime values.
 * Unknown variable placeholders are preserved verbatim; missing items evaluate to `0`.
 */
export function interpolateGameText(
  template: string,
  variables?: Record<string, GameVariableValue>,
  inventory?: Record<string, number>
): string {
  if (!template.includes("{")) return template;
  return template.replace(/\{([a-zA-Z0-9_:-]+)\}/g, (match, token: string) => {
    if (token.startsWith("item:")) {
      return String(inventory?.[token.slice(5)] ?? 0);
    }
    if (variables && Object.prototype.hasOwnProperty.call(variables, token)) {
      return String(variables[token]);
    }
    return match;
  });
}

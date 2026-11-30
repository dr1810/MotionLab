// Turns contract and compiler problems into what the Code Area shows: the block's on-screen name instead of the
// contract op and command index. validateProgram's messages stay as they are (tests and exported files rely on
// them); this only changes how the page presents them. DOM-free, so node --test covers it.

import { BLOCK_LABELS, BLOCK_TYPES } from './compile.js';

/** Contract op -> the block name people see ("setVelocity" -> "Set Initial Velocity"). */
export const OP_LABELS = Object.freeze(
  Object.fromEntries(Object.entries(BLOCK_TYPES).map(([type, { op }]) => [op, BLOCK_LABELS[type]])),
);

const OP_PREFIX = /^([A-Za-z]+) \(command \d+\):\s*/;

/**
 * @param {{code: string, message: string, blockId?: string|null, warning?: boolean}} problem
 * @returns {{block: string|null, text: string, code: string, warning: boolean}}
 *   block: the block name to lead with (null when the message already names it or no block is involved)
 *   text: the explanation, starting with a capital letter
 */
export function describeProblem(problem) {
  const message = String(problem.message ?? '');
  const match = OP_PREFIX.exec(message);
  let block = null;
  let text = message;
  if (match && Object.hasOwn(OP_LABELS, match[1])) {
    block = OP_LABELS[match[1]];
    text = message.slice(match[0].length);
  }
  text = text.charAt(0).toUpperCase() + text.slice(1);
  return { block, text, code: String(problem.code ?? ''), warning: Boolean(problem.warning) };
}

/** One-line summary for the status line and the canvas note: "1 problem to fix" / "2 problems to fix". */
export function problemCount(n) {
  return `${n} problem${n === 1 ? '' : 's'} to fix`;
}

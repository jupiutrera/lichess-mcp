/**
 * The eval's own access to the Lichess API, shared by the case files. It is
 * separate from src/ on purpose: the code that fetches the truth must not be
 * the code under test.
 */

const UA = { "User-Agent": "lichess-mcp-eval/0.2 (+https://github.com/jupiutrera/lichess-mcp)" };

export async function get(url, accept = "application/json") {
  const response = await fetch(url, { headers: { ...UA, Accept: accept } });
  if (!response.ok) throw new Error(`${url} -> HTTP ${response.status}`);
  return response.text();
}
export const json = async (url, accept) => JSON.parse(await get(url, accept));
export const ndjson = async (url) =>
  (await get(url, "application/x-ndjson"))
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
export const q = (fen) => encodeURIComponent(fen);

/** Graders. Each takes the text after "ANSWER:" and the list of accepted values. */
export const graders = {
  /** The answer, ignoring case, spaces and check marks, is one of the accepted values. */
  exact: (answer, accepted) => accepted.some((value) => normalize(answer) === normalize(value)),
  /** The answer contains one of the accepted values as a whole word. */
  contains: (answer, accepted) =>
    accepted.some((value) => new RegExp(`(^|[^a-z0-9])${escape(normalize(value))}($|[^a-z0-9])`).test(normalize(answer))),
  /** The first number in the answer is within `tolerance` of an accepted value. */
  number:
    (tolerance = 0) =>
    (answer, accepted) => {
      const match = /-?\d+(?:\.\d+)?/.exec(answer.replace(/(?<=\d),(?=\d{3})/g, ""));
      return match !== null && accepted.some((value) => Math.abs(Number(match[0]) - Number(value)) <= tolerance);
    },
};

const normalize = (text) => String(text).toLowerCase().replace(/[\s+#!?.]/g, "");
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

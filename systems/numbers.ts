// Issues that are numbered within their repository, `#12`, as GitHub and
// GitLab have them.

import { type Part, type Place, type System, type Task, lastPart } from "./system";

const NUMBER = /(?<![\w&/#])#(\d{1,6})\b/;
/** In a message's body a number may be of anything, but for these. */
const CLOSES = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?|refs?|see|issue)[: ]+#(\d{1,6})\b/i;
/** `12-login`, `issue-12`; but `2026-12-tidy` is a date. */
const BRANCH = /^(?:(?:issue|gh)-|#)?(?!(?:19|20)\d\d-)(\d{1,6})(?=[_-])|^(?:issue|gh)-(\d{1,6})$/i;

interface Forge {
  name?: string;
  /** Whether it is the one at `host`. */
  is(host: string): boolean;
  /** The path of an issue's page, below its repository's. */
  path?: string;
  /** Matches the path of its pages: the repository and the number. */
  pages?: RegExp;
}

export function numbered({ name, is, path, pages }: Forge): System {
  const task = (number: string, { root, repository }: Place): Task => ({
    key: `issue:${repository ?? root}#${number}`,
    id: `#${number}`,
    ...(repository && path && { url: `https://${repository}/${path}/${number}`, at: name }),
  });
  const find = (place: Place, number?: string) => {
    const [host = ""] = (place.repository ?? "").split("/");
    return number && is(host) ? task(number, place) : undefined;
  };
  return {
    inText: (text: string, part: Part, place) => find(place, (part === "subject" ? NUMBER : CLOSES).exec(text)?.[1]),
    inBranch(branch, place) {
      const [, number, alone] = BRANCH.exec(lastPart(branch)) ?? [];
      return find(place, number ?? alone);
    },
    byAddress({ hostname, pathname }) {
      const [, repository, number] = (is(hostname) && pages?.exec(pathname)) || [];
      return number ? task(number, { root: "", repository: `${hostname}/${repository}` }) : undefined;
    },
  };
}

// ClickUp: `#86abc1234`, `#1249ab12cde` or `CU-86abc1234`. Ids of a
// workspace's own, such as `SHOP-12`, are found as keys.

import { type System, type Task, keyed } from "./system";

/** Longer than a color, and not all digits. */
const ID = /#(?=\d*[a-z])(\d[0-9a-z]{8,11})\b/i;
const LONG = /\bCU-([0-9a-z]{5,12})\b/i;
/** Between slashes and dashes no `#` is needed. */
const BARE = /(?:^|[/_-])(?=\d*[a-z])(86[0-9a-z]{7}|\d{4}[0-9a-z]{7})(?=$|[/_-])/;

function task(id: string): Task {
  const plain = id.toLowerCase();
  return { key: `clickup:${plain}`, id: `#${plain}`, url: `https://app.clickup.com/t/${plain}`, at: "ClickUp" };
}

const find = (text: string, ...patterns: RegExp[]): Task | undefined => {
  for (const pattern of patterns) {
    const id = pattern.exec(text)?.[1];
    if (id) return task(id);
  }
  return undefined;
};

export const clickUp: System = {
  inText: (text) => find(text, LONG, ID),
  inBranch: (branch) => find(branch, LONG, ID, BARE),
  byAddress({ hostname, pathname, href }) {
    // `/t/<id>`, or `/t/<workspace>/<id>`.
    const id = hostname === "app.clickup.com" && /^\/t\/(?:\d+\/)?([\w-]+)\/?$/.exec(pathname)?.[1];
    if (!id) return undefined;
    return /^[A-Z][A-Z0-9]*-\d+$/.test(id) ? keyed(id, { url: href, at: "ClickUp" }) : task(id);
  },
};

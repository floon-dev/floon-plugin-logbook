// Jira's pages. Its ids, such as `SHOP-12`, are found as keys.

import { type System, keyed } from "./system";

export const jira: System = {
  byAddress({ pathname, href }) {
    // On a server of one's own it may stand in a folder.
    const id = /\/browse\/([A-Z][A-Z0-9_]+-\d+)\/?$/.exec(pathname)?.[1];
    return id ? keyed(id, { url: href, at: "Jira" }) : undefined;
  },
};

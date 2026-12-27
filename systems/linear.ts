// Linear's pages. Its ids, such as `ENG-12`, are found as keys.

import { type System, keyed } from "./system";

export const linear: System = {
  byAddress({ hostname, pathname, href }) {
    const id = hostname === "linear.app" && /^\/[\w-]+\/issue\/([A-Z][A-Z0-9]*-\d+)/.exec(pathname)?.[1];
    return id ? keyed(id, { url: href, at: "Linear" }) : undefined;
  },
};

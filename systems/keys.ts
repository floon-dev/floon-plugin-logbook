// Ids such as `SHOP-12`, as Jira, Linear, ClickUp, YouTrack and others have
// them. Which of them it is only an address says.

import { type System, keyed, lastPart } from "./system";

const KEY = /(?<![\w-])([A-Z][A-Z0-9]{1,9})-(\d{1,6})(?![\w-]|\.\d)/g;
/** What looks like such an id and is none. */
const NONE = new Set(
  (
    "AES API ARM BASE CP CVE CWE ES GPT HTTP HTTPS IEEE IPV ISO KOI LATIN MD MP PEP PHP PKCS PSR " +
    "RFC RSA RTX SHA SHA2 SHA3 SQL TLS UCS UTC UTF WCAG WIN"
  ).split(" "),
);

export const keys: System = {
  inText(text) {
    for (const [id, prefix] of text.matchAll(KEY)) if (!NONE.has(prefix!)) return keyed(id);
    return undefined;
  },
  inBranch(branch) {
    // `SHOP-12-login`; but `fix-2-bugs` is no id.
    const [id, prefix] = /^([A-Z][A-Z0-9]{1,9})-\d{1,6}(?=$|[_-])/.exec(lastPart(branch)) ?? [];
    return id && !NONE.has(prefix!) ? keyed(id) : undefined;
  },
};

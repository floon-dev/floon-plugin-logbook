import { numbered } from "./numbers";

/** Its issues and pull requests are numbered together. */
export const gitHub = numbered({
  name: "GitHub",
  is: (host) => host === "github.com",
  path: "issues",
  pages: /^\/([\w.-]+\/[\w.-]+)\/(?:issues|pull)\/(\d+)/,
});

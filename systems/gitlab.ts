import { numbered } from "./numbers";

/** GitLab's own, and those of others called so. */
export const gitLab = numbered({
  name: "GitLab",
  is: (host) => host.split(".").includes("gitlab"),
  path: "-/issues",
  pages: /^\/([\w./-]+?)\/-\/(?:issues|work_items)\/(\d+)/,
});

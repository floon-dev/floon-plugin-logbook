import { expect, test } from "bun:test";
import { Finder, addressesIn } from ".";

const here = { root: "/src/shop", repository: "github.com/acme/shop" };
const message = (text: string) => new Finder().inMessage(text, here)?.key;
const links = (text: string) => new Finder().byAddresses(addressesIn(text));
const branch = (name: string) => new Finder().inBranch(name, here)?.key;

test("ids are found in commits", () => {
  expect(message("#86abc1234: Fix the login")).toBe("clickup:86abc1234");
  expect(message("#1249ab12cde : Add a filter")).toBe("clickup:1249ab12cde");
  expect(message("Fix the login CU-86abc1234")).toBe("clickup:86abc1234");
  expect(message("SHOP-12 Fix the login")).toBe("key:SHOP-12");
  expect(message("Fix the login (#12)")).toBe("issue:github.com/acme/shop#12");
  expect(message("Fix the login\n\nFixes #12")).toBe("issue:github.com/acme/shop#12");
  expect(message("#86abc1234 Fix the link to github.com/acme/api/issues/7")).toBe("clickup:86abc1234");
  expect(message("Fix it\n\nhttps://github.com/acme/api/issues/7")).toBe("issue:github.com/acme/api#7");
});

test("what only looks like an id is none", () => {
  for (const text of [
    "Read files as UTF-8",
    "Hash with SHA-256 and AES-128",
    "Use gpt-5 and GPT-5",
    "Paint it #2d2d2d, not #12ab34cd",
    "Move &#39; out",
    "Release 1.2.3",
    "Tidy\n\nThe list has a #3 now",
  ]) {
    expect(message(text)).toBeUndefined();
  }
});

test("a pattern of the user's own comes first", () => {
  expect(new Finder(/\[(T\d+)\]/).inMessage("[T42] Fix #12", here)).toEqual({ key: "own:T42", id: "T42" });
});

test("ids are found in branches", () => {
  expect(branch("feature/86abc1234-login")).toBe("clickup:86abc1234");
  expect(branch("SHOP-12-login")).toBe("key:SHOP-12");
  expect(branch("jo/12-login")).toBe("issue:github.com/acme/shop#12");
  expect(branch("issue-12")).toBe("issue:github.com/acme/shop#12");
  for (const name of ["fix-2-bugs", "2026-12-cleanup", "protocol-v3", "feature/login"]) expect(branch(name)).toBeUndefined();
});

test("links lead to tasks", () => {
  const found = links("See https://app.clickup.com/t/123/SHOP-1, https://acme.atlassian.net/browse/WEB-2 and app.clickup.com/t/86abc1234");
  expect(found.map(({ key }) => key)).toEqual(["key:SHOP-1", "key:WEB-2", "clickup:86abc1234"]);
  expect(found[1]?.url).toBe("https://acme.atlassian.net/browse/WEB-2");
});

test("a number is of the repository it is in", () => {
  const at = (repository?: string) => new Finder().inMessage("Fix #12", { root: "/src/shop", repository });
  expect(at("gitlab.com/acme/tools/shop")?.url).toBe("https://gitlab.com/acme/tools/shop/-/issues/12");
  expect(at("codeberg.org/acme/shop")).toEqual({ key: "issue:codeberg.org/acme/shop#12", id: "#12" });
  expect(at()).toEqual({ key: "issue:/src/shop#12", id: "#12" });
  // By its page, it is the same one.
  expect(links("https://gitlab.com/acme/tools/shop/-/issues/12")).toEqual([at("gitlab.com/acme/tools/shop")!]);
});

test("nothing private is left of an address", () => {
  expect(addressesIn("See https://acme.dev/a/b?token=secret#x, and (http://localhost:80/x) foo.ts")).toEqual(["acme.dev/a/b"]);
});

test("another system is one more in the list", () => {
  const azure = { inText: (text: string) => (/AB#(\d+)/.test(text) ? { key: "azure:1", id: "AB#1" } : undefined) };
  expect(new Finder(undefined, [azure]).inMessage("AB#1 Fix the login", here)?.key).toBe("azure:1");
});

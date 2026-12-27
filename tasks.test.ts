import { expect, test } from "bun:test";
import { Finder } from "./systems";
import { type Work, asTask, isShared, subjectOf, taskOf } from "./tasks";

const here = { root: "/src/shop", repository: "github.com/acme/shop" };

test("some branches are for everything", () => {
  for (const name of ["main", "dev", "staging", "release/2.1", "production"]) expect(isShared(name)).toBe(true);
  for (const name of ["maintenance", "feature/main", "device-list", "protocol-v3"]) expect(isShared(name)).toBe(false);
});

test("the first source that knows decides", () => {
  const work = { key: "s:1", place: here, addresses: ["acme.atlassian.net/browse/SHOP-3"], ofBranch: { key: "branch" } };
  const find = (more: Partial<Work>) => taskOf({ ...work, ...more }, new Finder());
  expect(find({ message: "SHOP-1 Login", branch: "SHOP-2-x" })?.key).toBe("key:SHOP-1");
  expect(find({ message: "Login", branch: "SHOP-2-x" })?.key).toBe("key:SHOP-2");
  expect(find({ branch: "login" })?.key).toBe("key:SHOP-3");
  expect(find({ addresses: [...work.addresses, "linear.app/acme/issue/ENG-1"] })?.key).toBe("branch");
  expect(find({ addresses: [], ofBranch: undefined })).toBeUndefined();
});

test("titles read well", () => {
  expect(asTask("feature/discount-codes", here).title).toBe("Discount codes");
  expect(subjectOf("#86abc1234 : Fix the login", "#86abc1234")).toBe("Fix the login");
  expect(subjectOf("Fix the login (#12)\n\nMore", "#12")).toBe("Fix the login");
  expect(subjectOf("SHOP-1", "SHOP-1")).toBe("SHOP-1");
});

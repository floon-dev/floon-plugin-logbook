import { afterEach, expect, mock, setSystemTime, test } from "bun:test";
import { MINUTE } from "./work";

/** The remotes of each repository; none where git fails. */
const remotes: Record<string, string[] | undefined> = {};
let asked = 0;

mock.module("floon", () => ({
  floon: {
    call: async (_: string, { repository }: { repository: string }) => {
      asked += 1;
      const found = remotes[repository];
      if (!found) throw new Error("not_found");
      return { remotes: found.map((address) => ({ name: "origin", address })) };
    },
  },
}));

afterEach(() => setSystemTime());

test("a remote added later is found, and stays when git fails", async () => {
  const { locate, placeOf } = await import("./places");
  const began = Date.now();
  let changes = 0;
  const lookAt = async (minute: number) => {
    setSystemTime(began + minute * MINUTE);
    await locate(["/shop", "/site"], () => void (changes += 1));
    await Bun.sleep(1);
    return [placeOf("/shop").repository, placeOf("/site").repository];
  };

  remotes["/shop"] = [];
  remotes["/site"] = ["git@github.com:acme/site.git"];
  expect(await lookAt(0)).toEqual([undefined, "github.com/acme/site"]);
  remotes["/shop"] = ["https://github.com/acme/shop"];
  expect(await lookAt(5)).toEqual([undefined, "github.com/acme/site"]);
  expect([asked, changes]).toEqual([2, 1]);
  remotes["/site"] = undefined;
  expect(await lookAt(11)).toEqual(["github.com/acme/shop", "github.com/acme/site"]);
  expect([asked, changes]).toEqual([4, 2]);
});

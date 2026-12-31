/**
 * The attack rolls made against each creature during a fight — register on the Combat, read by the hit chance badge: with the
 * setting `hitChanceAfterAttacks`, players see a creature's chance to be hit and its AC only once the table has seen that many
 * attacks against it.
 */
import { describe, it, expect } from "vitest";
import { countAttack, attacksAgainst } from "../module/scripts/core/attack/attacks-against.mjs";
import { levelAfterAttacks } from "../module/scripts/core/attack/hitchance.mjs";

describe("attack rolls made against a creature: pure rule", () => {
  it("each attack roll counts one for each of its targets, hit or miss", () => {
    let log = countAttack(null, ["B"]);
    log = countAttack(log, ["B", "C"]);
    log = countAttack(log, ["B"]);
    expect(attacksAgainst(log, "B")).toBe(3);
    expect(attacksAgainst(log, "C")).toBe(1);
    expect(Array.isArray(log)).toBe(true);   // a list: an actor uuid has dots, which setFlag would read as a path
  });
  it("a creature nobody has attacked counts zero, as does one that joins late", () => {
    const log = countAttack(null, ["B"]);
    expect(attacksAgainst(log, "D")).toBe(0);
    expect(attacksAgainst(null, "B")).toBe(0);
    expect(attacksAgainst(log, null)).toBe(0);
  });
  it("a target named twice by one roll counts once; the old register is not modified in place", () => {
    const first = countAttack(null, ["B"]);
    const second = countAttack(first, ["B", "B"]);
    expect(attacksAgainst(second, "B")).toBe(2);
    expect(attacksAgainst(first, "B")).toBe(1);
  });
  it("nothing to note without a target", () => {
    expect(countAttack(null, [])).toBe(null);
    expect(countAttack([{ target: "B", count: 1 }], [null, undefined])).toBe(null);
  });
});

describe("what players see of the badge after a few attacks", () => {
  it("off at 0: the level chosen for the players, whatever the count", () => {
    expect(levelAfterAttacks("full", { attacks: 0, after: 0 })).toBe("full");
    expect(levelAfterAttacks("percent", { attacks: 0 })).toBe("percent");
    expect(levelAfterAttacks("full")).toBe("full");
  });
  it("before the number is reached: the reasons for Advantage and Disadvantage alone", () => {
    expect(levelAfterAttacks("full", { attacks: 0, after: 3 })).toBe("advantage");
    expect(levelAfterAttacks("full", { attacks: 2, after: 3 })).toBe("advantage");
    expect(levelAfterAttacks("percent", { attacks: 2, after: 3 })).toBe("advantage");
  });
  it("once it is reached: the level chosen for the players", () => {
    expect(levelAfterAttacks("full", { attacks: 3, after: 3 })).toBe("full");
    expect(levelAfterAttacks("percent", { attacks: 7, after: 3 })).toBe("percent");
  });
  it("a level that hides the percentage anyway is left as it is", () => {
    expect(levelAfterAttacks("advantage", { attacks: 5, after: 3 })).toBe("advantage");
    expect(levelAfterAttacks("off", { attacks: 0, after: 3 })).toBe("off");
    expect(levelAfterAttacks("off", { attacks: 5, after: 3 })).toBe("off");
  });
});

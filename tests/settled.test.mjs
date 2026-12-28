import { describe, it, expect } from "vitest";
import { createSettling } from "../module/scripts/core/rolls/settled.mjs";

const tick = () => new Promise(r => setTimeout(r, 0));

describe("the total of a check once its after-roll questions are answered", () => {
  it("a roll nobody asks about keeps its own total", async () => {
    const { total } = createSettling();
    expect(await total({ total: 12 })).toBe(12);
  });

  it("the verdict waits for the answer, then reads the total it leaves", async () => {
    const { note, total } = createSettling();
    const roll = { total: 7 };
    let answer;
    note(roll, new Promise(r => { answer = r; }));
    let read = null;
    const verdict = total(roll).then(t => { read = t; });
    await tick();
    expect(read).toBe(null);
    answer(18);
    await verdict;
    expect(read).toBe(18);
    expect(roll.total).toBe(7);
  });

  it("the dice asked about last have the last word", async () => {
    const { note, total } = createSettling();
    const roll = { total: 7 };
    const heroic = note(roll, Promise.resolve(11));
    note(roll, heroic.then(t => t + 4));
    expect(await total(roll)).toBe(15);
  });

  it("two checks of the same creature do not mix", async () => {
    const { note, total } = createSettling();
    const [first, second] = [{ total: 7 }, { total: 7 }];
    note(first, Promise.resolve(20));
    expect(await total(second)).toBe(7);
    expect(await total(first)).toBe(20);
  });

  it("a roll kept as it is, or an answer that is no number, leaves the roll's own total", async () => {
    const { note, total } = createSettling();
    for ( const answer of [undefined, null, NaN] ) {
      const roll = { total: 9 };
      note(roll, Promise.resolve(answer));
      expect(await total(roll)).toBe(9);
    }
  });

  it("a question that fails does not lose the verdict, and its caller still sees the error", async () => {
    const { note, total } = createSettling();
    const roll = { total: 9 };
    const noted = note(roll, Promise.reject(new Error("window broken")));
    await expect(noted).rejects.toThrow("window broken");
    expect(await total(roll)).toBe(9);
  });

  it("no roll (window closed, roll refused): null, and nothing to note", async () => {
    const { note, total } = createSettling();
    expect(await note(undefined, Promise.resolve(undefined))).toBe(undefined);
    expect(await total(undefined)).toBe(null);
  });
});

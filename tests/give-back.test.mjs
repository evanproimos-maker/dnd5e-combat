import { afterAll, beforeAll, beforeEach, describe, it, expect, vi } from "vitest";
import { freshBudget } from "../module/scripts/core/turn/turn.mjs";
import { GIVE_BACK_KINDS, spentKinds, giveBack } from "../module/scripts/core/turn/give-back.mjs";

/**
 * #530: the GM gives back to a creature in the running fight what it spent. The rule (core/turn/give-back.mjs), then the write and the
 * whisper (runtime/turn/give-back.mjs) and the entries of the token's menu (ui/menu-entries-gm.mjs) with Foundry stood in for.
 */
const said = [];
const opened = [];
vi.mock("../module/scripts/runtime/shared.mjs", () => ({ loc: key => key, locEsc: (key, data) => `${key}|${data.name}`, log: () => {},
  say: async (speaker, line, flags, options) => { said.push({ speaker, line, flags, whisper: options?.whisper }); } }));
vi.mock("../module/scripts/adapter/turn/turn.mjs", async () => {
  const { freshBudget } = await import("../module/scripts/core/turn/turn.mjs");
  return { freshBudgetFor: combatant => freshBudget({ reactions: combatant.reactions ?? 1 }), historyCosts: token => ({ spent: token?.moved ?? 0, excluded: 0 }),
    writeBudget: async (combatant, budget) => { combatant.flags.turn = budget; } };
});
vi.mock("../module/scripts/ui/pointer-menu.mjs", () => ({ openMenu: (event, entries) => opened.push(entries) }));
for ( const [file, names] of Object.entries({ "ui/group-roll.mjs": ["groupRollEntry"], "ui/debug-report.mjs": ["debugMenuEntry"], "ui/effect-applier.mjs": ["effectApplierEntry"],
  "ui/success-at-cost.mjs": ["atCostMenuEntry"], "runtime/rolls/heroic.mjs": ["setHeroic"], "runtime/characters/catalyst.mjs": ["armCatalyst", "catalystArmed", "catalystOf"] }) ) {
  vi.doMock(`../module/scripts/${file}`, () => Object.fromEntries(names.map(name => [name, () => null])));
}
vi.doMock("../module/scripts/runtime/table/player-waits.mjs", () => ({ forceWait: () => {}, waitsOf: () => [] }));

const fresh = freshBudget();
const spentAll = { ...fresh, action: 0, bonus: 0, reaction: 0, reactedAt: "1.2", attacks: { granted: 2, used: 1 }, multi: { plan: {}, used: [["bite"]] },
  spellsInAttack: ["war-magic"], flurry: 2, fleetStep: true, stood: 15 };

describe("what the GM can give back, and what comes back (#530)", () => {
  it("nothing is spent in a fresh budget; each of the four shows once it is", () => {
    expect(spentKinds(fresh, fresh)).toEqual([]);
    expect(spentKinds(spentAll, fresh)).toEqual(GIVE_BACK_KINDS);
    expect(spentKinds({ ...fresh, bonus: 0 }, fresh)).toEqual(["bonus"]);
    expect(spentKinds(fresh, fresh, 10)).toEqual(["movement"]);
    expect(spentKinds({ ...fresh, stopped: true }, fresh)).toEqual(["movement"]);
  });

  it("one at a time, never above the normal amount", () => {
    expect(giveBack(spentAll, fresh, "bonus").bonus).toBe(1);
    expect(giveBack(fresh, fresh, "bonus")).toBe(fresh);
    expect(giveBack({ ...fresh, action: 2 }, fresh, "action").action).toBe(2);   // Action Surge: above normal already, nothing to give
    const three = freshBudget({ reactions: 3 });
    const one = giveBack({ ...three, reaction: 0, reactedAt: "1.2" }, three, "reaction");
    expect([one.reaction, one.reactedAt]).toEqual([1, null]);
    expect(giveBack({ ...three, reaction: 3 }, three, "reaction").reaction).toBe(3);
  });

  it("the Action comes back whole: the Attack action or the Multiattack it had opened is closed", () => {
    const back = giveBack(spentAll, fresh, "action");
    expect([back.action, back.attacks, back.multi, back.spellsInAttack]).toEqual([1, { granted: 0, used: 0 }, null, []]);
    expect([back.bonus, back.reaction, back.stood, back.flurry]).toEqual([0, 0, 15, 2]);
  });

  it("the Bonus Action comes back without the free strikes or the free Step of the Wind it had opened", () => {
    const back = giveBack(spentAll, fresh, "bonus");
    expect([back.bonus, back.flurry, back.flurryAny, back.fleetStep]).toEqual([1, 0, false, false]);
    expect([back.action, back.attacks.granted]).toEqual([0, 2]);
  });

  it("the movement comes back whole, a Dash taken is kept; an unknown kind changes nothing", () => {
    const moved = { ...fresh, climbed: 5, stood: 15, jumped: 10, windward: 5, stopped: true, dashed: true, dashes: 1 };
    const back = giveBack(moved, fresh, "movement");
    expect([back.climbed, back.stood, back.jumped, back.windward, back.stopped, back.dashes]).toEqual([0, 0, 0, 0, false, 1]);
    expect(giveBack(fresh, fresh, "movement")).toBe(fresh);
    expect(giveBack(fresh, fresh, "movement", 10)).not.toBe(fresh);
    expect(giveBack(spentAll, fresh, "limited")).toBe(spentAll);
  });
});

describe("the entries of the token's menu and what they write (#530)", () => {
  const kept = Object.fromEntries(["game", "ChatMessage"].map(k => [k, globalThis[k]]));
  let givableTo, giveBackTo, pushGroupRoll, refundAcrossRenewal;
  let token, combatant;
  /** The card of a use that spent something: its `spent` record, merged by `setFlag` as Foundry does. */
  const card = (before, after) => {
    const flags = { spent: { combatant: "c1", before, after } };
    return { getFlag: (scope, key) => flags[key], setFlag: async (scope, key, value) => { flags[key] = { ...flags[key], ...value, after: { ...flags[key].after, ...value.after } }; } };
  };
  const labels = () => { const entries = []; pushGroupRoll(entries, token); return entries; };

  beforeAll(async () => {
    globalThis.ChatMessage = { getWhisperRecipients: () => [{ id: "gm1" }, { id: "gm2" }] };
    ({ givableTo, giveBackTo } = await import("../module/scripts/runtime/turn/give-back.mjs"));
    ({ pushGroupRoll } = await import("../module/scripts/ui/menu-entries-gm.mjs"));
    ({ refundAcrossRenewal } = await import("../module/scripts/core/turn/reaction-renewal.mjs"));
  }, 60000);
  afterAll(() => { for ( const [k, v] of Object.entries(kept) ) { if ( v === undefined ) delete globalThis[k]; else globalThis[k] = v; } });
  beforeEach(() => {
    said.length = 0;
    opened.length = 0;
    token = { id: "ogre", name: "Ogre", moved: 0, cleared: 0, clearMovementHistory: async () => { token.cleared += 1; token.moved = 0; } };
    combatant = { id: "c1", name: "Ogre", token, flags: { turn: { ...fresh } }, getFlag: (scope, key) => combatant.flags[key] };
    globalThis.game = { user: { isGM: true }, messages: { contents: [] },
      combat: { started: true, combatant: null, getCombatantsByToken: t => ((t.id === token.id) ? [combatant] : []) } };
  });

  it("nothing spent: no entry", () => {
    expect(givableTo(token)).toEqual([]);
    expect(labels()).toEqual([]);
  });

  it("one thing spent: its entry; the click gives it back, whispers one line to the GMs, and the entry is gone", async () => {
    combatant.flags.turn = { ...fresh, action: 0 };
    const [entry, ...others] = labels();
    expect([entry.label, entry.group, others.length]).toEqual(["Rendre.Entree.action", "gm", 0]);
    await entry.run();
    expect(combatant.flags.turn.action).toBe(1);
    expect(said).toEqual([{ speaker: { token }, line: "Rendre.Note.action|Ogre", flags: { giveBack: { kind: "action", combatant: "c1" } }, whisper: ["gm1", "gm2"] }]);
    expect(labels()).toEqual([]);
  });

  it("several things spent: one entry that lists them", async () => {
    combatant.flags.turn = { ...fresh, bonus: 0, reaction: 0 };
    const entries = labels();
    expect(entries.map(e => e.label)).toEqual(["Rendre.Choix"]);
    entries[0].run({});
    expect(opened[0].map(e => e.label)).toEqual(["Rendre.Entree.bonus", "Rendre.Entree.reaction"]);
    await opened[0][1].run();
    expect([combatant.flags.turn.bonus, combatant.flags.turn.reaction]).toEqual([0, 1]);
  });

  it("the movement: the budget's own counters and the core's history of the turn", async () => {
    token.moved = 20;
    combatant.flags.turn = { ...fresh, stood: 15 };
    expect(givableTo(token)).toEqual(["movement"]);
    expect(await giveBackTo(token, "movement")).toBe(true);
    expect([combatant.flags.turn.stood, token.cleared, givableTo(token)]).toEqual([0, 1, []]);
  });

  it("given back, then its use is cancelled: the refund of that use adds nothing on top", async () => {
    const used = card({ ...fresh }, { ...fresh, action: 0, attacks: { granted: 2, used: 1 } });
    game.messages.contents = [card({ ...fresh, renewedAfter: "earlier" }, { ...fresh, action: 0, renewedAfter: "earlier" }), used];
    combatant.flags.turn = used.getFlag("dnd5e-combat", "spent").after;
    expect(await giveBackTo(token, "action")).toBe(true);
    const spent = used.getFlag("dnd5e-combat", "spent");
    expect(refundAcrossRenewal(combatant.flags.turn, spent.before, spent.after).action).toBe(1);
    expect(game.messages.contents[0].getFlag("dnd5e-combat", "spent").after.action).toBe(0);   // a use of before the renewal is left alone
  });

  it("out of its turn too, and with no budget written yet nothing counts as spent", async () => {
    game.combat.combatant = { id: "someone-else" };
    combatant.flags.turn = { ...fresh, reaction: 0 };
    expect(await giveBackTo(token, "reaction")).toBe(true);
    delete combatant.flags.turn;
    expect(givableTo(token)).toEqual([]);
  });

  it("what was not spent cannot be given; nothing for a player, out of a fight, or for a token that is not in it", async () => {
    combatant.flags.turn = { ...fresh, action: 0 };
    expect(await giveBackTo(token, "bonus")).toBe(false);
    game.user.isGM = false;
    expect(labels()).toEqual([]);
    expect(await giveBackTo(token, "action")).toBe(false);
    game.user.isGM = true;
    game.combat.started = false;
    expect(givableTo(token)).toEqual([]);
    game.combat.started = true;
    expect(givableTo({ id: "bystander" })).toEqual([]);
    expect(givableTo({ id: "ogre" })).toEqual([]);   // a token of the same id on another scene is not this combatant's
    expect([combatant.flags.turn.action, said.length]).toEqual([0, 0]);
  });
});

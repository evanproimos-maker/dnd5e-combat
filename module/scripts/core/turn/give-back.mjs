/**
 * #530: what the GM gives back to a creature in a fight: its Action, its Bonus Action, its Reaction or its movement, each only when it was
 * spent and never above the normal amount (that of a fresh budget). What it had opened and not used goes with it (the attacks left of an
 * Attack action, the strikes of Flurry of Blows); what it did stays done: a Dash taken keeps its movement, the budget does not say what
 * paid for it. Pure.
 */

/** What can be given back, in the menu's order. */
export const GIVE_BACK_KINDS = Object.freeze(["action", "bonus", "reaction", "movement"]);

/** The movement the budget counts beside the core's history (stairs, standing up, a fixed jump, a headwind), and the stop of a command. */
const NO_MOVEMENT = Object.freeze({ climbed: 0, stood: 0, jumped: 0, windward: 0, stopped: false });

const movementSpent = (budget, moved) => (moved > 0) || (budget.climbed > 0) || (budget.stood > 0) || (budget.windward > 0) || (budget.stopped === true);

/**
 * What the creature spent, among `GIVE_BACK_KINDS`.
 * @param {object} budget   Its budget as stored, not as an effect lowers it for a time when it is read (Stinking Cloud).
 * @param {object} fresh    The normal amounts (`freshBudget`).
 * @param {number} [moved]  The movement spent in the core's history of the turn.
 * @returns {string[]}
 */
export function spentKinds(budget, fresh, moved=0) {
  return GIVE_BACK_KINDS.filter(kind => ((kind === "movement") ? movementSpent(budget, moved) : ((budget[kind] ?? 0) < (fresh[kind] ?? 0))));
}

/**
 * The budget once `kind` is given back; the same budget when it was not spent. One Action, Bonus Action or Reaction at a time; the
 * movement whole (the core's history is emptied by the caller).
 * @param {object} budget
 * @param {object} fresh
 * @param {string} kind     One of `GIVE_BACK_KINDS`.
 * @param {number} [moved]
 */
export function giveBack(budget, fresh, kind, moved=0) {
  if ( !spentKinds(budget, fresh, moved).includes(kind) ) return budget;
  if ( kind === "movement" ) return { ...budget, ...NO_MOVEMENT };
  const next = { ...budget, [kind]: (budget[kind] ?? 0) + 1 };
  // The Action comes back whole: the attacks left of the Attack action or of the Multiattack it had opened would come on top of it.
  if ( kind === "action" ) Object.assign(next, { attacks: { granted: 0, used: 0 }, multi: null, spellsInAttack: [] });
  // Likewise the free strikes and the free Step of the Wind a Bonus Action had opened (Flurry of Blows, Fleet Step).
  if ( kind === "bonus" ) Object.assign(next, { flurry: 0, flurryAny: false, fleetStep: false });
  // Several Reactions per round, one per game turn: the one given back no longer counts for its turn.
  if ( kind === "reaction" ) next.reactedAt = null;
  return next;
}

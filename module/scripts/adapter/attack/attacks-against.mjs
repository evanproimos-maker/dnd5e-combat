/**
 * The attack rolls made against each creature of the current Combat (`flags.dnd5e-combat.attacksAgainst`), readable by all
 * clients, written by the executor at an attack's verdict (runtime/engine/engine-commands.mjs, `echo`) beside the register of the
 * turn (adapter/attack/attacked-this-turn.mjs). Pure rule: core/attack/attacks-against.mjs.
 * Kept only while the setting `hitChanceAfterAttacks` asks for it (ui/hitchance.mjs); it ends with the Combat.
 */

import { MODULE_ID } from "../../constants.mjs";
import { countAttack, attacksAgainst } from "../../core/attack/attacks-against.mjs";
import { settingOr } from "../settings.mjs";

export const AGAINST_FLAG = "attacksAgainst";

/** The attack rolls made against `actor` during the current combat (0 without combat). */
export function attacksAgainstActor(actor) {
  const combat = globalThis.game?.combat;
  if ( !combat?.started || !actor?.uuid ) return 0;
  return attacksAgainst(combat.getFlag?.(MODULE_ID, AGAINST_FLAG), actor.uuid);
}

let queue = Promise.resolve();

/**
 * Counts a resolved attack roll against `targets` (actors), hit or miss. Outside combat, or with the setting at 0, nothing.
 * Writes are queued: two close verdicts do not overwrite each other.
 */
export function countAttackAgainst(targets) {
  const combat = globalThis.game?.combat;
  if ( !combat?.started || !(settingOr("hitChanceAfterAttacks", 0) > 0) ) return queue;
  const ids = targets.map(t => t?.uuid).filter(Boolean);
  queue = queue.then(async () => {
    const next = countAttack(combat.getFlag?.(MODULE_ID, AGAINST_FLAG), ids);
    if ( next ) await combat.setFlag(MODULE_ID, AGAINST_FLAG, next);
  }).catch(err => console.error(`${MODULE_ID} | attacks against a creature not counted`, err));
  return queue;
}

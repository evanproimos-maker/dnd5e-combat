/**
 * #530: the GM gives back to a creature in the running fight what it spent: its Action, its Bonus Action, its Reaction or its movement
 * (rule: core/turn/give-back.mjs). From the token's menu (ui/menu-entries-gm.mjs), on the client of the GM who clicks, as a click on the
 * tracker's pips corrects a budget (ui/budget.mjs). In the creature's turn or out of it; its next turn renews its budget as always
 * (runtime/turn/turn.mjs), so nothing given back outlives it. One line whispered to the GMs keeps a trace.
 */

import { MODULE_ID } from "../../constants.mjs";
import { spentKinds, giveBack } from "../../core/turn/give-back.mjs";
import { freshBudgetFor, historyCosts, writeBudget } from "../../adapter/turn/turn.mjs";
import { locEsc, log, say } from "../shared.mjs";

/** The token's own combatant in the running fight (a linked actor may have several tokens in it), or null. */
function combatantOf(token) {
  if ( !token || !game.combat?.started ) return null;
  const all = game.combat.getCombatantsByToken(token).filter(c => c.token === token);
  return all.find(c => c.id === game.combat.combatant?.id) ?? all[0] ?? null;
}

/** The budget as stored: `readBudget` lowers it while an effect lasts (Stinking Cloud), and writing that back would make it permanent. */
const storedBudget = combatant => combatant.getFlag(MODULE_ID, "turn") ?? freshBudgetFor(combatant);

const spentBy = combatant => spentKinds(storedBudget(combatant), freshBudgetFor(combatant), historyCosts(combatant.token).spent);

/** The newest card of this budget that spent `kind`: cancelled later, it would give it back a second time (runtime/turn/turn.mjs). */
function payingCard(combatant, kind, budget) {
  return game.messages.contents.findLast(message => {
    const spent = message.getFlag(MODULE_ID, "spent");
    return (spent?.combatant === combatant.id) && ((spent.after?.renewedAfter ?? null) === (budget.renewedAfter ?? null))
      && ((spent.before?.[kind] ?? 0) > (spent.after?.[kind] ?? 0));
  }) ?? null;
}

/**
 * What the GM can give back to this token now: what its creature spent, in the menu's order. Nothing for a player, out of a fight, or
 * for a token that is not in it.
 * @param {TokenDocument} token
 * @returns {string[]}  Among `action`, `bonus`, `reaction`, `movement`.
 */
export function givableTo(token) {
  const combatant = game.user.isGM ? combatantOf(token) : null;
  return combatant ? spentBy(combatant) : [];
}

/**
 * Gives it back: the budget written, the turn's movement history emptied for the movement (a walk still being drawn is already in it,
 * and is given back with the rest), one line whispered to the GMs.
 * @param {TokenDocument} token
 * @param {string} kind
 * @returns {Promise<boolean>}  false when there was nothing to give back.
 */
export async function giveBackTo(token, kind) {
  const combatant = game.user.isGM ? combatantOf(token) : null;
  if ( !combatant || !spentBy(combatant).includes(kind) ) return false;
  const moved = historyCosts(combatant.token).spent;
  const budget = storedBudget(combatant);
  await writeBudget(combatant, giveBack(budget, freshBudgetFor(combatant), kind, moved));
  // The use that had spent it owes it no more: its refund adds what the use took, whatever the budget holds, and would pass the normal amount.
  const card = (kind === "movement") ? null : payingCard(combatant, kind, budget);
  if ( card ) await card.setFlag(MODULE_ID, "spent", { after: { [kind]: card.getFlag(MODULE_ID, "spent").before[kind] } });
  // As a turn in a row starts its movement again (runtime/turn/extra-turns.mjs).
  if ( kind === "movement" ) await combatant.token?.clearMovementHistory?.();
  const name = combatant.token?.name ?? combatant.name;
  await say({ token: combatant.token }, locEsc(`Rendre.Note.${kind}`, { name }), { giveBack: { kind, combatant: combatant.id } },
    { whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id) });
  log(`${name}: ${kind} given back by the GM`);
  return true;
}

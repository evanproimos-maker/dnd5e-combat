/**
 * The total of a check once its after-roll questions are answered (Heroic Inspiration, a feature's die, a neighbour's help, Bardic
 * Inspiration). dnd5e hands the roll back as soon as it is made, and never rewrites it: the listeners that ask those questions note
 * here what the total will be, and a verdict the engine takes itself waits for that instead of reading the first die.
 *
 * Pure: a roll is only a key and its `total`.
 */

/**
 * @returns {{note: (roll: object, promise: Promise<number|undefined>) => Promise<number|undefined>, total: (roll: object) => Promise<number|null>}}
 *   `note`: this promise will give the total of `roll` (a later note replaces the earlier one); returned as it is, so that its caller still
 *   sees it fail. `total`: that total, the roll's own when nothing was noted or the questions failed, null without a roll.
 */
export function createSettling() {
  const settling = new WeakMap();
  return {
    note(roll, promise) {
      if ( roll ) settling.set(roll, promise);
      return promise;
    },
    async total(roll) {
      let settled = null;
      try { settled = await settling.get(roll); } catch { /* reported by the listener's route: the roll stands */ }
      return Number.isFinite(settled) ? settled : (roll?.total ?? null);
    }
  };
}

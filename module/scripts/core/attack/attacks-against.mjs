/**
 * How many attack rolls were made against each creature during the current fight — pure rule. The register lives on the Combat
 * (adapter/attack/attacks-against.mjs) and ends with it. The hit chance badge reads it: with the setting `hitChanceAfterAttacks`,
 * players learn a creature's chance to be hit and its AC from the attacks the table has seen against it, as at a real table
 * (core/attack/hitchance.mjs, `levelAfterAttacks`).
 *
 * Register: `[{ target, count }]` (actor uuids: an unlinked token has its own). A list, not one key per creature: a uuid has
 * dots, which `setFlag` would read as a path.
 */

/**
 * The register after an attack roll against `targets`: each of them counts one more, hit or miss.
 * @returns {object[]|null}  The new register, or null if there is nothing to note (no target).
 */
export function countAttack(log, targets=[]) {
  const list = [...new Set([targets].flat().filter(Boolean))];
  if ( !list.length ) return null;
  const next = (Array.isArray(log) ? log : []).map(e => ({ ...e }));
  for ( const target of list ) {
    const entry = next.find(e => e.target === target);
    if ( entry ) entry.count = (entry.count ?? 0) + 1;
    else next.push({ target, count: 1 });
  }
  return next;
}

/** The attack rolls made against `target` so far (0: none, or no register). */
export function attacksAgainst(log, target) {
  if ( !target || !Array.isArray(log) ) return 0;
  return log.find(e => e.target === target)?.count ?? 0;
}

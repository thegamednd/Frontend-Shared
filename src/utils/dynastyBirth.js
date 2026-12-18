/**
 * Whether a child reads as born outside marriage once a brand new person becomes their other parent.
 * Someone just added has no marriage yet, so the marriages can only say no.
 * legitimate: true, false, or left out to follow the marriages. An adopted child was not born to them at all.
 */
export function isOutsideMarriage({ legitimate, otherParentId, adopted }) {
    if (adopted || legitimate === true) return false;
    return legitimate === false || !!otherParentId;
}

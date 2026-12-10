// A credit is worth about one US cent. API-AI charges each answer by the work it took.

/**
 * Credit packs, priced in USD. Must match PACKS in API-AI payment.service.ts, which rejects a
 * payment for any other amount.
 */
export const AI_PACKS = [
  { label: 'Small Keg', credits: 450, price: '5.00' },
  { label: 'Standard Keg', credits: 950, price: '10.00' },
  { label: 'Large Keg', credits: 2500, price: '25.00' },
];

export function formatCredits(amount) {
  return `${amount.toLocaleString('en-US')} ${amount === 1 ? 'credit' : 'credits'}`;
}

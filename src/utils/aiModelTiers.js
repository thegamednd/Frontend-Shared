// Lorekeeper LLM tiers — must stay in sync with API-AI model-tiers.ts.
export const MODEL_TIERS = [
  { value: 'standard', label: 'Standard' },
  { value: 'enhanced', label: 'Enhanced' },
];

export const DEFAULT_TIER = 'standard';

// 'premium' is the retired slug for the old Best tier; saved account prefs map to
// Enhanced, which uses the same model.
export function normalizeTier(value) {
  return value === 'premium' ? 'enhanced' : value || DEFAULT_TIER;
}

export function isValidTier(value) {
  return MODEL_TIERS.some((t) => t.value === value);
}

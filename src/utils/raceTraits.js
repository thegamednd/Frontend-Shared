// Racial traits are stored as { name, description }. Older data may hold plain strings, or
// Name/Description with capitals, so every reader goes through here.
export function normalizeTraits(traits) {
    if (!Array.isArray(traits)) return [];
    return traits.map(t => (typeof t === 'string'
        ? { name: t, description: '' }
        : { name: t?.name ?? t?.Name ?? '', description: t?.description ?? t?.Description ?? '' }));
}

// The traits worth showing a reader: those with a name or a description.
export function traitsToShow(traits) {
    return normalizeTraits(traits)
        .map(t => ({ name: String(t.name).trim(), description: String(t.description).trim() }))
        .filter(t => t.name || t.description);
}

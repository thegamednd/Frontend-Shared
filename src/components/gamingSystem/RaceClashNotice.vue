<template>
  <section v-if="clashes.length" class="race-clash-notice" aria-labelledby="race-clash-heading">
    <h2 id="race-clash-heading">
      <span class="material-symbols-outlined" aria-hidden="true">content_copy</span>
      Races with the same name
    </h2>
    <p class="notice-body">These races share a name, so characters with that race may show either one. Rename or disable one of each in the race list below.</p>
    <ul class="clash-list">
      <li v-for="clash in clashes" :key="clash.name">{{ clash.name }}: {{ joinSources(clash.sources) }}</li>
    </ul>
  </section>
</template>

<script setup>
defineProps({
  clashes: { type: Array, default: () => [] },
});

function joinSources(sources) {
  if (sources.length <= 1) return sources.join('');
  return `${sources.slice(0, -1).join(', ')} and ${sources[sources.length - 1]}`;
}
</script>

<style scoped>
.race-clash-notice {
  background: rgba(255, 193, 7, 0.07);
  border: 1px solid rgba(255, 193, 7, 0.4);
  border-left-width: 4px;
  border-radius: 0.75rem;
  padding: 1rem 1.25rem;
  color: #ffffff;
  min-width: 0;
}

.race-clash-notice h2 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0 0 0.5rem 0;
  color: var(--theme-accent);
  font-size: 1.15rem;
  font-weight: 700;
}

.notice-body {
  margin: 0 0 0.75rem 0;
  color: #ccc;
  font-size: 0.95rem;
  line-height: 1.6;
}

.clash-list {
  margin: 0;
  padding-left: 1.25rem;
  color: #fff;
  font-size: 0.95rem;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
</style>

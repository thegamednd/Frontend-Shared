<template>
  <section class="replaced-race-notice" :aria-labelledby="headingId">
    <h2 :id="headingId">
      <span class="material-symbols-outlined" aria-hidden="true">swap_horiz</span>
      Characters still using {{ item.oldName }}
    </h2>
    <p class="notice-body">{{ item.packageName }}'s {{ item.newName }} replaced your {{ item.oldName }} race. {{ count }} {{ count === 1 ? 'character' : 'characters' }} still {{ count === 1 ? 'lists' : 'list' }} {{ item.oldName }}.</p>
    <button type="button" class="btn-move" :disabled="busy" @click="$emit('move')">
      <span v-if="busy" class="spinner" aria-hidden="true"></span>
      <span v-else class="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
      Move them to {{ item.newName }}
    </button>
  </section>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  item: { type: Object, required: true },
  busy: { type: Boolean, default: false },
});
defineEmits(['move']);

const count = computed(() => (props.item.characters || []).length);
const headingId = computed(() => `replaced-race-${String(props.item.oldName).replace(/\W+/g, '-').toLowerCase()}`);
</script>

<style scoped>
.replaced-race-notice {
  background: color-mix(in srgb, var(--theme-accent) 8%, transparent);
  border: 1px solid color-mix(in srgb, var(--theme-accent) 40%, transparent);
  border-left-width: 4px;
  border-radius: 0.75rem;
  padding: 1rem 1.25rem;
  color: #ffffff;
  min-width: 0;
}

.replaced-race-notice h2 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0 0 0.5rem 0;
  color: var(--theme-accent);
  font-size: 1.15rem;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.notice-body {
  margin: 0 0 1rem 0;
  color: #ccc;
  font-size: 0.95rem;
  line-height: 1.6;
}

.btn-move {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-height: 2.75rem;
  max-width: 100%;
  padding: 0.6rem 1.25rem;
  background: linear-gradient(135deg, var(--theme-accent) 0%, #e6b373 100%);
  color: var(--theme-bg-surface);
  border: none;
  border-radius: 0.5rem;
  font-size: 0.95rem;
  font-weight: 600;
  cursor: pointer;
  overflow-wrap: anywhere;
}

.btn-move:hover:not(:disabled) {
  box-shadow: 0 2px 8px color-mix(in srgb, var(--theme-accent) 30%, transparent);
}

.btn-move:focus-visible {
  outline: 2px solid #ffffff;
  outline-offset: 2px;
}

.btn-move:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.spinner {
  width: 1rem;
  height: 1rem;
  border: 2px solid color-mix(in srgb, var(--theme-bg-surface) 30%, transparent);
  border-top-color: var(--theme-bg-surface);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

@media (prefers-reduced-motion: reduce) {
  .spinner { animation-duration: 2s; }
}

@media (max-width: 480px) {
  .btn-move { width: 100%; }
}
</style>

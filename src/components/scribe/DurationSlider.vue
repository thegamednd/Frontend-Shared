<template>
    <div class="duration-section">
        <label class="duration-label">
            {{ label }}: <strong>{{ formatHm(modelValue) }}</strong>
            <input
                type="range"
                class="duration-slider"
                :min="MIN_CHECK_MINUTES"
                :max="MAX_CHECK_MINUTES"
                step="15"
                :value="modelValue"
                :aria-valuetext="formatHm(modelValue)"
                @input="$emit('update:modelValue', Number($event.target.value))"
            />
        </label>
        <div class="duration-scale" aria-hidden="true">
            <span>30m</span>
            <span>2h</span>
            <span>4h</span>
        </div>
    </div>
</template>

<script setup>
import { formatHm, MAX_CHECK_MINUTES, MIN_CHECK_MINUTES } from '@shared/utils/sessionLength';

defineProps({
    /** Minutes, in quarter hours. */
    modelValue: { type: Number, required: true },
    label: { type: String, required: true },
});
defineEmits(['update:modelValue']);
</script>

<style scoped>
.duration-section {
    display: flex;
    flex-direction: column;
    gap: 0.4em;
    padding: 0.6em 0.2em 0.4em;
}

.duration-label {
    font-size: 0.95rem;
    color: bisque;
}

.duration-label strong {
    color: gold;
    font-weight: 700;
    margin-left: 0.3em;
}

.duration-slider {
    display: block;
    box-sizing: border-box;
    width: 100%;
    height: 2rem;
    margin: 0.2em 0 0;
    accent-color: gold;
    cursor: pointer;
}

.duration-scale {
    position: relative;
    height: 1em;
    font-size: 0.75rem;
    color: color-mix(in srgb, bisque 60%, transparent);
    margin-top: -0.2em;
}

.duration-scale span {
    position: absolute;
    white-space: nowrap;
}

.duration-scale span:nth-child(1) {
    left: 0;
}

/* 2h = 120 min, scale = 30..240 → (120-30)/(240-30) ≈ 42.86% */
.duration-scale span:nth-child(2) {
    left: 42.86%;
    transform: translateX(-50%);
}

.duration-scale span:nth-child(3) {
    right: 0;
}
</style>

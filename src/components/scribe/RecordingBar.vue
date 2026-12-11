<template>
    <RouterLink
        v-if="recording.view"
        :to="{ name: 'RealmScribe' }"
        :class="['recordingBar', { paused: recording.view.isPaused }]"
        title="Go to the recording"
        @click="showRecording"
    >
        <span
            v-if="recording.view.isPaused"
            class="material-symbols-outlined"
            aria-hidden="true"
            >pause_circle</span
        >
        <span v-else class="dot" aria-hidden="true"></span>
        <span class="words">{{ words }}</span>
        <span class="time">{{ formatDuration(recording.view.duration) }}</span>
    </RouterLink>
</template>

<script setup>
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { useRecordingStore } from '@shared/stores/recording';
import { useScribeStore } from '@shared/stores/scribe';
import { formatDuration } from '@shared/utils/sessionLength';

const recording = useRecordingStore();
const scribeStore = useScribeStore();

const words = computed(() => {
    if (recording.view.isEnding) return 'Saving';
    return recording.view.isPaused ? 'Paused' : 'Recording';
});

// The Scribe page shows whichever session is open, so close any other one
function showRecording() {
    if (scribeStore.currentSession?.sessionId !== recording.view?.sessionId) {
        scribeStore.clearCurrentSession();
    }
}
</script>

<style scoped>
.recordingBar {
    display: flex;
    align-items: center;
    gap: 0.5em;
    box-sizing: border-box;
    padding: 0.4em 0.8em;
    background: color-mix(in srgb, var(--theme-bg-primary) 95%, transparent);
    border: 1px solid var(--theme-accent);
    border-radius: 0.5em;
    color: var(--theme-accent);
    font-size: 0.9em;
    line-height: 1.2;
    text-decoration: none;
    white-space: nowrap;
}

.recordingBar:hover,
.recordingBar:focus-visible {
    background: var(--theme-bg-surface-hover);
    border-color: var(--theme-accent-hover);
    color: var(--theme-accent-hover);
}

.words {
    overflow: hidden;
    text-overflow: ellipsis;
}

.time {
    margin-left: auto;
    font-variant-numeric: tabular-nums;
}

.dot {
    flex: none;
    width: 0.7em;
    height: 0.7em;
    border-radius: 50%;
    background: var(--theme-danger);
    animation: recordingBarPulse 1.5s ease-in-out infinite;
}

.recordingBar .material-symbols-outlined {
    font-size: 1.2em;
}

@keyframes recordingBarPulse {
    50% {
        opacity: 0.3;
    }
}

@media (prefers-reduced-motion: reduce) {
    .dot {
        animation: none;
    }
}
</style>

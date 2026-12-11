<template>
    <!-- Esc must not hide a question the recording is waiting on -->
    <dialog
        ref="dialogRef"
        class="guard-modal"
        @cancel.prevent
        @close="showWaiting"
    >
        <template v-if="asking === 'activity'">
            <div class="guard-modal-header">
                <h4>Session Check</h4>
            </div>
            <div class="guard-modal-body">
                <p>
                    You have been recording for
                    {{ formatDuration(recording.view.duration) }}. Are you still
                    playing?
                </p>
                <DurationSlider
                    v-model="extendMinutes"
                    class="extendPicker"
                    label="Extend by"
                />
                <p class="guard-hint">
                    The recording ends if nobody answers within 10 minutes.
                </p>
            </div>
            <div class="guard-modal-actions">
                <button class="btn-danger" @click="endSession">
                    <span class="material-symbols-outlined">stop</span>
                    End Session
                </button>
                <button
                    class="btn-primary"
                    @click="extend"
                >
                    <span class="material-symbols-outlined">schedule</span>
                    Extend by {{ formatHm(extendMinutes) }}
                </button>
            </div>
        </template>

        <template v-else-if="asking === 'pause'">
            <div class="guard-modal-header">
                <h4>Session Paused</h4>
            </div>
            <div class="guard-modal-body">
                <p>
                    Your session has been paused. Would you like to continue
                    recording?
                </p>
            </div>
            <div class="guard-modal-actions">
                <button class="btn-primary" @click="recording.resume()">
                    <span class="material-symbols-outlined">play_arrow</span>
                    Continue Recording
                </button>
                <button class="btn-secondary" @click="recording.snooze()">
                    <span class="material-symbols-outlined">snooze</span>
                    Snooze 15 Minutes
                </button>
            </div>
        </template>

        <template v-else-if="asking === 'silence'">
            <div class="guard-modal-header">
                <h4>No Audio Detected</h4>
            </div>
            <div class="guard-modal-body">
                <p>
                    No sound has been detected for 30 seconds. Your microphone
                    may not be working.
                </p>
                <p class="silence-hint">
                    Select a different microphone or dismiss this alert.
                </p>
                <div class="silence-mic-list">
                    <label
                        v-for="(mic, index) in mics"
                        :key="mic.deviceId"
                        class="mic-option"
                    >
                        <input
                            type="radio"
                            name="silenceMic"
                            :value="mic.deviceId"
                            v-model="micId"
                        />
                        {{ mic.label || `Microphone ${index + 1}` }}
                    </label>
                </div>
            </div>
            <div class="guard-modal-actions">
                <button class="btn-primary" :disabled="!micId" @click="useMic">
                    <span class="material-symbols-outlined">mic</span>
                    Switch Mic
                </button>
                <button
                    class="btn-secondary"
                    @click="recording.dismissSilence()"
                >
                    <span class="material-symbols-outlined">close</span>
                    Dismiss
                </button>
            </div>
        </template>

        <template v-else-if="asking === 'silencePaused'">
            <div class="guard-modal-header">
                <h4>Recording Paused</h4>
            </div>
            <div class="guard-modal-body">
                <p>
                    Your session has been automatically paused because no audio
                    was detected.
                </p>
            </div>
            <div class="guard-modal-actions guard-modal-actions-single">
                <button class="btn-primary" @click="recording.resume()">
                    <span class="material-symbols-outlined">play_arrow</span>
                    Resume Recording
                </button>
            </div>
        </template>
    </dialog>
</template>

<script setup>
// The questions a recording asks, on whatever page or tab the person is in.
import { computed, onMounted, ref, watch } from 'vue';
import DurationSlider from '@shared/components/scribe/DurationSlider.vue';
import { useRecordingStore } from '@shared/stores/recording';
import { formatDuration, formatHm, loadCheckMinutes, saveCheckMinutes } from '@shared/utils/sessionLength';

const recording = useRecordingStore();
const dialogRef = ref(null);
const extendMinutes = ref(loadCheckMinutes());
const mics = ref([]);
const micId = ref('');

const asking = computed(() => recording.view?.dialog ?? null);

function showWaiting() {
    if (asking.value && !dialogRef.value?.open) dialogRef.value?.showModal();
}

async function listMics() {
    micId.value = localStorage.getItem('preferredMicId') || '';
    try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        mics.value = devices.filter((d) => d.kind === 'audioinput');
    } catch {
        // Keep the list we have
    }
}

watch(
    asking,
    (question) => {
        if (question === 'activity') extendMinutes.value = loadCheckMinutes();
        if (question === 'silence') listMics();
        if (question) showWaiting();
        else dialogRef.value?.close();
    },
    { flush: 'post' }
);
onMounted(showWaiting);

function extend() {
    saveCheckMinutes(extendMinutes.value);
    recording.extend(extendMinutes.value);
}

function useMic() {
    localStorage.setItem('preferredMicId', micId.value);
    recording.switchMic(micId.value);
}

async function endSession() {
    try {
        await recording.end();
    } catch (err) {
        console.error('Failed to end session:', err);
    }
}
</script>

<style scoped>
/* Guard Dialogs (Activity Check / Pause Check) */
.guard-modal[open] {
    display: flex;
    flex-direction: column;
    background-color: var(--theme-bg-surface);
    color: var(--theme-accent);
    border-radius: 8px;
    padding: 0;
    max-width: 420px;
    width: 90%;
    max-height: 90dvh;
    overflow-y: auto;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
    border: 1px solid rgba(212, 175, 55, 0.4);
    margin: auto;
}

.guard-modal::backdrop {
    background: rgba(0, 0, 0, 0.7);
}

.guard-modal-header {
    background-color: #4c1f33;
    padding: 0.4rem 1.2rem;
    border-bottom: 1px solid rgba(212, 175, 55, 0.4);
    border-radius: 8px 8px 0 0;
}

.guard-modal-header h4 {
    margin: 0;
    color: gold;
    font-size: 1.1rem;
}

.guard-modal-body {
    padding: 1.2rem;
}

.guard-modal-body p {
    margin: 0;
    color: bisque;
}

.guard-modal-actions {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(9.5em, 100%), 1fr));
    gap: 0.8rem;
    padding: 1rem 1.2rem;
}

.guard-modal-actions .btn-primary,
.guard-modal-actions .btn-danger,
.guard-modal-actions .btn-secondary {
    justify-content: center;
}

.guard-modal-actions-single {
    grid-template-columns: 1fr;
}

/* Silence dialog extras */
.guard-modal-body .silence-hint {
    margin-top: 0.8em;
    font-size: 0.9em;
    color: #aaa;
}

.silence-mic-list {
    display: flex;
    flex-direction: column;
    gap: 0.5em;
    margin-top: 0.8em;
}

.guard-modal-body .guard-hint {
    font-size: 0.9em;
    color: #b0a890;
}

.extendPicker {
    margin: 1.2em 0 0.8em;
}

.btn-primary {
    background: #4c1f33;
    color: gold;
    border: 1px outset gold;
    padding: 0.8em 1.5em;
    font-size: 1em;
    cursor: pointer;
    border-radius: 0.5em;
    display: inline-flex;
    align-items: center;
    gap: 0.5em;
    text-decoration: none;
}

.btn-primary:hover:not(:disabled) {
    background: #6a2d48;
}

.btn-primary:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.btn-danger {
    background: #6b1a1a;
    color: gold;
    border: 1px outset gold;
    padding: 0.8em 1.5em;
    font-size: 1em;
    cursor: pointer;
    border-radius: 0.5em;
    display: inline-flex;
    align-items: center;
    gap: 0.5em;
    text-decoration: none;
}

.btn-danger:hover:not(:disabled) {
    background: #8b2a2a;
}

.btn-danger:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.btn-secondary {
    background: var(--theme-bg-surface);
    color: bisque;
    border: 1px outset var(--theme-accent);
    padding: 0.8em 1.5em;
    font-size: 1em;
    cursor: pointer;
    border-radius: 0.5em;
    display: inline-flex;
    align-items: center;
    gap: 0.5em;
}

.btn-secondary:hover:not(:disabled) {
    background: var(--theme-bg-surface-hover);
}

.btn-secondary:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.mic-option {
    display: flex;
    align-items: center;
    gap: 0.6em;
    padding: 0.6em 0.8em;
    background: color-mix(in srgb, var(--theme-bg-surface) 60%, transparent);
    border: 1px solid color-mix(in srgb, var(--theme-accent) 20%, transparent);
    border-radius: 0.4em;
    cursor: pointer;
    color: bisque;
}

.mic-option:hover {
    background: color-mix(in srgb, var(--theme-bg-surface) 90%, transparent);
    border-color: gold;
}

.mic-option input[type='radio'] {
    accent-color: gold;
    width: 1.1em;
    height: 1.1em;
}
</style>

<template>
    <div id="scribePlatform">
        <h2>{{ features.scribeName }}</h2>

        <!-- Permission check -->
        <div v-if="!userStore.loaded" id="animLoading">
            <div v-for="index in 10" :key="index" class="wave"></div>
        </div>

        <div v-else-if="!canAccess" class="noAccess">
            <p>You do not have permission to access {{ features.scribeName }}.</p>
            <p>Only the DM or realm owner can use this feature.</p>
        </div>

        <div v-else class="scribeContent">

            <!-- Credit Bar -->
            <div v-if="scribeStore.creditBalance !== null" class="creditBar">
                <span>Your credits: <strong>{{ scribeStore.creditBalance.toLocaleString('en-US') }}</strong></span>
                <button class="btn-small" @click="showPurchaseModal = true">Buy credits</button>
            </div>

            <!-- IDLE STATE -->
            <div v-if="state === 'idle'" class="idlePanel">
                <div class="startSection">
                    <p>Record a game session, and {{ features.scribeName }} will transcribe and chronicle your adventures.</p>
                    <p v-if="shortToStart" class="errorText">
                        You need at least {{ formatCredits(MIN_CREDITS_TO_START) }} to record or upload a session,
                        and you have {{ scribeStore.creditBalance.toLocaleString('en-US') }}.
                    </p>
                    <p class="recordingNote">{{ KEEP_AWAKE }}</p>
                    <p v-if="problem" class="errorText" role="alert">{{ problem }}</p>
                    <div class="startButtons">
                        <button class="btn-primary" :disabled="shortToStart" @click="beginSession">
                            <span class="material-symbols-outlined">mic</span>
                            Start Session
                        </button>
                        <button class="btn-secondary" :disabled="shortToStart" @click="fileInput?.click()">
                            <span class="material-symbols-outlined">upload_file</span>
                            Upload Recording
                        </button>
                        <input
                            ref="fileInput"
                            type="file"
                            accept="audio/*"
                            style="display: none"
                            @change="handleFileSelected"
                        />
                    </div>
                </div>

                <details class="tipsSection">
                    <summary class="tipsSummary">
                        <span class="material-symbols-outlined tipsIcon">lightbulb</span>
                        Tips for Best Results
                        <span class="material-symbols-outlined tipsArrow">expand_more</span>
                    </summary>
                    <ul class="tipsList">
                        <li>
                            <strong>Set the scene first</strong> — State your location, who is present,
                            and the current in-game date at the start of each session.
                        </li>
                        <li>
                            <strong>Spell out names</strong> — The DM should spell out character, NPC,
                            and location names so the transcript captures the correct spelling.
                        </li>
                        <li>
                            <strong>Speak one at a time</strong> — Overlapping speech makes it harder
                            to identify who is speaking.
                        </li>
                        <li>
                            <strong>Minimize background noise</strong> — Place the recording device
                            centrally, at equal distance from all speakers.
                        </li>
                        <li>
                            <strong>Use character names in-character</strong> — The chronicle is written
                            from the game world's perspective, so naming characters helps {{ features.scribeName }}
                            tell the story.
                        </li>
                        <li>
                            <strong>Recap key moments</strong> — Briefly narrate or summarize important
                            events to make sure nothing is lost.
                        </li>
                        <li>
                            <strong>Announce new NPCs and locations</strong> — Say and spell out names
                            clearly when they are first introduced.
                        </li>
                    </ul>
                </details>

                <div v-if="scribeStore.sessions.length" class="pastSessions">
                    <h3>Past Sessions</h3>
                    <div
                        v-for="session in scribeStore.sessions"
                        :key="session.sessionId"
                        class="sessionItem"
                        @click="openSession(session)"
                    >
                        <span class="sessionDate">{{ formatDate(session.createdAt) }}</span>
                        <span v-if="session.userName" class="sessionUser">{{ session.userName }}</span>
                        <span :class="['sessionStatus', session.status]">{{ session.status }}</span>
                        <span v-if="session.audioDurationSeconds" class="sessionDuration">
                            {{ formatDuration(session.audioDurationSeconds) }}
                        </span>
                        <span v-if="showSessionCost(session)" class="sessionCost">
                            ~{{ formatCredits(estimateCredits(session)) }}
                        </span>
                        <span v-if="session.inferredMeta?.summary" class="sessionSummary">
                            {{ session.inferredMeta.summary }}
                        </span>
                    </div>
                </div>
            </div>

            <!-- RECORDING STATE -->
            <div v-if="state === 'recording'" class="recordingPanel">
                <div v-if="recording.view.isPaused" class="pausedIndicator">
                    <span class="material-symbols-outlined pausedIcon">pause_circle</span>
                    Paused
                </div>
                <div v-else class="recordingIndicator">
                    <span class="recordingDot"></span>
                    Recording
                </div>
                <div v-if="recording.isHere" class="audioMeter">
                    <div class="audioMeterFill" :style="{ width: (recording.level * 100) + '%' }"></div>
                </div>
                <div class="timer">{{ formatDuration(recording.view.duration) }}</div>
                <div class="chunkStatus">
                    Chunks uploaded: {{ recording.view.chunksUploaded }}
                    <span v-if="recording.view.isUploading" class="uploadingIndicator">uploading...</span>
                </div>
                <div v-if="availableMics.length > 1" class="currentMic">
                    <span class="material-symbols-outlined">mic</span>
                    <span class="currentMicLabel">{{ currentMicLabel }}</span>
                    <button class="btn-small" @click="openSwitchMicDialog">Switch</button>
                </div>
                <p class="recordingNote">
                    {{ recording.isHere
                        ? 'You can use the rest of the site while this records. Keep this browser tab open, because closing it ends the recording.'
                        : 'This is being recorded in another browser tab. Keep that tab open, because closing it ends the recording.' }}
                </p>
                <p class="recordingNote">{{ KEEP_AWAKE }}</p>
                <div class="recordingActions">
                    <button v-if="!recording.view.isPaused" class="btn-secondary" :disabled="recording.view.isEnding" @click="recording.pause()">
                        <span class="material-symbols-outlined">pause</span>
                        Pause
                    </button>
                    <button v-else class="btn-primary" :disabled="recording.view.isEnding" @click="recording.resume()">
                        <span class="material-symbols-outlined">play_arrow</span>
                        Resume
                    </button>
                    <button class="btn-danger" :disabled="recording.view.isEnding" @click="endSession">
                        <span class="material-symbols-outlined">stop</span>
                        {{ recording.view.isEnding ? 'Saving...' : 'End Session' }}
                    </button>
                </div>
                <p v-if="recording.view.error" class="errorText">{{ recording.view.error }}</p>
            </div>

            <!-- A session left open by a recording that is no longer running -->
            <div v-if="state === 'interrupted'" class="recordingPanel">
                <div class="pausedIndicator">
                    <span class="material-symbols-outlined pausedIcon">mic_off</span>
                    Recording stopped
                </div>
                <p>
                    This session was never ended, and nothing in this browser is recording it. End it to keep the
                    audio that was saved. If someone is still recording it on another device, leave it alone.
                </p>
                <p v-if="problem" class="errorText" role="alert">{{ problem }}</p>
                <div class="recordingActions">
                    <button class="btn-primary" @click="backToIdle">
                        <span class="material-symbols-outlined">arrow_back</span>
                        Back to Sessions
                    </button>
                    <button class="btn-danger" @click="endInterrupted">
                        <span class="material-symbols-outlined">stop</span>
                        End Session
                    </button>
                </div>
            </div>

            <!-- UPLOADING STATE -->
            <div v-if="state === 'uploading'" class="uploadingPanel">
                <div class="uploadingIndicatorLarge">
                    <span class="material-symbols-outlined">{{ scribeStore.isSplitting ? 'content_cut' : 'upload_file' }}</span>
                    {{ scribeStore.isSplitting ? 'Splitting audio...' : 'Uploading Recording...' }}
                </div>
                <div class="progressBar">
                    <div class="progressFill" :style="{ width: scribeStore.uploadProgress + '%' }"></div>
                </div>
                <div class="progressText">{{ scribeStore.uploadProgress }}%</div>
            </div>

            <!-- UPLOADED STATE -->
            <div v-if="state === 'uploaded'" class="uploadedPanel">
                <div class="uploadedIndicator">
                    <span class="material-symbols-outlined">cloud_done</span>
                    Audio Uploaded
                </div>
                <p v-if="scribeStore.currentSession?.audioDurationSeconds">
                    Audio duration: {{ formatDuration(scribeStore.currentSession.audioDurationSeconds) }}
                </p>
                <p v-else>{{ scribeStore.currentSession?.chunkCount || 0 }} audio chunk(s) ready for processing.</p>

                <div class="costEstimate">
                    <p v-if="scribeStore.currentSession?.creditDeducted">This session is already paid for.</p>
                    <p v-else>
                        This should cost you
                        <strong>about {{ formatCredits(estimateCredits(scribeStore.currentSession)) }}</strong>,
                        charged when the report is ready.
                    </p>
                    <p v-if="shortToProcess" class="errorText">{{ shortToProcess }}</p>
                    <p v-else-if="scribeStore.error" class="errorText" role="alert">{{ scribeStore.error }}</p>
                </div>

                <div class="uploadedActions">
                    <button
                        class="btn-primary"
                        @click="handleProcessSession"
                        :disabled="!!shortToProcess"
                    >
                        <span class="material-symbols-outlined">play_arrow</span>
                        Process Recording
                    </button>
                    <button class="btn-primary" @click="handleDownload" :disabled="isDownloading">
                        <span class="material-symbols-outlined">download</span>
                        <template v-if="isPreparing">Processing ({{ formatMss(elapsedSeconds) }}<template v-if="prepareEstimate"> / ~{{ formatMss(prepareEstimate) }}</template>)<span class="dots-anim"></span></template>
                        <template v-else-if="isDownloading">Downloading<span class="dots-anim"></span></template>
                        <template v-else>Download Audio</template>
                    </button>
                    <button class="btn-primary" @click="backToIdle">
                        <span class="material-symbols-outlined">arrow_back</span>
                        Back to Sessions
                    </button>
                    <button class="btn-danger" @click="openDeleteModal">
                        <span class="material-symbols-outlined">delete_forever</span>
                        Delete Session
                    </button>
                </div>
            </div>

            <!-- PROCESSING STATE -->
            <div v-if="state === 'processing'" class="processingPanel">
                <div id="animLoading">
                    <div v-for="index in 10" :key="index" class="wave"></div>
                </div>
                <div class="processingStatus">
                    <p v-if="scribeStore.currentSession?.status === 'processing'">
                        Preparing audio...
                    </p>
                    <p v-else-if="scribeStore.currentSession?.status === 'transcribing'">
                        Transcribing session...
                    </p>
                    <p v-else-if="scribeStore.currentSession?.status === 'generating'">
                        {{ features.scribeName }} is chronicling your adventures...
                    </p>
                    <p v-else>
                        Processing...
                    </p>
                </div>
                <button class="btn-primary" @click="backToIdle"><span class="material-symbols-outlined">arrow_back</span> Back to Sessions</button>
            </div>

            <!-- REVIEW STATE -->
            <div v-if="state === 'review'" class="reviewPanel">
                <h3>Review &amp; Publish</h3>
                <p v-if="scribeStore.currentSession?.error" class="errorText">{{ scribeStore.currentSession.error }}</p>
                <p v-if="scribeStore.error" class="errorText" role="alert">{{ scribeStore.error }}</p>
                <p v-if="scribeStore.currentSession?.creditsCharged" class="recordingNote">
                    This session has cost {{ formatCredits(scribeStore.currentSession.creditsCharged) }}.
                </p>
                <div class="reviewStage">
                    <div class="reviewForm">
                        <label>
                            <span>From:</span>
                            <span class="date">
                                <input type="number" v-model="reportData.year" min="1" />
                                -
                                <select v-model="reportData.month">
                                    <option v-for="(month, index) in dateStore.arMonths" :key="index" :value="index">
                                        {{ month.Name }}
                                    </option>
                                </select>
                                -
                                <input type="number" v-model="reportData.dom" min="1"
                                    :max="dateStore.arMonths[reportData.month]?.Days || 31" />
                            </span>
                        </label>
                        <label>
                            <span>Until:</span>
                            <span class="date">
                                <input type="number" v-model="reportData.year_end" :min="reportData.year" />
                                -
                                <select v-model="reportData.month_end">
                                    <option v-for="(month, index) in dateStore.arMonths" :key="index" :value="index">
                                        {{ month.Name }}
                                    </option>
                                </select>
                                -
                                <input type="number" v-model="reportData.dom_end" min="1"
                                    :max="dateStore.arMonths[reportData.month_end]?.Days || 31" />
                            </span>
                        </label>
                        <label>
                            <span>Characters:</span>
                            <span>
                                <VueMultiselect
                                    v-model="reportData.characters"
                                    :options="characterStore.characterList"
                                    :multiple="true"
                                    label="Name"
                                    track-by="ID"
                                    placeholder="Search for characters..."
                                    selectLabel=""
                                />
                            </span>
                        </label>
                        <label>
                            <span>Ending:</span>
                            <span>
                                <textarea v-model="reportData.endingAt" maxlength="256" style="resize: none;"></textarea>
                            </span>
                        </label>
                    </div>
                    <div class="reportEditor">
                        <InlineEditor
                            v-model="reportData.report"
                        />
                    </div>
                </div>
                <div class="reviewActions">
                    <button class="btn-primary" @click="publishReport">
                        <span class="material-symbols-outlined">publish</span>
                        Publish Report
                    </button>
                    <button class="btn-primary" @click="saveDraft" :disabled="isSaving">
                        <span class="material-symbols-outlined">save</span>
                        {{ saveButtonLabel }}
                    </button>
                    <button class="btn-primary" @click="regenerateReport" :disabled="isRegenerating">
                        <span class="material-symbols-outlined">refresh</span>
                        {{ isRegenerating ? 'Regenerating...' : 'Regenerate Report' }}
                    </button>
                    <button class="btn-primary" @click="handleDownload" :disabled="isDownloading">
                        <span class="material-symbols-outlined">download</span>
                        <template v-if="isPreparing">Processing ({{ formatMss(elapsedSeconds) }}<template v-if="prepareEstimate"> / ~{{ formatMss(prepareEstimate) }}</template>)<span class="dots-anim"></span></template>
                        <template v-else-if="isDownloading">Downloading<span class="dots-anim"></span></template>
                        <template v-else>Download Audio</template>
                    </button>
                    <button class="btn-primary" @click="backToIdle">
                        <span class="material-symbols-outlined">arrow_back</span>
                        Back to Sessions
                    </button>
                    <button class="btn-danger" @click="openDeleteModal">
                        <span class="material-symbols-outlined">delete_forever</span>
                        Delete Session
                    </button>
                </div>
            </div>

            <!-- PUBLISHED STATE -->
            <div v-if="state === 'published'" class="publishedPanel">
                <h3>Report Published</h3>
                <p>Your session report has been published successfully.</p>
                <div class="publishedActions">
                    <router-link
                        v-if="scribeStore.currentSession?.publishedReportId"
                        :to="`/reports/report/${scribeStore.currentSession.publishedReportId}`"
                        class="btn-primary"
                    >
                        View Report
                    </router-link>
                    <button class="btn-primary" @click="revertToReview">
                        <span class="material-symbols-outlined">undo</span>
                        Revert to Review
                    </button>
                    <button class="btn-primary" @click="backToIdle"><span class="material-symbols-outlined">arrow_back</span> Back to Sessions</button>
                </div>
            </div>

            <!-- FAILED STATE -->
            <div v-if="state === 'failed'" class="failedPanel">
                <h3>Processing Failed</h3>
                <p class="errorText">{{ scribeStore.currentSession?.error || 'An unknown error occurred.' }}</p>
                <p v-if="scribeStore.currentSession?.creditDeducted" class="costNote">
                    This session is already paid for, so trying again is free.
                </p>
                <p v-else>
                    You were not charged. Trying again should cost you about
                    {{ formatCredits(estimateCredits(scribeStore.currentSession)) }}, charged when the report is ready.
                </p>
                <p v-if="shortToProcess" class="errorText">{{ shortToProcess }}</p>
                <p v-else-if="scribeStore.error" class="errorText" role="alert">{{ scribeStore.error }}</p>
                <button class="btn-primary" :disabled="!!shortToProcess" @click="handleProcessSession">
                    <span class="material-symbols-outlined">refresh</span>
                    Retry Processing
                </button>
                <button class="btn-primary" @click="backToIdle"><span class="material-symbols-outlined">arrow_back</span> Back to Sessions</button>
            </div>

            <!-- Buy Credits Modal -->
            <div v-if="showPurchaseModal" class="purchaseOverlay" @click.self="closePurchaseModal">
                <AIPurchaseCredits @close="closePurchaseModal" />
            </div>

            <!-- Mic Selection / Start Recording Dialog -->
            <dialog ref="micDialogRef" class="mic-modal">
                <div class="mic-modal-header">
                    <h4>{{ micDialogMode === 'switch' ? 'Switch Microphone' : 'Start Recording' }}</h4>
                    <button class="btn-close" @click="micDialogRef?.close()">&times;</button>
                </div>
                <div class="mic-modal-body">
                    <div v-if="micDialogMode === 'start'">
                        <DurationSlider v-model="checkMinutes" label="Recording length" />
                        <p class="duration-hint">
                            After this long you'll be asked whether to carry on. If nobody answers within
                            10 minutes, the recording ends and is saved.
                        </p>
                    </div>
                    <div v-if="availableMics.length > 1" class="mic-section">
                        <p v-if="micDialogMode === 'start'" class="mic-section-label">Microphone</p>
                        <label
                            v-for="(mic, index) in availableMics"
                            :key="mic.deviceId"
                            class="mic-option"
                        >
                            <input
                                type="radio"
                                name="mic"
                                :value="mic.deviceId"
                                v-model="selectedMicId"
                            />
                            {{ mic.label || `Microphone ${index + 1}` }}
                        </label>
                    </div>
                </div>
                <div class="mic-modal-actions">
                    <button class="btn-primary" @click="micDialogRef?.close()">Cancel</button>
                    <button class="btn-primary" @click="confirmMicSelection">
                        <span class="material-symbols-outlined">mic</span>
                        {{ micDialogMode === 'switch' ? 'Switch Mic' : 'Start Recording' }}
                    </button>
                </div>
            </dialog>

            <!-- Delete Confirmation Dialog -->
            <dialog ref="deleteDialog" class="delete-modal" @close="onDeleteDialogClose">
                <div class="delete-modal-header">
                    <h4>Delete Session</h4>
                    <button class="btn-close" @click="deleteDialog?.close()">&times;</button>
                </div>
                <div class="delete-modal-body">
                    <p>This will permanently delete this session and all associated audio data.</p>
                    <p class="warning-text">This action cannot be undone.</p>
                    <p>If you haven't already, download the audio before deleting:</p>
                    <button class="btn-primary" @click="handleDownload" :disabled="isDownloading">
                        <span class="material-symbols-outlined">download</span>
                        <template v-if="isPreparing">Processing ({{ formatMss(elapsedSeconds) }}<template v-if="prepareEstimate"> / ~{{ formatMss(prepareEstimate) }}</template>)<span class="dots-anim"></span></template>
                        <template v-else-if="isDownloading">Downloading<span class="dots-anim"></span></template>
                        <template v-else>Download Audio</template>
                    </button>
                    <div class="delete-confirm-block">
                        <label class="delete-confirm-label">
                            <input
                                type="checkbox"
                                v-model="deleteConfirmChecked"
                                class="delete-confirm-checkbox"
                            />
                            I understand this action cannot be undone
                        </label>
                    </div>
                </div>
                <div class="delete-modal-actions">
                    <button class="btn-primary" @click="deleteDialog?.close()">Cancel</button>
                    <button
                        class="btn-danger"
                        @click="handleDeleteSession"
                        :disabled="!deleteConfirmChecked || isDeleting"
                    >
                        <span class="material-symbols-outlined">delete_forever</span>
                        {{ isDeleting ? 'Deleting...' : 'Delete Session' }}
                    </button>
                </div>
            </dialog>
        </div>
    </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { features } from '@shared/config/features';
import { useUserStore } from '@shared/stores/user';
import { useScribeStore } from '@shared/stores/scribe';
import { useCharacterStore } from '@shared/stores/character';
import { useRealmStore } from '@shared/stores/realm';
import { useDateStore } from '@shared/stores/date';
import { useRecordingStore } from '@shared/stores/recording';
import {
    creditsNeeded,
    estimateCredits,
    estimateRegenerateCredits,
    MIN_CREDITS_TO_START,
} from '@shared/utils/scribeCost';
import { formatCredits } from '@shared/utils/aiCredits';
import { formatDuration, loadCheckMinutes, saveCheckMinutes } from '@shared/utils/sessionLength';
import VueMultiselect from 'vue-multiselect';
import 'vue-multiselect/dist/vue-multiselect.css';
import InlineEditor from '@shared/components/cms/InlineEditor.vue';
import DurationSlider from '@shared/components/scribe/DurationSlider.vue';
import AIPurchaseCredits from '@shared/components/ai/AIPurchaseCredits.vue';
import { downloadSessionAudio } from '@shared/utils/audioDownloader';

const emits = defineEmits(['set-room']);

const KEEP_AWAKE = 'Keep this device awake while you record. If it locks or goes to sleep, the recording stops.';

const userStore = useUserStore();
const scribeStore = useScribeStore();
const characterStore = useCharacterStore();
const realmStore = useRealmStore();
const dateStore = useDateStore();
const recording = useRecordingStore();

const fileInput = ref(null);
const isUploading = ref(false);
const showPurchaseModal = ref(false);
const isDownloading = ref(false);
const isPreparing = ref(false);
const prepareEstimate = ref(0);
const elapsedSeconds = ref(0);
let prepareTimer = null;
const deleteDialog = ref(null);
const deleteConfirmChecked = ref(false);
const isDeleting = ref(false);
const isSaving = ref(false);
const saveButtonLabel = ref('Save Draft');
const micDialogRef = ref(null);
const availableMics = ref([]);
const selectedMicId = ref(localStorage.getItem('preferredMicId') || '');
const micDialogMode = ref('start'); // 'start' | 'switch'

const checkMinutes = ref(loadCheckMinutes());

const currentMicLabel = computed(() => {
    if (!selectedMicId.value || !availableMics.value.length) return '';
    const mic = availableMics.value.find(m => m.deviceId === selectedMicId.value);
    return mic?.label || 'Unknown Microphone';
});
let sessionPollInterval = null;
let listPollInterval = null;

const reportData = ref({
    author: null,
    dom: 1,
    dom_end: 1,
    endingAt: '',
    characters: [],
    month: 0,
    month_end: 0,
    report: '',
    year: 1,
    year_end: 1,
});

// Access check: user must be DM or realm owner
const canAccess = computed(() => {
    return realmStore.isRealmDM || realmStore.isOwner;
});

const hasActiveSessions = computed(() =>
    scribeStore.sessions.some(s =>
        ['processing', 'transcribing', 'generating'].includes(s.status)
    )
);

const state = computed(() => {
    if (isUploading.value) return 'uploading';

    const session = scribeStore.currentSession;
    const live = recording.view;
    if (live && (!session || session.sessionId === live.sessionId)) return 'recording';
    if (!session) return 'idle';

    switch (session.status) {
        case 'recording': return 'interrupted';
        case 'uploaded': return 'uploaded';
        case 'processing':
        case 'transcribing':
        case 'generating':
            return 'processing';
        case 'review': return 'review';
        case 'published': return 'published';
        case 'failed': return 'failed';
        default: return 'idle';
    }
});

/** Why the last recording or upload did not work. */
const problem = computed(() => recording.error || scribeStore.error);

// A balance that has not loaded blocks nothing here; the server checks again.
const isShort = (needed) => scribeStore.creditBalance !== null && scribeStore.creditBalance < needed;

const shortToStart = computed(() => isShort(MIN_CREDITS_TO_START));

const shortToProcess = computed(() => {
    const session = scribeStore.currentSession;
    if (!session || session.creditDeducted) return '';
    const needed = creditsNeeded(session);
    return isShort(needed)
        ? `You need at least ${formatCredits(needed)} to process this recording, and you have ${scribeStore.creditBalance.toLocaleString('en-US')}.`
        : '';
});

function handleDeviceChange() {
    if (recording.view) refreshMicList();
}

// Come back to a running recording with the microphones known, so one can be picked
watch(() => Boolean(recording.view), (live) => {
    if (live) refreshMicList();
}, { immediate: true });

// A recording this page was showing has ended, perhaps from another page or tab
watch(() => recording.view?.sessionId, async (now, before) => {
    if (now || !before) return;
    const session = scribeStore.currentSession;
    if (!session || session.sessionId === before) {
        await scribeStore.getSession(before).catch(() => {});
    }
});

onMounted(async () => {
    emits('set-room', 'lorekeeper');
    navigator.mediaDevices?.addEventListener('devicechange', handleDeviceChange);
    await Promise.all([
        scribeStore.listSessions(),
        scribeStore.getCredits().catch(() => {}),
    ]);
});

onUnmounted(() => {
    stopSessionPolling();
    stopListPolling();
    navigator.mediaDevices?.removeEventListener('devicechange', handleDeviceChange);
});

// Poll a single session when user is viewing the processing spinner
watch(state, (newState) => {
    if (newState === 'processing') {
        startSessionPolling();
    } else {
        stopSessionPolling();
    }

    if (newState === 'review') {
        populateReviewForm();
        // The report has just been charged for
        scribeStore.getCredits().catch(() => {});
    }
});

// Poll the full list every 60s while any session is actively processing
watch(hasActiveSessions, (active) => {
    if (active) {
        startListPolling();
    } else {
        stopListPolling();
    }
}, { immediate: true });

function startSessionPolling() {
    if (sessionPollInterval) return;
    sessionPollInterval = setInterval(async () => {
        if (scribeStore.currentSession?.sessionId) {
            await scribeStore.getSession(scribeStore.currentSession.sessionId);
        }
    }, 5000);
}

function stopSessionPolling() {
    if (sessionPollInterval) {
        clearInterval(sessionPollInterval);
        sessionPollInterval = null;
    }
}

function startListPolling() {
    if (listPollInterval) return;
    listPollInterval = setInterval(async () => {
        await scribeStore.listSessions();
    }, 60000);
}

function stopListPolling() {
    if (listPollInterval) {
        clearInterval(listPollInterval);
        listPollInterval = null;
    }
}

function populateReviewForm() {
    const session = scribeStore.currentSession;
    if (!session) return;

    reportData.value.report = session.draftReport || '';

    const meta = session.inferredMeta;
    const hasSavedMeta = meta && (meta.dom !== undefined || meta.characters !== undefined);

    if (hasSavedMeta) {
        // Restore previously saved metadata
        if (meta.year !== undefined) reportData.value.year = meta.year;
        if (meta.year_end !== undefined) reportData.value.year_end = meta.year_end;
        if (meta.month !== undefined) reportData.value.month = meta.month;
        if (meta.month_end !== undefined) reportData.value.month_end = meta.month_end;
        if (meta.dom !== undefined) reportData.value.dom = meta.dom;
        if (meta.dom_end !== undefined) reportData.value.dom_end = meta.dom_end;
        if (meta.endingAt !== undefined) reportData.value.endingAt = meta.endingAt;

        // Restore saved character IDs by matching to realm characters
        if (meta.characters?.length) {
            const matched = meta.characters
                .map(id => characterStore.characterList.find(c => c.ID === id))
                .filter(Boolean);
            if (matched.length) {
                reportData.value.characters = matched;
            }
        }

    } else {
        // First time in review — use AI-inferred defaults
        if (meta) {
            if (meta.players?.length) {
                const matched = meta.players
                    .map(name => characterStore.characterList.find(c =>
                        c.Name?.toLowerCase() === name.toLowerCase()
                    ))
                    .filter(Boolean);
                if (matched.length) {
                    reportData.value.characters = matched;
                }
            }

            if (meta.ending) {
                reportData.value.endingAt = meta.ending;
            }
        }

        // Default dates from date store
        reportData.value.year = dateStore.date.y;
        reportData.value.year_end = dateStore.date.y;
        reportData.value.month = dateStore.date.m;
        reportData.value.month_end = dateStore.date.m;
        reportData.value.dom = dateStore.date.d;
        reportData.value.dom_end = dateStore.date.d;

    }
}

async function beginSession() {
    recording.primeAlerts();
    micDialogMode.value = 'start';
    checkMinutes.value = loadCheckMinutes();
    try {
        // Request temporary permission so enumerateDevices returns labels
        const tempStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        tempStream.getTracks().forEach(t => t.stop());

        const devices = await navigator.mediaDevices.enumerateDevices();
        const mics = devices.filter(d => d.kind === 'audioinput');
        availableMics.value = mics;

        // Pre-select saved device if still present, otherwise first
        const saved = localStorage.getItem('preferredMicId');
        if (saved && mics.some(m => m.deviceId === saved)) {
            selectedMicId.value = saved;
        } else if (mics.length) {
            selectedMicId.value = mics[0].deviceId;
        }

        // Always show the start dialog — it's where the user picks the recording duration.
        micDialogRef.value?.showModal();
    } catch (err) {
        console.error('Failed to start session:', err);
        scribeStore.error = 'The microphone could not be opened. Allow this site to use it, then try again.';
    }
}

async function confirmMicSelection() {
    recording.primeAlerts();
    micDialogRef.value?.close();
    if (selectedMicId.value) {
        localStorage.setItem('preferredMicId', selectedMicId.value);
    }
    if (micDialogMode.value === 'switch') {
        recording.switchMic(selectedMicId.value);
        return;
    }
    saveCheckMinutes(checkMinutes.value);
    try {
        await recording.start({ deviceId: selectedMicId.value, checkMinutes: checkMinutes.value });
    } catch (err) {
        console.error('Failed to start recording:', err);
        await refreshIfShort(err);
    }
}

async function openSwitchMicDialog() {
    micDialogMode.value = 'switch';
    await refreshMicList();
    const saved = localStorage.getItem('preferredMicId');
    if (saved && availableMics.value.some(m => m.deviceId === saved)) {
        selectedMicId.value = saved;
    }
    micDialogRef.value?.showModal();
}

async function endSession() {
    try {
        await recording.end();
    } catch (err) {
        console.error('Failed to end session:', err);
    }
}

async function endInterrupted() {
    const sessionId = scribeStore.currentSession?.sessionId;
    try {
        await scribeStore.endSession(sessionId);
        await scribeStore.getSession(sessionId);
    } catch (err) {
        console.error('Failed to end session:', err);
    }
}

// 402: too few credits. The balance on the page was out of date, so fetch it and the page explains.
async function refreshIfShort(err) {
    if (err.response?.status === 402) await scribeStore.getCredits().catch(() => {});
}

async function refreshMicList() {
    try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        availableMics.value = devices.filter(d => d.kind === 'audioinput');
        selectedMicId.value ||= availableMics.value[0]?.deviceId || '';
    } catch {
        // Keep existing list
    }
}

async function openSession(session) {
    scribeStore.error = null;
    await scribeStore.getSession(session.sessionId);
}

const isRegenerating = ref(false);

async function regenerateReport() {
    const session = scribeStore.currentSession;
    if (!session?.sessionId) return;

    const needed = estimateRegenerateCredits(session);
    if (isShort(needed)) {
        alert(`Writing the report again needs about ${formatCredits(needed)}, and you have ${scribeStore.creditBalance.toLocaleString('en-US')}.`);
        return;
    }

    if (!confirm(`Writing the report again should cost you about ${formatCredits(needed)}, charged when it is ready. It replaces the report you have now.\n\nGo ahead?`)) {
        return;
    }

    scribeStore.error = null;
    isRegenerating.value = true;
    try {
        await scribeStore.regenerateReport(session.sessionId);
    } catch (err) {
        console.error('Failed to regenerate report:', err);
        await refreshIfShort(err);
    } finally {
        isRegenerating.value = false;
    }
}

async function publishReport() {
    const sessionId = scribeStore.currentSession?.sessionId;
    if (!sessionId) return;

    const data = {
        realmId: realmStore.activeRealmId,
        author: reportData.value.author?.ID || features.scribeName,
        year: Number(reportData.value.year),
        dates: {
            Start: {
                Y: Number(reportData.value.year),
                M: Number(reportData.value.month) + 1,
                D: Number(reportData.value.dom),
            },
            End: {
                Y: Number(reportData.value.year_end),
                M: Number(reportData.value.month_end) + 1,
                D: Number(reportData.value.dom_end),
            },
        },
        characters: reportData.value.characters.map(c => c.ID || c),
        report: reportData.value.report,
        endingAt: reportData.value.endingAt,
    };

    await scribeStore.publishReport(sessionId, data);
}

async function saveDraft() {
    const sessionId = scribeStore.currentSession?.sessionId;
    if (!sessionId) return;

    const data = {
        author: reportData.value.author?.ID || null,
        report: reportData.value.report,
        characters: reportData.value.characters.map(c => c.ID || c),
        dom: Number(reportData.value.dom),
        month: Number(reportData.value.month),
        year: Number(reportData.value.year),
        dom_end: Number(reportData.value.dom_end),
        month_end: Number(reportData.value.month_end),
        year_end: Number(reportData.value.year_end),
        endingAt: reportData.value.endingAt,
    };

    try {
        isSaving.value = true;
        await scribeStore.saveDraft(sessionId, data);
        saveButtonLabel.value = 'Saved!';
        setTimeout(() => { saveButtonLabel.value = 'Save Draft'; }, 2000);
    } catch (err) {
        console.error('Failed to save draft:', err);
    } finally {
        isSaving.value = false;
    }
}

async function handleProcessSession() {
    const sessionId = scribeStore.currentSession?.sessionId;
    if (!sessionId) return;

    scribeStore.error = null;
    try {
        await scribeStore.processSession(sessionId);
    } catch (err) {
        console.error('Failed to trigger processing:', err);
        await refreshIfShort(err);
    }
}

async function handleDownload() {
    const sessionId = scribeStore.currentSession?.sessionId;
    if (!sessionId) return;

    try {
        isDownloading.value = true;
        isPreparing.value = false;
        prepareEstimate.value = 0;
        elapsedSeconds.value = 0;
        await downloadSessionAudio(sessionId, scribeStore, (chunkCount) => {
            isPreparing.value = true;
            if (chunkCount > 0) {
                const audioDuration = chunkCount * 30;
                prepareEstimate.value = Math.ceil(audioDuration / 20) + 60;
            }
            prepareTimer = setInterval(() => {
                elapsedSeconds.value++;
            }, 1000);
        });
    } catch (err) {
        console.error('Failed to download audio:', err);
        scribeStore.error = 'Failed to download audio.';
    } finally {
        if (prepareTimer) {
            clearInterval(prepareTimer);
            prepareTimer = null;
        }
        isDownloading.value = false;
        isPreparing.value = false;
    }
}

function openDeleteModal() {
    deleteConfirmChecked.value = false;
    nextTick(() => { deleteDialog.value?.showModal(); });
}

function onDeleteDialogClose() {
    deleteConfirmChecked.value = false;
}

async function handleDeleteSession() {
    const sessionId = scribeStore.currentSession?.sessionId;
    if (!sessionId) return;

    try {
        isDeleting.value = true;
        await scribeStore.deleteSession(sessionId);
        deleteDialog.value?.close();
        scribeStore.clearCurrentSession();
        await scribeStore.listSessions();
    } catch (err) {
        console.error('Failed to delete session:', err);
    } finally {
        isDeleting.value = false;
    }
}

async function handleFileSelected(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    // Reset file input so the same file can be re-selected
    event.target.value = '';

    if (!file.type.startsWith('audio/')) {
        scribeStore.error = 'Please select an audio file.';
        return;
    }

    try {
        isUploading.value = true;
        const userName = userStore.fullName || userStore.firstName || userStore.user?.username || 'Unknown';
        await scribeStore.uploadRecording(userName, file);
    } catch (err) {
        console.error('Failed to upload recording:', err);
        await refreshIfShort(err);
    } finally {
        isUploading.value = false;
    }
}

async function revertToReview() {
    const sessionId = scribeStore.currentSession?.sessionId;
    if (!sessionId) return;
    await scribeStore.revertToReview(sessionId);
}

function backToIdle() {
    scribeStore.clearCurrentSession();
    scribeStore.listSessions();
}

function closePurchaseModal() {
    showPurchaseModal.value = false;
    scribeStore.getCredits().catch(() => {});
}

function showSessionCost(session) {
    return (session.status === 'uploaded' || session.status === 'failed') && !session.creditDeducted;
}

function formatDate(isoString) {
    if (!isoString) return '';
    const d = new Date(isoString);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatMss(totalSeconds) {
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
}
</script>

<style scoped>
@import '@shared/assets/css/loadanim.css';

#scribePlatform {
    padding: 1em;
    max-width: 1200px;
    margin: 0 auto;
}

#scribePlatform h2 {
    color: gold;
    text-align: center;
    margin-bottom: 1em;
}

.noAccess {
    text-align: center;
    color: bisque;
    padding: 2em;
}

.scribeContent {
    color: bisque;
}

/* Credit Bar */
.creditBar {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 1em;
    padding: 0.6em 1em;
    background: rgba(76, 31, 51, 0.4);
    border: 1px solid rgba(212, 175, 55, 0.4);
    border-radius: 0.5em;
    margin-bottom: 1em;
    color: var(--theme-accent);
}

.creditBar strong {
    color: gold;
}

/* IDLE */
.startSection {
    text-align: center;
    padding: 2em;
}

.startSection p:not(.recordingNote) {
    margin-bottom: 1.5em;
    font-size: 1.1em;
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

.btn-secondary {
    background: var(--theme-bg-surface);
    color: bisque;
    border: 1px outset var(--theme-accent);
    padding: 0.6em 1.2em;
    font-size: 1em;
    cursor: pointer;
    border-radius: 0.5em;
    margin-top: 1em;
}

.btn-secondary:hover:not(:disabled) {
    background: #242e4a;
}

.btn-secondary:disabled {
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

.btn-small {
    background: #4c1f33;
    color: gold;
    border: 1px outset gold;
    padding: 0.3em 0.8em;
    font-size: 0.85em;
    cursor: pointer;
    border-radius: 0.3em;
}

.btn-small:hover {
    background: #6a2d48;
}

/* Past Sessions */
.pastSessions {
    margin-top: 2em;
}

.pastSessions h3 {
    color: var(--theme-accent);
    border-bottom: 1px solid var(--theme-accent);
    padding-bottom: 0.3em;
    margin-bottom: 0.5em;
}

.sessionItem {
    display: grid;
    grid-template-columns: auto auto auto auto 1fr;
    gap: 1em;
    padding: 0.6em 0.8em;
    background: color-mix(in srgb, var(--theme-bg-surface) 60%, transparent);
    border: 1px solid color-mix(in srgb, var(--theme-accent) 20%, transparent);
    border-radius: 0.3em;
    margin-bottom: 0.3em;
    cursor: pointer;
    align-items: center;
}

.sessionItem:hover {
    background: color-mix(in srgb, var(--theme-bg-surface) 90%, transparent);
    border-color: gold;
}

.sessionUser {
    font-size: 0.85em;
    color: #d4af37;
}

.sessionDate {
    font-size: 0.9em;
    color: #aaa;
}

.sessionStatus {
    font-size: 0.8em;
    padding: 0.2em 0.5em;
    border-radius: 0.3em;
    text-transform: uppercase;
    font-weight: bold;
}

.sessionStatus.recording { background: #6b1a1a; color: #ff6b6b; }
.sessionStatus.processing,
.sessionStatus.transcribing,
.sessionStatus.generating { background: #4a3f1a; color: #ffd700; }
.sessionStatus.review { background: #1a4a2a; color: #6bff6b; }
.sessionStatus.published { background: #1a2a4a; color: #6b9fff; }
.sessionStatus.uploaded { background: #4a3a1a; color: #daa520; }
.sessionStatus.failed { background: #4a1a1a; color: var(--theme-danger); }

.sessionDuration {
    font-size: 0.85em;
    color: #aaa;
    font-family: monospace;
}

.sessionCost {
    font-size: 0.85em;
    color: #d4af37;
    font-family: monospace;
}

.sessionSummary {
    font-size: 0.85em;
    color: #ccc;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

/* RECORDING */
.recordingPanel {
    text-align: center;
    padding: 2em;
}

.recordingActions {
    display: flex;
    gap: 1em;
    justify-content: center;
    flex-wrap: wrap;
    align-items: center;
    margin-top: 1em;
}

.recordingIndicator {
    display: inline-flex;
    align-items: center;
    gap: 0.5em;
    font-size: 1.2em;
    color: #ff6b6b;
    margin-bottom: 1em;
}

.recordingDot {
    display: inline-block;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--theme-danger);
    animation: pulse 1.5s ease-in-out infinite;
}

.audioMeter {
    width: 100%;
    max-width: 300px;
    height: 6px;
    background: rgba(255, 255, 255, 0.1);
    border-radius: 3px;
    overflow: hidden;
    margin: 0 auto 1em;
}

.audioMeterFill {
    height: 100%;
    background: linear-gradient(90deg, var(--theme-success, #4a8c5c), #f59e0b, var(--theme-danger, #a83232));
    border-radius: 3px;
    transition: width 0.1s ease-out;
    min-width: 2px;
}

@keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.3; }
}

.timer {
    font-size: 3em;
    font-family: monospace;
    color: gold;
    margin: 0.5em 0;
}

.recordingNote {
    max-width: 34em;
    margin: 0 auto 1em;
    font-size: 0.9em;
    line-height: 1.4;
    color: color-mix(in srgb, bisque 75%, transparent);
    text-align: center;
}

.chunkStatus {
    font-size: 0.9em;
    color: #aaa;
    margin-bottom: 1em;
}

.uploadingIndicator {
    color: #ffd700;
    margin-left: 0.5em;
}

/* UPLOADED */
.uploadedPanel {
    text-align: center;
    padding: 2em;
}

.uploadedIndicator {
    display: inline-flex;
    align-items: center;
    gap: 0.5em;
    font-size: 1.3em;
    color: #daa520;
    margin-bottom: 1em;
}

.uploadedPanel p {
    color: #ccc;
    margin-bottom: 1.5em;
}

.costEstimate {
    margin-bottom: 1.5em;
    padding: 0.8em;
    background: rgba(76, 31, 51, 0.3);
    border: 1px solid rgba(212, 175, 55, 0.3);
    border-radius: 0.5em;
    display: inline-block;
}

.costEstimate p {
    margin: 0.3em 0;
}

.costEstimate strong {
    color: gold;
}

.uploadedActions {
    display: flex;
    gap: 1em;
    justify-content: center;
    flex-wrap: wrap;
    align-items: center;
}

/* PROCESSING */
.processingPanel {
    text-align: center;
    padding: 2em;
}

.processingStatus p {
    font-size: 1.2em;
    color: var(--theme-accent);
    margin-top: 1em;
}

/* REVIEW */
.reviewPanel h3 {
    background: var(--theme-bg-surface);
    color: bisque;
    margin: 0;
    border: 1px outset gold;
    font-size: 1em;
    border-radius: 0.5em;
    text-align: center;
    padding: 0.3em;
}

.reviewActions {
    display: flex;
    gap: 1em;
    justify-content: center;
    flex-wrap: wrap;
    align-items: center;
    margin-top: 1em;
}

.reviewStage {
    margin-top: 0.5em;
    display: grid;
    gap: 0.5em;
    min-width: 0;
}

.reviewForm {
    display: grid;
    grid-template-columns: 1fr;
    gap: 0.1em;
}

.reviewForm label {
    display: grid;
    grid-template-columns: 1fr 4fr;
    gap: 0.2em;
    margin: 0;
    background-color: color-mix(in srgb, var(--theme-bg-surface) 50%, transparent);
    color: bisque;
    padding: 0.2em;
    min-width: 0;
}

.reviewForm label span input,
.reviewForm label span select,
.reviewForm label span textarea {
    background-color: var(--theme-bg-surface);
    color: bisque;
    box-shadow: 0 0 4px gold;
    padding: 0.2em;
    font-size: 1em;
}

.reviewForm label span textarea {
    width: 95%;
    height: 3em;
}

.reviewForm label span.date input {
    width: 4.5em;
    font-size: 80%;
}

.reviewForm label span.date input:last-child {
    width: 3em;
}

.reviewForm label span.date select {
    max-width: 8em;
}

.reportEditor {
    border: 1px inset var(--theme-accent);
    min-height: 300px;
    padding: 0.5em;
    min-width: 0;
}

/* PUBLISHED */
.publishedPanel {
    text-align: center;
    padding: 2em;
}

.publishedPanel h3 {
    color: #6bff6b;
    margin-bottom: 1em;
}

.publishedActions {
    display: flex;
    gap: 1em;
    justify-content: center;
    flex-wrap: wrap;
    align-items: center;
}

/* FAILED */
.failedPanel {
    text-align: center;
    padding: 2em;
}

.failedPanel h3 {
    color: #ff6b6b;
    margin-bottom: 1em;
}

.errorText {
    color: #ff6b6b;
}

.costNote {
    color: #6bff6b;
    font-style: italic;
    margin-bottom: 1em;
}

/* START BUTTONS */
.startButtons {
    display: flex;
    gap: 1em;
    justify-content: center;
    flex-wrap: wrap;
    align-items: center;
}

.startButtons .btn-secondary,
.recordingActions .btn-secondary {
    margin-top: 0;
    padding: 0.8em 1.5em;
    display: inline-flex;
    align-items: center;
    gap: 0.5em;
}

/* Tips for Best Results */
.tipsSection {
    margin-top: 1.5em;
    background: rgba(76, 31, 51, 0.3);
    border: 1px solid rgba(212, 175, 55, 0.25);
    border-radius: 0.5em;
    max-width: 600px;
    margin-left: auto;
    margin-right: auto;
}

.tipsSummary {
    display: flex;
    align-items: center;
    gap: 0.5em;
    padding: 0.7em 1em;
    cursor: pointer;
    color: var(--theme-accent);
    font-weight: 600;
    font-size: 0.95em;
    list-style: none;
}

.tipsSummary::-webkit-details-marker {
    display: none;
}

.tipsIcon {
    font-size: 20px;
    color: rgba(212, 175, 55, 0.8);
}

.tipsArrow {
    margin-left: auto;
    font-size: 20px;
    transition: transform 0.2s ease;
}

details.tipsSection[open] .tipsArrow {
    transform: rotate(180deg);
}

details.tipsSection[open] .tipsSummary {
    border-bottom: 1px solid rgba(212, 175, 55, 0.15);
}

.tipsList {
    list-style: none;
    padding: 0.8em 1em 0.8em 1.2em;
    margin: 0;
}

.tipsList li {
    position: relative;
    padding: 0.4em 0 0.4em 1.2em;
    font-size: 0.9em;
    color: bisque;
    line-height: 1.4;
    text-align: left;
}

.tipsList li::before {
    content: '\2726';
    position: absolute;
    left: 0;
    color: rgba(212, 175, 55, 0.5);
}

.tipsList li strong {
    color: var(--theme-accent);
}

/* UPLOADING */
.uploadingPanel {
    text-align: center;
    padding: 2em;
}

.uploadingIndicatorLarge {
    display: inline-flex;
    align-items: center;
    gap: 0.5em;
    font-size: 1.2em;
    color: var(--theme-accent);
    margin-bottom: 1.5em;
}

.progressBar {
    width: 100%;
    max-width: 400px;
    height: 1.2em;
    background: color-mix(in srgb, var(--theme-bg-surface) 80%, transparent);
    border: 1px solid var(--theme-accent);
    border-radius: 0.6em;
    margin: 0 auto;
    overflow: hidden;
}

.progressFill {
    height: 100%;
    background: linear-gradient(90deg, #4c1f33, #c9973b);
    border-radius: 0.6em;
    transition: width 0.3s ease;
}

.progressText {
    font-size: 1.1em;
    color: gold;
    margin-top: 0.5em;
    font-family: monospace;
}

/* Buy Credits Modal Overlay */
.purchaseOverlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.8);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
}

/* Mic Selection Dialog */
.mic-modal[open] {
    display: flex;
    flex-direction: column;
    background-color: var(--theme-bg-surface);
    color: var(--theme-accent);
    border-radius: 8px;
    padding: 0;
    max-width: 420px;
    width: 80%;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
    border: 1px solid rgba(212, 175, 55, 0.4);
    position: fixed;
    top: 50%;
    left: 50%;
    right: auto;
    bottom: auto;
    transform: translate(-50%, -50%);
    margin: 0;
    overflow-y: auto;
}

.mic-modal::backdrop {
    background: rgba(0, 0, 0, 0.7);
}

.mic-modal-header {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    background-color: #4c1f33;
    padding: 0.4rem 0.5rem 0.4rem 1.2rem;
    border-bottom: 1px solid rgba(212, 175, 55, 0.4);
    border-radius: 8px 8px 0 0;
}

.mic-modal-header h4 {
    margin: 0;
    color: gold;
    font-size: 1.1rem;
}

.mic-modal-body {
    padding: 1.2rem;
    display: flex;
    flex-direction: column;
    gap: 0.6em;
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

.mic-option input[type="radio"] {
    accent-color: gold;
    width: 1.1em;
    height: 1.1em;
}

.mic-modal-actions {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(9.5em, 100%), 1fr));
    gap: 1rem;
    padding: 1rem 1.2rem;
}

.mic-modal-actions .btn-primary {
    justify-content: center;
}

.duration-hint {
    margin: 0.2em 0 0 0;
    font-size: 0.8rem;
    color: color-mix(in srgb, bisque 70%, transparent);
    font-style: italic;
}

.mic-section {
    display: flex;
    flex-direction: column;
    gap: 0.6em;
    padding-top: 0.4em;
    border-top: 1px solid color-mix(in srgb, var(--theme-accent) 15%, transparent);
}

.mic-section-label {
    margin: 0;
    font-size: 0.85rem;
    font-family: 'Cinzel', serif;
    letter-spacing: 0.08em;
    color: color-mix(in srgb, gold 80%, transparent);
    text-transform: uppercase;
}

/* Delete Confirmation Dialog */
.delete-modal[open] {
    background-color: var(--theme-bg-surface);
    color: var(--theme-accent);
    border-radius: 8px;
    padding: 0;
    max-width: 420px;
    width: 80%;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
    border: 1px solid #8b2635;
    position: fixed;
    top: 50%;
    left: 50%;
    right: auto;
    bottom: auto;
    transform: translate(-50%, -50%);
    margin: 0;
    overflow-y: auto;
}

.delete-modal::backdrop {
    background: rgba(0, 0, 0, 0.7);
}

.delete-modal-header {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    background-color: #4c1f33;
    padding: 0.4rem 0.5rem 0.4rem 1.2rem;
    border-bottom: 1px solid #8b2635;
    border-radius: 8px 8px 0 0;
}

.delete-modal-header h4 {
    margin: 0;
    color: gold;
    font-size: 1.1rem;
    background: none;
    border: none;
}

.btn-close {
    background: #6b1a1a;
    border: 1px outset gold;
    color: gold;
    font-size: 1.2rem;
    cursor: pointer;
    padding: 0.2em 0.5em;
    border-radius: 0.3em;
    line-height: 1;
}

.btn-close:hover {
    background: #8b2a2a;
}

.delete-modal-body {
    padding: 1.2rem 1.2rem 0.5rem;
    text-align: left;
}

.delete-modal-body p {
    margin: 0.5rem 0;
}

.delete-modal-body .warning-text {
    color: #ff6b6b;
    font-style: italic;
    font-size: 0.9rem;
}

.delete-modal-body .btn-primary {
    margin-top: 0.5em;
}

.delete-confirm-block {
    margin-top: 1em;
    padding: 0.8em;
    background-color: #242e4a;
    border: 1px solid color-mix(in srgb, var(--theme-accent) 30%, transparent);
    border-radius: 0.4em;
}

.delete-confirm-label {
    display: flex;
    align-items: center;
    gap: 0.5em;
    margin: 0;
    color: var(--theme-accent);
    cursor: pointer;
}

.delete-confirm-checkbox {
    width: 1.1em;
    height: 1.1em;
    accent-color: #8b2635;
    cursor: pointer;
}

.delete-modal-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
    padding: 1rem 1.2rem;
}

.delete-modal-actions .btn-primary,
.delete-modal-actions .btn-danger {
    justify-content: center;
}

.dots-anim::after {
    content: '';
    animation: dots 1.5s steps(4, end) infinite;
}

@keyframes dots {
    0%   { content: ''; }
    25%  { content: '.'; }
    50%  { content: '..'; }
    75%  { content: '...'; }
}

/* Paused Indicator */
.pausedIndicator {
    display: inline-flex;
    align-items: center;
    gap: 0.5em;
    font-size: 1.2em;
    color: var(--theme-accent);
    margin-bottom: 1em;
}

.pausedIcon {
    font-size: 1.2em;
    color: var(--theme-accent);
}

/* Switch Mic indicator */
.currentMic {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5em;
    margin-bottom: 1em;
    font-size: 0.9em;
    color: #aaa;
}

.currentMicLabel {
    max-width: 200px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
</style>

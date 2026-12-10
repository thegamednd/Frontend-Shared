<template>
  <div class="purchase-credits">
    <h3>Buy credits</h3>
    <p class="pricing-note">
      The more work an answer takes, the more credits it uses. Short questions take only a few. Long digs
      through your reports take more, and so does the Enhanced model.
    </p>
    <div class="credit-options">
      <label v-for="pack in AI_PACKS" :key="pack.credits">
        <input type="radio" :value="pack" v-model="selectedPack" name="creditPack" />
        <span class="pack-name">{{ pack.label }}<small>{{ formatCredits(pack.credits) }}</small></span>
        <strong>${{ pack.price }}</strong>
      </label>
    </div>
    <div v-if="selectedPack" class="selected-summary">
      <p>{{ formatCredits(selectedPack.credits) }} for <strong>${{ selectedPack.price }} USD</strong></p>
      <div id="paypal-button-container"></div>
    </div>
    <p v-else class="pack-hint">Pick a pack to pay with PayPal.</p>
    <button @click="$emit('close')" class="cancel-button">Cancel</button>

    <!-- Result Modal -->
    <dialog ref="modalDialog" :class="['modal-dialog', modal.type]" @close="onDialogClose">
      <div class="modal-icon">
        <span class="material-symbols-outlined">{{ modal.type === 'success' ? 'check_circle' : 'error' }}</span>
      </div>
      <h4>{{ modal.type === 'success' ? 'Purchase Complete!' : 'Purchase Failed' }}</h4>
      <p>{{ modal.message }}</p>
      <p v-if="modal.orderId" class="order-id">Order ID: {{ modal.orderId }}</p>
      <button @click="closeModal" class="modal-button">
        {{ modal.type === 'success' ? 'Continue' : 'Try Again' }}
      </button>
    </dialog>
  </div>
</template>

<script setup>
import { ref, shallowRef, watch, nextTick, onMounted } from 'vue';
import { useAIStore } from '@shared/stores/ai';
import { AI_PACKS, formatCredits } from '@shared/utils/aiCredits';

const aiStore = useAIStore();

const emit = defineEmits(['close']);

const selectedPack = shallowRef(null);
const modalDialog = ref(null);

const modal = ref({
  type: 'success',
  message: '',
  orderId: null,
});

function showResultModal(type, message, orderId = null) {
  modal.value = { type, message, orderId };
  nextTick(() => {
    modalDialog.value?.showModal();
  });
}

function closeModal() {
  modalDialog.value?.close();
}

function onDialogClose() {
  if (modal.value.type === 'success') {
    emit('close');
  }
}

watch(selectedPack, (pack) => {
  if (pack) renderPayPalButton(pack);
});

async function renderPayPalButton(pack) {
  await nextTick();
  const container = document.getElementById('paypal-button-container');
  // Without PayPal yet, the script's onload draws the button.
  if (!window.paypal || !container || selectedPack.value !== pack) return;
  container.innerHTML = '';

  window.paypal.Buttons({
    createOrder: function (data, actions) {
      return actions.order.create({
        purchase_units: [
          {
            description: `${formatCredits(pack.credits)} for RealmForge AI`,
            amount: {
              currency_code: 'USD',
              value: pack.price,
            },
          },
        ],
      });
    },
    onApprove: async function (data, actions) {
      return actions.order.capture().then(async function () {
        try {
          const result = await aiStore.verifyPayment(data.orderID, pack.credits);

          if (result.success) {
            showResultModal(
              'success',
              `${formatCredits(result.creditsAdded)} added. You now have ${formatCredits(aiStore.credits)}.`
            );
          } else {
            showResultModal(
              'error',
              result.error || 'Payment verification failed. Please try again.',
              data.orderID
            );
          }
        } catch (error) {
          console.error('Error verifying payment:', error);
          showResultModal(
            'error',
            'Payment verification failed. Please contact support if this persists.',
            data.orderID
          );
        }
        selectedPack.value = null;
      });
    },
    onError: function (err) {
      console.error('PayPal Button onError:', err);
      showResultModal(
        'error',
        'An error occurred with your PayPal transaction. Please try again or contact support.'
      );
    },
    onCancel: function () {
      showResultModal('error', 'Purchase was cancelled. You can try again when ready.');
    },
  }).render('#paypal-button-container');
}

onMounted(() => {
  // Load PayPal SDK for one-time purchases if not already loaded
  if (!window.paypal) {
    const clientId = import.meta.env.VITE_PAYPAL_CLIENT_ID;
    if (clientId) {
      const script = document.createElement('script');
      script.src = `https://www.paypal.com/sdk/js?client-id=${clientId}&currency=USD`;
      script.onload = () => {
        if (selectedPack.value) renderPayPalButton(selectedPack.value);
      };
      document.head.appendChild(script);
    }
  }
});
</script>

<style scoped>
.purchase-credits {
  padding: 24px;
  border: 1px solid var(--theme-accent);
  border-radius: 8px;
  background: linear-gradient(180deg, var(--theme-bg-primary) 0%, #1a2240 100%);
  max-width: 420px;
  margin: 20px auto;
  color: var(--theme-text-primary);
  max-height: 80vh;
  overflow-y: auto;
}

.purchase-credits h3 {
  text-align: center;
  color: var(--theme-accent);
  margin-bottom: 24px;
  font-family: 'Pirata One', cursive;
  font-size: 1.4em;
  text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.5);
}

.credit-options label {
  display: flex;
  align-items: center;
  margin-bottom: 12px;
  padding: 14px 16px;
  border: 1px solid #334;
  border-left: 3px solid #445;
  border-radius: 4px;
  cursor: pointer;
  background: color-mix(in srgb, var(--theme-bg-surface) 70%, transparent);
  color: var(--theme-text-primary);
  transition: all 0.2s;
}

.credit-options label:hover {
  background: color-mix(in srgb, var(--theme-bg-surface) 90%, transparent);
  border-color: #556;
  border-left-color: var(--theme-accent);
}

.pricing-note {
  margin: 0 0 20px;
  line-height: 1.5;
}

.pack-name {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.pack-name small {
  color: #aaa;
}

.credit-options input[type='radio'] {
  margin-right: 12px;
  accent-color: var(--theme-accent);
  width: 18px;
  height: 18px;
}

.credit-options label:has(input:checked) {
  border-left-color: var(--theme-accent);
  color: var(--theme-accent);
}

.selected-summary {
  margin-top: 24px;
  padding: 20px;
  background: color-mix(in srgb, var(--theme-bg-surface) 70%, transparent);
  border: 1px solid var(--theme-accent);
  border-radius: 8px;
  color: var(--theme-text-primary);
}

.selected-summary p {
  margin: 8px 0;
  color: var(--theme-text-primary);
  font-size: 1.05em;
}

.selected-summary p strong {
  color: var(--theme-accent);
}

#paypal-button-container {
  margin-top: 20px;
  display: flex;
  justify-content: center;
}

.cancel-button {
  display: block;
  width: 100%;
  padding: 12px;
  margin-top: 24px;
  background: color-mix(in srgb, var(--theme-bg-surface) 70%, transparent);
  border: 1px solid #445;
  border-radius: 4px;
  color: #ccc;
  font-size: 1em;
  cursor: pointer;
  transition: all 0.2s;
}

.cancel-button:hover {
  background: color-mix(in srgb, var(--theme-bg-surface) 90%, transparent);
  border-color: #667;
  color: #fff;
}

.pack-hint {
  text-align: center;
  color: #888;
  font-style: italic;
}

/* Scrollbar */
.purchase-credits::-webkit-scrollbar {
  width: 8px;
}

.purchase-credits::-webkit-scrollbar-track {
  background: #111828;
}

.purchase-credits::-webkit-scrollbar-thumb {
  background: #334;
  border-radius: 4px;
}

.purchase-credits::-webkit-scrollbar-thumb:hover {
  background: #556;
}

/* Modal Dialog */
.modal-dialog {
  background: linear-gradient(180deg, var(--theme-bg-primary) 0%, #1a2240 100%);
  border: 2px solid #334;
  border-radius: 12px;
  padding: 32px;
  max-width: 400px;
  width: 90%;
  text-align: center;
  animation: modalSlideIn 0.3s ease-out;
}

.modal-dialog::backdrop {
  background: var(--theme-bg-overlay);
}

@keyframes modalSlideIn {
  from {
    opacity: 0;
    transform: translateY(-20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.modal-dialog.success {
  border-color: var(--theme-accent);
}

.modal-dialog.error {
  border-color: #c44;
}

.modal-icon {
  margin-bottom: 16px;
}

.modal-icon .material-symbols-outlined {
  font-size: 56px;
}

.modal-dialog.success .modal-icon .material-symbols-outlined {
  color: var(--theme-accent);
}

.modal-dialog.error .modal-icon .material-symbols-outlined {
  color: #c44;
}

.modal-dialog h4 {
  margin: 0 0 16px 0;
  font-family: 'Pirata One', cursive;
  font-size: 1.4em;
}

.modal-dialog.success h4 {
  color: var(--theme-accent);
}

.modal-dialog.error h4 {
  color: #c44;
}

.modal-dialog p {
  color: var(--theme-text-primary);
  margin: 0 0 12px 0;
  line-height: 1.5;
}

.modal-dialog .order-id {
  font-size: 0.85em;
  color: #888;
  font-family: monospace;
  background: rgba(0, 0, 0, 0.3);
  padding: 8px 12px;
  border-radius: 4px;
  margin-top: 16px;
}

.modal-button {
  display: inline-block;
  padding: 12px 32px;
  margin-top: 20px;
  border-radius: 4px;
  font-size: 1em;
  cursor: pointer;
  transition: all 0.2s;
}

.modal-dialog.success .modal-button {
  background: linear-gradient(135deg, var(--theme-accent) 0%, #cc9a50 100%);
  border: none;
  color: var(--theme-bg-primary);
}

.modal-dialog.success .modal-button:hover {
  transform: scale(1.05);
  box-shadow: 0 2px 12px color-mix(in srgb, var(--theme-accent) 40%, transparent);
}

.modal-dialog.error .modal-button {
  background: color-mix(in srgb, var(--theme-bg-surface) 70%, transparent);
  border: 1px solid #445;
  color: #ccc;
}

.modal-dialog.error .modal-button:hover {
  background: color-mix(in srgb, var(--theme-bg-surface) 90%, transparent);
  border-color: #667;
  color: #fff;
}
</style>

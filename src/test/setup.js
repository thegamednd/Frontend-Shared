// jsdom has no <dialog> methods. Without these, a component that opens a dialog
// throws outside the test and fails the whole run even when every test passes.
if (typeof HTMLDialogElement !== 'undefined') {
    HTMLDialogElement.prototype.showModal ??= function showModal() { this.open = true; };
    HTMLDialogElement.prototype.close ??= function close() { this.open = false; };
}

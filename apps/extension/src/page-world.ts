import { ATTACH_EVENT, toFile } from './adapters/linkedin/file-handoff';
import { PageFile } from './domain/page-file';

const OFFER_LASTS_MS = 5000;

const openPicker = HTMLInputElement.prototype.click;
let offerEnd: ReturnType<typeof setTimeout> | undefined;

function restorePicker(): void {
  clearTimeout(offerEnd);
  HTMLInputElement.prototype.click = openPicker;
}

function pick(field: HTMLInputElement, file: PageFile): void {
  const picked = new DataTransfer();
  picked.items.add(toFile(file));
  field.files = picked.files;
  field.dispatchEvent(new Event('change', { bubbles: true }));
}

/**
 * Answers the next file picker the page opens with a file, instead of showing the picker. Runs inside the
 * page, because LinkedIn creates its file field only at the click and opens it from its own code.
 */
function answerNextPicker(file: PageFile): void {
  restorePicker();
  HTMLInputElement.prototype.click = function (this: HTMLInputElement) {
    if (this.type !== 'file') return openPicker.call(this);
    restorePicker();
    pick(this, file);
  };
  offerEnd = setTimeout(restorePicker, OFFER_LASTS_MS);
}

document.addEventListener(ATTACH_EVENT, (event) => {
  answerNextPicker(JSON.parse((event as CustomEvent<string>).detail) as PageFile);
});

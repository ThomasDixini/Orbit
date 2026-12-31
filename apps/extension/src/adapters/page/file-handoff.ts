import { PageFile } from '../../domain/page-file';

export const ATTACH_EVENT = 'orbit:attach-file';

/**
 * Asks the part of the extension that runs inside the page to answer LinkedIn's next file picker with this file.
 * @example offerFile(image); mediaButton.click();
 */
export function offerFile(file: PageFile): void {
  document.dispatchEvent(new CustomEvent(ATTACH_EVENT, { detail: JSON.stringify(file) }));
}

/**
 * Puts a file in a file field and tells the page, as if the user had picked it.
 * @example pickFile(document.querySelector('input[type=file]')!, resume)
 */
export function pickFile(field: HTMLInputElement, file: PageFile): void {
  const picked = new DataTransfer();
  picked.items.add(toFile(file));
  field.files = picked.files;
  field.dispatchEvent(new Event('change', { bubbles: true }));
}

function toFile({ fileName, type, base64 }: PageFile): File {
  const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
  return new File([bytes], fileName, { type });
}

import { PageFile } from '../../domain/page-file';

export const ATTACH_EVENT = 'orbit:attach-file';

/**
 * Asks the part of the extension that runs inside the page to answer LinkedIn's next file picker with this file.
 * @example offerFile(image); mediaButton.click();
 */
export function offerFile(file: PageFile): void {
  document.dispatchEvent(new CustomEvent(ATTACH_EVENT, { detail: JSON.stringify(file) }));
}

/** The file as a person would have picked it. */
export function toFile({ fileName, type, base64 }: PageFile): File {
  const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
  return new File([bytes], fileName, { type });
}

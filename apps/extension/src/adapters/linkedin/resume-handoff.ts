import { Resume } from '../../domain/profile';

export const ATTACH_EVENT = 'orbit:attach-resume';

/**
 * Asks the part of the extension that runs inside the page to answer LinkedIn's next file picker with the resume.
 * @example offerResume(preset.resume); uploadButton.click();
 */
export function offerResume(resume: Resume): void {
  document.dispatchEvent(new CustomEvent(ATTACH_EVENT, { detail: JSON.stringify(resume) }));
}

/** The resume as the file a person would have picked. */
export function toFile(resume: Resume): File {
  const bytes = Uint8Array.from(atob(resume.base64), (letter) => letter.charCodeAt(0));
  return new File([bytes], resume.fileName, { type: 'application/pdf' });
}

/** A file kept as text, so it can go through the extension's storage and messages. */
export interface PageFile {
  readonly fileName: string;
  /** Its media type, such as `image/png`. */
  readonly type: string;
  readonly base64: string;
}

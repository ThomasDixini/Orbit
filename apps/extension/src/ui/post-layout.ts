import { POST_STYLES } from '../domain/post';

const STYLES = POST_STYLES.map(
  (style) => `<option value="${style}" data-text="style_${style}"></option>`,
).join('');

/** What the post panel is made of; every text comes from the messages of the extension. */
export const POST_LAYOUT = `
<style>
  section.wide { width: 380px; max-height: calc(100vh - 100px); overflow-y: auto; }
  section.small { width: auto; padding: 8px; }
  label { display: grid; gap: 4px; margin: 8px 0; color: #b8c2d0; }
  label.tick { display: flex; align-items: center; gap: 8px; }
  textarea { width: 100%; resize: vertical; }
  small { color: #8b98a9; } small.over { color: #f87171; }
  canvas { width: 160px; border-radius: 6px; }
  .row { flex-wrap: wrap; justify-content: flex-start; }
  #status { position: sticky; top: -14px; z-index: 1; margin: 0; padding: 8px 0; background: #14181f; }
  #ideas button { width: 100%; text-align: left; }
  #versions button { flex: 1; font-size: 12px; }
  button[aria-pressed=true] { border-color: #38bdf8; color: #38bdf8; }
</style>
<section id="box" class="small" aria-label="Orbit">
  <button id="open" class="main" data-text="writePost"></button>
  <div id="studio" hidden>
    <header><strong data-text="writePost"></strong>
      <span><button id="options" data-text="aboutMe"></button>
        <button id="close" data-text="close"></button></span></header>
    <label><span data-text="subject"></span><textarea id="subject" rows="3"></textarea></label>
    <p id="source" class="row" hidden><small id="sourceText"></small>
      <button id="dropSource" data-text="remove"></button></p>
    <p class="row"><select id="style">${STYLES}</select>
      <button id="write" class="main" data-text="write"></button></p>
    <p class="row"><button id="suggest" data-text="suggest"></button>
      <button id="pick" data-text="pick"></button></p>
    <p id="status" role="status"></p>
    <ul id="ideas"></ul>
    <div id="result" hidden>
      <ul id="questions"></ul>
      <p id="versions" class="row"></p>
      <label><span data-text="postText"></span><textarea id="text" rows="12"></textarea></label>
      <small id="length"></small>
      <label><span data-text="image"></span><select id="image">
        <option value="none" data-text="imageNone"></option>
        <option value="card" data-text="imageCard"></option>
        <option value="file" data-text="imageFile"></option></select></label>
      <canvas id="card" hidden></canvas>
      <label id="fileLabel" hidden><span data-text="chooseImage"></span>
        <input id="file" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></label>
      <label class="tick"><input id="later" type="checkbox"><span data-text="later"></span></label>
      <label id="whenLabel" hidden><span data-text="when"></span>
        <input id="when" type="datetime-local"></label>
      <p class="row"><button id="publish" class="main" data-text="publish"></button>
        <button id="fill" data-text="fill"></button></p>
    </div>
  </div>
</section>`;

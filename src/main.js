import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';
import { zipSync, strToU8 } from 'fflate';
import './style.css';

const $ = (s) => document.querySelector(s);
const state = { links: [], queue: [], outputs: [], ffmpeg: null, loaded: false, busy: false };
const ext = (name) => (name.split('.').pop() || 'audio').toLowerCase();
const safeName = (name) => name.replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'audio';
const fmtSize = (n) => n < 1024 ** 2 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1024 ** 2).toFixed(1)} MB`;
const validYouTube = (raw) => { try { const u = new URL(raw); return ['youtube.com','www.youtube.com','m.youtube.com','youtu.be','music.youtube.com'].includes(u.hostname); } catch { return false; } };

// Tabs
for (const tab of document.querySelectorAll('.tab')) tab.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t === tab));
  $('#links-panel').classList.toggle('active', tab.dataset.tab === 'links');
  $('#studio-panel').classList.toggle('active', tab.dataset.tab === 'studio');
});

function renderLinks() {
  $('#link-count').textContent = `${state.links.length} link${state.links.length === 1 ? '' : 's'}`;
  const root = $('#link-list'); root.replaceChildren();
  if (!state.links.length) { root.innerHTML = '<div class="empty-state">Your saved links will appear here.</div>'; return; }
  state.links.forEach((url, i) => {
    const row = document.createElement('div'); row.className = 'link-row';
    const icon = document.createElement('span'); icon.className = 'youtube-icon'; icon.textContent = '▶';
    const details = document.createElement('div'); details.className = 'link-details';
    const title = document.createElement('b'); title.textContent = url.includes('list=') ? 'YouTube playlist reference' : 'YouTube video reference';
    const href = document.createElement('a'); href.href = url; href.target = '_blank'; href.rel = 'noopener noreferrer'; href.textContent = url;
    details.append(title, href);
    const remove = document.createElement('button'); remove.className = 'icon-button'; remove.textContent = '×'; remove.title = 'Remove link'; remove.addEventListener('click', () => { state.links.splice(i, 1); renderLinks(); });
    row.append(icon, details, remove); root.append(row);
  });
}
$('#add-links').addEventListener('click', () => {
  const candidates = $('#link-input').value.split(/[\s,]+/).map(x => x.trim()).filter(Boolean);
  const accepted = candidates.filter(validYouTube);
  const rejected = candidates.length - accepted.length;
  state.links.push(...accepted.filter(x => !state.links.includes(x)));
  $('#link-input').value = ''; renderLinks();
  $('#notice').textContent = `${accepted.length} valid YouTube link(s) added.${rejected ? ` ${rejected} invalid or unsupported link(s) skipped.` : ''} Links are references only; provide authorized audio files for conversion.`;
});
$('#clear-links').addEventListener('click', () => { state.links = []; renderLinks(); });

function renderQueue() {
  $('#queue-count').textContent = `(${state.queue.length})`;
  const root = $('#queue'); root.replaceChildren();
  if (!state.queue.length) root.innerHTML = '<div class="empty-state">Add audio files to start building your queue.</div>';
  state.queue.forEach((item, i) => {
    const row = document.createElement('div'); row.className = 'queue-item';
    const badge = document.createElement('div'); badge.className = 'file-badge'; badge.textContent = ext(item.file.name).slice(0,4).toUpperCase();
    const info = document.createElement('div'); info.className = 'file-info';
    const name = document.createElement('b'); name.textContent = item.file.name;
    const meta = document.createElement('small'); meta.textContent = `${fmtSize(item.file.size)} · ${item.status}`;
    info.append(name, meta);
    const speedWrap = document.createElement('label'); speedWrap.className = 'speed-select'; speedWrap.textContent = 'Speed ';
    const select = document.createElement('select'); select.setAttribute('aria-label', `Playback speed for ${item.file.name}`);
    ['0.5','0.75','1','1.25','1.5','1.75','2'].forEach(v => { const o = document.createElement('option'); o.value = v; o.textContent = `${v}×`; o.selected = Number(v) === item.speed; select.append(o); });
    select.disabled = state.busy; select.addEventListener('change', () => { item.speed = Number(select.value); }); speedWrap.append(select);
    const remove = document.createElement('button'); remove.className = 'icon-button'; remove.textContent = '×'; remove.disabled = state.busy; remove.title = 'Remove file'; remove.addEventListener('click', () => { state.queue.splice(i,1); renderQueue(); });
    row.append(badge, info, speedWrap, remove); root.append(row);
  });
  $('#convert-all').disabled = !state.queue.length || state.busy;
  $('#download-zip').disabled = !state.outputs.length || state.busy;
  $('#clear-queue').disabled = state.busy;
}
function addFiles(files) {
  for (const file of files) {
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|flac|ogg|aac|opus|webm)$/i.test(file.name)) continue;
    if (state.queue.some(x => x.file.name === file.name && x.file.size === file.size)) continue;
    state.queue.push({ file, speed: 1, status: 'Waiting' });
  }
  renderQueue();
}
$('#file-input').addEventListener('change', e => { addFiles(e.target.files); e.target.value = ''; });
$('#clear-queue').addEventListener('click', () => { state.queue = []; renderQueue(); });
const drop = $('#dropzone');
for (const ev of ['dragenter','dragover']) drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('dragover'); });
for (const ev of ['dragleave','drop']) drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('dragover'); });
drop.addEventListener('drop', e => addFiles(e.dataTransfer.files));

async function loadEngine() {
  if (state.loaded) return;
  $('#engine-status').textContent = 'Loading engine…'; $('#notice').textContent = 'Loading FFmpeg WebAssembly engine. This may take a little while on the first visit.';
  const ffmpeg = new FFmpeg();
  ffmpeg.on('log', ({ message }) => { if (/error/i.test(message)) console.warn('[FFmpeg]', message); });
  ffmpeg.on('progress', ({ progress }) => {
    const pct = Math.max(0, Math.min(100, Math.round(progress * 100)));
    $('#progress-value').textContent = `${pct}%`; $('#progress-bar').style.width = `${pct}%`;
  });
  // The Vite build copies the single-threaded core into /vendor/ffmpeg/.
  await ffmpeg.load({
    coreURL: new URL(`${import.meta.env.BASE_URL}vendor/ffmpeg/ffmpeg-core.js`, document.baseURI).href,
    wasmURL: new URL(`${import.meta.env.BASE_URL}vendor/ffmpeg/ffmpeg-core.wasm`, document.baseURI).href
  });
  state.ffmpeg = ffmpeg; state.loaded = true;
  $('#engine-status').textContent = 'Engine ready'; $('#notice').textContent = 'Engine ready. Files are processed one at a time to reduce memory use.';
}
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
function atempoChain(speed) {
  // FFmpeg atempo supports 0.5–2.0 per filter; the UI range is within that.
  return `atempo=${speed}`;
}
async function convertOne(item, index, total) {
  const ff = state.ffmpeg;
  const inputName = `input_${index}.${safeName(ext(item.file.name))}`;
  const outputName = `output_${index}.mp3`;
  const bytes = await fetchFile(item.file);
  await ff.writeFile(inputName, bytes);
  const args = ['-hide_banner','-y','-i',inputName,'-vn'];
  if (item.speed !== 1) args.push('-filter:a', $('#preserve-pitch').checked ? atempoChain(item.speed) : `asetrate=44100*${item.speed},aresample=44100`);
  args.push('-codec:a','libmp3lame','-b:a',`${$('#bitrate').value}k`,outputName);
  await ff.exec(args);
  const data = await ff.readFile(outputName);
  const blob = new Blob([data], { type: 'audio/mpeg' });
  const base = safeName(item.file.name.replace(/\.[^.]+$/, ''));
  const filename = `${base}_${String(item.speed).replace('.','p')}x.mp3`;
  await ff.deleteFile(inputName); await ff.deleteFile(outputName);
  return { filename, blob };
}
$('#convert-all').addEventListener('click', async () => {
  if (!state.queue.length || state.busy) return;
  state.busy = true; state.outputs = []; renderQueue();
  $('#progress-wrap').hidden = false; $('#progress-bar').style.width = '0%'; $('#progress-value').textContent = '0%';
  try {
    await loadEngine();
    for (let i = 0; i < state.queue.length; i++) {
      const item = state.queue[i]; item.status = 'Processing'; renderQueue();
      $('#progress-label').textContent = `Processing ${i + 1} of ${state.queue.length}: ${item.file.name}`;
      const output = await convertOne(item, i, state.queue.length);
      state.outputs.push(output); item.status = 'Complete';
      downloadBlob(output.blob, output.filename); renderQueue();
      $('#progress-bar').style.width = `${Math.round(((i + 1) / state.queue.length) * 100)}%`;
      $('#progress-value').textContent = `${Math.round(((i + 1) / state.queue.length) * 100)}%`;
    }
    $('#progress-label').textContent = 'All files converted';
    $('#notice').textContent = `${state.outputs.length} MP3 file(s) ready. Individual downloads have been triggered; you can also export them together as a ZIP.`;
  } catch (err) {
    console.error(err); $('#notice').textContent = `Conversion failed: ${err?.message || err}. Check that the file format is supported and that the website's /vendor/ffmpeg assets are deployed.`;
  } finally { state.busy = false; renderQueue(); }
});
$('#download-zip').addEventListener('click', async () => {
  if (!state.outputs.length || state.busy) return;
  const button = $('#download-zip'); button.disabled = true; button.textContent = 'Preparing ZIP…';
  try {
    const entries = {};
    for (const out of state.outputs) entries[out.filename] = new Uint8Array(await out.blob.arrayBuffer());
    const zipped = zipSync(entries, { level: 1 });
    downloadBlob(new Blob([zipped], { type: 'application/zip' }), 'mediaflow_mp3_export.zip');
  } catch (err) { $('#notice').textContent = `ZIP export failed: ${err?.message || err}. Try exporting a smaller batch.`; }
  finally { button.textContent = 'Download ZIP ↓'; button.disabled = !state.outputs.length; }
});
renderLinks(); renderQueue();

// ============================================================================
// "Bake to config.js" — writes your current tuned CONFIG values straight
// into config.js's DEFAULT_CONFIG on disk, so they become the new defaults
// for everyone, without you having to copy/paste a JSON dump into chat.
//
// How it works:
//  1. The File System Access API (Chrome/Edge only) lets this page get a
//     handle to a real file on your computer, with your one-time
//     permission, and write to it directly.
//  2. Rather than regenerating config.js from scratch (which would throw
//     away every explanatory comment in it), patchConfigSource below reads
//     config.js as TEXT and only overwrites the individual numbers/strings
//     inside DEFAULT_CONFIG that differ from your live CONFIG — everything
//     else (comments, formatting, unrelated code) is left untouched.
//
// Only works when the page is loaded over a real server URL (like the dev
// server), not by double-clicking the HTML file, and only in Chrome/Edge.
// ============================================================================

const CONFIG_FILE_HANDLE_DB = 'portfolio26-file-handles';
const CONFIG_FILE_HANDLE_KEY = 'configJsHandle';

// Tiny IndexedDB wrapper, just enough to remember the file handle you picked
// last time — so you only have to locate config.js once, ever, not on every
// page reload. (FileSystemFileHandle can be stored in IndexedDB directly;
// it can't be stored in localStorage, which only holds strings.)
function withHandleStore(mode, callback) {
  return new Promise((resolve, reject) => {
    const openReq = indexedDB.open(CONFIG_FILE_HANDLE_DB, 1);
    openReq.onupgradeneeded = () => openReq.result.createObjectStore('handles');
    openReq.onerror = () => reject(openReq.error);
    openReq.onsuccess = () => {
      const db = openReq.result;
      const tx = db.transaction('handles', mode);
      const store = tx.objectStore('handles');
      callback(store, resolve, reject);
      tx.oncomplete = () => db.close();
    };
  });
}

function getSavedFileHandle() {
  return withHandleStore('readonly', (store, resolve, reject) => {
    const req = store.get(CONFIG_FILE_HANDLE_KEY);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

function saveFileHandle(handle) {
  return withHandleStore('readwrite', (store, resolve, reject) => {
    const req = store.put(handle, CONFIG_FILE_HANDLE_KEY);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

// Gets permission to read/write a previously-picked file handle, asking the
// browser to re-confirm it (needed again after e.g. a browser restart) —
// or, the first time ever, asks you to pick config.js yourself.
async function getConfigFileHandle() {
  let handle = await getSavedFileHandle();

  if (handle) {
    const permission = await handle.requestPermission({ mode: 'readwrite' });
    if (permission === 'granted') return handle;
    // Permission was denied/revoked — fall through and ask the user to
    // pick the file again below.
  }

  [handle] = await window.showOpenFilePicker({
    types: [{ description: 'JavaScript', accept: { 'text/javascript': ['.js'] } }],
  });
  if (handle.name !== 'config.js') {
    throw new Error(`Picked "${handle.name}" — please select config.js itself.`);
  }
  await saveFileHandle(handle);
  return handle;
}

// ---- The actual text patcher ----
// Walks DEFAULT_CONFIG's source text exactly the way the JS engine would
// (tracking { } and [ ] nesting, skipping over comments and string
// contents) so it always knows which CONFIG.path.to.field each literal
// value belongs to. Whenever that value differs from the live CONFIG's own
// value at the same path, it's scheduled for replacement — nothing else
// in the file is touched.

function skipTrivia(text, i) {
  while (i < text.length) {
    const two = text.slice(i, i + 2);
    if (/\s/.test(text[i])) {
      i++;
    } else if (two === '//') {
      while (i < text.length && text[i] !== '\n') i++;
    } else if (two === '/*') {
      i += 2;
      while (i < text.length && text.slice(i, i + 2) !== '*/') i++;
      i += 2;
    } else {
      break;
    }
  }
  return i;
}

function findStringEnd(text, i) {
  const quote = text[i];
  i++;
  while (i < text.length && text[i] !== quote) {
    if (text[i] === '\\') i++; // skip escaped char (e.g. \' inside a '-quoted string)
    i++;
  }
  return i + 1; // position just after the closing quote
}

// Turns a live JS value back into source text for a leaf field, matching
// this file's own style (single-quoted strings).
function serializeLeaf(value) {
  if (typeof value === 'string') return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  return JSON.stringify(value); // numbers, booleans
}

// Reads one value at position `i` (an object, array, or primitive),
// scheduling an edit for every leaf whose source text doesn't match
// `liveConfig`'s value at that same path. Returns the index just past the
// value it read.
function patchValue(text, i, path, liveConfig, edits) {
  i = skipTrivia(text, i);
  const ch = text[i];

  if (ch === '{') {
    i = skipTrivia(text, i + 1);
    while (text[i] !== '}') {
      const key = /^[A-Za-z0-9_$]+/.exec(text.slice(i))[0];
      i = skipTrivia(text, i + key.length);
      i++; // consume ':'
      i = patchValue(text, i, path.concat(key), liveConfig, edits);
      i = skipTrivia(text, i);
      if (text[i] === ',') i = skipTrivia(text, i + 1);
    }
    return i + 1; // consume '}'
  }

  if (ch === '[') {
    i = skipTrivia(text, i + 1);
    let index = 0;
    while (text[i] !== ']') {
      i = patchValue(text, i, path.concat(index), liveConfig, edits);
      index++;
      i = skipTrivia(text, i);
      if (text[i] === ',') i = skipTrivia(text, i + 1);
    }
    return i + 1; // consume ']'
  }

  // A leaf value: a string, number, or boolean.
  const start = i;
  const end = ch === '"' || ch === "'" ? findStringEnd(text, i) : (() => {
    let j = i;
    while (j < text.length && !',}]'.includes(text[j])) j++;
    return j;
  })();
  const span = text.slice(start, end).trim();
  const realStart = start + (text.slice(start, end).length - text.slice(start, end).trimStart().length);
  const realEnd = realStart + span.length;

  let oldValue;
  try {
    // eslint-disable-next-line no-new-func -- evaluating our own trusted source file's literal values
    oldValue = Function(`"use strict"; return (${span});`)();
  } catch (e) {
    oldValue = undefined;
  }

  const liveValue = path.reduce((o, k) => (o == null ? o : o[k]), liveConfig);
  if (liveValue !== undefined && JSON.stringify(liveValue) !== JSON.stringify(oldValue)) {
    edits.push({ start: realStart, end: realEnd, replacement: serializeLeaf(liveValue) });
  }

  return end;
}

function patchConfigSource(sourceText, liveConfig) {
  const marker = 'const DEFAULT_CONFIG = ';
  const markerIndex = sourceText.indexOf(marker);
  if (markerIndex === -1) throw new Error('Could not find "const DEFAULT_CONFIG = " in config.js');

  const edits = [];
  patchValue(sourceText, markerIndex + marker.length, [], liveConfig, edits);

  // Apply edits back-to-front so earlier positions stay valid as we splice.
  let patched = sourceText;
  edits
    .sort((a, b) => b.start - a.start)
    .forEach((edit) => {
      patched = patched.slice(0, edit.start) + edit.replacement + patched.slice(edit.end);
    });
  return { patched, changeCount: edits.length };
}

async function bakeConfigToFile() {
  if (!window.showOpenFilePicker) {
    throw new Error('Your browser doesn’t support saving to disk from the page (needs Chrome or Edge).');
  }
  const handle = await getConfigFileHandle();
  const file = await handle.getFile();
  const sourceText = await file.text();

  const { patched, changeCount } = patchConfigSource(sourceText, CONFIG);
  if (changeCount > 0) {
    const writable = await handle.createWritable();
    await writable.write(patched);
    await writable.close();
  }
  return changeCount;
}

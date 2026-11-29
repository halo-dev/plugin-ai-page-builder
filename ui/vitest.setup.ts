// Node 24 defines `localStorage`/`sessionStorage` getters on globalThis that
// return undefined unless `--localstorage-file` is passed. jsdom's
// populateGlobal only copies window properties that are absent from globalThis,
// so the broken Node accessors shadow the real Storage instances. Re-point the
// globals at the jsdom window so tests exercise a working Storage.

type JsdomGlobal = {
  jsdom?: { window?: Window & typeof globalThis }
}

const jsdomWindow = (globalThis as JsdomGlobal).jsdom?.window

if (jsdomWindow) {
  for (const key of ['localStorage', 'sessionStorage'] as const) {
    const storage = jsdomWindow[key]

    if (!storage) {
      continue
    }

    Object.defineProperty(globalThis, key, {
      configurable: true,
      enumerable: true,
      writable: true,
      value: storage,
    })
  }
}

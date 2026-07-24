import 'fake-indexeddb/auto'

Object.defineProperty(globalThis, 'window', {
  value: {
    dispatchEvent: () => true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  },
})
Object.defineProperty(globalThis, 'navigator', {
  value: { onLine: false, storage: {} },
})
Object.defineProperty(globalThis, 'crypto', {
  value: { randomUUID: () => `test-${Math.random()}` },
})

// La cache locale di Parole vive nel chunk pubblicato: qui la estraiamo e la proviamo.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const chunk = readFileSync(new URL('../out/_next/static/chunks/app/page-b57a3a81c248d7a1.js', import.meta.url), 'utf8')
const start = chunk.indexOf('let paroleCacheKey')
const end = chunk.indexOf('function eA(')
assert(start >= 0 && end > start, 'helper cache non trovati nel chunk')
let store = {}
globalThis.localStorage = {
  getItem: k => store[k] ?? null,
  setItem: (k, v) => { store[k] = v },
  removeItem: k => { delete store[k] },
}
const {paroleCacheLeggi, paroleCacheSalva, paroleCacheCancella} =
  new Function(chunk.slice(start, end) + ';return {paroleCacheLeggi, paroleCacheSalva, paroleCacheCancella}')()
assert.equal(paroleCacheLeggi(), null)
paroleCacheSalva('cartella1', [{id: '1', name: 'A.pdf', description: '#x', appProperties: {preferito: '1'}}])
assert.equal(paroleCacheLeggi().folder, 'cartella1')
assert.equal(paroleCacheLeggi().items[0].name, 'A.pdf')
store['parole:archivio:v1'] = '{rotto'
assert.equal(paroleCacheLeggi(), null)
store['parole:archivio:v1'] = JSON.stringify({folder: 'f', items: [{id: 1}]})
assert.equal(paroleCacheLeggi(), null)
paroleCacheSalva('f2', [])
assert.deepEqual(paroleCacheLeggi().items, [])
paroleCacheCancella()
assert.equal(paroleCacheLeggi(), null)
console.log('OK cache locale Parole')

// Uso con Node 24. Sin parámetros se verifica solo el material versionado.
// Para cotejar las capturas se pasan las dos raíces locales del paquete TEST.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { dirname, join, relative, isAbsolute, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))
const [work, gallery, ...extra] = process.argv.slice(2)
assert(!extra.length && Boolean(work) === Boolean(gallery), 'Indicar ambas raíces o ninguna')
const local = work ? realpathSync(work) : null
const images = gallery ? realpathSync(gallery) : null
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const read = file => readFileSync(join(here, file), 'utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n')
function checkFile(name) {
  assert(name && !name.includes('\\') && !name.includes(':') && !isAbsolute(name), name)
  const secondary = name.startsWith('D/')
  const root = secondary ? images : local
  const item = secondary ? name.slice(2) : name
  assert(item.split('/').every(part => part && part !== '..' && part !== '.'), name)
  if (!root) return
  const link = realpathSync(resolve(root, item))
  const part = relative(root, link)
  assert(!isAbsolute(part) && !part.split(sep).includes('..') && part.length > 0, name)
  assert(statSync(link).isFile() && statSync(link).size > 0, name)
  return link
}

// Los CSV admiten comillas escapadas y contenido multilínea.
function table(file, count) {
  const data = read(file + '.csv').trimEnd() + '\n'
  const rows = []
  let record = [], value = '', quoted = false
  for (let i = 0; i < data.length; i++) {
    const c = data[i]
    if (c === '"') {
      if (quoted && data[i + 1] === '"') { value += '"'; i++ }
      else quoted = !quoted
    } else if (!quoted && (c === ',' || c === '\n')) {
      record.push(value)
      value = ''
      if (c === '\n') { rows.push(record); record = [] }
    } else value += c
  }
  assert(!quoted && !record.length, file)
  const header = rows.shift()
  assert.equal(new Set(header).size, header.length, file)
  assert.equal(rows.length, count, file)
  return rows.map((row, i) => {
    assert.equal(row.length, header.length, file + ' · fila ' + (i + 2))
    return Object.fromEntries(header.map((name, j) => [name, row[j]]))
  })
}
const screens = table('inventario-pantallas', 53)
const coverage = table('matriz-cobertura', 4770)
const bugs = table('registro-defectos', 124)
const pairs = table('comparativas', 212)
const roles = table('roles-observados', 12)
const samples = table('rendimiento', 36)
const ids = new Set(screens.map(x => x.id))
assert.equal(ids.size, 53)
assert(ids.has('G404'))
const all = new Map()
let bytes = 0
for (const r of coverage) {
  assert(ids.has(r.pantalla) && r.estado === 'PASS', r.png)
  assert.deepEqual([r.anchoExtra, r.recortes, r.axe], ['0', '0', '0'], r.png)
  assert(/^[a-f0-9]{64}$/.test(r.sha256) && !all.has(r.png), r.png)
  assert.equal(r.png, [r.pantalla, r.navegador, r.resolucion].join('-') + '.png')
  all.set(r.png, r)
  const file = checkFile('D/fotografias/entrega/' + r.png)
  if (file) {
    const buf = readFileSync(file)
    const [width, height] = r.resolucion.split('x').map(Number)
    assert.equal(sha256(buf), r.sha256, r.png)
    assert.equal(buf.readUInt32BE(16), width, r.png)
    assert(buf.readUInt32BE(20) >= height, r.png)
    bytes += buf.length
  }
}
const engines = ['edge', 'chrome', 'chromium', 'firefox', 'webkit']
const sizes = '360x800 390x844 430x932 800x360 844x390 932x430 768x1024 1024x768 1280x720 1366x768 1440x900 1536x864 1600x900 1920x1080 1920x1200 2560x1440 3440x1440 3840x2160'.split(' ')
for (const s of screens) {
  assert.equal(s.vistas, '90')
  assert.equal(s.estado, ['G19', 'G30', 'G44'].includes(s.id) ? 'PARTIAL' : 'PASS', s.id)
  for (const browser of engines) for (const size of sizes) {
    const name = [s.id, browser, size].join('-') + '.png'
    assert(all.has(name), name)
  }
}
const found = new Map(bugs.map(b => [b.id, b]))
assert.equal(found.size, 124)
const product = [0, 0, 0, 0]
for (const b of bugs) {
  assert(ids.has(b.pantalla) && /^P[0-3]$/.test(b.prioridad), b.id)
  assert([b.pasos, b.observado, b.esperado, b.correccion, b.archivos, b.prueba, b.resultado].every(Boolean), b.id)
  if (b.id === 'PDF-14') assert.deepEqual([b.estado, b.clase, b.prioridad], ['BLOCKED', 'Entorno', 'P1'])
  else { assert.equal(b.estado, 'PASS', b.id); product[Number(b.prioridad[1])]++ }
  checkFile(b.antes)
  checkFile(b.despues)
}
assert.deepEqual(product, [0, 21, 66, 36])
for (const [index, p] of pairs.entries()) {
  assert.equal(Number(p.n), index + 1)
  assert(found.has(p.id) && p.antes !== p.despues, p.id)
  checkFile(p.antes)
  checkFile(p.despues)
}
const used = new Set()
for (const r of roles) {
  const key = r.resolucion + ' ' + r.rol
  assert(['1366x768','390x844'].includes(r.resolucion) && !used.has(key), key)
  assert(['ADMIN','OPERADOR','LECTOR','REVISOR','JURISPRUDENCIA','DIGESTO'].includes(r.rol))
  used.add(key)
  assert.equal(Number(r.contenido) + Number(r.denegacion) + Number(r.redireccion) + Number(r.desconocida), 53)
  assert.deepEqual([r.registrados, r.coinciden, r.revisar, r.sinEjecutar, r.discordanciasMenu], ['53','53','0','0','0'])
}
assert.equal(new Set(samples.map(x => [x.version,x.ancho,x.muestra].join('/'))).size, 36)
for (const sample of samples) {
  assert(['base','final14'].includes(sample.version) && ['1366','1920','390'].includes(sample.ancho))
  assert(+sample.lector > 0 && +sample.filtro > 0 && Date.parse(sample.inicioUTC) < Date.parse(sample.finUTC))
}
const dir = resolve(here, '../../../client/ux-qa/visual/baselines')
const files = readdirSync(dir).filter(f => f.endsWith('.png'))
const reference = read('09-REGRESION-VISUAL.md')
assert.equal(files.length, 14)
let footprint = 0
for (const f of files) {
  const buf = readFileSync(join(dir, f))
  const line = reference.split('\n').find(row => row.startsWith('| [' + f + ']'))
  assert(line && line.includes(sha256(buf)), f)
  footprint += buf.length
}
assert.equal(footprint, 1037465)
console.log('CSV y referencias verificadas. Vistas', all.size, 'Producto P0 a P3', product, 'Pares', pairs.length)
if (images) {
  assert.equal(bytes, 264670475)
  console.log('Archivos locales y huellas de las capturas verificadas. Bytes', bytes)
} else console.log('No se solicitaron capturas locales.')

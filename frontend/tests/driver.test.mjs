import ts from 'typescript'
import fs from 'node:fs'
import assert from 'node:assert/strict'

const source = fs.readFileSync(new URL('../src/utils/driver.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } })
const { isDriver } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'))
for (const value of ['SUPIR TRUCK', 'SUPIR TRAILER', ' supir truck ', 'SUPIR   TRAILER']) {
  assert.equal(isDriver(value), true, `Expected driver: ${value}`)
}
for (const value of [null, undefined, '', 'STAFF', 'HELPER SUPIR TRUCK', 'SUPIR']) {
  assert.equal(isDriver(value), false, `Expected non-driver: ${value}`)
}
console.log('10 driver classification checks passed')

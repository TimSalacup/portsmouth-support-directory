import assert from 'node:assert/strict'
import { settleDirection } from '../src/segment-navigation.mjs'
import data from '../src/directory-data.json' with { type: 'json' }
for (const [offset, expected] of [[-49,0],[-50,0],[-51,1],[49,0],[50,0],[51,-1],[0,0]]) assert.equal(settleDirection(offset,100),expected)
assert.equal(Object.keys(data).length, 12)
assert.equal(Object.values(data).flat().length, 70)
assert.deepEqual(Object.values(data).map(rows => rows.length), [9,1,2,1,2,1,10,5,11,14,6,8])
for (const rows of Object.values(data)) for (const row of rows) {
  assert.equal(typeof row.title, 'string')
  assert.equal(typeof row.description, 'string')
  assert.ok(Array.isArray(row.contacts))
  for (const contact of row.contacts) assert.ok(!contact.href || /^(https?:\/\/|mailto:|tel:)/.test(contact.href))
}
console.log('PASS: majority threshold, direction and all 70 data records')

const phones = Object.values(data).flat().flatMap(record => record.contacts).filter(contact => contact.href?.startsWith('tel:'))
assert.equal(phones.length, 31)
assert.ok(data['mental-health-in-crisis'].every(record => record.contacts.every(contact => !contact.href?.startsWith('tel:'))))
console.log('PASS: 31 source-supported phone links; crisis phone and SMS contacts remain plain archival text')

assert.equal(Object.values(data).flat().reduce((sum, record) => sum + record.contacts.length, 0), 137)

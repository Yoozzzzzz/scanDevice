import assert from 'node:assert/strict'
import { newPlacement, placementSerial, recordPlacement, sendPlacements, totals } from '../utils/placement.js'
import { buildIndex } from '../utils/placementIndex.js'

const terminalId = crypto.randomUUID()
const reload = value => JSON.parse(JSON.stringify(value))
const index = buildIndex([['raw/1', '000018'], ['raw-2', 'shared'], ['shared', '000020'], ['0090', '0090']])
const original = 'https://example.test/#/device?code=raw%2F1'
const capture = (value, table) => recordPlacement([], newPlacement(1, terminalId), value, crypto.randomUUID(), table)
const matched = reload(capture(original, index))
assert.equal(placementSerial(matched.doors[0]), '000018')
assert.equal(matched.doors[0].payload.scanned, original)
assert.equal(matched.doors[0].payload.expectedSerialNumber, '000018')
assert.throws(() => recordPlacement([matched], matched, '000018', crypto.randomUUID(), index), /重复/)
assert.equal(placementSerial(capture('0090', index).doors[0]), '0090')
assert.equal(placementSerial(capture('shared', index).doors[0], index), undefined)
assert.equal(placementSerial(capture('https://test.invalid/?code=shared', index).doors[0]), '000020')
assert.equal(placementSerial(capture('https://test.invalid/?code=000018', index).doors[0], index), undefined)
assert.equal(placementSerial(capture('unlisted', index).doors[0], index), undefined)
assert.throws(() => buildIndex([['code', 18]]))
const oldDraft = capture(original)
assert.equal(placementSerial(oldDraft.doors[0]), undefined)
assert.equal(placementSerial(oldDraft.doors[0], index), '000018')
for (const phase of ['SAVED', 'UNKNOWN']) {
	oldDraft.doors[0].phase = phase
	const locked = await sendPlacements(oldDraft, () => {}, async body => {
		assert.equal(body.items[0].expectedSerialNumber, phase === 'SAVED' ? '000018' : undefined)
		return { data: { items: [] } }
	}, index)
	assert.equal(locked.doors[0].phase, 'UNKNOWN')
	assert.equal(oldDraft.doors[0].payload.expectedSerialNumber, undefined)
}
let task = newPlacement(8, terminalId)
const scan = code => { task = recordPlacement([task], task, code, crypto.randomUUID()) }
const go = cursor => { task = { ...task, cursor } }
assert.throws(() => newPlacement(0, terminalId))
assert.throws(() => newPlacement(1.5, terminalId))
assert.equal(task.doors.length, 100)
assert.equal(task.cursor, 1)
for (const bad of ['', 'https://example.test/#/device', 'https://x.invalid/?code=%ZZ', 'X'.repeat(51)]) {
	assert.throws(() => scan(bad))
	assert.equal(task.cursor, 1)
}

scan('https://example.test/#/device?code=0001')
assert.throws(() => scan('0001'), /重复/)
assert.equal(task.cursor, 2)
scan(null)
scan('wrong')
const old = task.doors[2].payload.requestId
go(3)
assert.throws(() => scan('0001'))
assert.equal(task.doors[2].code, 'wrong')
scan('0003')
assert.notEqual(task.doors[2].payload.requestId, old)
assert.equal(task.cursor, 4)
task = reload(task)
assert.equal(task.doors[1].phase, 'SKIP')
const other = newPlacement(9, terminalId)
assert.throws(() => recordPlacement([task, other], other, '0003', crypto.randomUUID()), /8 柜 3 门/)
go(2)
scan('0002')
assert.equal(task.cursor, 4)
for (let i = 4; i <= 100; i++) {
	assert.equal(task.cursor, i)
	scan(String(i).padStart(4,'0'))
}
assert.equal(task.cursor, 101)
assert.throws(() => scan('0101'))
assert.equal(totals(task).pending, 100)
for (const row of task.doors) {
	assert.equal(row.payload.doorNumber, row.number)
	assert.equal(Number(row.code), row.number)
}

const persist = value => { task = reload(value) }
let sent = false
await assert.rejects(sendPlacements(task, () => { throw Error('disk full') }, () => { sent = true }))
assert.equal(sent, false)
let lost
await assert.rejects(sendPlacements(task, persist, async body => {
	lost = reload(body)
	throw Error('connection lost')
}))
task = reload(task)
assert.equal(totals(task).UNKNOWN, 20)
assert.equal(totals(task).SAVED, 80)
go(1)
assert.throws(() => scan('new'))
assert.throws(() => scan(null))
const receipt = (body,item) => ({
	requestId: item.requestId, doorNumber: item.doorNumber, cabinetNumber: body.cabinetNumber,
	terminalId, deviceId: String(item.doorNumber), serialNumber: 'S' + item.doorNumber, outcome: 'APPLIED'
})
let batches = 0
await sendPlacements(task, persist, async body => {
	if (!batches) assert.deepEqual(body, lost)
	batches++
	assert.equal(body.cabinetNumber, 8)
	assert.equal(body.items.length, 20)
	const items = body.items.map(item => {
		const result = receipt(body, item)
		if (item.doorNumber === 3) return { ...result, outcome: 'REJECTED', message: '冲突' }
		if (item.doorNumber === 4) return { ...result, doorNumber: 55 }
		return result
	})
	return { data: { items: items.reverse() } }
})
assert.equal(batches, 5)
assert.deepEqual(totals(task), { DONE:98, UNKNOWN:1, REJECTED:1, SAVED:0, SKIP:0, pending:1 })
assert.throws(() => scan('new'))
assert.equal(task.doors[2].error, '冲突')
go(3)
scan('new')
await sendPlacements(task, persist, async body => {
	assert.deepEqual(body.items.map(item => item.doorNumber), [4,3])
	return { data: { items: body.items.map(item => receipt(body, item)) } }
})
assert.equal(totals(task).DONE, 100)
await sendPlacements(task, persist, () => assert.fail('已绑定门重复上传'))
console.log('连续上柜通过：出厂编号、旧记录、重号、100 门、跳过回扫、跨柜重码、纠错、柜末、分批、断网重传、冲突和回执校验')

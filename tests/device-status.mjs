import assert from 'node:assert/strict'
import { confirmDeviceStatus } from '../utils/deviceStatus.js'

const first = { id: 101, deviceUnit: { id: 501 } }
const second = { id: 102, deviceUnit: { id: 502 } }

async function submit(status, devices, result, confirm = true) {
	let modal, request, updated
	const messages = []
	globalThis.uni = {
		getStorageSync: key => key === 'url' ? 'https://pda.invalid/api/v1' : '',
		showModal: options => { modal = options },
		showToast: ({ title }) => messages.push(title),
		request: options => {
			request = options
			options.success({ statusCode: 200, data: { data: result } })
		}
	}
	confirmDeviceStatus(status, devices, ids => { updated = [...ids] })
	await modal?.success({ confirm })
	return { request, messages, updated }
}

const success = { successCount: 1, failedIds: [] }
const scrap = await submit('SCRAPPED', [first], success)
assert.equal(scrap.request.method, 'PUT')
assert.ok(scrap.request.url.endsWith('/devices/units/batch-update-status/SCRAPPED'))
assert.deepEqual(scrap.request.data, { unitIds: [501], remake: 'pda现场确认' })
assert.deepEqual(scrap.updated, [501])
assert.deepEqual(scrap.messages, ['设备已报废'])

const batch = await submit('MAINTAIN', [first, second], { successCount: 1, failedIds: [502] })
assert.deepEqual(batch.request.data, { unitIds: [501, 502] })
assert.deepEqual(batch.updated, [501])
assert.deepEqual(batch.messages, ['成功 1 台，失败 1 台'])

assert.deepEqual((await submit('MAINTAIN', [first], success)).messages, ['已添加至维护区'])
assert.equal((await submit('MAINTAIN', [{ id: 101 }], success)).request, undefined)
assert.equal((await submit('SCRAPPED', [first], success, false)).request, undefined)
for (const result of [{ successCount: 0, failedIds: [501] }, { successCount: 0, failedIds: [] }, null]) {
	const failed = await submit('SCRAPPED', [first], result)
	assert.equal(failed.updated, undefined)
	assert.equal(failed.messages.length, 1)
	assert.notEqual(failed.messages[0], '设备已报废')
}
console.log('PDA 维护与报废提交自检通过')

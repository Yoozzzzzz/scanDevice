import assert from 'node:assert/strict'
import { buildIndex, packIndex } from '../utils/placementIndex.js'
import { onlinePage, pageSize, searchSnapshot } from '../utils/deviceList.js'

const raw = {
	capturedAt: '2026-12-15T01:02:03.000Z',
	items: Array.from({ length: 108 }, (_, i) => ({
		deviceCode: 'CODE-' + i, serialNumber: '00X' + i,
		device: i === 107 ? null : {
			productName: '自救器', productType: 'ZH30',
			rfidTag1: i === 106 ? 'AABB' : null, rfidTag2: i === 106 ? 'CCDD' : null,
			workerName: i === 1 || i === 106 ? '测试员' : i === 2 ? '00X2' : null
		}
	}))
}
const { pairs, capturedAt } = JSON.parse(JSON.stringify(packIndex(raw)))
const { devices, byCode } = buildIndex(pairs, capturedAt)
assert.equal(devices.length, 107)
assert.equal(byCode.get('CODE-107').serialNumber, '00X107')
assert.equal(buildIndex([['old', '0001']]).capturedAt, undefined)
assert.throws(() => packIndex({ items: [], capturedAt: 'invalid' }))
assert.throws(() => buildIndex([['a', 'b', 'c']], capturedAt))
assert.equal(searchSnapshot(devices, { keyword: '00x' }).length, 107)
assert.equal(searchSnapshot(devices, { keyword: '   ' }).length, 107)
assert.equal(searchSnapshot(devices, { keyword: '不存在' }).length, 0)
assert.equal(searchSnapshot(devices, { keyword: '00x2' }).length, 11)
assert.deepEqual(searchSnapshot(devices, { keyword: ' 测试 ' }).map(d => d.serialNumber), ['00X1', '00X106'])
assert.equal(searchSnapshot(devices, { deviceCode: 'code-1' }).length, 1)
assert.equal(searchSnapshot(devices, { deviceCode: 'CODE-107' }).length, 0)
assert.equal(searchSnapshot(devices, { epcs: ['ccdd'] })[0].serialNumber, '00X106')
assert.equal(searchSnapshot(devices, { epcs: ['AABB', 'ccdd'] }).length, 1)
assert.equal(searchSnapshot(devices, { epcs: ['AABB'] })[0].deviceUnit.worker.name, '测试员')
assert.equal(searchSnapshot(devices, { epcs: ['AA'] }).length, 0)

const requests = []
globalThis.uni = {
	getStorageSync: () => '',
	request({ url, data, success }) {
		requests.push(data)
		if (url.endsWith('/devices')) {
			const offset = (data.page - 1) * data.limit
			success({ statusCode: 200, data: { data: { items: devices.slice(offset, offset + data.limit), total: devices.length } } })
		} else {
			success({ statusCode: url.endsWith('/unknown') ? 404 : 200, data: { data: { id: 1 } } })
		}
	}
}
const rows = []
for (let page = 1; page <= 3; page++) {
	const { items } = await onlinePage({ keyword: '00X' }, page)
	assert.deepEqual(requests.at(-1), { page, keyword: '00X', limit: 50 })
	assert.equal(items.length, page === 3 ? 7 : pageSize)
	rows.push(...items)
}
assert.deepEqual(rows, devices)
assert.equal((await onlinePage({ epcs: ['AABB', 'CCDD', 'unknown'] }, 1)).total, 1)
uni.request = ({ fail }) => fail(new Error('offline'))
await assert.rejects(onlinePage({}, 2), /offline/)
await assert.rejects(onlinePage({ epcs: ['AABB'] }, 1), /offline/)
console.log('设备检索通过：出厂编号、使用人姓名、同名、三页筛选、旧缓存、报废过滤、原码、双标签与断网')

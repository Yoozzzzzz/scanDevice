import { placementCodes } from '../api/urlList.js'
import { accountScope, readLocal, saveLocal } from './rfidStorage.js'

export function buildIndex(pairs, capturedAt) {
	const byCode = new Map()
	const byText = new Map()
	const devices = []
	for (const row of pairs) {
		const [deviceCode, serialNumber, productName, productType, rfidTag1, rfidTag2, name] = row
		if (typeof deviceCode !== 'string' || !deviceCode.trim() || typeof serialNumber !== 'string' ||
			!serialNumber.trim()) throw new Error('设备编号表不完整')
		const code = deviceCode.toUpperCase()
		const device = { code, serialNumber }
		byCode.set(code, device)
		if (capturedAt && row.length > 2) {
			if (typeof productName !== 'string' || typeof productType !== 'string' ||
				![rfidTag1, rfidTag2, name].every(s => s === null || typeof s === 'string')) {
				throw new Error('离线设备信息不完整')
			}
			devices.push({
				deviceCode, serialNumber, productName, productType,
				deviceUnit: { rfidTag1, rfidTag2, worker: name ? { name } : null }
			})
		}
		// 纯文本可能同时是甲的原码和乙的出厂编号，只有二维码限定为原码。
		for (const key of new Set([code, serialNumber.toUpperCase()])) {
			byText.set(key, byText.has(key) ? null : device)
		}
	}
	return { byCode, byText, devices, capturedAt }
}

// 旧版两列编号表仍可上柜，但没有设备状态，不能用作离线设备列表。
export function packIndex({ items, capturedAt }) {
	if (capturedAt && !Number.isFinite(Date.parse(capturedAt))) throw new Error('无效的设备快照时间')
	const pairs = items.map(({ deviceCode, serialNumber, device }) => {
		const row = [deviceCode, serialNumber]
		if (capturedAt && device !== null) {
			row.push(device.productName, device.productType, device.rfidTag1, device.rfidTag2, device.workerName)
		}
		return row
	})
	return { pairs, capturedAt }
}

let cached
let pending

export function localIndex(owner) {
	if (!owner || owner !== accountScope()) return
	if (cached?.owner !== owner) {
		try {
			const saved = readLocal(owner, 'scanIndex') || []
			const pairs = Array.isArray(saved) ? saved : saved.pairs
			cached = { owner, pairs, index: buildIndex(pairs, saved.capturedAt) }
		} catch {
			// 编号表可重新下载，不能因此阻断已有柜单。
			cached = null
		}
	}
	return cached?.index
}

export async function refreshIndex() {
	const owner = accountScope()
	if (!owner) return
	if (pending?.owner === owner) return pending.request
	const request = placementCodes().then(({ data }) => {
		if (owner !== accountScope()) return
		const { pairs, capturedAt } = packIndex(data)
		if (cached?.owner === owner && !!cached.index.capturedAt === !!capturedAt &&
			JSON.stringify(cached.pairs) === JSON.stringify(pairs)) return cached.index
		const index = buildIndex(pairs, capturedAt)
		saveLocal(owner, 'scanIndex', { pairs, capturedAt })
		cached = { owner, pairs, index }
		return index
	}).finally(() => {
		if (pending?.request === request) pending = null
	})
	pending = { owner, request }
	return request
}

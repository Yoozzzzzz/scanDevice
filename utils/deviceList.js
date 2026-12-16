import { getDeviceList, getDeviceByRfid } from '../api/urlList.js'

export const pageSize = 50

export function searchSnapshot(devices, { keyword, deviceCode, epcs }) {
	if (epcs) {
		const tags = new Set(epcs.map(tag => tag.toUpperCase()))
		return devices.filter(({ deviceUnit: unit }) =>
			tags.has(unit.rfidTag1?.toUpperCase()) || tags.has(unit.rfidTag2?.toUpperCase()))
	}
	if (deviceCode) return devices.filter(d => d.deviceCode.toUpperCase() === deviceCode.toUpperCase())
	const term = keyword?.trim().toUpperCase()
	if (term) return devices.filter(d => d.serialNumber.toUpperCase().includes(term) ||
		d.deviceUnit?.worker?.name?.toUpperCase().includes(term))
	return devices
}

export async function onlinePage(query, page) {
	if (!query.epcs) {
		const { data } = await getDeviceList({ ...query, page, limit: pageSize }, true)
		return data
	}
	const results = await Promise.allSettled(query.epcs.map(tag => getDeviceByRfid(tag, true)))
	const devices = new Map()
	for (const result of results) {
		if (result.status === 'fulfilled') {
			const device = result.value.data
			devices.set(device.id, device)
		} else if (result.reason?.statusCode !== 404) {
			throw result.reason
		}
	}
	return { items: [...devices.values()], total: devices.size }
}

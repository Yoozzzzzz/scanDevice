import { originalCode, sendPending } from './cabinetTask.js'

export const doorCount = 100
export const labels = {
	SAVED: '待上传', SKIP: '已跳过', UNKNOWN: '待核实', DONE: '已绑定', REJECTED: '待纠正'
}

export function newPlacement(cabinetNumber, terminalId) {
	if (!Number.isInteger(cabinetNumber) || cabinetNumber < 1 || cabinetNumber > 999999) {
		throw new Error('请输入正确的柜号')
	}
	return { cabinetNumber, terminalId, cursor: 1, doors: Array.from({ length: doorCount }, (_, i) => ({ number: i + 1 })) }
}

export function totals(task) {
	const count = { SAVED: 0, SKIP: 0, UNKNOWN: 0, DONE: 0, REJECTED: 0 }
	for (const row of task.doors) if (row.phase) count[row.phase]++
	return { ...count, pending: count.SAVED + count.UNKNOWN }
}

export function nextEmpty(task) {
	return task.doors.find(row => row.number > task.cursor && !row.phase)?.number || doorCount + 1
}

function lookup(index, code, scanned) {
	if (!index || !code) return
	const map = /^https?:\/\//i.test(scanned) ? index.byCode : index.byText
	return map.get(code.toUpperCase())
}

export function placementSerial(row, index) {
	return row.serialNumber || row.payload?.expectedSerialNumber ||
		lookup(index, row.code, row.payload?.scanned)?.serialNumber
}

// 先生成新状态，调用方落盘成功后才替换屏幕上的当前门。
export function recordPlacement(tasks, task, raw, requestId, index) {
	const row = task.doors[task.cursor - 1]
	if (!row || row.phase === 'DONE' || row.phase === 'UNKNOWN') throw new Error('此门不可改扫')
	let updated
	if (raw === null) {
		updated = { number: row.number, phase: 'SKIP' }
	} else {
		const scanned = String(raw || '').trim()
		const code = originalCode(scanned)
		if (!code || scanned.length > 500 || /[\x00-\x1f\x7f]/.test(code) || !requestId) {
			throw new Error('不是有效的自救器码，请重扫')
		}
		const device = lookup(index, code, scanned)
		const identity = code.toUpperCase()
		for (const other of tasks) {
			const duplicate = other.doors.find(d => d.phase !== 'REJECTED' &&
				(other.cabinetNumber !== task.cabinetNumber || d.number !== row.number) &&
				(d.code?.toUpperCase() === identity || d.serialNumber?.toUpperCase() === identity ||
					(device && lookup(index, d.code, d.payload?.scanned)?.code === device.code)))
			if (duplicate) {
				throw new Error('重复扫码，已在 ' + other.cabinetNumber + ' 柜 ' + duplicate.number + ' 门')
			}
		}
		updated = {
			number: row.number, phase: 'SAVED', code,
			payload: { doorNumber: row.number, scanned, requestId, collectedAt: new Date().toISOString() }
		}
		if (device) updated.payload.expectedSerialNumber = device.serialNumber
	}
	const doors = task.doors.slice()
	doors[row.number - 1] = updated
	return { ...task, doors, cursor: nextEmpty(task), last: row.number }
}

export function sendPlacements(task, persist, send, index) {
	const { cabinetNumber, terminalId } = task
	// 旧草稿可在首次上传前补齐编号，已发送过的请求必须原样重试。
	if (index) task = { ...task, doors: task.doors.map(row => {
		if (row.phase !== 'SAVED' || row.payload.expectedSerialNumber) return row
		const expectedSerialNumber = placementSerial(row, index)
		return expectedSerialNumber ? { ...row, payload: { ...row.payload, expectedSerialNumber } } : row
	}) }
	return sendPending(task, persist, body => send({ cabinetNumber, ...body }), (row, result) => {
		if (result.cabinetNumber !== cabinetNumber || result.doorNumber !== row.number) return row
		if (result.outcome === 'REJECTED') return { ...row, phase: 'REJECTED', error: result.message }
		if (result.outcome !== 'APPLIED' || result.terminalId !== terminalId || !result.deviceId || !result.serialNumber) return row
		return { ...row, phase: 'DONE', serialNumber: result.serialNumber }
	})
}

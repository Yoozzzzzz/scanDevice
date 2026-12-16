export function fromSnapshot(snapshot, terminalId, operatorId) {
	const { doors, outcome, requestId, capturedAt, validUntil } = snapshot
	if (outcome !== 'APPLIED' || !requestId || snapshot.terminalId !== terminalId ||
		snapshot.operatorId !== operatorId || !Array.isArray(doors) || !doors.length ||
		!(Date.parse(validUntil) > Date.parse(capturedAt)) ||
		new Set(doors.map(row => row.doorId)).size !== doors.length ||
		doors.some((row, i) => !row.doorId || !row.number || (i && row.number <= doors[i - 1].number) ||
			(row.device && (!row.device.deviceId || !row.device.serialNumber)))) {
		throw new Error('清单不完整或账号不符，请重新下载')
	}
	const first = doors.find(row => state(row) === '待扫')
	return { ...snapshot, cursor: first?.doorId || doors[0].doorId, downloadedAt: Date.now() }
}

export function state(row) {
	if (row.phase === 'UNKNOWN') return '待核实'
	if (row.phase === 'REJECTED' || row.action === 'REVIEW' || row.mismatch) return '待核对'
	if (row.action === 'SKIP') return '已跳过'
	if (row.action === 'BIND') return row.phase === 'DONE' ? '已绑定' : '已采集'
	if (!row.device) return '空门'
	if (row.device.rfidTag1 || row.device.rfidTag2) return '原已绑'
	return '待扫'
}

export const pending = row => row.phase === 'SAVED' || row.phase === 'UNKNOWN'

export function summary(task) {
	const counts = { pending: 0 }
	for (const row of task.doors) {
		const key = state(row)
		counts[key] = (counts[key] || 0) + 1
		if (pending(row)) counts.pending++
	}
	return counts
}

export function nextDoor(task, after, skippedOnly = false) {
	const rows = task.doors.filter(row => skippedOnly ? state(row) === '已跳过' :
		row.number >= (task.start || 1) && row.number <= (task.end || Infinity) && state(row) === '待扫')
	return rows.find(row => row.number > after) || rows[0]
}

export function originalCode(raw) {
	const text = String(raw || '').trim()
	try {
		const code = /^https?:\/\//i.test(text)
			? decodeURIComponent(text.match(/[?&]code=([^&#]+)/)?.[1] || '').trim() : text
		return code.length <= 50 ? code : ''
	} catch {
		return ''
	}
}

export function checkEpc(tasks, task, row, epc) {
	if (!/^(?:[0-9A-F]{2}){1,15}$/.test(epc)) throw new Error('请先读取有效的 RFID')
	for (const other of tasks) {
		for (const item of other.doors) {
			if (task.requestId === other.requestId && row.doorId === item.doorId) continue
			const d = item.device
			if (!d || item.phase === 'REJECTED') continue
			if ([d.rfidTag1, d.rfidTag2, item.payload?.epc].some(tag => tag?.toUpperCase() === epc)
				|| (item.action === 'BIND' && d.deviceId === row.device.deviceId)) {
				throw new Error('请核对 ' + other.cabinetNumber + ' 柜 ' + item.number + ' 门 · ' + d.serialNumber)
			}
		}
	}
}

export function recordDoor(tasks, task, row, input) {
	const { action, epc, code, reason, requestId } = input
	const time = Date.parse(task.capturedAt) + Date.now() - task.downloadedAt
	if (time < Date.parse(task.capturedAt) || time > Date.parse(task.validUntil)) {
		throw new Error('清单已过期或时间错误，请先上传原记录再更新清单')
	}
	if (row.phase === 'UNKNOWN' || row.action === 'BIND' || row.phase === 'REJECTED') {
		throw new Error('请先核实原记录')
	}
	const payload = { requestId, doorId: row.doorId, collectedAt: new Date(time).toISOString(), action }
	if (action === 'BIND') {
		if (!row.device || row.device.rfidTag1 || row.device.rfidTag2 || row.mismatch ||
			(code !== undefined && (!code || code !== row.device.code))) throw new Error('设备不一致或已有标签')
		checkEpc(tasks, task, row, epc)
		payload.epc = epc
		if (code) payload.code = code
	} else {
		if (action === 'SKIP' && (!row.device || row.mismatch || row.device.rfidTag1 || row.device.rfidTag2)) {
			throw new Error('该门需登记异常')
		}
		payload.reason = reason || (action === 'SKIP' ? '稍后处理' : '账实不符')
		if (action === 'REVIEW') {
			if (row.observedCode) payload.reason += ' · 实扫原码 ' + row.observedCode
			if (epc) payload.reason += ' · 实读标签 ' + epc
		}
	}
	const history = row.payload ? [...(row.history || []), row.payload] : row.history || []
	return { ...row, action, payload, phase: 'SAVED', history, error: '' }
}

export function undoBind(row) {
	if (row.phase !== 'SAVED' || row.action !== 'BIND') throw new Error('仅能撤销尚未上传的采集')
	return { ...row, action: null, phase: null, payload: null, history: [...row.history, row.payload] }
}

// 发送前先落盘锁定原请求。回执不完整时只允许同号同内容重试。
export async function sendPending(task, persist, send, receipt) {
	const queue = task.doors.filter(pending).sort((a,b) => Number(b.phase === 'UNKNOWN') - Number(a.phase === 'UNKNOWN'))
	for (let i = 0; i < queue.length; i += 20) {
		const batch = queue.slice(i, i + 20)
		const ids = new Set(batch.map(row => row.payload.requestId))
		task = { ...task, doors: task.doors.map(row => ids.has(row.payload?.requestId) ? { ...row, phase: 'UNKNOWN' } : row) }
		persist(task)
		const { data } = await send({ terminalId: task.terminalId, items: batch.map(row => row.payload) })
		if (!Array.isArray(data?.items)) throw new Error('回执不完整，请重新上传核实')
		task = { ...task, doors: task.doors.map(row => {
			if (!ids.has(row.payload?.requestId)) return row
			const result = data.items.find(item => item?.requestId === row.payload.requestId)
			return result ? receipt(row, result) : row
		}) }
		persist(task)
	}
	return task
}

export function sendCabinet(task, persist, send) {
	return sendPending(task, persist, body => send(task.requestId, body), (row, result) => {
		if (result.doorId !== row.doorId) return row
		if (result.outcome === 'REJECTED') return { ...row, phase: 'REJECTED', error: result.message }
		if (result.outcome !== 'APPLIED' || result.taskId !== task.requestId || result.action !== row.action ||
			(row.action === 'BIND' && (result.epc !== row.payload.epc || result.deviceId !== row.device.deviceId))) return row
		return { ...row, phase: 'DONE', confirmedAt: result.confirmedAt }
	})
}

export function readPower(kind) {
	const value = uni.getStorageSync('uhf.power.' + kind)
	return Number.isInteger(value) && value > 0 && value <= 30 ? value : (kind === 'bind' ? 15 : 30)
}

export function epcHex(bytes) {
	if (!bytes || !Number.isInteger(bytes.length) || bytes.length < 1 || bytes.length > 15) {
		throw new Error('标签数据为空或超过 30 位，请核对标签')
	}
	return Array.from(bytes, byte => {
		if (!Number.isInteger(byte) || byte < -128 || byte > 255) throw new Error('标签数据异常')
		return ('0' + (byte & 255).toString(16)).slice(-2)
	}).join('').toUpperCase()
}

function call(controller, method, ...args) {
	return new Promise((resolve, reject) => {
		const timer = setTimeout(() => reject(new Error('读卡器无响应，请重试')), 3000)
		try {
			controller[method](...args, result => {
				clearTimeout(timer)
				resolve(result)
			})
		} catch (error) {
			clearTimeout(timer)
			reject(error)
		}
	})
}

export async function applyPower(controller, power) {
	if (!Number.isInteger(power) || power < 1 || power > 30) throw new Error('功率超出设置范围')
	if (!await call(controller, 'setPower', power) || Number(await call(controller, 'getPower')) !== power) {
		throw new Error('设备未确认此功率，请调整后重试')
	}
}

// 定时盘点使用独立回调，旧柜门的结果不会进入下一轮。
export async function readOne(controller, power, active) {
	await applyPower(controller, power)
	if (!active()) return
	if (!await call(controller, 'setCancleInventoryFilter')) throw new Error('读卡器未就绪，请重试')
	let epc
	for (let round = 0; round < 2; round++) {
		if (!active()) return
		const rows = await call(controller, 'tagInventoryByTimer', 300)
		if (!active()) return
		if (!Array.isArray(rows) || !rows.length) throw new Error('未读到标签，请靠近后重读')
		for (const row of rows) {
			const value = epcHex(row.EpcId)
			if (epc && value !== epc) throw new Error('读到多个标签或复读不一致，请分开设备重读')
			epc = value
		}
	}
	return epc
}

<template>
	<view class="work">
		<view v-if="!task">
			<view class="panel">
				<text class="title">下载柜门清单</text>
				<text class="hint">联网下载，在柜前离线采集。回到局域网后手动上传。</text>
				<view class="line">
					<input class="field" type="number" maxlength="6" v-model="number" placeholder="输入柜号" @confirm="download" />
					<button size="mini" :disabled="busy" @click="chooseCabinets">选柜</button>
					<button size="mini" type="primary" :disabled="busy" @click="download">下载</button>
				</view>
				<view class="doors" v-if="choices.length">
					<text class="door" v-for="c in choices" :key="c.id" @click="number = String(c.number); choices = []">{{ c.number }} 柜</text>
				</view>
			</view>
			<view class="line heading">
				<text class="title">本机清单</text>
				<text>{{ pendingCount }} 条待上传或核实</text>
			</view>
			<view class="panel" v-for="cab in tasks" :key="cab.requestId">
				<view class="line">
					<text class="title">{{ cab.cabinetNumber }} 号柜</text>
					<text>{{ cab.doors.length }} 门</text>
				</view>
				<text class="hint">{{ timeText(cab.capturedAt) }} 下载 · {{ timeText(cab.validUntil) }} 前采集</text>
				<text class="summary">{{ progress(cab) }}</text>
				<view class="line">
					<button size="mini" :disabled="busy" @click="open(cab)">进入柜门</button>
					<button v-if="summary(cab).pending" type="primary" size="mini" :disabled="busy" @click="upload(cab)">上传本柜 {{ summary(cab).pending }} 条</button>
					<button v-else size="mini" :disabled="busy" @click="renew(cab)">更新清单</button>
				</view>
			</view>
			<view class="panel" v-if="!tasks.length">当前账号暂无本机清单</view>
		</view>
		<view v-else>
			<view class="line heading">
				<text class="link" @click="close">‹ 柜号列表</text>
				<text class="title">{{ task.cabinetNumber }} 号柜</text>
				<text class="link" @click="showDoors = !showDoors">门号列表</text>
			</view>
			<view class="panel">
				<text class="hint">本机清单 · {{ timeText(task.capturedAt) }} 下载</text>
				<text class="summary">{{ progress(task) }}</text>
				<view class="line">
					<button size="mini" @click="toggleSkipped" :disabled="busy">{{ skipped ? '查看全部' : '回扫跳过 ' + (counts['已跳过'] || 0) }}</button>
					<button size="mini" type="primary" :disabled="busy || !counts.pending" @click="upload(task)">上传本柜 {{ counts.pending }} 条</button>
				</view>
			</view>
			<view v-if="showDoors" class="panel">
				<view class="line" v-if="!skipped">
					<input class="field" type="number" v-model="start" placeholder="起始门" />
					<text>至</text>
					<input class="field" type="number" v-model="end" placeholder="结束门" />
					<button size="mini" :disabled="busy" @click="setRange">应用</button>
				</view>
				<view class="doors">
					<view v-for="item in visibleDoors" :key="item.doorId" class="door" :class="{ selected: row.doorId === item.doorId }" @click="selectDoor(item)">
						<text>{{ item.number }}</text><text class="small">{{ state(item) }}</text>
					</view>
				</view>
			</view>
			<text v-if="notice" class="notice">{{ notice }}</text>
			<view class="panel" v-if="row">
				<view class="line">
					<text class="big">{{ row.number }} 门</text>
					<text class="badge">{{ state(row) }}</text>
				</view>
				<view v-if="row.device">
					<text class="serial">出厂编号　{{ row.device.serialNumber }}</text>
					<text class="hint">{{ row.device.model }} · {{ row.device.worker || '未分配' }} {{ row.device.department }}</text>
					<text v-if="row.device.rfidTag1" class="tag">{{ row.device.rfidTag1 }}</text>
					<text v-if="row.device.rfidTag2" class="tag">{{ row.device.rfidTag2 }}</text>
				</view>
				<text v-else class="hint">此门未登记设备，请勿按相邻门推算。</text>
				<text class="tag" v-if="row.payload?.epc">{{ row.payload.epc }}</text>
				<text class="warn" v-if="row.mismatch || row.error">{{ row.error || row.mismatch }}</text>
				<text class="hint" v-if="row.payload?.reason">{{ row.payload.reason }}</text>
				<text v-if="row.phase === 'UNKNOWN'" class="warn">结果待核实，重新上传将沿用原请求。</text>
				<view v-if="editable">
					<view v-if="row.device">
						<RfidPower v-model="power" :disabled="busy || reading" />
						<text v-if="registered" class="hint">本门已有标签，仅复核，不覆盖。</text>
						<text v-else-if="code" class="tag">原码与本门一致</text>
						<text class="hint" v-else>无二维码可直接读卡，请先核对实物。</text>
						<text class="warn" v-if="message">{{ message }}</text>
						<text class="tag" v-if="epc">复读一致 · {{ epc }}</text>
						<text v-if="registered && epc" :class="tagMatches ? 'tag' : 'warn'">{{ tagMatches ? '与登记标签一致' : '与登记标签不符，请核对实物' }}</text>
						<view class="line">
							<button size="mini" :disabled="busy || reading || !!row.mismatch" @click="read">{{ reading ? '复读中…' : '读取 RFID' }}</button>
							<button v-if="!registered" size="mini" :disabled="busy || reading" @click="scanning ? resetRead() : scan()">{{ scanning ? '取消扫码' : '扫原二维码' }}</button>
						</view>
						<view v-if="!registered">
							<button type="primary" :disabled="busy || !epc || !!row.mismatch" @click="save('BIND')">保存到本机并继续</button>
							<button v-if="row.action !== 'SKIP'" :disabled="busy || !!row.mismatch" @click="save('SKIP')">跳过本门</button>
							<button v-else :disabled="busy" @click="advance">暂不回扫，继续</button>
						</view>
					</view>
					<button :disabled="busy" @click="review">登记异常</button>
				</view>
				<button v-if="row.phase === 'SAVED' && row.action === 'BIND'" :disabled="busy" @click="undo">撤销本门采集并重读</button>
				<button v-if="!editable || !row.device || registered" :disabled="busy" @click="advance">下一待扫门</button>
			</view>
		</view>
		<text v-if="busy" class="notice">正在处理，请稍候…</text>
	</view>
</template>

<script setup>
	import { ref, computed } from 'vue'
	import { onShow, onHide, onUnload, onBackPress } from '@dcloudio/uni-app'
	import { cabinetList, downloadCabinet, uploadCabinet } from '../../api/urlList.js'
	import { accountScope, ensureAccount, localCabinets, terminalId, requestId, saveLocal } from '../../utils/rfidStorage.js'
	import { fromSnapshot, state, summary, nextDoor, originalCode, recordDoor, sendCabinet, undoBind } from '../../utils/cabinetTask.js'
	import { useRfidRead } from '../../utils/useRfidRead.js'
	import RfidPower from '../../components/RfidPower.vue'

	const tasks = ref([])
	const number = ref('')
	const choices = ref([])
	const current = ref('')
	const busy = ref(false)
	const notice = ref('')
	const skipped = ref(false)
	const showDoors = ref(false)
	const start = ref('')
	const end = ref('')
	const code = ref('')
	const task = computed(() => tasks.value.find(c => c.requestId === current.value))
	const row = computed(() => task.value?.doors.find(d => d.doorId === task.value.cursor))
	const registered = computed(() => !!(row.value?.device?.rfidTag1 || row.value?.device?.rfidTag2))
	const counts = computed(() => task.value ? summary(task.value) : {})
	const pendingCount = computed(() => tasks.value.reduce((sum, t) => sum + summary(t).pending, 0))
	const visibleDoors = computed(() => task.value.doors.filter(d => skipped.value ? state(d) === '已跳过' :
		d.number >= (task.value.start || 1) && d.number <= (task.value.end || Infinity)))
	const editable = computed(() => row.value && row.value.phase !== 'UNKNOWN' && row.value.phase !== 'REJECTED' && row.value.action !== 'BIND')
	const { power, epc, reading, message, scanning, read, scan, resetRead } = useRfidRead(
		() => !busy.value && editable.value && !row.value.mismatch && row.value.device, verifyCode
	)
	const tagMatches = computed(() => [row.value.device.rfidTag1, row.value.device.rfidTag2]
		.some(tag => tag?.toUpperCase() === epc.value))
	let scope = ''
	let visible = false
	const tip = title => uni.showToast({ title, icon: 'none', duration: 2800 })
	const timeText = value => new Date(value).toLocaleString()
	function progress(cab) {
		return Object.entries(summary(cab)).filter(([key]) => key !== 'pending').map(([key,n]) => key + ' ' + n).join('　')
	}
	function report(error) {
		tip(error?.message || error?.data?.message?.message || '操作未完成，请核对网络与本机存储')
	}
	async function run(operation) {
		if (busy.value) return
		busy.value = true
		try {
			if (scope && accountScope() !== scope) throw new Error('请使用原账号重新进入')
			if (!scope) {
				const owner = await ensureAccount()
				tasks.value = localCabinets(owner)
				scope = owner
			}
			await operation()
		} catch (error) {
			report(error)
		} finally {
			busy.value = false
		}
	}
	onShow(() => {
		visible = true
		if (accountScope() !== scope) {
			tasks.value = []
			current.value = ''
			scope = ''
		}
		if (!scope) run(() => {})
	})
	onHide(() => { visible = false; code.value = '' })
	onUnload(() => { visible = false })
	onBackPress(() => {
		if (busy.value) return true
		if (!task.value) return false
		if (showDoors.value) showDoors.value = false
		else close()
		return true
	})

	function persist(cab) {
		if (cab.operatorId !== uni.getStorageSync('rfidAccount')?.id || cab.terminalId !== terminalId()) {
			throw new Error('账号或终端不匹配，已停止保存')
		}
		saveLocal(scope, 'cabinet.' + cab.cabinetNumber, cab)
		const index = tasks.value.findIndex(t => t.cabinetNumber === cab.cabinetNumber)
		if (index < 0) tasks.value.push(cab)
		else tasks.value[index] = cab
	}
	function open(cab) {
		if (!visible) return
		resetRead()
		current.value = cab.requestId
		start.value = String(cab.start || cab.doors[0].number)
		end.value = String(cab.end || cab.doors[cab.doors.length - 1].number)
		notice.value = ''
		code.value = ''
		skipped.value = false
		showDoors.value = false
	}
	function close() {
		if (busy.value) return
		resetRead()
		current.value = ''
	}
	function chooseCabinets() {
		run(async () => {
			const cabinets = []
			let page = 1
			while (true) {
				const { data } = await cabinetList(page++)
				cabinets.push(...data.items)
				if (!data.items.length || cabinets.length >= data.total) break
			}
			choices.value = cabinets
			if (!cabinets.length) tip('暂未登记柜体')
		})
	}
	function download() {
		const n = Number(number.value)
		if (!Number.isInteger(n) || n < 1 || n > 999999) return tip('请输入有效柜号')
		run(async () => {
			const saved = tasks.value.find(t => t.cabinetNumber === n)
			if (saved) return open(saved)
			await fetchCabinet(n)
		})
	}
	async function fetchCabinet(n) {
		const terminal = terminalId()
		const { data } = await downloadCabinet({ terminalId: terminal, cabinetNumber: n, requestId: requestId() })
		const cab = fromSnapshot(data, terminal, uni.getStorageSync('rfidAccount').id)
		if (cab.cabinetNumber !== n) throw new Error('柜号不一致')
		persist(cab)
		choices.value = []
		open(cab)
	}
	function renew(cab) {
		if (summary(cab).pending) return
		uni.showModal({
			content: '重新下载当前柜位并开始新一轮？本机旧进度将被替换，已上传记录保留。',
			success: ({ confirm }) => {
				if (confirm && !summary(cab).pending) run(() => fetchCabinet(cab.cabinetNumber))
			}
		})
	}
	function selectDoor(item, base = task.value) {
		if (busy.value || !item) return
		resetRead()
		code.value = ''
		try {
			persist({ ...base, cursor: item.doorId })
			showDoors.value = false
			notice.value = ''
		} catch (error) { report(error) }
	}
	function setRange() {
		const a = Number(start.value), b = Number(end.value)
		const doors = task.value.doors
		const first = doors.find(d => d.number === a)
		if (!first || !doors.some(d => d.number === b) || b < a) return tip('请核对起止门号')
		const base = { ...task.value, start: a, end: b }
		selectDoor(nextDoor(base, 0) || first, base)
	}
	function toggleSkipped() {
		if (!skipped.value && !counts.value['已跳过']) return tip('没有跳过的柜门')
		skipped.value = !skipped.value
		selectDoor(visibleDoors.value[0])
		showDoors.value = true
	}
	function advance() {
		const next = nextDoor(task.value, row.value.number, skipped.value)
		if (next && next !== row.value) selectDoor(next)
		else tip('此范围已走完，请查看门号列表')
	}
	function verifyCode(raw) {
		if (!row.value?.device || !editable.value) return
		const scanned = originalCode(raw)
		const item = row.value
		const match = scanned && scanned === item.device.code
		code.value = ''
		const mismatch = match ? '' : '原码不符或无法解析，请重扫或登记异常'
		try {
			const doors = task.value.doors.map(d => d === item ? { ...d, mismatch, observedCode: match ? '' : scanned } : d)
			persist({ ...task.value, doors })
			if (match) code.value = scanned
			else tip(mismatch)
		} catch (error) {
			close()
			report(error)
		}
	}
	function save(action, reason) {
		if (busy.value || !editable.value) return
		try {
			const old = row.value
			const updated = recordDoor(tasks.value, task.value, old, {
				requestId: requestId(), action, epc: epc.value, code: code.value || undefined, reason
			})
			const nextTask = { ...task.value, doors: task.value.doors.map(d => d === old ? updated : d) }
			const next = nextDoor(nextTask, old.number, skipped.value)
			if (next) nextTask.cursor = next.doorId
			persist(nextTask)
			resetRead()
			code.value = ''
			notice.value = action === 'BIND' ? '请将 ' + old.device.serialNumber + ' 放回 ' + old.number + ' 门。已采集，待上传。' : old.number + ' 门已记录。'
			if (!next) {
				notice.value += ' 此范围已走完，可回扫或稍后上传。'
				skipped.value = false
			}
		} catch (error) { report(error) }
	}
	function undo() {
		const item = row.value
		uni.showModal({
			content: '撤销 ' + item.number + ' 门尚未上传的标签采集？请重新核对实物后读卡。',
			success: ({ confirm }) => {
				if (!confirm || busy.value || row.value !== item) return
				const doors = task.value.doors.map(d => d === item ? undoBind(item) : d)
				selectDoor(item, { ...task.value, doors })
			}
		})
	}
	function review() {
		const id = row.value.doorId
		const reasons = ['账实不符', '无法确认归属', '原码冲突', '标签冲突', '未登记设备']
		uni.showActionSheet({ itemList: reasons, success: ({ tapIndex }) => {
			if (row.value?.doorId === id) save('REVIEW', reasons[tapIndex])
		} })
	}
	function upload(cab) {
		resetRead()
		code.value = ''
		run(async () => {
			const result = await sendCabinet(cab, persist, (id, data) => {
				if (!visible || accountScope() !== scope) throw new Error('已暂停，返回原账号继续上传')
				return uploadCabinet(id, data)
			})
			const counts = summary(result)
			tip(counts.pending ? '部分结果待核实，请重试' : '上传完成，待核对 ' + (counts['待核对'] || 0) + ' 门')
		})
	}
</script>

<style scoped>
	.work { padding: 24rpx; min-height: 100vh; background: #f2f6fb; color: #102a43; font-size: 28rpx; }
	.panel { margin-bottom: 20rpx; padding: 26rpx; border-radius: 20rpx; background: #fff; border: 1px solid #dce6f1; }
	.line { display: flex; flex-direction: row; align-items: center; justify-content: space-between; gap: 12rpx; }
	.heading { margin: 10rpx 0 24rpx; }
	.title { font-weight: 650; font-size: 33rpx; }
	.hint, .summary, .serial, .tag, .warn, .notice { display: block; margin: 14rpx 0; line-height: 1.5; }
	.hint { color: #536880; font-size: 25rpx; }
	.summary { font-size: 26rpx; }
	.big { font-size: 62rpx; font-weight: 700; }
	.badge { padding: 10rpx 20rpx; background: #e9f4ff; color: #105fb4; border-radius: 50rpx; }
	.serial { font-size: 32rpx; font-weight: 650; }
	.tag { color: #006f57; font-size: 29rpx; word-break: break-all; }
	.link { color: #1262c0; padding: 14rpx 0; }
	.warn { color: #9b3408; }
	.notice { padding: 16rpx; background: #fff4d6; color: #744415; }
	.field { border: 1px solid #bfd0e3; border-radius: 12rpx; padding: 12rpx; flex: 1; min-width: 0; height: 52rpx; }
	button { margin: 16rpx 0 0; }
	button[size=mini] { margin: 6rpx 0; }
	button[type=primary]:not([disabled]) { background: #1262c0; color: #fff; }
	.doors { display: flex; flex-direction: row; flex-wrap: wrap; margin-top: 16rpx; }
	.door { display: flex; flex-direction: column; text-align: center; width: 18%; padding: 14rpx 0; background: #eff4f9; margin: 1%; border-radius: 10rpx; }
	.selected { background: #1262c0; color: white; }
	.small { font-size: 22rpx; }
</style>

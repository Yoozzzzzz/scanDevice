<template>
	<view class="placement">
		<view v-if="!task">
			<view class="panel">
				<text class="title">按柜号连续上柜</text>
				<text class="hint">每柜 1～100 门。登录后可离线开扫，无需下载清单。</text>
				<text class="hint">{{ serialIndex?.byCode.size ? '离线可核对 ' + serialIndex.byCode.size + ' 台出厂编号' : '暂无编号表，扫码可保存，出厂编号待联网核对' }}</text>
				<view class="line">
					<input v-model="number" class="field" type="number" maxlength="6" placeholder="输入柜号" @confirm="start" />
					<button type="primary" size="mini" :disabled="busy || !ready" @click="start">开始上柜</button>
				</view>
			</view>
			<text class="heading">本机上柜记录</text>
			<view class="panel" v-for="cab in tasks" :key="cab.cabinetNumber">
				<view class="line">
					<text class="title">{{ cab.cabinetNumber }} 号柜</text>
					<text>{{ cab.cursor > doorCount ? '已到柜末' : '进度 ' + cab.cursor + ' 门' }}</text>
				</view>
				<text class="hint">{{ progress(cab) }}</text>
				<view class="line">
					<button size="mini" :disabled="busy" @click="open(cab)">继续 / 核对</button>
					<button size="mini" v-if="totals(cab).pending" type="primary" :disabled="busy" @click="upload(cab)">上传本柜 {{ totals(cab).pending }} 条</button>
				</view>
			</view>
			<text class="hint" v-if="!tasks.length && ready">暂无记录。回到局域网后，从这里按柜上传。</text>
		</view>
		<view v-else>
			<view class="line head">
				<text class="link" @click="close">‹ 柜号列表</text>
				<text class="title">{{ task.cabinetNumber }} 号柜</text>
				<text class="link" @click="toggleGrid">{{ grid ? '返回扫码' : '选门 / 回扫' }}</text>
			</view>
			<view v-if="grid" class="panel">
				<text class="hint">点门号回到原门。重新扫码只会替换本机未上传或被拒绝的记录。</text>
				<view class="grid">
					<view v-for="d in task.doors" :key="d.number" class="cell" :class="[d.phase, { selected: d.number === task.cursor }]" @click="go(d.number)">
						<text>{{ d.number }}</text>
						<text class="small">{{ labels[d.phase] || '待扫' }}</text>
					</view>
				</view>
			</view>
			<view v-else>
				<text v-if="error" class="warn">{{ error }}</text>
				<view class="last" v-else-if="last && (last.phase === 'SAVED' || last.phase === 'SKIP')">
					<text class="last-title">{{ last.phase === 'SKIP' ? '已跳过 ' : '上一台放入 ' }}{{ last.number }} 门</text>
					<text v-if="last.code" class="code">{{ serialLabel(last) }} · {{ labels[last.phase] }}</text>
				</view>
				<view class="panel" v-if="row">
					<view class="line">
						<text>{{ row.phase ? '当前门' : '下一台放入' }}</text>
						<text>{{ labels[row.phase] || '待扫' }}</text>
					</view>
					<view class="target">{{ row.number }} <text class="title">门</text></view>
					<text class="code" v-if="row.code">{{ serialLabel(row) }}</text>
					<text class="warn" v-if="row.error">{{ row.error }}</text>
					<text class="hint" v-if="row.phase === 'UNKNOWN'">请重新上传核实，暂不能改扫。</text>
					<text class="hint" v-else-if="row.phase === 'DONE'">已绑定，不能覆盖。调柜请在管理端办理。</text>
					<text class="hint" v-else-if="row.code">重新扫码将替换本门记录，其他门保持不变。</text>
					<text class="hint" v-else>按扳机扫自救器码，保存到本机后自动进下一门。</text>
					<button type="primary" v-if="editable" :disabled="busy" @click="triggerScan">{{ row.code ? '重新扫码' : '扫码上柜' }}</button>
					<button v-if="row.phase" :disabled="busy" @click="go(nextEmpty(task))">保留记录，继续顺扫</button>
				</view>
				<view v-else class="panel">
					<text class="title">已到柜末，扫码已暂停</text>
					<text class="hint">可返回上一门纠错，或选择门号补扫。不会自动跳到下一柜。</text>
					<button v-if="attention" @click="go(attention.number)" :disabled="busy">回到 {{ attention.number }} 门 · {{ labels[attention.phase] || '待扫' }}</button>
				</view>
				<view class="line actions">
					<button :disabled="busy || task.cursor === 1" @click="go(task.cursor - 1)">上一门</button>
					<button v-if="editable && row.phase !== 'SKIP'" :disabled="busy" @click="record(null)">{{ row.code ? '撤销并跳过' : '跳过本门' }}</button>
				</view>
				<text class="hint">{{ progress(task) }}</text>
				<button v-if="counts.pending" :disabled="busy" @click="upload(task)">上传本柜 {{ counts.pending }} 条</button>
				<text class="hint">联网上传后才正式绑定。柜门占用和设备资格在上传时核对。</text>
			</view>
		</view>
		<text v-if="error && !task" class="warn">{{ error }}</text>
		<text v-if="busy" class="hint">正在处理，请稍候…</text>
	</view>
</template>

<script setup>
	import { computed, ref } from 'vue'
	import { onShow, onHide, onUnload, onBackPress } from '@dcloudio/uni-app'
	import eventManager from '../../utils/eventManager.js'
	import { accountScope, ensureAccount, localCabinets, requestId, saveLocal, terminalId } from '../../utils/rfidStorage.js'
	import { doorCount, labels, newPlacement, totals, recordPlacement, placementSerial, nextEmpty, sendPlacements } from '../../utils/placement.js'
	import { localIndex, refreshIndex } from '../../utils/placementIndex.js'
	import { useScanSound } from '../../utils/useScanSound.js'
	import { uploadPlacements } from '../../api/urlList.js'

	const tasks = ref([])
	const serialIndex = ref(null)
	const playSaved = useScanSound('barcode')
	const current = ref(0)
	const number = ref('')
	const error = ref('')
	const ready = ref(false)
	const grid = ref(false)
	const busy = ref(false)
	const task = computed(() => tasks.value.find(c => c.cabinetNumber === current.value))
	const row = computed(() => task.value?.doors[task.value.cursor - 1])
	const last = computed(() => task.value?.doors[task.value.last - 1])
	const editable = computed(() => row.value && !['DONE', 'UNKNOWN'].includes(row.value.phase))
	const attention = computed(() => task.value.doors.find(d => d.phase === 'REJECTED') ||
		task.value.doors.find(d => !d.phase || d.phase === 'SKIP'))
	const counts = computed(() => totals(task.value))
	let scope = ''
	let active = false
	let scanning = null

	function serialLabel(item) {
		const serial = placementSerial(item, serialIndex.value)
		return serial ? '出厂编号 ' + serial : '出厂编号待核对'
	}
	function progress(cab) {
		const n = totals(cab)
		return Object.keys(labels).map(key => labels[key] + ' ' + n[key]).join('　')
	}
	function persist(cab, owner = scope) {
		const index = tasks.value.findIndex(c => c.cabinetNumber === cab.cabinetNumber)
		if (index < 0 || scope !== owner || cab.terminalId !== terminalId()) throw new Error('请使用原账号和终端重新进入')
		saveLocal(owner, 'placement.' + cab.cabinetNumber, cab)
		tasks.value[index] = cab
	}
	function cancelScan() {
		if (!scanning) return
		scanning = null
		eventManager.stopBarcodeScan()
	}
	function open(cab) {
		if (busy.value || !ready.value) return
		current.value = cab.cabinetNumber
		grid.value = false
		error.value = ''
	}
	function start() {
		if (busy.value || !ready.value) return
		try {
			if (!/^[0-9]{1,6}$/.test(number.value)) throw new Error('请输入正确的柜号')
			const n = Number(number.value)
			let cab = tasks.value.find(c => c.cabinetNumber === n)
			if (!cab) {
				cab = newPlacement(n, terminalId())
				tasks.value.push(cab)
			}
			open(cab)
		} catch (e) { error.value = e.message }
	}
	function close() {
		if (busy.value) return
		cancelScan()
		current.value = 0
		number.value = ''
		grid.value = false
		error.value = ''
		tasks.value = tasks.value.filter(c => c.last || c.cursor !== 1)
	}
	function toggleGrid() {
		if (busy.value) return
		cancelScan()
		grid.value = !grid.value
	}
	function go(cursor) {
		if (busy.value || !task.value || cursor < 1 || cursor > doorCount + 1) return
		cancelScan()
		try {
			persist({ ...task.value, cursor })
			grid.value = false
			error.value = ''
		} catch (e) { error.value = e.message || '未保存，请检查存储' }
	}
	function record(raw) {
		if (!active || !ready.value || busy.value || grid.value || !editable.value) return
		cancelScan()
		try {
			const updated = recordPlacement(tasks.value, task.value, raw, raw === null ? null : requestId(), serialIndex.value)
			persist(updated)
			error.value = ''
			if (raw !== null) playSaved()
		} catch (e) {
			error.value = e.message || '本机保存失败，请停在本门重试'
			uni.showToast({ title: error.value, icon: 'none' })
		}
	}
	function triggerScan() {
		eventManager.startBarcodeScan()
	}
	function initScanner() {
		eventManager.init()
		eventManager.setMode(0)
		eventManager.setCallbacks({
			onScanStart() {
				if (!active || !ready.value || busy.value || grid.value || !editable.value) return false
				scanning = task.value
				return true
			},
			onScanResult(raw) {
				if (scanning !== task.value || !scanning) return
				scanning = null
				if (raw) record(raw)
			}
		})
		eventManager.initBarcodeScan()
		eventManager.disableBarcodeScanKey()
		eventManager.setFlag(true)
	}
	function release() {
		if (!active) return
		active = false
		cancelScan()
		eventManager.setFlag(false)
	}

	onShow(async () => {
		active = true
		try {
			initScanner()
			if (!ready.value || scope !== accountScope()) {
				ready.value = false
				current.value = 0
				tasks.value = []
				serialIndex.value = null
				const owner = await ensureAccount()
				if (!active || !owner || owner !== accountScope()) return
				tasks.value = localCabinets(owner, 'placement')
				scope = owner
				ready.value = true
				error.value = ''
			}
			const owner = scope
			serialIndex.value = localIndex(owner)
			const latest = await refreshIndex().catch(() => null)
			if (active && scope === owner && latest) serialIndex.value = latest
		} catch (e) { error.value = e.message || '请核对账号和本机存储' }
	})
	onHide(release)
	onUnload(release)
	onBackPress(() => {
		if (busy.value) return true
		if (!task.value) return false
		if (grid.value) toggleGrid()
		else close()
		return true
	})

	async function upload(cab) {
		if (busy.value || !active || !totals(cab).pending) return
		const owner = scope
		cancelScan()
		busy.value = true
		error.value = ''
		try {
			const result = await sendPlacements(cab, next => persist(next, owner), body => {
				if (!active || owner !== accountScope()) throw new Error('已暂停，请用原账号继续上传')
				return uploadPlacements(body)
			}, serialIndex.value)
			const n = totals(result)
			const title = n.UNKNOWN ? '部分结果待核实，请重新上传' : '已绑定 ' + n.DONE + ' 门，待纠正 ' + n.REJECTED + ' 门'
			uni.showToast({ title, icon: 'none' })
		} catch (e) {
			error.value = e.message || '上传未完成，已保留原记录，联网后可重试'
		} finally {
			busy.value = false
		}
	}
</script>

<style scoped>
	.placement { min-height: 100vh; box-sizing: border-box; background: #f2f6fb; padding: 22rpx; color: #102a43; font-size: 28rpx; }
	.panel, .last { padding: 26rpx; border-radius: 20rpx; margin-bottom: 18rpx; background: #fff; border: 1px solid #dce6f1; }
	.line { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; }
	.title, .heading { font-size: 34rpx; font-weight: 700; }
	.heading, .hint, .warn, .last-title, .code { display: block; margin: 15rpx 0; line-height: 1.5; overflow-wrap: anywhere; }
	.hint { color: #536880; font-size: 26rpx; }
	.warn { color: #a3330b; font-weight: 600; }
	.head { margin-bottom: 18rpx; }
	.link { color: #105fb4; padding: 12rpx 0; }
	.field { flex: 1; min-width: 0; height: 48px; padding: 0 12px; border: 1px solid #a1bbd6; border-radius: 8px; }
	.target { text-align: center; color: #125db4; font-size: 112rpx; line-height: 1.25; font-weight: 700; }
	.last { color: #065f49; background: #e2f6ed; border-color: #b2e6d4; padding: 16rpx 24rpx; word-break: break-all; }
	.last-title { font-weight: 700; margin: 0; font-size: 42rpx; }
	.code { font-weight: 600; }
	.last .code { margin: 4rpx 0 0; font-size: 32rpx; }
	button { margin: 12rpx 0 0; }
	button[type=primary]:not([disabled]), .cell.selected { background: #125db4; color: #fff; }
	.actions button { flex: 1; margin: 0; }
	.grid { display: flex; flex-wrap: wrap; }
	.cell { width: 18%; text-align: center; margin: 1%; padding: 14rpx 0; background: #eff4f9; border-radius: 10rpx; }
	.small { display: block; font-size: 22rpx; }
	.SAVED { background: #dcecff; color: #124e91; }
	.SKIP, .UNKNOWN { background: #fff2ce; color: #794800; }
	.DONE { background: #d8f3e6; color: #126148; }
	.REJECTED { background: #ffe0d9; color: #a3330b; }
</style>

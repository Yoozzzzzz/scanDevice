<script setup>
	import { computed, ref } from 'vue'
	import { onLoad, onShow } from '@dcloudio/uni-app'
	import { bindingDeviceRfid, addRfidTag, refreshDevice, requestResult } from '../../api/urlList.js'
	import { confirmDeviceStatus } from '../../utils/deviceStatus.js'
	import { useRfidRead } from '../../utils/useRfidRead.js'
	import { accountScope, ensureAccount, readLocal, requestId, saveLocal } from '../../utils/rfidStorage.js'
	import RfidPower from '../../components/RfidPower.vue'
	const statusMap = ref({
		IN: '在库',
		OUT: '出库',
		MAINTAIN: '维护',
		SCRAPPED: '报废',
		LOST: '丢失'
	})
	const deviceStatusColor = (status) => {
		const colorMap = {
			IN: 'success',
			OUT: 'danger',
			MAINTAIN: 'warning',
			SCRAPPED: 'info',
			LOST: 'info'
		}
		return colorMap[status] || 'info'
	}
	let deviceInfo = ref({
		"deviceCode": "",
		"productType": "",
		"deviceUnit": {
			"createTime": "",
			"deviceId": null,
			"id": null,
			"rfidTag1": null,
			"rfidTag2": null,
			"status": "",
			"nextMaintenanceDate": "",
			"updateTime": "",
			"worker": null,
			"area": null
		},
		"id": null,
		"productName": "",
		"serialNumber": "",
		"manufactureDate": "",
		"expiryDate": "",
		"nextMaintenanceDate": ""
	})
	const detailReady = ref(false)
	const detailError = ref('')
	const busy = ref(false)
	const pending = ref(null)
	const slot = ref(1)
	const unit = computed(() => deviceInfo.value.deviceUnit)
	const ready = ref(false)
	const available = computed(() => ready.value && !unit.value['rfidTag' + slot.value])
	const { power, epc, reading, message, read, resetRead } = useRfidRead(
		() => detailReady.value && !busy.value && !pending.value && available.value
	)
	let owner = ''
	const pendingKey = () => 'tag.' + deviceInfo.value.id
	function normalizeDetailPayload(rawData) {
		let parsed = rawData
		if (typeof rawData === 'string') {
			try {
				parsed = JSON.parse(rawData)
			} catch (error) {
				parsed = JSON.parse(decodeURIComponent(rawData))
			}
		}

		if (!parsed || typeof parsed !== 'object') {
			throw new Error('设备详情参数为空')
		}

		return {
			...deviceInfo.value,
			...parsed,
			deviceUnit: {
				...deviceInfo.value.deviceUnit,
				...(parsed.deviceUnit || {})
			}
		}
	}

	function applyDetailPayload(rawData) {
		const normalized = normalizeDetailPayload(rawData)
		const hasDetail = !!(normalized.id || normalized.serialNumber || normalized.deviceCode)
		if (!hasDetail) {
			throw new Error('设备详情缺少关键字段')
		}

		deviceInfo.value = normalized
		detailReady.value = true
		detailError.value = ''
	}

	onLoad((option = {}) => {
		const cacheKey = option.cacheKey || ''
		let rawData = ''
		if (cacheKey) {
			rawData = uni.getStorageSync(cacheKey) || ''
			uni.removeStorageSync(cacheKey)
		}
		if (!rawData) {
			rawData = option.data || ''
		}
		if (!rawData && !cacheKey) {
			rawData = uni.getStorageSync('device_detail_fallback') || ''
		}
		try {
			applyDetailPayload(rawData)
		} catch (error) {
			detailReady.value = false
			detailError.value = '设备信息加载失败，请返回列表重试'
			console.log('设备详情参数解析失败', error)
		}
	})

	onShow(async () => {
		if (!detailReady.value || !deviceInfo.value.id || busy.value) return
		ready.value = false
		pending.value = null
		busy.value = true
		try {
			owner = await ensureAccount()
			pending.value = readLocal(owner, pendingKey())
			await reload()
		} catch (error) {
			message.value = error.message || '请联网刷新设备'
		} finally {
			busy.value = false
		}
	})

	async function reload() {
		ready.value = false
		const { data } = await refreshDevice(deviceInfo.value.id)
		if (accountScope() !== owner || data.id !== deviceInfo.value.id || !data.deviceUnit) throw new Error('请重新进入设备详情')
		deviceInfo.value = data
		slot.value = data.deviceUnit.rfidTag1 ? 2 : 1
		ready.value = true
	}

	function chooseSlot(n) {
		if (busy.value || pending.value || unit.value['rfidTag' + n]) return
		resetRead()
		slot.value = n
	}

	async function bindRfid() {
		if (busy.value || !owner || owner !== accountScope()) return
		if (!pending.value && (!available.value || !epc.value)) return
		busy.value = true
		try {
			if (!pending.value) {
				const dto = {
					requestId: requestId(), deviceId: deviceInfo.value.id,
					positionVersion: unit.value.positionVersion, updatedAt: unit.value.updateTime,
					slot: slot.value, epc: epc.value
				}
				if (readLocal(owner, pendingKey())) throw new Error('仍有原请求待核实，请重新进入')
				saveLocal(owner, pendingKey(), dto)
				pending.value = dto
			}
			const original = pending.value
			const { data } = await addRfidTag(original).catch(async error => {
				if (error.statusCode !== 409 || accountScope() !== owner) throw error
				// 并发冲突可能尚无回执，不能当作明确拒绝后换号重发。
				try {
					return await requestResult(original.requestId)
				} catch {
					throw new Error('尚无确定回执，请核实原请求')
				}
			})
			if (accountScope() !== owner) throw new Error('请使用原账号核实')
			if (data?.outcome === 'REJECTED' && data.requestId === original.requestId) {
				uni.removeStorageSync(owner + pendingKey())
				pending.value = null
				resetRead()
				await reload()
				message.value = data.message || '未绑定，请核对设备'
				return
			}
			if (data?.outcome !== 'APPLIED' || data.requestId !== pending.value.requestId ||
				data.epc !== original.epc || data.slot !== original.slot || data.deviceId !== String(deviceInfo.value.id)) {
				throw new Error('结果待核实，请按原请求重试')
			}
			Object.assign(unit.value, { rfidTag1: data.rfidTag1, rfidTag2: data.rfidTag2 })
			uni.removeStorageSync(owner + pendingKey())
			pending.value = null
			resetRead()
			uni.showToast({ title: '标签已绑定' })
			await reload()
		} catch (error) {
			message.value = error.data?.message?.message || error.message || '请联网核实原请求'
			if (pending.value && [400, 404].includes(error.statusCode)) {
				uni.removeStorageSync(owner + pendingKey())
				pending.value = null
				epc.value = ''
			}
		} finally {
			busy.value = false
		}
	}

	function unbindRfid() {
		if (!ready.value || busy.value || pending.value || (!unit.value.rfidTag1 && !unit.value.rfidTag2)) return
		uni.showModal({
			content: `确认解除 ${deviceInfo.value.serialNumber} 的全部 RFID 标签？`,
			success: async ({ confirm }) => {
				if (!confirm || busy.value || pending.value || !owner || accountScope() !== owner) return
				resetRead()
				busy.value = true
				try {
					const expected = unit.value.updateTime
					await reload()
					if (unit.value.updateTime !== expected) throw new Error('设备已变更，请重新核对')
					const { data } = await bindingDeviceRfid({ id: deviceInfo.value.id, rfidTag1: '', rfidTag2: '' })
					deviceInfo.value = data
					slot.value = 1
					uni.showToast({ title: '标签已解除' })
				} catch (error) {
					message.value = error.message || '请重新核对设备标签'
				} finally {
					busy.value = false
				}
			}
		})
	}

	function handleDeviceStatusUpdate(targetStatus) {
		if (busy.value || pending.value) return
		resetRead()
		confirmDeviceStatus(targetStatus, [deviceInfo.value], () => {
			setTimeout(() => uni.navigateBack(), 500)
		})
	}
</script>

<template>
	<scroll-view class="container" scroll-y="true">
		<!-- 显示扫描结果 -->
		<view class="result-container" v-if="detailReady">
			<view class="section">
				<text class="title">{{ deviceInfo.serialNumber }} · RFID 标签</text>
				<view v-for="n in [1, 2]" :key="n" class="tag-row" :class="{ chosen: slot === n && available }" @click="chooseSlot(n)">
					<text>标签 {{ n }}</text>
					<text>{{ unit['rfidTag' + n] || (slot === n ? '待绑定' : '点选空栏') }}</text>
				</view>
				<RfidPower v-model="power" :disabled="busy || reading" />
				<text v-if="message" class="read-tip">{{ message }}</text>
				<text v-if="epc || pending" class="read-epc">{{ pending ? '待核实' : '两次读取一致' }} · {{ pending?.epc || epc }}</text>
				<button v-if="available && !pending" :disabled="busy || reading" @click="read">{{ reading ? '正在复读…' : '读取单个标签' }}</button>
				<button v-if="pending || epc" type="primary" :disabled="busy" @click="bindRfid">{{ pending ? '核实原请求' : '确认绑定标签 ' + slot }}</button>
				<button v-if="unit.rfidTag1 || unit.rfidTag2" :disabled="!ready || busy || !!pending" @click="unbindRfid">解除全部标签</button>
			</view>
			<view class="action-panel">
				<view class="action-row">
					<view class="detail-action maintain-btn" @click="handleDeviceStatusUpdate('MAINTAIN')">
						<text class="action-text">维护</text>
					</view>
					<view class="detail-action action-right scrap-btn" @click="handleDeviceStatusUpdate('SCRAPPED')">
						<text class="action-text-light">报废</text>
					</view>
				</view>
			</view>
			<view class="section">
				<text class="title">基本信息</text>
				<!-- <view class="info-item">
					<text class="label">产品代码：</text>
					<text class="value">{{ deviceInfo.code }}</text>
				</view> -->
				<view class="info-item">
					<text class="label serial-label">出厂编号：</text>
					<text class="value serial-number">{{ deviceInfo.serialNumber }}</text>
				</view>

				<view class="info-item">
					<text class="label">产品名称：</text>
					<text class="value">{{ deviceInfo.productName }}</text>
				</view>
				<view class="info-item">
					<text class="label">产品型号：</text>
					<text class="value">{{ deviceInfo.productType }}</text>
				</view>
				<view class="info-item">
					<text class="label">生产日期：</text>
					<text class="value">{{ deviceInfo.manufactureDate }}</text>
				</view>
				<view class="info-item">
					<text class="label">下次维护日期：</text>
					<text class="value">{{ deviceInfo.nextMaintenanceDate }}</text>
				</view>
				<view class="info-item">
					<text class="label">有效期至：</text>
					<text class="value">{{ deviceInfo.expiryDate }}</text>
				</view>
				<view class="info-item">
					<text class="label">使用人：</text>
					<text class="value">{{ deviceInfo.deviceUnit.worker?.name||'未绑定' }}</text>
				</view>
				<view class="info-item">
					<text class="label">部门：</text>
					<text class="value">{{ deviceInfo.deviceUnit.worker?.departmentName||'未绑定' }}</text>
				</view>
				<view class="info-item">
					<text class="label">工种：</text>
					<text class="value">{{ deviceInfo.deviceUnit.worker?.jobType||'未分配' }}</text>
				</view>
				<view class="info-item">
					<text class="label">自救器状态：</text>
					<text class="value"
						:class="deviceStatusColor(deviceInfo.deviceUnit.status)">{{ statusMap[deviceInfo.deviceUnit.status] }}</text>
				</view>
			</view>

		</view>

		<!-- 无数据提示 -->
		<view v-else class="no-data">
			<text class="no-data-text">{{ detailError || '暂无设备信息' }}</text>
		</view>
	</scroll-view>
</template>

<style>
	.tag-row { display: flex; flex-direction: row; justify-content: space-between; padding: 18rpx 10rpx; font-size: 25rpx; word-break: break-all; }
	.tag-row.chosen { color: #1264d5; background: #e9f3ff; }
	.read-tip, .read-epc { display: block; padding: 12rpx 0; color: #9e4708; word-break: break-all; }
	.read-epc { color: #086543; }
	.section button { margin-top: 12rpx; font-size: 28rpx; }
	.container {
		flex: 1;
		display: flex;
		flex-direction: column;
	}

	.section {
		border-radius: 8px;
		padding: 24rpx;
		margin-bottom: 24rpx;
		margin: 12rpx;
		border: 1px solid #333;
	}

	.title {
		color: #16A34A;
		font-size: 36rpx;
		font-weight: bold;
		margin-bottom: 16rpx;
	}

	.info-item {
		display: flex;
		flex-direction: row;
		margin-bottom: 16rpx;
		align-items: flex-start;
		flex-wrap: wrap;
	}

	.info-item .label {
		color: #999999;
		font-size: 28rpx;
	}

	.info-item .value {
		color: #000;
		font-size: 26rpx;
	}

	.no-data-text {
		color: #000;
	}

	.button-group {
		display: flex;
		flex-direction: row;
		margin: 12rpx;
	}

	.scan-btn {
		flex: 2;
		background-color: #16A34A;
		color: #000;
		border-radius: 0px;
		padding: 6rpx;
		font-size: 24rpx;
	}

	.rfid-btn {
		flex: 1;
		background-color: #1677FF;
		color: #000;
		border-radius: 0px;
		padding: 6rpx;
		font-size: 24rpx;
	}

	.rfid-btn:disabled {
		background-color: #666;
		color: #999;
	}

	.reset-btn {
		flex: 1;
		background-color: #FF9800;
		color: #000;
		border-radius: 0px;
		padding: 6rpx;
		font-size: 24rpx;
	}

	.box {
		display: flex;
		width: 700rpx;
		align-items: center;
		justify-content: center;
	}

	.qr-image {
		width: 400rpx;
		height: 400rpx;
		border-radius: 0px;
	}

	.success {
		color: #16A34A;
	}

	.danger {
		color: #1677FF;
	}

	.warning {
		color: #eaba40;
	}

	.info {
		color: #f34009;
	}

	.info {
		color: #afada7;
	}

	.container {
		flex: 1;
		display: flex;
		flex-direction: column;
		background-color: #FFFFFF;
		padding: 8px;
	}

	.result-container {
		padding-bottom: 32px;
	}

	.section {
		background-color: #FFFFFF;
		border-width: 1px;
		border-style: solid;
		border-color: #E2E8F0;
		border-radius: 8px;
		padding: 16px;
		margin: 8px;
	}

	.title {
		color: #1F2937;
		font-size: 18px;
		margin-bottom: 16px;
	}

	.info-item {
		height: 48px;
		flex-wrap: nowrap;
		align-items: center;
		margin-bottom: 0px;
		border-bottom-width: 1px;
		border-bottom-style: solid;
		border-bottom-color: #E2E8F0;
	}

	.info-item .label {
		width: 112px;
		font-size: 14px;
		color: #64748B;
	}

	.info-item .value {
		flex: 1;
		font-family: monospace;
		font-size: 14px;
		color: #1F2937;
		line-height: 20px;
		lines: 2;
		text-overflow: clip;
	}

	.serial-label {
		height: 40px;
		line-height: 40px;
	}

	.info-item .serial-number {
		font-family: monospace;
		font-size: 18px;
		font-weight: 700;
		color: #1677FF;
		line-height: 24px;
	}

	.tag-active,
	.success {
		color: #16A34A;
	}

	.tag-empty {
		color: #94A3B8;
	}

	.reading-state,
	.warning {
		color: #F59E0B;
	}

	.danger,
	.info {
		color: #DC2626;
	}

	.button-group {
		margin: 8px;
		gap: 8px;
	}

	.action-panel {
		margin: 8px;
		padding: 8px;
		background-color: #FFFFFF;
		border-width: 1px;
		border-style: solid;
		border-color: #E2E8F0;
		border-radius: 8px;
	}

	.action-row {
		display: flex;
		flex-direction: row;
	}

	.action-row-first {
		margin-bottom: 8px;
	}

	.detail-action {
		flex: 1;
		height: 56px;
		align-items: center;
		justify-content: center;
		border-radius: 0px;
	}

	.action-right {
		margin-left: 8px;
	}

	.rfid-btn,
	.reset-btn,
	.scan-btn {
		height: 56px;
		border-radius: 0px;
		padding: 0 16px;
		font-size: 15px;
		font-weight: 600;
		color: #FFFFFF;
	}

	.unbind-btn {
		background-color: #E2E8F0;
		color: #1F2937;
	}

	.bind-btn,
	.maintain-btn {
		background-color: #1677FF;
	}

	.scrap-btn {
		background-color: #DC2626;
	}

	.action-text {
		font-size: 15px;
		font-weight: 600;
		color: #FFFFFF;
	}

	.action-text-light {
		font-size: 15px;
		font-weight: 600;
		color: #FFFFFF;
	}

	.info-item-rfid {
		height: 56px;
	}

	.rfid-value {
		font-size: 12px;
		line-height: 18px;
		lines: 2;
		text-overflow: clip;
	}

	.no-data {
		flex: 1;
		align-items: center;
		justify-content: center;
		padding: 32px;
	}

	.no-data-text {
		font-size: 18px;
		color: #64748B;
	}

	.qr-image {
		border-radius: 0px;
	}
	.page,
	.container,
	.section,
	.button-group,
	.action-panel,
	.box {
		box-sizing: border-box;
		max-width: 100%;
	}

	.page {
		overflow-x: hidden;
	}

	.box {
		width: 100%;
	}
</style>

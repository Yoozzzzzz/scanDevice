<script setup>
	import {
		reactive,
		ref
	} from 'vue'

	import {
		onLoad,
		onShow,
		onHide
	} from "@dcloudio/uni-app"
	import {
		loginApi,
		getDeviceList,
		bindingDeviceRfid,
		batchUpdateDeviceStatus
	} from '../../api/urlList.js'
	import eventManager from '../../utils/eventManager.js'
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
	var main
	// UHF控制器，在App.vue中初始化
	var hhwUHFController
	// 事件监听，在App.vue中初始化
	var globalEvent
	// 声音
	var voice_flag = true

	var keyDownTime = 1;
	let DEVICECODE = ref('')
	let deviceInfo = ref({
		"deviceCode": "",
		"productType": "",
		"deviceUnit": {
			"createTime": "",
			"deviceId": 1,
			"id": 1,
			"rfidTag1": null,
			"rfidTag2": null,
			"status": "",
			"nextMaintenanceDate": "",
			"updateTime": "",
			"worker": null,
			"area": null
		},
		"id": 1,
		"productName": "",
		"serialNumber": "",
		"manufactureDate": "",
		"expiryDate": "",
		"nextMaintenanceDate": ""
	})
	const detailReady = ref(false)
	const detailError = ref('')
	const rfidTag1 = ref('')
	const rfidTag2 = ref('')
	const isReadingRFID = ref(false) // 是否正在读取RFID标签
	const rfidReadCount = ref(0) // 已读取的RFID标签数量
	let rfidTimeout = null // RFID读取超时定时器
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

	// 设置eventManager的回调函数
	function setupEventManagerCallbacks() {
		eventManager.setCallbacks({
			onKeyPress: ({
				code,
				keyDown
			}) => {
				if (keyDown && keyDownTime == 1 && code == 134) {
					// 开始超高频
					startRFIDReading()
					keyDownTime++
				} else if (!keyDown) {
					eventManager.stopInventory()
					keyDownTime = 1
				}
			},
			onUHFEvent: (e) => {
				// console.log(e.tag_info_list, '-----------', e)
				var result = e.tag_info_list
				if (result == null) {
					// 接收到停止盘点的回调消息
					var event = e.inventory_event
					if (event == "stopInventory") {
						uni.showToast({
							title: "停止盘点",
							icon: "none"
						})

						// 停止RFID读取状态
						if (isReadingRFID.value) {
							isReadingRFID.value = false
							// 清除超时定时器
							if (rfidTimeout) {
								clearTimeout(rfidTimeout)
								rfidTimeout = null
							}
							uni.showToast({
								title: `RFID读取完成`,
								icon: "none"
							})
						}
					}
					return
				}

				// 如果正在读取RFID标签用于分配tag1和tag2
				if (isReadingRFID.value) {
					handleRFIDForTags(result)
					return
				}
			}
		})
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
		if (!rawData) {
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

	onShow(() => {
		try {
			var app = getApp()
			main = plus.android.runtimeMainActivity()
			hhwUHFController = app.globalData.hhwUHFController
			// 初始化eventManager
			console.log('[RFID][bind] onShow init')
			console.log('[RFID][bind] eventManager.init result', eventManager.init())
			eventManager.setFlag(true)
			eventManager.setMode(1) // 设置为感应标签模式

			// 设置回调函数
			setupEventManagerCallbacks()

			// 初始化二维码扫描，以防扫描服务处于关闭状态，而无法调用扫描
			eventManager.initBarcodeScan()
			// 屏蔽二维码扫描扳机，以便app可以自定义触发
			eventManager.disableBarcodeScanKey()
		} catch (error) {
			console.log('设备详情硬件模块初始化失败', error)
			uni.showToast({
				title: 'RFID模块初始化失败，设备信息仍可查看',
				icon: 'none'
			})
		}
	})

	onHide(() => {
		// console.log("bind Hide")
		// 设置eventManager标志位为false
		eventManager.setFlag(false)
		// 清除RFID读取超时定时器
		if (rfidTimeout) {
			clearTimeout(rfidTimeout)
			rfidTimeout = null
		}
		// 注意：不在这里销毁eventManager，因为它是单例，可能被其他页面使用
	})

	function getCodeFormUrl(url) {
		//  http://124.207.154.87:9999/#/corporate-info?code=376300808500026825MLA1200325PQUD8254
		const match = url.match(/[?&]code=([^&]+)/)
		// console.log('match: ',match[1]);
		return match[1]
	}

	async function reqData(code) {
		uni.showLoading({
			mask: true,
			title: '加载中'
		})
		const res = await uni.request({
			url: `http://plm.aqbz.org:9999/prod-api/application/qrcode/product/v1?code=${code}`,
			method: 'GET'
		})
		deviceInfo.value = res.data.data
		uni.hideLoading()
		uni.showToast({
			title: '扫码完成',
			icon: 'success'
		})

		// 扫码完成后，开始读取RFID标签
		startRFIDReading()
		// 不切换扫码模式，保持扫码功能可用
	}

	//字节数组转十六进制字符
	function bytes2HexString(byteArray) {
		return Array.from(byteArray, function(byte) {
			return ('0' + (byte & 0xFF).toString(16)).slice(-2)
		}).join('')
	}

	//十六进制字符串转字节数组
	function hexString2Bytes(str) {
		var pos = 0
		var len = str.length
		if (len % 2 != 0) {
			return null
		}
		len /= 2
		var hexA = new Array()
		for (var i = 0; i < len; i++) {
			var s = str.substr(pos, 2)
			var v = parseInt(s, 16)
			hexA.push(v)
			pos += 2
		}
		return hexA
	}
	// 初始化二维码扫描
	function initBarcodeScan() {
		var Intent = plus.android.importClass("android.content.Intent")
		var intent = new Intent("com.rfid.SCAN_INIT")
		main.sendBroadcast(intent);
	}

	// 触发二维码扫描
	function startBarcodeScan() {
		var Intent = plus.android.importClass("android.content.Intent")
		var intent = new Intent("com.rfid.SCAN_CMD")
		main.sendBroadcast(intent);
	}
	// 暂停二维码扫描
	function stopBarcodeScan() {
		var Intent = plus.android.importClass("android.content.Intent")
		var intent = new Intent("com.rfid.STOP_SCAN")
		main.sendBroadcast(intent);
	}

	function inventory() {
		startInventory()
	}

	function startInventory() {
		hhwUHFController.setCancleInventoryFilter();
		// 少量标签场景（200张标签以下），开始同步盘点，手动调用停止盘点后，停止盘点
		hhwUHFController.startInventory(30, 0, false, 0, voice_flag, result => {
			console.log("inventory inventory", "startInventory " + result)
		})
	}

	function stopInventory() {
		hhwUHFController.stopInventory(true)
	}

	// 开始RFID读取，用于分配tag1和tag2
	function startRFIDReading() {
		// 重置状态
		rfidTag1.value = ''
		rfidTag2.value = ''
		rfidReadCount.value = 0
		isReadingRFID.value = true

		// 清除之前的超时定时器
		if (rfidTimeout) {
			clearTimeout(rfidTimeout)
		}

		uni.showToast({
			title: '请将RFID标签靠近设备',
			icon: 'none',
			duration: 3000
		})

		// 开始盘点
		startInventory()

		// 设置超时机制，30秒后自动停止
		rfidTimeout = setTimeout(() => {
			if (isReadingRFID.value) {
				stopInventory()
				isReadingRFID.value = false
				uni.showToast({
					title: 'RFID读取超时，已停止',
					icon: 'none'
				})
			}
		}, 3000) // 30秒超时
	}

	// 处理RFID标签分配逻辑
	function handleRFIDForTags(result) {
		for (var i = 0; i < result.length; i++) {
			var epc = bytes2HexString(result[i].EpcId)

			// 检查是否已经读取过这个标签
			if (epc === rfidTag1.value || epc === rfidTag2.value) {
				continue
			}

			// 分配标签逻辑
			if (!rfidTag1.value) {
				// 第一个标签分配给tag1
				rfidTag1.value = epc
				rfidReadCount.value++
				uni.showToast({
					title: `标签1已读取`,
					icon: 'success'
				})
				// 读取到第一个标签后，继续等待第二个标签，但不自动停止
			} else if (!rfidTag2.value && epc !== rfidTag1.value) {
				// 第二个标签分配给tag2（确保不重复）
				rfidTag2.value = epc
				rfidReadCount.value++
				uni.showToast({
					title: `标签2已读取`,
					icon: 'success'
				})
				// 读取到第二个标签后，停止盘点
				stopInventory()
				isReadingRFID.value = false
				// 清除超时定时器
				if (rfidTimeout) {
					clearTimeout(rfidTimeout)
					rfidTimeout = null
				}
				uni.showToast({
					title: `RFID读取完成，共读取${rfidReadCount.value}个标签`,
					icon: 'success'
				})
			}
		}
	}

	function preImg(img) {
		uni.previewImage({
			urls: img
		})
	}

	// 重置所有数据，准备扫码下一个设备
	async function bindRfid() {
		console.log('deviceInfo', deviceInfo.value)
		if (rfidTag1.value || rfidTag2.value) {
			try {
				const data = await bindingDeviceRfid({
					id: deviceInfo.value.id,
					rfidTag1: rfidTag1.value,
					rfidTag2: rfidTag2.value
				})
				// console.log('data----', data)
				uni.showToast({
					title: data.message,
					icon: 'success'
				})
			} catch (err) {
				console.log('err: ', err);
			}
		}
	}

	async function unbindRfid() {
		if (deviceInfo.value.deviceUnit.rfidTag1 || deviceInfo.value.deviceUnit.rfidTag2) {
			try {
				const data = await bindingDeviceRfid({
					id: deviceInfo.value.id,
					rfidTag1: '',
					rfidTag2: '',
					status: 'IN'
				})
				uni.showToast({
					title: data.message,
					icon: 'success'
				})
				rfidTag1.value = ''
				rfidTag2.value = ''
				deviceInfo.value.deviceUnit.rfidTag1 = ''
				deviceInfo.value.deviceUnit.rfidTag2 = ''
			} catch (err) {
				console.log('err: ', err);
			}
		}
	}

	function handleDeviceStatusUpdate(targetStatus) {
		const deviceId = deviceInfo.value?.id
		if (!deviceId) return

		const statusConfig = {
			MAINTAIN: {
				modalContent: '是否维护该设备？',
				successMessage: '已添加至维护区',
				errorMessage: '维护操作失败'
			},
			SCRAPPED: {
				modalContent: '是否报废该设备？',
				successMessage: '设备已报废',
				errorMessage: '报废操作失败'
			}
		}

		const currentConfig = statusConfig[targetStatus]
		if (!currentConfig) return

		uni.showModal({
			content: currentConfig.modalContent,
			success: async ({
				confirm
			}) => {
				if (!confirm) return
				try {
					await batchUpdateDeviceStatus(targetStatus, [deviceId])
					uni.showToast({
						title: currentConfig.successMessage,
						icon: 'success',
						complete() {
							setTimeout(() => {
								uni.navigateBack()
							}, 500)
						}
					})
				} catch (error) {
					console.error('设备状态更新失败', error)
					uni.showToast({
						title: currentConfig.errorMessage,
						icon: 'error'
					})
				}
			}
		})
	}
</script>

<template>
	<scroll-view class="container" scroll-y="true">
		<!-- 显示扫描结果 -->
		<view class="result-container" v-if="detailReady">
			<view class="action-panel">
				<view class="action-row action-row-first">
					<view class="detail-action unbind-btn" @click="unbindRfid">
						<text class="action-text-light">解除绑定</text>
					</view>
					<view class="detail-action action-right bind-btn" @click="bindRfid">
						<text class="action-text">绑定标签</text>
					</view>
				</view>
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
			<view class="section rfid">
				<text class="title">RFID标签信息</text>
				<view class="info-item info-item-rfid">
					<text class="label">标签1：</text>
					<text class="value rfid-value"
						:class="(deviceInfo.deviceUnit.rfidTag1 || rfidTag1) ? 'tag-active' : 'tag-empty'">
						{{ rfidTag1 || deviceInfo.deviceUnit.rfidTag1 || '未读取' }}
					</text>
				</view>
				<view class="info-item info-item-rfid">
					<text class="label">标签2：</text>
					<text class="value rfid-value"
						:class="(deviceInfo.deviceUnit.rfidTag2 || rfidTag2) ? 'tag-active' : 'tag-empty'">
						{{ rfidTag2|| deviceInfo.deviceUnit.rfidTag2 || '未读取' }}
					</text>
				</view>
				<view class="info-item info-item-rfid" v-if="isReadingRFID">
					<text class="label">状态：</text>
					<text class="value reading-state">正在读取RFID标签...</text>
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
		color: #4CAF50;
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
		background-color: #4CAF50;
		color: #000;
		border-radius: 0px;
		padding: 6rpx;
		font-size: 24rpx;
	}

	.rfid-btn {
		flex: 1;
		background-color: #2196F3;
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
		color: #4CAF50;
	}

	.danger {
		color: #2196F3;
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
		background-color: #0B0F14;
		padding: 8px;
	}

	.result-container {
		padding-bottom: 32px;
	}

	.section {
		background-color: #121820;
		border-width: 1px;
		border-style: solid;
		border-color: #34414F;
		border-radius: 8px;
		padding: 16px;
		margin: 8px;
	}

	.title {
		color: #F4F7FA;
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
		border-bottom-color: #283440;
	}

	.info-item .label {
		width: 112px;
		font-size: 14px;
		color: #A9B4C0;
	}

	.info-item .value {
		flex: 1;
		font-family: monospace;
		font-size: 14px;
		color: #F4F7FA;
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
		color: #F5B301;
		line-height: 24px;
	}

	.tag-active,
	.success {
		color: #32D583;
	}

	.tag-empty {
		color: #7D8996;
	}

	.reading-state,
	.warning {
		color: #FFB020;
	}

	.danger,
	.info {
		color: #FF5A5F;
	}

	.button-group {
		margin: 8px;
		gap: 8px;
	}

	.action-panel {
		margin: 8px;
		padding: 8px;
		background-color: #121820;
		border-width: 1px;
		border-style: solid;
		border-color: #34414F;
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
		color: #0B0F14;
	}

	.unbind-btn {
		background-color: #283440;
		color: #F4F7FA;
	}

	.bind-btn,
	.maintain-btn {
		background-color: #F5B301;
	}

	.scrap-btn {
		background-color: #FF5A5F;
	}

	.action-text {
		font-size: 15px;
		font-weight: 600;
		color: #0B0F14;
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
		color: #A9B4C0;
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

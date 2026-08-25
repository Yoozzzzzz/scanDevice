<template>
	<view class="container">
		<view class="uni-list">
			<view class="mode-switch">
				<view class="mode-option" :class="index === current ? 'mode-option-active' : ''"
					v-for="(item, index) in items" :key="item.value" @click="selectMode(index)">
					<text class="mode-text" :class="index === current ? 'mode-text-active' : ''">{{item.name}}</text>
				</view>
			</view>
			<view class="search-box">
				<input class="search-input" type="text" v-model="serialNumberSearch" placeholder="请输入出厂编号查询"
					placeholder-style="color: #64748B;" />
				<view class="search-actions">
					<view class="search-btn" @click="searchBySerialNumber">
						<text class="search-btn-text">查询</text>
					</view>
					<view class="reset-btn" @click="resetSearch" v-if="serialNumberSearch">
						<text class="reset-btn-text">重置</text>
					</view>
				</view>
			</view>
		</view>
		<scroll-view scroll-top="0" scroll-y="true" class="list" @scrolltolower="loadmore">
			<view class="list-item-head">
				<text class="list-item-text-id">出厂编号</text>
				<text class="list-item-text-epc">名称</text>
				<text class="list-item-text-count">型号</text>
				<text class="list-item-text-count">rfid标签</text>
				<text class="list-item-text-rssi">使用人</text>
			</view>
			<view class="list-item" :class="index%2 == 0 ? 'gray':''" v-for="(item, index) in filterData"
				v-bind:key="item.id" @click="itemClick(item)">
				<text class="list-item-text-id">{{item.serialNumber}}</text>
				<text class="list-item-text-epc">{{formatProductName(item.productName)}}</text>
				<text class="list-item-text-count">{{item.productType}}</text>
				<text class="list-item-text-count"
					:class="(item.deviceUnit?.rfidTag1||item.deviceUnit?.rfidTag2)?'active':'noactive'">{{(item.deviceUnit?.rfidTag1||item.deviceUnit?.rfidTag2)?'已绑定':'未绑定'}}</text>
				<text class="list-item-text-rssi"
					:class="item.deviceUnit?.worker?.name ? 'green':'red' ">{{item.deviceUnit?.worker?.name||'未分配'}}</text>
			</view>

			<!-- 加载状态指示器 -->
			<view class="loading-container" v-if="loading">
				<text class="loading-text">加载中...</text>
			</view>

			<!-- 无更多数据提示 -->
			<view class="no-more-container" v-if="!hasMore && dataList.length > 0">
				<text class="no-more-text">没有更多数据了</text>
			</view>
		</scroll-view>
		<view class="inventory-footer">
			<text class="count-data">设备总数：{{filterData.length}} / {{total}}</text>
		</view>
	</view>
</template>

<script setup>
	import {
		ref,
		computed
	} from 'vue'
	import {
		onLoad,
		onShow,
		onHide
	} from "@dcloudio/uni-app"
	import {
		getDeviceList,
		getDeviceByRfid
	} from '../../api/urlList.js'
	import eventManager from '../../utils/eventManager.js'
	import {
		safeNavigateTo,
		safeSwitchTab
	} from '../../utils/navigation.js'
	const dataList = ref([])
	const limit = ref(50)
	const page = ref(1)
	const total = ref(0)
	const loading = ref(false)
	const serialNumberSearch = ref('')

	const items = ref([{
			value: 'code',
			name: '扫描二维码',
			checked: 'true'
		},
		{
			value: 'rfid',
			name: '感应标签'
		}
	])
	const current = ref(0)

	function selectMode(index) {
		current.value = index
		eventManager.setMode(index)
		if (index === 1) {
			eventManager.stopBarcodeScan()
		} else {
			eventManager.initBarcodeScan()
		}
	}

	function itemClick(item) {
		const cacheKey = `device_detail_${Date.now()}`
		try {
			const serializedItem = JSON.stringify(item || {})
			uni.setStorageSync(cacheKey, serializedItem)
			uni.setStorageSync('device_detail_fallback', serializedItem)
			safeNavigateTo({
				url: `/pages/bind/bind?cacheKey=${cacheKey}`,
				fail: () => uni.removeStorageSync(cacheKey)
			})
		} catch (error) {
			console.log('设备详情数据暂存失败', error)
			uni.showToast({
				title: '无法打开设备详情',
				icon: 'none'
			})
		}
	}

	function formatProductName(name) {
		if (!name) {
			return '--'
		}

		if (name.includes('压缩')) {
			return '压缩氧'
		} else {
			return '化学氧'
		}
	}

	function getErrorMessage(error, fallback) {
		return error?.data?.message?.message || error?.message || fallback
	}
	let requestFlag = false
	let hasMore = true

	async function loadmore() {
		// 防止重复请求
		if (requestFlag || !hasMore) {
			console.log('请求中或已无更多数据，跳过')
			return
		}
		requestFlag = true
		loading.value = true

		try {
			const res = await getDeviceList({
				limit: limit.value,
				page: page.value + 1 // 请求下一页
			})

			// 检查是否还有更多数据
			if (res.data.items.length === 0 || dataList.value.length >= res.data.total) {
				hasMore = false
				uni.showToast({
					mask: true,
					title: '没有更多了',
					icon: 'none'
				})
				return
			}
			// 合并新数据到现有数据
			dataList.value = [...dataList.value, ...res.data.items]
			// 更新分页信息
			page.value = res.data.page
			total.value = res.data.total


		} catch (error) {
			console.error('加载数据失败:', error)
			uni.showToast({
				title: '加载失败',
				icon: 'error'
			})
		} finally {
			requestFlag = false
			loading.value = false
		}
	}

	onShow(() => {
		// 重置分页状态
		page.value = 1
		hasMore = true
		requestFlag = false

		getDeviceList({
			limit: limit.value,
			page: page.value
		}).then(res => {
			dataList.value = res.data.items
			limit.value = res.data.limit
			page.value = res.data.page
			total.value = res.data.total

			// 如果第一页就加载完了所有数据，设置hasMore为false
			if (res.data.items.length < limit.value || dataList.value.length >= res.data.total) {
				hasMore = false
			}
		}).catch(err => {
			uni.showToast({
				title: getErrorMessage(err, '设备列表加载失败'),
				icon: 'error'
			})
		})
	})

	let flag = false
	let DEVICECODE = ref('')
	const acceptname = ref('')

	function getCodeFormUrl(url) {
		//  http://124.207.154.87:9999/#/corporate-info?code=376300808500026825MLA1200325PQUD8254
		if (!url) {
			return ''
		}

		const match = String(url).match(/[?&]code=([^&]+)/)
		return match && match[1] ? decodeURIComponent(match[1]) : ''
	}

	// 设置eventManager的回调函数
	function setupEventManager() {
		eventManager.setCallbacks({
			onScanResult: (barcodeStr) => {
				if (current.value == 1) return
				DEVICECODE.value = getCodeFormUrl(barcodeStr) || String(barcodeStr || '').trim()
				console.log("扫码结果: " + barcodeStr)
				if (!flag || !DEVICECODE.value) return
				reqData(DEVICECODE.value)
			},
			onInventoryComplete: (epcList) => {
				loadDeviceList().then(res => {
					dataList.value = res.filter(r => r.status === 'fulfilled').map(
						r => r.value.data)
					// console.log('ressss: ', dataList.value);
				}).catch(errrr => {
					console.log('errrr: ', errrr);
				})
			}
		})
	}

	onShow(() => {
		acceptname.value = uni.getStorageSync('acceptname')
		flag = true
		setTimeout(() => {
			try {

		// 初始化eventManager
		console.log('[RFID][device] onShow init')
		console.log('[RFID][device] eventManager.init result', eventManager.init())
		eventManager.setFlag(true)
		eventManager.setMode(current.value)

		// 设置回调函数
		setupEventManager()

		// 初始化二维码扫描，以防扫描服务处于关闭状态，而无法调用扫描
		if (current.value === 0) {
			eventManager.initBarcodeScan()
		}
		// 屏蔽二维码扫描扳机，以便app可以自定义触发
			eventManager.disableBarcodeScanKey()
			} catch (error) {
				console.error('设备硬件模块初始化失败', error)
			}
		}, 0)
	})

	async function loadDeviceList() {
		// 从eventManager获取epcList
		const epcList = eventManager.epcList
		const arr = epcList.map(epc => getDeviceByRfid(epc))
		const devices = await Promise.allSettled(arr)
		return devices
	}
	async function reqData(code) {
		try {
			const res = await getDeviceList({
				deviceCode: code.trim()
			})
			if (res.data.items.length !== 0) {
				dataList.value = res.data.items
				uni.showToast({
					title: '查询成功',
					icon: 'success'
				})
			} else {
				throw new Error('未找到')
			}
		} catch (error) {
			uni.showLoading({
				mask: true,
				title: '加载中'
			})
			uni.showModal({
				content: '该设备尚未入库，是否前往入库验收',
				success(res) {
					if (res.confirm) {
						uni.setStorageSync('code', code)
						safeSwitchTab({
							url: '/pages/accept/accept'
						})
					}
				}
			})
			// deviceInfo.value = res.data.data
			uni.hideLoading()
		}
	}

	async function searchBySerialNumber() {
		const keyword = serialNumberSearch.value.trim()
		if (!keyword) {
			uni.showToast({
				title: '请输入出厂编号',
				icon: 'none'
			})
			return
		}
		loading.value = true
		try {
			const res = await getDeviceList({
				serialNumber: keyword
			})
			dataList.value = res.data.items
			total.value = res.data.total
			page.value = res.data.page
			hasMore = false // 搜索后禁用分页加载
			if (res.data.items.length === 0) {
				uni.showToast({
					title: '未查询到相关设备',
					icon: 'none'
				})
			} else {
				uni.showToast({
					title: '查询成功',
					icon: 'success'
				})
			}
		} catch (error) {
			console.error('按出厂编号查询失败:', error)
			uni.showToast({
				title: getErrorMessage(error, '查询失败'),
				icon: 'error'
			})
		} finally {
			loading.value = false
		}
	}

	function resetSearch() {
		serialNumberSearch.value = ''
		page.value = 1
		hasMore = true
		requestFlag = false
		getDeviceList({
			limit: limit.value,
			page: page.value
		}).then(res => {
			dataList.value = res.data.items
			limit.value = res.data.limit
			page.value = res.data.page
			total.value = res.data.total
			if (res.data.items.length < limit.value || dataList.value.length >= res.data.total) {
				hasMore = false
			}
		}).catch(err => {
			uni.showToast({
				title: getErrorMessage(err, '重置失败'),
				icon: 'error'
			})
		})
	}

	const filterData = computed(() => {
		const seen = new Set()
		return dataList.value.reduce((acc, item) => {
			if (!seen.has(item.id)) {
				seen.add(item.id)
				acc.push(item)
			}
			return acc
		}, [])
	})
	onHide(() => {
		flag = false
		// 设置eventManager标志位为false
		eventManager.setFlag(false)
		// 注意：不在这里销毁eventManager，因为它是单例，可能被其他页面使用
	})
</script>

<style scoped>
	.uni-list {
		position: sticky;
		top: 0;
		z-index: 300;
		background-color: #ebebeb;
	}

	.search-box {
		flex-direction: row;
		align-items: center;
		padding: 10rpx 20rpx;
		background-color: #fff;
		border-bottom: 1px solid #e0e0e0;
	}

	.search-input {
		flex: 1;
		height: 60rpx;
		padding: 0 20rpx;
		font-size: 26rpx;
		border-width: 1px;
		border-color: #d0d0d0;
		border-radius: 0px;
		background-color: #f5f5f5;
	}

	.search-btn {
		margin-left: 15rpx;
		padding: 10rpx 25rpx;
		background-color: #3cb600;
		border-radius: 0px;
	}

	.search-btn-text {
		color: #fff;
		font-size: 26rpx;
	}

	.reset-btn {
		margin-left: 15rpx;
		padding: 10rpx 25rpx;
		background-color: #999;
		border-radius: 0px;
	}

	.reset-btn-text {
		color: #fff;
		font-size: 26rpx;
	}

	.list {
		flex: 1;
		min-height: 0;
		background-color: #ebebeb;
	}

	.list-item-head {
		display: flex;
		flex-direction: row;
		background-color: #fff;
		position: sticky;
		top: 0;
		z-index: 10;
	}

	.list-item {
		display: flex;
		flex-direction: row;
		background-color: #fff;
		border-bottom: 1px solid gray;
		padding: 12rpx;
	}

	.gray {
		background-color: #c8c8c8;
	}

	.list-item-text-id {
		width: 95px;
		text-align: center;
		padding: 8px 5px;
		font-size: 16px;
	}

	.list-item-text-epc {
		width: 70px;
		text-align: center;
		padding: 8px 5px;
		font-size: 16px;
	}

	.list-item-text-count {
		width: 85px;
		padding: 8px 5px;
		font-size: 16px;
		text-align: center;
	}

	.list-item-text-rssi {
		width: 65px;
		padding: 8px 5px;
		font-size: 16px;
		border-radius: 0px;
		text-align: center;
	}

	.red {
		background-color: #e38749;
		color: #fff;
	}

	.active {
		color: #00bf00;
	}

	.noactive {
		color: #cc0000;
	}

	.green {
		background-color: #3cb600;
		color: #fff;
	}

	.loading-container {
		display: flex;
		justify-content: center;
		align-items: center;
		padding: 20rpx;
		background-color: #f5f5f5;
	}

	.loading-text {
		color: #666;
		font-size: 14px;
	}

	.no-more-container {
		display: flex;
		justify-content: center;
		align-items: center;
		padding: 20rpx;
		background-color: #f5f5f5;
	}

	.no-more-text {
		color: #999;
		font-size: 14px;
	}

	.container {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-height: 100vh;
		background-color: #FFFFFF;
	}

	.inventory-footer {
		flex-shrink: 0;
	}

	.uni-list {
		background-color: #FFFFFF;
		border-bottom-width: 1px;
		border-bottom-style: solid;
		border-bottom-color: #E2E8F0;
	}

	.mode-switch {
		display:flex;
		padding: 8px 16px;
		justify-content: space-between;
	}

	.mode-option {
		flex: 1;
		display: flex;
		height: 48px;
		flex-direction: row;
		align-items: center;
		justify-content: center;
		padding: 0 16px;
		border-width: 1px;
		border-style: solid;
		border-color: #CBD5E1;
		border-radius: 8px;
		color: #1F2937;
	}

	.mode-option + .mode-option {
		margin-left: 8px;
	}

	.mode-option-active {
		background-color: #1677FF;
		border-color: #1677FF;
	}

	.mode-text {
		font-size: 15px;
		color: #1F2937;
	}

	.mode-text-active {
		font-weight: 600;
		color: #FFFFFF;
	}

	.search-box {
		display: flex;
		flex-direction: row;
		align-items: center;
		padding: 8px 16px;
		background-color: #FFFFFF;
		border-bottom-color: #E2E8F0;
		position: relative;
		z-index: 1;
	}

	.search-actions {
		display: flex;
		flex-direction: row;
		align-items: center;
		flex-shrink: 0;
	}

	.search-input {
		height: 48px;
		padding: 0 16px;
		font-family: monospace;
		font-size: 15px;
		color: #1F2937;
		border-color: #CBD5E1;
		border-radius: 8px;
		background-color: #FFFFFF;
	}

	.search-btn,
	.reset-btn {
		min-width: 64px;
		height: 48px;
		margin-left: 8px;
		padding: 0 16px;
		border-radius: 8px;
		align-items: center;
		justify-content: center;
	}

	.search-btn {
		background-color: #1677FF;
	}

	.reset-btn {
		background-color: #E2E8F0;
	}

	.search-btn-text,
	.reset-btn-text {
		font-size: 15px;
		font-weight: 600;
	}

	.search-btn-text {
		color: #FFFFFF;
	}

	.reset-btn-text {
		color: #1F2937;
	}

	.list {
		height: 0px;
		flex: 1;
		background-color: #FFFFFF;
	}

	.list-item-head,
	.list-item {
		height: 48px;
		background-color: #FFFFFF;
		border-bottom-width: 1px;
		border-bottom-style: solid;
		border-bottom-color: #E2E8F0;
		padding: 0px;
		align-items: center;
	}

	.list-item-head {
		background-color: #FFFFFF;
	}

	.gray {
		background-color: #F8FAFC;
	}

	.list-item-text-id,
	.list-item-text-epc,
	.list-item-text-count,
	.list-item-text-rssi {
		flex-grow: 0;
		flex-shrink: 0;
		box-sizing: border-box;
		height: 48px;
		padding: 8px;
		font-family: monospace;
		font-size: 13px;
		line-height: 32px;
		text-align: center;
		color: #1F2937;
		border-radius: 0px;
	}

	.list-item-text-id {
		width: 96px;
	}

	.list-item-text-epc,
	.list-item-text-count {
		width: 72px;
	}

	.list-item-text-rssi {
		width: 80px;
	}

	.list-item-text-id,
	.list-item-text-epc,
	.list-item-text-count,
	.list-item-text-rssi {
		lines: 1;
		text-overflow: ellipsis;
		overflow: hidden;
		color: #1F2937;
	}

	.red,
	.noactive {
		background-color: transparent;
		color: #DC2626;
	}

	.active,
	.green {
		background-color: transparent;
		color: #16A34A;
	}

	.loading-container,
	.no-more-container {
		height: 48px;
		padding: 8px 16px;
		background-color: #FFFFFF;
	}

	.loading-text,
	.no-more-text {
		font-family: monospace;
		font-size: 13px;
		color: #64748B;
	}

	.inventory-footer {
		height: 48px;
		display: flex;
		justify-content: center;
		align-items: center;
		flex-direction: row;
		padding: 8px 16px;
		background-color: #FFFFFF;
		border-top-width: 1px;
		border-top-style: solid;
		border-top-color: #E2E8F0;
	}

	.count-data {
		font-family: monospace;
		font-size: 14px;
		color: #1677FF;
	}
</style>

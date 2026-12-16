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
				<input class="search-input" type="text" v-model="searchText" placeholder="出厂编号或使用人姓名"
					placeholder-style="color: #64748B;" @confirm="searchByKeyword" />
				<view class="search-actions">
					<view class="search-btn" @click="searchByKeyword">
						<text class="search-btn-text">查询</text>
					</view>
					<view class="reset-btn" @click="resetSearch" v-if="searchText || filtered">
						<text class="reset-btn-text">重置</text>
					</view>
				</view>
			</view>
		</view>
		<view class="list-item-head">
			<text class="list-item-text-id">出厂编号</text>
			<text class="list-item-text-epc">名称</text>
			<text class="list-item-text-count">型号</text>
			<text class="list-item-text-count">RFID 标签</text>
			<text class="list-item-text-rssi">使用人</text>
		</view>
		<scroll-view :key="revision" scroll-y="true" class="list" @scrolltolower="loadmore">
			<view class="list-item" :class="index%2 == 0 ? 'gray':''" v-for="(item, index) in dataList"
				:key="item.deviceCode" @click="itemClick(item)">
				<text class="list-item-text-id">{{item.serialNumber}}</text>
				<text class="list-item-text-epc">{{formatProductName(item.productName)}}</text>
				<text class="list-item-text-count">{{item.productType}}</text>
				<text class="list-item-text-count"
					:class="(item.deviceUnit?.rfidTag1||item.deviceUnit?.rfidTag2)?'active':'noactive'">{{(item.deviceUnit?.rfidTag1||item.deviceUnit?.rfidTag2)?'已绑定':'未绑定'}}</text>
				<text class="list-item-text-rssi"
					:class="item.deviceUnit?.worker?.name ? 'green':'red' ">{{item.deviceUnit?.worker?.name||'未分配'}}</text>
			</view>

			<view v-if="loading" class="loading-container">
				<text class="loading-text">加载中…</text>
			</view>
			<view v-else-if="error" class="no-more-container" @click="loadmore">
				<text class="no-more-text">{{ error }}</text>
			</view>
			<view v-else-if="!dataList.length" class="no-more-container">
				<text class="no-more-text">{{ offline ? '本机未查到，请联网核对' : '未查到相关设备' }}</text>
			</view>
			<view v-else-if="!hasMore" class="no-more-container">
				<text class="no-more-text">没有更多数据了</text>
			</view>
		</scroll-view>
		<view class="inventory-footer">
			<view>
				<text class="count-data">{{ offline ? '离线' : '设备' }} {{ dataList.length }} / {{ total }}</text>
				<text v-if="cacheTime" class="cache-time">本机快照 {{ cacheTime }}</text>
			</view>
			<button size="mini" :disabled="!cacheTime && caching" @click="changeSource">
				{{ offline ? '重新联网' : cacheTime ? '离线查询' : caching ? '缓存中…' : '更新缓存' }}
			</button>
		</view>
	</view>
</template>

<script setup>
	import { ref, computed } from 'vue'
	import { onShow, onHide } from '@dcloudio/uni-app'
	import { accountScope, ensureAccount } from '../../utils/rfidStorage.js'
	import { localIndex, refreshIndex } from '../../utils/placementIndex.js'
	import { originalCode } from '../../utils/cabinetTask.js'
	import { onlinePage, pageSize, searchSnapshot } from '../../utils/deviceList.js'
	import eventManager from '../../utils/eventManager.js'
	import { safeNavigateTo, safeSwitchTab } from '../../utils/navigation.js'

	const dataList = ref([])
	const total = ref(0)
	const loading = ref(true)
	const error = ref('')
	const searchText = ref('')
	const query = ref({})
	const revision = ref(0)
	const offline = ref(false)
	const caching = ref(false)
	const cacheTime = ref('')
	const hasMore = computed(() => dataList.value.length < total.value)
	const filtered = computed(() => Object.keys(query.value).length > 0)
	let active = false
	let owner = ''
	let snapshot
	let matches = []
	let page = 0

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
		if (!owner || owner !== accountScope()) return
		if (offline.value) {
			const unit = item.deviceUnit
			uni.showModal({
				title: '出厂编号 ' + item.serialNumber,
				content: [item.productName + ' ' + item.productType, '使用人 ' + (unit.worker?.name || '未分配'),
					'标签 1 ' + (unit.rfidTag1 || '未绑定'), '标签 2 ' + (unit.rfidTag2 || '未绑定'),
					'本机快照 ' + cacheTime.value + '，仅供核对'].join('\n'),
				showCancel: false
			})
			return
		}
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

	function useSnapshot(index) {
		if (!index?.capturedAt) return
		snapshot = index
		const d = new Date(index.capturedAt)
		const two = n => String(n).padStart(2, '0')
		cacheTime.value = d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) +
			' ' + two(d.getHours()) + ':' + two(d.getMinutes())
	}

	async function updateCache(manual = false) {
		if (!owner || caching.value) return
		const scope = owner
		caching.value = true
		try {
			const index = await refreshIndex()
			if (active && scope === owner && !offline.value) {
				useSnapshot(index)
				if (manual && !index?.capturedAt) uni.showToast({ title: '请更新服务端后再缓存', icon: 'none' })
			}
		} catch {
			if (manual && active && owner === scope) {
				uni.showToast({ title: '缓存失败，请检查网络和可用空间', icon: 'none' })
			}
		} finally {
			if (scope === owner) caching.value = false
		}
	}

	function changeSource() {
		if (!owner) return
		if (offline.value) {
			offline.value = false
			updateCache()
		} else {
			useSnapshot(localIndex(owner))
			if (!snapshot) return updateCache(true)
			offline.value = true
		}
		search(query.value)
	}

	function search(params = {}) {
		if (!owner) return
		revision.value++
		query.value = params
		page = 0
		matches = []
		dataList.value = []
		total.value = 0
		loading.value = false
		error.value = ''
		return loadmore()
	}

	async function loadmore() {
		if (!active || !owner || loading.value || (page && !hasMore.value)) return
		const version = revision.value
		const currentRequest = () => active && revision.value === version && owner === accountScope()
		if (!currentRequest()) return
		loading.value = true
		error.value = ''
		try {
			if (!offline.value) {
				try {
					const data = await onlinePage(query.value, page + 1)
					if (!currentRequest()) return
					const seen = new Set(dataList.value.map(row => row.deviceCode))
					dataList.value = dataList.value.concat(data.items.filter(row => !seen.has(row.deviceCode)))
					total.value = data.items.length ? data.total : dataList.value.length
					page++
					if (!total.value && query.value.deviceCode) offerAcceptance(query.value.deviceCode)
					return
				} catch (err) {
					if (!currentRequest()) return
					if (err?.statusCode >= 400 && err.statusCode < 500) {
						error.value = '设备查询失败，请重试'
						return
					}
					useSnapshot(localIndex(owner))
					if (!snapshot) {
						error.value = '连接失败，本机暂无设备列表，请联网重试'
						return
					}
					offline.value = true
				}
			}
			// 中途断网时从同一份本机快照重建已展示的页，避免混入不同时间的记录。
			if (!matches.length) matches = searchSnapshot(snapshot.devices, query.value)
			total.value = matches.length
			page++
			dataList.value = matches.slice(0, page * pageSize)
		} finally {
			if (version === revision.value) loading.value = false
		}
	}

	function offerAcceptance(code) {
		uni.showModal({
			content: '该设备尚未入库，是否前往入库验收',
			success(res) {
				if (res.confirm && active && owner === accountScope()) {
					uni.setStorageSync('code', code)
					safeSwitchTab({ url: '/pages/accept/accept' })
				}
			}
		})
	}

	function searchByKeyword() {
		const keyword = searchText.value.trim()
		search(keyword ? { keyword } : {})
	}

	function resetSearch() {
		searchText.value = ''
		search()
	}

	function setupEventManager() {
		eventManager.init()
		eventManager.setFlag(true)
		eventManager.setMode(current.value)
		eventManager.setCallbacks({
			onScanResult(raw) {
				if (!active || current.value !== 0) return
				const deviceCode = originalCode(raw)
				if (!deviceCode) return uni.showToast({ title: '请扫描有效设备码', icon: 'none' })
				searchText.value = ''
				search({ deviceCode })
			},
			onInventoryComplete(epcs) {
				if (!active || current.value !== 1 || !epcs.length) return
				searchText.value = ''
				search({ epcs: [...epcs] })
			}
		})
		if (current.value === 0) eventManager.initBarcodeScan()
		eventManager.disableBarcodeScanKey()
	}

	onShow(async () => {
		active = true
		loading.value = true
		const version = ++revision.value
		try {
			const scope = await ensureAccount()
			if (!active || !scope || scope !== accountScope() || revision.value !== version) return
			owner = scope
			useSnapshot(localIndex(owner))
			resetSearch()
			updateCache()
			setTimeout(() => {
				if (!active || owner !== scope) return
				try { setupEventManager() } catch (e) {
					uni.showToast({ title: '设备硬件模块初始化失败', icon: 'none' })
				}
			}, 0)
		} catch (err) {
			if (active && version === revision.value) {
				loading.value = false
				error.value = err.message || '请检查登录状态和设备连接'
			}
		}
	})

	onHide(() => {
		active = false
		revision.value++
		owner = ''
		offline.value = false
		caching.value = false
		cacheTime.value = ''
		searchText.value = ''
		query.value = {}
		loading.value = false
		error.value = ''
		snapshot = null
		matches = []
		dataList.value = []
		total.value = 0
		eventManager.setFlag(false)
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
		flex-shrink: 0;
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
		height: 100vh;
		overflow: hidden;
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
		display: flex;
		box-sizing: border-box;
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
		width: 25%;
	}

	.list-item-text-epc,
	.list-item-text-count {
		width: 19%;
	}

	.list-item-text-rssi {
		width: 18%;
	}

	.list-item-text-id,
	.list-item-text-epc,
	.list-item-text-count,
	.list-item-text-rssi {
		white-space: nowrap;
		padding: 8px 2px;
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
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 6px 14px;
		border-top: 1px solid #E2E8F0;
	}

	.inventory-footer button { margin: 0; color: #125db4; }
	.cache-time { display: block; font-size: 12px; color: #64748B; }
	.count-data {
		font-family: monospace;
		font-size: 14px;
		color: #1677FF;
	}
</style>

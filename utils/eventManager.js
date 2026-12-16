import { applyPower, epcHex, readOne, readPower } from './rfid.js'

var main
// UHF控制器，在App.vue中初始化
var hhwUHFController
// 事件监听，在App.vue中初始化
var globalEvent
var hasWarnedNativeUnavailable = false
var hasWarnedPluginUnavailable = false

function warnNativeUnavailable(message) {
	if (hasWarnedNativeUnavailable) {
		return false
	}
	hasWarnedNativeUnavailable = true
	console.warn(message)
	return false
}

function warnPluginUnavailable() {
	if (hasWarnedPluginUnavailable) {
		return false
	}
	hasWarnedPluginUnavailable = true
	uni.showToast({
		title: '当前基座不支持扫码或RFID功能',
		icon: 'none'
	})
	return false
}

class EventManager {
	constructor() {
		if (EventManager.instance) {
			return EventManager.instance
		}
		
		this.receiver = null
		this.scanResultReceiver = null
		this.isInitialized = false
		this.uhfListenerRegistered = false
		this.keyDownTime = 1
		this.flag = false
		this.currentMode = 0 // 0: 扫描二维码, 1: 感应标签
		this.epcList = []
		this.readVersion = 0
		this.inventoryActive = false
		this.setCallbacks({})
		EventManager.instance = this
	}

	/**
	 * 获取单例实例
	 */
	static getInstance() {
		if (!EventManager.instance) {
			EventManager.instance = new EventManager()
		}
		return EventManager.instance
	}

	/**
	 * 初始化事件监听器
	 */
	init() {
		console.log('[RFID][EventManager] init start')
		if (!this.initRuntime()) {
			console.error('[RFID][EventManager] initRuntime failed')
			return false
		}

		if (this.isInitialized) {
			console.log('EventManager already initialized')
			return true
		}
		
		this.setupKeyPressListener()
		this.setupScanResultListener()
		this.setupUHFEventListener()
		this.isInitialized = !!(this.receiver && this.scanResultReceiver && this.uhfListenerRegistered)
		console.log('[RFID][EventManager] initialized', {
			receiver: !!this.receiver,
			scanResultReceiver: !!this.scanResultReceiver,
			uhfListenerRegistered: this.uhfListenerRegistered
		})
		return this.isInitialized
	}

	initRuntime() {
		if (main && hhwUHFController && globalEvent) {
			console.log('[RFID][EventManager] runtime already ready')
			return true
		}

		// #ifndef APP-PLUS
		return warnNativeUnavailable('EventManager skipped: APP-PLUS only')
		// #endif

		if (typeof plus === 'undefined' || !plus.android) {
			return warnNativeUnavailable('EventManager skipped: plus.android unavailable')
		}

		var app = getApp()
		if (!app || !app.globalData) {
			return warnNativeUnavailable('EventManager skipped: app is not ready')
		}

		main = plus.android.runtimeMainActivity()
		console.log('[RFID][EventManager] runtime activity ready', !!main)

		if (!app.globalData.hhwUHFController || !app.globalData.globalEvent) {
			try {
				app.globalData.hhwUHFController = app.globalData.hhwUHFController || uni.requireNativePlugin('HL-HHWUHFController')
				app.globalData.globalEvent = app.globalData.globalEvent || uni.requireNativePlugin('globalEvent')
			} catch (error) {
				console.warn('原生插件不可用', error)
				return warnPluginUnavailable()
			}
		}

		hhwUHFController = app.globalData.hhwUHFController
		globalEvent = app.globalData.globalEvent
		console.log('[RFID][EventManager] runtime plugins', {
			hhwUHFController: !!hhwUHFController,
			globalEvent: !!globalEvent
		})

		if (!main || !hhwUHFController || !globalEvent) {
			warnPluginUnavailable()
			return warnNativeUnavailable('EventManager skipped: native context unavailable')
		}

		return true
	}

	/**
	 * 设置按键监听器
	 */
	setupKeyPressListener() {
		if (this.receiver || !main) {
			return
		}

		var IntentFilter = plus.android.importClass('android.content.IntentFilter')
		var filter = new IntentFilter()
		filter.addAction("android.rfid.FUN_KEY")
		
		this.receiver = plus.android.implements('io.dcloud.feature.internal.reflect.BroadcastReceiver', {
			onReceive: (context, intent) => {
				plus.android.importClass(intent)
				var code = intent.getIntExtra("keyCode", 0)
				var keyDown = intent.getBooleanExtra("keydown", false)
				
				if (code !== 134 || !this.flag) return
				if (keyDown) {
					if (this.keyDownTime !== 1) return
					this.keyDownTime = 2
					if (this.currentMode === 0) this.startBarcodeScan()
					else if (this.onRead) this.onRead()
					else this.startInventory()
				} else if (this.keyDownTime === 2) {
					this.keyDownTime = 1
					if (this.currentMode === 0) this.stopBarcodeScan()
					else if (!this.onRead) this.stopInventory(true)
				}
			}
		})
		try {
			main.registerReceiver(this.receiver, filter)
			console.log('[RFID][EventManager] key receiver registered')
		} catch (error) {
			console.error('按键广播注册失败', error)
			this.receiver = null
		}
	}

	/**
	 * 设置扫码结果监听器
	 */
	setupScanResultListener() {
		if (this.scanResultReceiver || !main) {
			return
		}

		var IntentFilter = plus.android.importClass('android.content.IntentFilter')
		var scanResultFilter = new IntentFilter()
		scanResultFilter.addAction("com.rfid.SCAN")
		
		this.scanResultReceiver = plus.android.implements('io.dcloud.feature.internal.reflect.BroadcastReceiver', {
			onReceive: (context, intent) => {
				plus.android.importClass(intent)
				var data = intent.getByteArrayExtra("data")
				
				if (data) {
					var barcodeStr = ''
					for (var i = 0; i < data.length; i++) {
						barcodeStr += String.fromCharCode(data[i])
					}
					
					// 触发扫码结果回调
					if (this.currentMode === 0 && this.flag && this.onScanResult) {
						this.onScanResult(barcodeStr)
					}
				}
			}
		})
		try {
			main.registerReceiver(this.scanResultReceiver, scanResultFilter)
			console.log('[RFID][EventManager] scan receiver registered')
		} catch (error) {
			console.error('扫码广播注册失败', error)
			this.scanResultReceiver = null
		}
	}

	/**
	 * 设置UHF事件监听器
	 */
	setupUHFEventListener() {
		if (this.uhfListenerRegistered || !globalEvent) {
			console.warn('[RFID][EventManager] UHF listener skipped', {
				alreadyRegistered: this.uhfListenerRegistered,
				globalEvent: !!globalEvent
			})
			return
		}

		globalEvent.addEventListener('uhf_tag_event', (e) => {
			if (!this.flag || !this.inventoryActive || !e.tag_info_list) return
			for (const row of e.tag_info_list) {
				try {
					const epc = epcHex(row.EpcId)
					if (!this.epcList.includes(epc)) this.epcList.push(epc)
				} catch (error) {
					this.stopInventory()
					uni.showToast({ title: error.message, icon: 'none' })
					return
				}
			}
		})

		this.uhfListenerRegistered = true
		console.log('[RFID][EventManager] UHF listener registered')
	}

	/**
	 * 设置当前模式
	 */
	setMode(mode) {
		var nextMode = Number(mode) === 1 ? 1 : 0
		if (nextMode === this.currentMode) {
			return
		}
		this.currentMode = nextMode
		if (nextMode === 0) {
			this.stopInventory()
		} else {
			this.stopBarcodeScan()
		}
		console.log('[RFID][EventManager] mode changed', nextMode === 0 ? 'barcode' : 'rfid')
	}

	/**
	 * 设置标志位
	 */
	setFlag(flag) {
		this.flag = flag
		if (!flag) {
			this.cancelRead()
			this.stopInventory()
			if (this.keyDownTime === 2 && this.currentMode === 0) this.stopBarcodeScan()
			this.keyDownTime = 1
			this.setCallbacks({})
		}
	}

	setCallbacks({ onScanStart, onScanResult, onInventoryComplete, onRead }) {
		this.onScanStart = onScanStart
		this.onScanResult = onScanResult
		this.onInventoryComplete = onInventoryComplete
		this.onRead = onRead
	}

	cancelRead() {
		this.readVersion++
	}

	async single(power) {
		if (!this.flag || !this.initRuntime()) throw new Error('请使用已连接读卡器的 Android 基座')
		const version = ++this.readVersion
		return readOne(hhwUHFController, power, () => this.flag && version === this.readVersion)
	}

	async testPower(power) {
		if (!this.initRuntime()) throw new Error('请在 Android PDA 上测试功率')
		await applyPower(hhwUHFController, power)
	}

	/**
	 * 禁用按键
	 */
	disableBarcodeScanKey() {
		if (!this.initRuntime()) {
			return
		}

		var Intent = plus.android.importClass("android.content.Intent")
		var intent = new Intent("com.rfid.KEY_SET")
		var keyValueArray = ["137"]
		intent.putExtra("keyValueArray", keyValueArray)
		intent.putExtra("137", false)
		main.sendBroadcast(intent)
	}

	/**
	 * 初始化二维码扫描
	 */
	initBarcodeScan() {
		if (this.currentMode !== 0) {
			console.log('[RFID][EventManager] skip barcode init in RFID mode')
			return
		}
		if (!this.initRuntime()) {
			return
		}

		var Intent = plus.android.importClass("android.content.Intent")
		var intent = new Intent("com.rfid.SCAN_INIT")
		main.sendBroadcast(intent)
	}

	/**
	 * 触发二维码扫描
	 */
	startBarcodeScan() {
		if (this.currentMode !== 0) {
			console.log('[RFID][EventManager] skip barcode start in RFID mode')
			return
		}
		if (!this.initRuntime()) {
			return
		}

		var Intent = plus.android.importClass("android.content.Intent")
		if (this.onScanStart && !this.onScanStart()) return
		var intent = new Intent("com.rfid.SCAN_CMD")
		main.sendBroadcast(intent)
	}

	/**
	 * 暂停二维码扫描
	 */
	stopBarcodeScan() {
		if (!this.initRuntime()) {
			return
		}

		var Intent = plus.android.importClass("android.content.Intent")
		var intent = new Intent("com.rfid.STOP_SCAN")
		main.sendBroadcast(intent)
	}

	/**
	 * 停止盘点
	 */
	stopInventory(complete = false) {
		this.cancelRead()
		if (!this.inventoryActive) return
		this.inventoryActive = false
		hhwUHFController.stopInventory(false)
		if (complete && this.epcList.length) this.onInventoryComplete?.(this.epcList)
	}

	async startInventory() {
		if (this.currentMode !== 1 || !this.initRuntime() || this.inventoryActive) return
		const version = ++this.readVersion
		this.epcList = []
		try {
			const power = readPower('inventory')
			await applyPower(hhwUHFController, power)
			if (!this.flag || version !== this.readVersion) return
			hhwUHFController.setCancleInventoryFilter(ok => {
				if (!this.flag || version !== this.readVersion) return
				if (!ok) return uni.showToast({ title: '读卡器未就绪', icon: 'none' })
				this.inventoryActive = true
				hhwUHFController.startInventory(power, 0, false, 0, true, started => {
					if (!started && version === this.readVersion) {
						this.inventoryActive = false
						uni.showToast({ title: '盘点启动失败', icon: 'none' })
					}
				})
			})
		} catch (error) {
			if (version === this.readVersion) uni.showToast({ title: error.message, icon: 'none' })
		}
	}

	/**
	 * 销毁事件监听器
	 */
	destroy() {
		if (this.receiver) {
			try {
				main.unregisterReceiver(this.receiver)
			} catch (error) {
				console.error('按键广播反注册失败', error)
			}
			this.receiver = null
		}
		if (this.scanResultReceiver) {
			try {
				main.unregisterReceiver(this.scanResultReceiver)
			} catch (error) {
				console.error('扫码广播反注册失败', error)
			}
			this.scanResultReceiver = null
		}
		this.isInitialized = false
		console.log('EventManager destroyed')
	}
}

// 导出单例实例
export default EventManager.getInstance()

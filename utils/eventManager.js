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
		this.tagList = []
		this.offset = 50
		
		// 绑定回调函数 扫码结果事件
		this.onScanResult = null
		// 盘点结果事件
		this.onInventoryComplete = null
		// 按键按下事件
		this.onKeyPress = null
		// 自定义回调事件
		this.onUHFEvent = null
		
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
		this.isInitialized = true
		console.log('[RFID][EventManager] initialized', {
			receiver: !!this.receiver,
			scanResultReceiver: !!this.scanResultReceiver,
			uhfListenerRegistered: this.uhfListenerRegistered
		})
		return true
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
				
				if (keyDown && this.keyDownTime == 1 && (code == 134 || code == 137) && this.flag) {
					if (this.currentMode == 0) {
						// 开始扫描
						this.startBarcodeScan()
					} else {
						// 开始超高频
						this.epcList = []
						this.startInventory()
					}
					this.keyDownTime++
				} else if (!keyDown) {
					// 停止扫描
					if (this.currentMode == 0) {
						this.stopBarcodeScan()
					} else {
						this.stopInventory()
					}
					this.keyDownTime = 1
					// console.log(this.flag,this.currentMode,'mode=====')
					if (this.flag && this.currentMode == 1) {
						// 触发盘点完成回调
						if (this.onInventoryComplete) {
							this.onInventoryComplete(this.epcList)
						}
					}
				}
				
				// 触发按键回调
				if (this.onKeyPress) {
					this.onKeyPress({ code, keyDown })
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
					if (this.onScanResult) {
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
			console.log('[RFID][EventManager] UHF event received', e)
			// 如果有自定义UHF事件回调，优先使用
			if (this.onUHFEvent) {
				this.onUHFEvent(e)
				return
			}
			
			// 默认的UHF事件处理逻辑
			var result = e.tag_info_list
			if (result == null) {
				return
			}
			
			// 接收盘点到的标签信息
			for (var i = 0; i < result.length; i++) {
				var id = i
				var epc = this.bytes2HexString(result[i].EpcId)
				var rssi = result[i].RSSI
				var tag = {
					id: id,
					epc: epc,
					count: 1,
					rssi: rssi,
				}
				
				var index = this.epcList.indexOf(epc)
				if (index == -1) {
					tag.id = this.epcList.length
					if (this.tagList.length < this.offset) {
						this.tagList.push(tag)
					}
					this.epcList.push(epc)
				} else {
					tag.id = index
					tag.count = this.tagList[index] ? this.tagList[index].count + 1 : 1
					if (index < this.tagList.length) {
						this.tagList.splice(index, 1, tag)
					}
				}
			}
		})

		this.uhfListenerRegistered = true
		console.log('[RFID][EventManager] UHF listener registered')
	}

	/**
	 * 字节数组转十六进制字符
	 */
	bytes2HexString(byteArray) {
		return Array.from(byteArray, function(byte) {
			return ('0' + (byte & 0xFF).toString(16)).slice(-2)
		}).join('')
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
	}

	/**
	 * 设置回调函数
	 */
	setCallbacks({ onScanResult, onInventoryComplete, onKeyPress, onUHFEvent }) {
		this.onScanResult = onScanResult
		this.onInventoryComplete = onInventoryComplete
		this.onKeyPress = onKeyPress
		this.onUHFEvent = onUHFEvent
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
		var keyValueArray = ["134", "137"]
		intent.putExtra("keyValueArray", keyValueArray)
		intent.putExtra("134", false)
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
	stopInventory() {
		if (!this.initRuntime()) {
			return
		}

		hhwUHFController.stopInventory(true)
	}

	/**
	 * 开始盘点
	 */
	startInventory() {
		if (this.currentMode !== 1) {
			console.log('[RFID][EventManager] skip RFID start in barcode mode')
			return
		}
		if (!this.initRuntime()) {
			return
		}

		console.log('开始感应标签')
		hhwUHFController.setCancleInventoryFilter()
		hhwUHFController.startInventory(30, 0, false, 0, true, result => {
			console.log("inventory inventory", "startInventory " + result)
		})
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

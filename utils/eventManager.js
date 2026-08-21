var main = plus.android.runtimeMainActivity()
// UHF控制器，在App.vue中初始化
var hhwUHFController = getApp().globalData.hhwUHFController
// 事件监听，在App.vue中初始化
var globalEvent = getApp().globalData.globalEvent

class EventManager {
	constructor() {
		if (EventManager.instance) {
			return EventManager.instance
		}
		
		this.receiver = null
		this.scanResultReceiver = null
		this.isInitialized = false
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
		if (this.isInitialized) {
			console.log('EventManager already initialized')
			return
		}
		
		this.setupKeyPressListener()
		this.setupScanResultListener()
		this.setupUHFEventListener()
		this.isInitialized = true
		console.log('EventManager initialized')
	}

	/**
	 * 设置按键监听器
	 */
	setupKeyPressListener() {
		var IntentFilter = plus.android.importClass('android.content.IntentFilter')
		var filter = new IntentFilter()
		filter.addAction("android.rfid.FUN_KEY")
		
		this.receiver = plus.android.implements('io.dcloud.feature.internal.reflect.BroadcastReceiver', {
			onReceive: (context, intent) => {
				plus.android.importClass(intent)
				var code = intent.getIntExtra("keyCode", 0)
				var keyDown = intent.getBooleanExtra("keydown", false)
				
				if (keyDown && this.keyDownTime == 1 && code == 134 && this.flag) {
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
					this.stopBarcodeScan()
					this.stopInventory()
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
		main.registerReceiver(this.receiver, filter)
	}

	/**
	 * 设置扫码结果监听器
	 */
	setupScanResultListener() {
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
		main.registerReceiver(this.scanResultReceiver, scanResultFilter)
	}

	/**
	 * 设置UHF事件监听器
	 */
	setupUHFEventListener() {
		globalEvent.addEventListener('uhf_tag_event', (e) => {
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
					tag.count = this.tagList[index].count + 1
					if (index < this.tagList.length) {
						this.tagList.splice(index, 1, tag)
					}
					this.tagList.splice(index, 1, tag)
				}
			}
		})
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
		this.currentMode = mode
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
		var Intent = plus.android.importClass("android.content.Intent")
		var intent = new Intent("com.rfid.SCAN_INIT")
		main.sendBroadcast(intent)
	}

	/**
	 * 触发二维码扫描
	 */
	startBarcodeScan() {
		var Intent = plus.android.importClass("android.content.Intent")
		var intent = new Intent("com.rfid.SCAN_CMD")
		main.sendBroadcast(intent)
	}

	/**
	 * 暂停二维码扫描
	 */
	stopBarcodeScan() {
		var Intent = plus.android.importClass("android.content.Intent")
		var intent = new Intent("com.rfid.STOP_SCAN")
		main.sendBroadcast(intent)
	}

	/**
	 * 停止盘点
	 */
	stopInventory() {
		hhwUHFController.stopInventory(true)
	}

	/**
	 * 开始盘点
	 */
	startInventory() {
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
			main.unregisterReceiver(this.receiver)
			this.receiver = null
		}
		if (this.scanResultReceiver) {
			main.unregisterReceiver(this.scanResultReceiver)
			this.scanResultReceiver = null
		}
		this.isInitialized = false
		console.log('EventManager destroyed')
	}
}

// 导出单例实例
export default EventManager.getInstance()
<script>
	var main = null
	var hhwUHFController = null

	function isAppAndroid() {
		// #ifdef APP-PLUS
		return typeof plus !== 'undefined' && plus.os && plus.os.name === 'Android'
		// #endif

		// #ifndef APP-PLUS
		return false
		// #endif
	}

	function initNativeContext(app, options = {}) {
		var loadPlugins = !!options.loadPlugins
		var warnOnError = options.warnOnError !== false
		console.log('[RFID][App] initNativeContext', {
			loadPlugins: loadPlugins,
			appPlus: typeof plus !== 'undefined',
			android: typeof plus !== 'undefined' && !!plus.android,
			os: typeof plus !== 'undefined' && plus.os ? plus.os.name : 'unknown'
		})

		if (!isAppAndroid()) {
			return false
		}

		try {
			main = plus.android.runtimeMainActivity()
			if (loadPlugins) {
				app.globalData.hhwUHFController = app.globalData.hhwUHFController || uni.requireNativePlugin('HL-HHWUHFController')
				app.globalData.globalEvent = app.globalData.globalEvent || uni.requireNativePlugin('globalEvent')
				console.log('[RFID][App] plugins loaded', {
					hhwUHFController: !!app.globalData.hhwUHFController,
					globalEvent: !!app.globalData.globalEvent
				})
			}
			hhwUHFController = app.globalData.hhwUHFController
			return !!main
		} catch (error) {
			console.error('[RFID][App] native init failed', error && error.stack ? error.stack : error)
			if (warnOnError) {
				console.error('原生插件初始化失败', error)
			}
			return false
		}
	}

	function overrideQuit() {
		if (!isAppAndroid() || !main || !plus.runtime) {
			return
		}

		plus.runtime.quit = function() {
			setTimeout(() => {
				main.finish()
			}, 10)
		}
	}

	export default {
		globalData: {
			hhwUHFController: null,
			globalEvent: null
		},
		onLaunch: function() {
			console.log('[RFID][App] onLaunch')
			var app = getApp()
			if (initNativeContext(app, { loadPlugins: true, warnOnError: false })) {
				overrideQuit()
			}
		},
		onShow: function() {
			console.log('[RFID][App] onShow')
			var app = getApp()
			if (!initNativeContext(app, { loadPlugins: true, warnOnError: false }) || !app.globalData.hhwUHFController) {
				return
			}

			hhwUHFController = app.globalData.hhwUHFController

			try {
				hhwUHFController.setDebuggable(true, result => {
					console.log('App Show', 'setDebuggable: ' + result)
				})

				var enterTime = Date.now()
				hhwUHFController.initUhf(result => {
					console.log('[RFID][App] initUHF result', result, 'cusTime: ' + (Date.now() - enterTime))
				})
			} catch (error) {
				console.error('UHF 上电失败', error)
			}
		},
		onHide: function() {
			if (!isAppAndroid() || !hhwUHFController) {
				return
			}

			try {
				hhwUHFController.closeUhf(result => {
					console.log('App Hide', 'closeUhf: ' + result)
				})
			} catch (error) {
				console.error('UHF 下电失败', error)
			}
		}
	}
</script>

<style>
	page {
		font-size: 16px;
	}

	button,
	.mode-option,
	.search-btn,
	.reset-btn,
	.scan-btn,
	.rfid-btn,
	.back-btn,
	.secondary-btn,
	.reject-btn,
	.approve-btn,
	.set-server-btn,
	.logout-btn,
	.detail-action,
	.batch-button,
	.retry-button {
		box-sizing: border-box;
		display: flex !important;
		align-items: center !important;
		justify-content: center !important;
		height: 48px !important;
		min-height: 48px !important;
		padding: 0 16px !important;
		border-radius: 8px !important;
		line-height: 1.25 !important;
		font-size: 16px !important;
		text-align: center;
	}

	button[size="mini"] {
		font-size: 15px !important;
		padding: 0 12px !important;
	}

	.num {
		box-sizing: border-box;
		border-radius: 8px !important;
	}

	.mode-text,
	.search-btn-text,
	.reset-btn-text,
	.action-text,
	.action-text-light,
	.logout-text {
		font-size: 16px !important;
		line-height: 1.25 !important;
	}

	button::after {
		border: 0;
	}
</style>
<!-- 
 验收自救器
	登录 ----- 安标网登录
	登录自救器管理系统 ----- 登录
	
	扫二维码 ----- 查询安标网接口
	确认验收 ---- 安标网验收
	验收自救器管理系统 ----- 验收
	创建验收记录 ---- 验收记录
 绑定自救器
	绑定rfid标签
 -->

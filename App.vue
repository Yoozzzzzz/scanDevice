<script>
	let main = plus.android.runtimeMainActivity();
	console.log('main: ',main.plusGetAttribute());
	// ！！！为了保证UHF正常关闭下电，延迟退出APP！！！
	if (uni.getSystemInfoSync().platform == 'android') {
		plus.runtime.quit = function() {
			setTimeout(() => {
				main.finish()
			}, 10)
		};
	}
	var hhwUHFController;

	export default {
		globalData: {
			hhwUHFController: uni.requireNativePlugin('HL-HHWUHFController'),
			globalEvent: uni.requireNativePlugin('globalEvent')
		},
		onLaunch: function() {
			hhwUHFController = getApp().globalData.hhwUHFController;
		},
		onShow: function() {
			// 开启插件java接口的日志打印
			hhwUHFController.setDebuggable(true, result => {
				console.log("App Show", "setDebuggable: " + result);
			});
			// 初始化超高频（UHF），上电
			var enterTime = Date.now();
			var outTime = enterTime;
			hhwUHFController.initUhf(result => {
				outTime = Date.now();
				console.log("App Show", "initUHF: " + result, "cusTime: " + (outTime - enterTime));
				uni.showToast({
					title: result,
					icon: "none",
					duration: 1000
				});
			});
		},
		onHide: function() {
			// 关闭超高频（UHF），下电
			hhwUHFController.closeUhf(result => {
				console.log("App Hide", "closeUhf: " + result);
				// uni.showToast({
				// 	title: result,
				// 	icon: "none",
				// 	duration: 1000
				// });
			});
		},
	}
</script>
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

<style>
	/*每个页面公共css */
</style>

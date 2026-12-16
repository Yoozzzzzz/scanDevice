import { onHide, onUnload } from '@dcloudio/uni-app'

// PDA7100 的扫码头走系统音效，RFID 定时读卡没有自带提示音。
function scannerAudible() {
	// #ifdef APP-PLUS
	if (typeof plus !== 'undefined' && plus.android) {
		const android = plus.android
		const audio = android.invoke(android.runtimeMainActivity(), 'getSystemService', 'audio')
		const system = android.importClass('android.media.AudioManager').STREAM_SYSTEM
		return android.invoke(audio, 'getStreamVolume', system) > 0
	}
	// #endif
	return false
}

export function useScanSound(source) {
	let beep
	function release() {
		beep?.destroy()
		beep = null
	}
	onHide(release)
	onUnload(release)
	return () => {
		try {
			if (source === 'barcode' && scannerAudible()) return
			if (!beep) {
				beep = uni.createInnerAudioContext()
				beep.onError(error => console.warn('提示音播放失败', error))
				beep.src = '/static/audio/barcodebeep.ogg'
			}
			beep.play()
		} catch (error) {
			console.warn('提示音不可用', error)
		}
	}
}

import { ref } from 'vue'
import { onShow, onHide, onUnload } from '@dcloudio/uni-app'
import eventManager from './eventManager.js'
import { readPower } from './rfid.js'
import { useScanSound } from './useScanSound.js'

export function useRfidRead(canRead, onCode) {
	const power = ref(readPower('bind'))
	const epc = ref('')
	const reading = ref(false)
	const message = ref('')
	const scanning = ref(false)
	let generation = 0
	let active = false
	const playReadSound = useScanSound('rfid')

	function resetRead() {
		generation++
		reading.value = false
		epc.value = ''
		message.value = ''
		if (!active) return
		eventManager.cancelRead()
		if (scanning.value) {
			scanning.value = false
			eventManager.setMode(1)
		}
	}

	async function read() {
		if (!active || reading.value || !canRead()) return
		resetRead()
		const version = generation
		reading.value = true
		try {
			const result = await eventManager.single(power.value)
			if (version !== generation || !result) return
			epc.value = result
			playReadSound()
		} catch (error) {
			if (version === generation) message.value = error.message || '读卡失败，请重试'
		} finally {
			if (version === generation) reading.value = false
		}
	}

	function scan() {
		if (!active || !onCode) return
		resetRead()
		scanning.value = true
		eventManager.setMode(0)
		eventManager.initBarcodeScan()
		eventManager.startBarcodeScan()
	}

	onShow(() => {
		active = true
		power.value = readPower('bind')
		eventManager.init()
		eventManager.setMode(1)
		eventManager.setCallbacks({
			onRead: read,
			onScanResult: raw => {
				if (!active || !scanning.value) return
				resetRead()
				onCode(raw)
			}
		})
		eventManager.disableBarcodeScanKey()
		eventManager.setFlag(true)
	})

	function release() {
		if (!active) return
		resetRead()
		active = false
		eventManager.setFlag(false)
	}
	onHide(release)
	onUnload(release)
	return { power, epc, reading, message, scanning, read, scan, resetRead }
}

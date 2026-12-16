<template>
	<view class="rfid-power">
		<text>读取功率 {{ modelValue }}</text>
		<slider class="control" :min="1" :max="30" :value="modelValue" :disabled="disabled"
			@change="$emit('update:modelValue', $event.detail.value)" />
	</view>
</template>
<script setup>
	defineProps({ modelValue: Number, disabled: Boolean })
	defineEmits(['update:modelValue'])
</script>
<style scoped>
	.rfid-power { display: flex; flex-direction: row; align-items: center; color: #455d79; font-size: 26rpx; }
	.control { flex: 1; margin: 24rpx; }
</style>

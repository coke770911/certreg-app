<template>
  <div class="flex flex-wrap items-center gap-2 sm:flex-nowrap">
    <input :id="id" v-model="date" type="date" class="input min-w-0 px-3 sm:flex-1" :class="inputClass" @change="emitValue" />
    <select v-model="hour" class="input w-0 flex-1 px-2 text-center sm:w-18 sm:flex-none" :class="inputClass" :aria-label="`${label}：時（24 小時制）`" @change="emitValue">
      <option value="" disabled>時</option>
      <option v-for="h in hours" :key="h" :value="h">{{ h }}</option>
    </select>
    <span class="text-slate-500" aria-hidden="true">:</span>
    <select v-model="minute" class="input w-0 flex-1 px-2 text-center sm:w-18 sm:flex-none" :class="inputClass" :aria-label="`${label}：分`" @change="emitValue">
      <option value="" disabled>分</option>
      <option v-for="m in minutes" :key="m" :value="m">{{ m }}</option>
    </select>
  </div>
</template>

<script setup>
// @ts-check
// 日期 + 24 小時制時間輸入。
// 瀏覽器內建的 datetime-local 會依系統語言顯示上午／下午，無法指定 24 小時制，所以時、分改用下拉選單。
import { computed, ref, watch } from 'vue';

// 可選的時間範圍 (含起訖)；調整時 backend/src/services/admin-exam-service.js 的 EXAM_TIME_RANGE 要一起改
const MIN_TIME = '07:00';
const MAX_TIME = '21:00';

const props = defineProps({
  id: { type: String, required: true },
  label: { type: String, required: true },
  // 格式 YYYY-MM-DDTHH:mm；日期或時間未選齊時為空字串
  modelValue: { type: String, default: '' },
  inputClass: { type: String, default: '' },
});
const emit = defineEmits(['update:modelValue']);

const date = ref('');
const hour = ref('');
const minute = ref('');
// 載入時的原時間；舊考試可能超出範圍，保留為選項才不會在修改其他欄位時被改掉
const originalTime = ref('');

/** @returns {string} */
const compose = () => (date.value && hour.value && minute.value ? `${date.value}T${hour.value}:${minute.value}` : '');

watch(
  () => props.modelValue,
  (value) => {
    if (value === compose()) return;
    const [d = '', t = ''] = value.split('T');
    const [h = '', m = ''] = t.split(':');
    date.value = d;
    hour.value = h;
    minute.value = m;
    originalTime.value = t;
  },
  { immediate: true }
);

/** @param {number} n */
const pad = (n) => String(n).padStart(2, '0');

const allowedTimes = computed(() => {
  /** @type {string[]} */
  const times = [];
  for (let i = 0; i < 24 * 60; i += 1) {
    const time = `${pad(Math.floor(i / 60))}:${pad(i % 60)}`;
    if ((time >= MIN_TIME && time <= MAX_TIME) || time === originalTime.value) times.push(time);
  }
  return times;
});
const hours = computed(() => [...new Set(allowedTimes.value.map((t) => t.slice(0, 2)))]);
const minutes = computed(() => {
  // 尚未選「時」時先列出全部分鐘
  const times = hour.value ? allowedTimes.value.filter((t) => t.startsWith(`${hour.value}:`)) : allowedTimes.value;
  return [...new Set(times.map((t) => t.slice(3)))].sort();
});

function emitValue() {
  // 選了「時」但還沒選「分」，或原本的分鐘在新的「時」不可選 (例如 21 時只有 00)，帶入第一個可選的分鐘
  if (hour.value && !minutes.value.includes(minute.value)) minute.value = minutes.value[0];
  emit('update:modelValue', compose());
}
</script>

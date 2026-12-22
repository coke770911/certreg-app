<template>
  <section>
    <!-- 列印專用 (A4 直式)：只在列印時顯示，印出畫面上目前的成績；不印系所班、身分證字號、聯絡電話、繳費情況 -->
    <div v-if="data" class="a4-print hidden print:block">
      <h1 class="a4-print-title">成績名單</h1>
      <p class="a4-print-meta">
        <span>{{ data.exam.name }}　{{ formatRange(data.exam.startDate, data.exam.endDate) }}</span>
        <span>共 {{ rows.length }} 人　合格 {{ passCount }} 人</span>
      </p>
      <table class="a4-print-table">
        <thead>
          <tr>
            <th class="w-num">#</th>
            <th>考試項目</th>
            <th>學號</th>
            <th>姓名</th>
            <th>英文姓名</th>
            <th>成績</th>
            <th class="center">合格</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="!rows.length">
            <td colspan="7" class="empty">目前尚無資料</td>
          </tr>
          <tr v-for="(r, i) in rows" :key="r.id">
            <td class="w-num">{{ i + 1 }}</td>
            <td>{{ r.item }}</td>
            <td class="nowrap">{{ r.studentNo }}</td>
            <td>{{ r.name }}</td>
            <td>{{ r.englishName }}</td>
            <td class="nowrap">{{ r.score }}</td>
            <td class="center nowrap">{{ r.pass ? '合格' : '' }}</td>
          </tr>
        </tbody>
      </table>
      <p class="a4-print-foot">列印時間：{{ printedAt }}</p>
    </div>

    <div class="print:hidden">
      <RouterLink
        :to="{ name: 'admin-exams' }"
        class="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-600"
      >
        ← 回考試列表
      </RouterLink>

      <p v-if="loading" class="rounded-2xl bg-white p-8 text-center text-slate-500 shadow-sm">載入中…</p>
      <p v-else-if="loadError" class="rounded-2xl bg-rose-50 p-8 text-center text-rose-600">{{ loadError }}</p>

      <form v-else novalidate @submit.prevent="onSubmit">
        <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 class="text-xl font-bold text-slate-800">成績處理</h2>
            <p class="text-sm text-slate-500">
              {{ data.exam.name }}　·　{{ formatRange(data.exam.startDate, data.exam.endDate) }}　·　成績欄位最多 10 個字
            </p>
          </div>
          <div class="flex flex-wrap gap-2 text-sm">
            <button type="button" class="btn-outline" @click="print">列印 (A4)</button>
            <a
              :href="`/api/admin/exams/${props.id}/scores/export`"
              class="btn-outline"
              title="匯出已儲存的成績；修改後請先按「更新成績」"
              download
            >
              匯出 Excel
            </a>
          </div>
        </div>

        <p v-if="message" class="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700" role="status">{{ message }}</p>
        <p v-if="submitError" class="mb-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-600" role="alert">{{ submitError }}</p>

        <div class="overflow-x-auto rounded-2xl bg-white shadow-sm">
          <table class="w-full min-w-[900px] text-sm">
            <thead class="bg-slate-50 text-left text-slate-500">
              <tr>
                <th class="px-3 py-3">#</th>
                <th class="px-3 py-3">考試項目</th>
                <th class="px-3 py-3">系所班</th>
                <th class="px-3 py-3">學號</th>
                <th class="px-3 py-3">姓名</th>
                <th class="px-3 py-3">英文姓名</th>
                <th class="px-3 py-3">身分證字號</th>
                <th class="px-3 py-3">聯絡電話</th>
                <th class="px-3 py-3">繳費情況</th>
                <th class="px-3 py-3">成績</th>
                <th class="px-3 py-3 text-center">
                  <label class="inline-flex items-center gap-1">
                    合格
                    <input
                      type="checkbox"
                      class="accent-brand-500"
                      aria-label="全部合格"
                      :checked="rows.length > 0 && rows.every((r) => r.pass)"
                      @change="(e) => rows.forEach((r) => (r.pass = e.target.checked))"
                    />
                  </label>
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-if="!rows.length">
                <td colspan="11" class="px-3 py-8 text-center text-slate-500">目前尚無資料</td>
              </tr>
              <tr v-for="(r, i) in rows" :key="r.id" class="hover:bg-slate-50">
                <td class="px-3 py-2 text-slate-400">{{ i + 1 }}</td>
                <td class="px-3 py-2">{{ r.item }}</td>
                <td class="px-3 py-2">{{ r.dept }}</td>
                <td class="px-3 py-2">{{ r.studentNo }}</td>
                <td class="px-3 py-2">{{ r.name }}</td>
                <td class="px-3 py-2">{{ r.englishName }}</td>
                <td class="px-3 py-2">{{ r.idNumber }}</td>
                <td class="px-3 py-2">{{ r.phone }}</td>
                <td class="px-3 py-2">{{ r.payStatus }}</td>
                <td class="px-3 py-2">
                  <input
                    :id="`score-${r.id}`"
                    v-model="r.score"
                    maxlength="10"
                    class="w-24 rounded-lg border border-slate-200 px-2 py-1 outline-none focus:border-brand-500"
                    :class="errorField === `score-${r.id}` && 'border-rose-400 ring-2 ring-rose-300'"
                    :aria-label="`${r.name} 成績`"
                  />
                </td>
                <td class="px-3 py-2 text-center">
                  <input v-model="r.pass" type="checkbox" class="accent-brand-500" :aria-label="`${r.name} 是否合格`" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="mt-4 flex justify-end">
          <button type="submit" :disabled="submitting || !rows.length" class="btn-primary">
            {{ submitting ? '儲存中…' : '更新成績' }}
          </button>
        </div>
      </form>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { apiGet, apiPut } from '@/api';
import { formatRange } from '@/format';
import '@/print-a4.css';

const props = defineProps({ id: { type: String, required: true } });

const data = ref(null);
const rows = ref([]);
const loading = ref(true);
const loadError = ref('');
const submitting = ref(false);
const submitError = ref('');
const errorField = ref('');
const message = ref('');
const printedAt = ref('');

const passCount = computed(() => rows.value.filter((r) => r.pass).length);

async function load() {
  try {
    data.value = await apiGet(`/admin/exams/${props.id}/applicants`);
    rows.value = data.value.applicants.map((a) => ({ ...a, pass: a.scorePass }));
  } catch (err) {
    loadError.value = err.message;
  } finally {
    loading.value = false;
  }
}

watch(() => props.id, () => {
  loading.value = true;
  load();
}, { immediate: true });

async function onSubmit() {
  if (submitting.value) return;
  message.value = '';
  submitError.value = '';
  errorField.value = '';
  submitting.value = true;
  try {
    const res = await apiPut(`/admin/exams/${props.id}/scores`, {
      scores: rows.value.map((r) => ({ id: r.id, score: r.score, pass: r.pass })),
    });
    message.value = res.message;
    await load();
  } catch (err) {
    submitError.value = err.message;
    errorField.value = err.field || '';
    if (err.field) document.getElementById(err.field)?.focus();
  } finally {
    submitting.value = false;
  }
}

/** 列印 A4 名單：先記下列印時間再開啟列印視窗 */
async function print() {
  printedAt.value = new Date().toLocaleString('zh-TW', { hour12: false });
  await nextTick();
  window.print();
}
</script>

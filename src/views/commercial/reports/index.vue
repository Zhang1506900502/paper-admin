<script setup lang="ts">
// Route domain: commercial.
import { computed, reactive, ref } from 'vue';
import { fetchAdminReportTrends } from '@/service/api';
import { useEcharts } from '@/hooks/common/echarts';
defineOptions({ name: 'Reports' });
const loading = ref(false);
const data = ref<Api.Admin.ReportTrend>({
  summary: {
    new_users: 0,
    paid_orders: 0,
    revenue_cents: 0,
    refunded_orders: 0,
    refunded_amount_cents: 0,
    characters_granted: 0,
    characters_consumed: 0,
    literature_parse_characters: 0,
    generation_jobs: 0,
    failed_generation_jobs: 0
  },
  items: []
});
const today = new Date();
const before = new Date(today.getTime() - 29 * 86400000);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const filters = reactive({ start_date: iso(before), end_date: iso(today) });
const number = (v: number) => new Intl.NumberFormat('zh-CN').format(v || 0);
const money = (v: number) => `¥${(v / 100).toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`;
const failureRate = computed(() =>
  data.value.summary.generation_jobs
    ? (data.value.summary.failed_generation_jobs / data.value.summary.generation_jobs) * 100
    : 0
);
const metrics = computed(() => [
  { label: '新增用户', value: number(data.value.summary.new_users), note: '区间注册用户' },
  {
    label: '实收金额',
    value: money(data.value.summary.revenue_cents),
    note: `${number(data.value.summary.paid_orders)} 笔已支付订单`
  },
  {
    label: '已退款',
    value: money(data.value.summary.refunded_amount_cents),
    note: `${number(data.value.summary.refunded_orders)} 笔核准退款`
  },
  {
    label: '任务失败率',
    value: `${failureRate.value.toFixed(1)}%`,
    note: `${number(data.value.summary.failed_generation_jobs)} / ${number(data.value.summary.generation_jobs)} 条任务`
  }
]);
const { domRef, updateOptions } = useEcharts(() => ({
  tooltip: { trigger: 'axis' },
  legend: { top: 0, data: ['收入', '退款', '新增用户', '生成任务'] },
  grid: { left: 55, right: 35, top: 45, bottom: 35 },
  xAxis: { type: 'category', data: [] as string[] },
  yAxis: [
    { type: 'value', name: '金额（元）' },
    { type: 'value', name: '数量' }
  ],
  series: [
    { name: '收入', type: 'line', smooth: true, data: [] as number[], color: '#12A06A' },
    { name: '退款', type: 'line', smooth: true, data: [] as number[], color: '#D64545' },
    { name: '新增用户', type: 'bar', yAxisIndex: 1, data: [] as number[], color: '#5B63F6' },
    { name: '生成任务', type: 'bar', yAxisIndex: 1, data: [] as number[], color: '#D98B18' }
  ]
}));
async function load() {
  loading.value = true;
  const result = await fetchAdminReportTrends({ ...filters });
  if (result.data) {
    data.value = result.data;
    updateOptions(opts => {
      opts.xAxis.data = result.data!.items.map(i => i.date.slice(5));
      opts.series[0].data = result.data!.items.map(i => i.revenue_cents / 100);
      opts.series[1].data = result.data!.items.map(i => i.refunded_amount_cents / 100);
      opts.series[2].data = result.data!.items.map(i => i.new_users);
      opts.series[3].data = result.data!.items.map(i => i.generation_jobs);
      return opts;
    });
  }
  loading.value = false;
}
load();
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="page-intro">
      <div>
        <p>OPERATIONS JOURNAL</p>
        <h1>运营报表</h1>
        <span>收入按支付时间、退款按核准时间、字符和任务按流水发生时间统一聚合。</span>
      </div>
      <div class="range">
        <NDatePicker v-model:formatted-value="filters.start_date" value-format="yyyy-MM-dd" type="date" clearable />
        <span>至</span>
        <NDatePicker v-model:formatted-value="filters.end_date" value-format="yyyy-MM-dd" type="date" clearable />
        <NButton type="primary" :loading="loading" @click="load">刷新</NButton>
      </div>
    </NCard>
    <NGrid cols="1 s:2 l:4" responsive="screen" :x-gap="16" :y-gap="16">
      <NGi v-for="item in metrics" :key="item.label">
        <NCard :bordered="false" class="metric">
          <span>{{ item.label }}</span>
          <strong>{{ item.value }}</strong>
          <small>{{ item.note }}</small>
        </NCard>
      </NGi>
    </NGrid>
    <NCard :bordered="false" title="日趋势"><div ref="domRef" class="chart" /></NCard>
    <NGrid cols="1 l:2" responsive="screen" :x-gap="16" :y-gap="16">
      <NGi>
        <NCard :bordered="false" title="字符流量">
          <div class="ledger">
            <div>
              <span>区间发放</span>
              <strong>{{ number(data.summary.characters_granted) }}</strong>
            </div>
            <div>
              <span>生成消耗</span>
              <strong>{{ number(data.summary.characters_consumed) }}</strong>
            </div>
            <div>
              <span>文献解析</span>
              <strong>{{ number(data.summary.literature_parse_characters) }}</strong>
            </div>
          </div>
        </NCard>
      </NGi>
      <NGi>
        <NCard :bordered="false" title="任务质量">
          <div class="ledger">
            <div>
              <span>生成任务</span>
              <strong>{{ number(data.summary.generation_jobs) }}</strong>
            </div>
            <div>
              <span>失败 / 异常</span>
              <strong class="risk">{{ number(data.summary.failed_generation_jobs) }}</strong>
            </div>
          </div>
        </NCard>
      </NGi>
    </NGrid>
  </NSpace>
</template>

<style scoped>
.page-intro :deep(.n-card__content) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 22px 24px;
}
.page-intro p {
  margin: 0 0 4px;
  color: rgb(var(--primary-500-color));
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.16em;
}
.page-intro h1 {
  margin: 0;
  font-size: 24px;
}
.page-intro span {
  color: var(--n-text-color-3);
  font-size: 12px;
}
.range {
  display: flex;
  align-items: center;
  gap: 8px;
}
.metric {
  min-height: 128px;
}
.metric span,
.metric small {
  display: block;
  color: var(--n-text-color-3);
  font-size: 11px;
}
.metric strong {
  display: block;
  margin: 15px 0 5px;
  font-size: 25px;
  font-variant-numeric: tabular-nums;
}
.chart {
  height: 360px;
}
.ledger {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
}
.ledger div {
  padding: 10px 18px;
  border-right: 1px solid var(--n-border-color);
}
.ledger div:last-child {
  border: 0;
}
.ledger span {
  display: block;
  color: var(--n-text-color-3);
  font-size: 11px;
}
.ledger strong {
  display: block;
  margin-top: 8px;
  font-size: 22px;
}
.ledger .risk {
  color: #d64545;
}
@media (max-width: 720px) {
  .page-intro :deep(.n-card__content) {
    align-items: flex-start;
    flex-direction: column;
  }
  .range {
    flex-wrap: wrap;
  }
}
</style>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { fetchAdminSummary } from '@/service/api';

defineOptions({ name: 'Home' });

const loading = ref(false);
const summary = ref<Api.Admin.DashboardSummary>({
  total_users: 0,
  new_users_today: 0,
  active_memberships: 0,
  pending_orders: 0,
  paid_revenue_cents: 0,
  characters_granted: 0,
  characters_consumed: 0,
  characters_remaining: 0,
  literature_parse_characters: 0
});

const metrics = computed(() => [
  {
    label: '累计用户',
    value: formatNumber(summary.value.total_users),
    note: `今日新增 ${summary.value.new_users_today}`,
    icon: 'mdi:account-multiple-outline',
    tone: 'blue'
  },
  {
    label: '有效会员',
    value: formatNumber(summary.value.active_memberships),
    note: '当前付费周期内',
    icon: 'mdi:card-account-details-star-outline',
    tone: 'violet'
  },
  {
    label: '待支付订单',
    value: formatNumber(summary.value.pending_orders),
    note: '未过期订单',
    icon: 'mdi:receipt-text-clock-outline',
    tone: 'amber'
  },
  {
    label: '实收金额',
    value: formatMoney(summary.value.paid_revenue_cents),
    note: '已支付订单累计',
    icon: 'mdi:cash-multiple',
    tone: 'green'
  }
]);

const consumedPercent = computed(() => {
  const granted = summary.value.characters_granted;
  return granted > 0 ? Math.min(100, (summary.value.characters_consumed / granted) * 100) : 0;
});

function formatNumber(value: number) {
  return new Intl.NumberFormat('zh-CN').format(value);
}
function formatMoney(cents: number) {
  return `¥${(cents / 100).toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`;
}

async function loadSummary() {
  loading.value = true;
  const { data } = await fetchAdminSummary();
  if (data) summary.value = data;
  loading.value = false;
}

loadSummary();
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="operations-header">
      <div class="header-copy">
        <div>
          <p class="eyebrow">OPERATIONS OVERVIEW</p>
          <h1>运营总览</h1>
          <p>用户、会员收入和字符负债使用同一实时口径。</p>
        </div>
        <NButton secondary :loading="loading" @click="loadSummary">
          <template #icon><SvgIcon icon="mdi:refresh" /></template>
          刷新数据
        </NButton>
      </div>
    </NCard>

    <NGrid cols="1 s:2 l:4" responsive="screen" :x-gap="16" :y-gap="16">
      <NGi v-for="item in metrics" :key="item.label">
        <NCard :bordered="false" class="metric-card">
          <div class="metric-top">
            <span>{{ item.label }}</span>
            <span class="metric-icon" :class="item.tone"><SvgIcon :icon="item.icon" /></span>
          </div>
          <strong>{{ item.value }}</strong>
          <small>{{ item.note }}</small>
        </NCard>
      </NGi>
    </NGrid>

    <NGrid cols="1 l:3" responsive="screen" :x-gap="16" :y-gap="16">
      <NGi span="1 l:2">
        <NCard :bordered="false" title="字符账户总账" class="ledger-card">
          <template #header-extra>
            <NTag size="small" :bordered="false">实时余额</NTag>
          </template>
          <div class="ledger-numbers">
            <div>
              <span>累计发放</span>
              <strong>{{ formatNumber(summary.characters_granted) }}</strong>
            </div>
            <div>
              <span>生成消耗</span>
              <strong>{{ formatNumber(summary.characters_consumed) }}</strong>
            </div>
            <div>
              <span>文献解析（不扣余额）</span>
              <strong>{{ formatNumber(summary.literature_parse_characters) }}</strong>
            </div>
            <div>
              <span>未消耗负债</span>
              <strong>{{ formatNumber(summary.characters_remaining) }}</strong>
            </div>
          </div>
          <div class="ledger-ruler" aria-label="字符消耗比例">
            <span :style="{ width: `${consumedPercent}%` }" />
          </div>
          <div class="ledger-caption">
            <span>已消耗 {{ consumedPercent.toFixed(1) }}%</span>
            <span>剩余字符需要持续覆盖模型成本</span>
          </div>
        </NCard>
      </NGi>
      <NGi>
        <NCard :bordered="false" title="服务边界" class="service-card">
          <div class="service-line">
            <i class="online" />
            <div>
              <strong>用户 API</strong>
              <span>:8890 · 写作与消费</span>
            </div>
          </div>
          <div class="service-line">
            <i class="online" />
            <div>
              <strong>管理 API</strong>
              <span>:8892 · 运营与审计</span>
            </div>
          </div>
          <div class="service-line">
            <i />
            <div>
              <strong>共享领域</strong>
              <span>字符账本与会员规则</span>
            </div>
          </div>
        </NCard>
      </NGi>
    </NGrid>
  </NSpace>
</template>

<style scoped>
.operations-header :deep(.n-card__content) {
  padding: 22px 24px;
}
.header-copy {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}
.eyebrow {
  margin: 0 0 4px;
  color: rgb(var(--primary-500-color));
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.16em;
}
.header-copy h1 {
  margin: 0;
  font-size: 24px;
  letter-spacing: -0.5px;
}
.header-copy p:last-child {
  margin: 6px 0 0;
  color: var(--n-text-color-3);
  font-size: 13px;
}
.metric-card {
  min-height: 140px;
}
.metric-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--n-text-color-3);
  font-size: 12px;
}
.metric-icon {
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  border-radius: 8px;
  font-size: 18px;
}
.metric-icon.blue {
  color: #2563eb;
  background: #eff6ff;
}
.metric-icon.violet {
  color: #7c3aed;
  background: #f5f3ff;
}
.metric-icon.amber {
  color: #b45309;
  background: #fffbeb;
}
.metric-icon.green {
  color: #047857;
  background: #ecfdf5;
}
.metric-card strong {
  display: block;
  margin-top: 16px;
  font-size: 26px;
  font-variant-numeric: tabular-nums;
}
.metric-card small {
  display: block;
  margin-top: 5px;
  color: var(--n-text-color-3);
}
.ledger-numbers {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 20px;
}
.ledger-numbers div {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.ledger-numbers span {
  color: var(--n-text-color-3);
  font-size: 11px;
}
.ledger-numbers strong {
  font-size: 20px;
  font-variant-numeric: tabular-nums;
}
.ledger-ruler {
  height: 24px;
  margin-top: 28px;
  border-bottom: 1px solid var(--n-border-color);
  background: repeating-linear-gradient(90deg, var(--n-border-color) 0 1px, transparent 1px 20px);
  background-size: auto 7px;
  background-position: left bottom;
  background-repeat: repeat-x;
}
.ledger-ruler span {
  display: block;
  height: 3px;
  position: relative;
  top: 21px;
  border-radius: 3px;
  background: rgb(var(--primary-500-color));
}
.ledger-caption {
  display: flex;
  justify-content: space-between;
  margin-top: 8px;
  color: var(--n-text-color-3);
  font-size: 10px;
}
.service-card {
  height: 100%;
}
.service-line {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 12px 0;
  border-bottom: 1px solid var(--n-border-color);
}
.service-line:last-child {
  border-bottom: 0;
}
.service-line i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #94a3b8;
}
.service-line i.online {
  background: #10b981;
}
.service-line div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.service-line strong {
  font-size: 12px;
}
.service-line span {
  color: var(--n-text-color-3);
  font-size: 10px;
}
@media (max-width: 640px) {
  .header-copy {
    align-items: flex-start;
    flex-direction: column;
  }
  .ledger-numbers {
    grid-template-columns: 1fr;
    gap: 12px;
  }
  .ledger-caption {
    flex-direction: column;
    gap: 4px;
  }
}
</style>

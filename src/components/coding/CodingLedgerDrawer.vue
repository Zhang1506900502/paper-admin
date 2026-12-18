<script setup lang="ts">
import { h, ref, watch } from 'vue';
import type { DataTableColumns } from 'naive-ui';
import { NTag } from 'naive-ui';
import { fetchCodingAccountDetail, fetchCodingLedger } from '@/service/api';
import type { CodingTargetUser } from './CodingQuotaModal.vue';

const props = withDefaults(
  defineProps<{
    show: boolean;
    user: CodingTargetUser | null;
    canAdjust?: boolean;
  }>(),
  {
    canAdjust: false
  }
);

const emit = defineEmits<{
  'update:show': [value: boolean];
  openAdjust: [user: CodingTargetUser];
}>();

const loading = ref(false);
const snapshot = ref<Api.Admin.CodingAccountSnapshot | null>(null);
const items = ref<Api.Admin.CodingLedgerItem[]>([]);
const total = ref(0);
const page = ref(1);
const pageSize = ref(20);
let requestSeq = 0;

function formatNumber(value: number) {
  return new Intl.NumberFormat('zh-CN').format(value || 0);
}

function formatDate(value: string) {
  return value ? new Date(value).toLocaleString('zh-CN') : '-';
}

const actionLabels: Record<string, string> = {
  trial_grant: '首次体验发放',
  llm_completion: '模型推理扣费',
  image_generation: 'AI 生图扣费',
  admin_adjust: '后台人工调整',
  admin_grant: '后台人工发放'
};

const columns: DataTableColumns<Api.Admin.CodingLedgerItem> = [
  { title: '时间', key: 'created_at', width: 175, render: row => formatDate(row.created_at) },
  {
    title: '动作',
    key: 'action',
    width: 115,
    render: row =>
      h(
        NTag,
        {
          size: 'small',
          bordered: false,
          type: row.change_credits >= 0 ? 'info' : 'default'
        },
        { default: () => actionLabels[row.action] || row.action }
      )
  },
  {
    title: '额度变动',
    key: 'change_credits',
    width: 120,
    render: row =>
      h(
        NTag,
        { size: 'small', bordered: false, type: row.change_credits > 0 ? 'success' : 'warning' },
        { default: () => `${row.change_credits > 0 ? '+' : ''}${formatNumber(row.change_credits)}` }
      )
  },
  {
    title: '变动后余额',
    key: 'balance_after',
    width: 120,
    render: row => h('strong', { class: 'numeric' }, formatNumber(row.balance_after))
  },
  {
    title: '模型',
    key: 'model',
    width: 160,
    ellipsis: { tooltip: true },
    render: row => row.model || '-'
  },
  {
    title: 'Token（入 / 出 / 合）',
    key: 'tokens',
    width: 175,
    render: row =>
      row.total_tokens > 0
        ? `${formatNumber(row.prompt_tokens)} / ${formatNumber(row.completion_tokens)} / ${formatNumber(row.total_tokens)}`
        : '-'
  },
  { title: '说明', key: 'description', width: 240, ellipsis: { tooltip: true } },
  { title: '请求 / 单号', key: 'request_id', width: 190, ellipsis: { tooltip: true }, render: row => row.request_id || '-' }
];

async function loadData() {
  if (!props.user) return;
  const seq = ++requestSeq;
  loading.value = true;
  try {
    const [accountRes, ledgerRes] = await Promise.all([
      fetchCodingAccountDetail(props.user.id),
      fetchCodingLedger(props.user.id, { page: page.value, page_size: pageSize.value })
    ]);
    if (seq !== requestSeq || !props.show) return;
    if (accountRes.data) snapshot.value = accountRes.data;
    if (ledgerRes.data) {
      items.value = ledgerRes.data.items;
      total.value = ledgerRes.data.total;
    }
  } finally {
    if (seq === requestSeq) loading.value = false;
  }
}

watch(
  () => [props.show, props.user?.id] as const,
  ([visible]) => {
    if (!visible) {
      requestSeq += 1;
      return;
    }
    page.value = 1;
    total.value = 0;
    items.value = [];
    snapshot.value = null;
    void loadData();
  },
  { immediate: true }
);

function refresh() {
  void loadData();
}

defineExpose({ refresh });
</script>

<template>
  <NDrawer :show="show" width="min(1040px, 100vw)" @update:show="value => emit('update:show', value)">
    <NDrawerContent title="LogicCoding 额度明细" closable>
      <div class="drawer-head">
        <div>
          <h2>{{ user?.nickname || user?.username }}</h2>
          <span>@{{ user?.username }} · {{ user?.user_id }}</span>
        </div>
        <NSpace :size="8">
          <NButton
            v-if="canAdjust && user"
            type="primary"
            secondary
            @click="emit('openAdjust', user)"
          >
            调整 Coding 额度
          </NButton>
          <NButton :loading="loading" @click="loadData">刷新明细</NButton>
        </NSpace>
      </div>

      <div v-if="snapshot" class="metric-strip">
        <div>
          <span>当前可用 Coding 额度</span>
          <strong class="numeric">{{ formatNumber(snapshot.initialized ? snapshot.balance : 0) }}</strong>
        </div>
        <div>
          <span>累计发放</span>
          <strong class="numeric">{{ formatNumber(snapshot.total_granted) }}</strong>
        </div>
        <div>
          <span>累计消耗</span>
          <strong class="numeric">{{ formatNumber(snapshot.total_consumed) }}</strong>
        </div>
        <div>
          <span>套餐 / 状态</span>
          <strong>
            {{ snapshot.initialized ? snapshot.plan_name : '未开通' }}
            <NTag
              size="tiny"
              :bordered="false"
              :type="!snapshot.initialized ? 'default' : snapshot.status === 'locked' ? 'error' : 'success'"
              class="ml-6px"
            >
              {{ !snapshot.initialized ? '未开通' : snapshot.status === 'locked' ? '已锁定' : '正常' }}
            </NTag>
          </strong>
        </div>
      </div>

      <NDataTable
        :columns="columns"
        :data="items"
        :loading="loading"
        :row-key="row => row.id"
        :scroll-x="1300"
        size="small"
        striped
      />
      <NPagination
        v-model:page="page"
        :page-size="pageSize"
        :item-count="total"
        :page-sizes="[20, 50, 100]"
        show-size-picker
        :disabled="loading"
        class="pagination"
        @update:page="loadData"
        @update:page-size="
          value => {
            pageSize = value;
            page = 1;
            loadData();
          }
        "
      />
    </NDrawerContent>
  </NDrawer>
</template>

<style scoped>
.drawer-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--n-border-color);
  margin-bottom: 16px;
}
.drawer-head h2 {
  margin: 0;
  font-size: 20px;
}
.drawer-head span {
  display: block;
  margin-top: 4px;
  color: var(--n-text-color-3);
  font-size: 11px;
}
.metric-strip {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
  margin-bottom: 16px;
}
.metric-strip div {
  padding: 12px;
  border: 1px solid var(--n-border-color);
  border-radius: 10px;
}
.metric-strip span {
  display: block;
  margin-bottom: 6px;
  color: var(--n-text-color-3);
  font-size: 11px;
}
.metric-strip strong {
  font-size: 15px;
}
.numeric {
  font-variant-numeric: tabular-nums;
}
.pagination {
  justify-content: flex-end;
  margin-top: 16px;
}
@media (max-width: 760px) {
  .metric-strip {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>

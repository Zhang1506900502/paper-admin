<script setup lang="ts">
// Route domain: commercial.
import { h, reactive, ref } from 'vue';
import type { DataTableColumns, FormInst } from 'naive-ui';
import { NButton, NSpace, NTag } from 'naive-ui';
import {
  fetchAdminRefundDetail,
  fetchAdminRefunds,
  fetchCreateAdminRefund,
  fetchReviewAdminRefund
} from '@/service/api';
import { useAuthStore } from '@/store/modules/auth';
defineOptions({ name: 'Refunds' });
const authStore = useAuthStore();
const loading = ref(false),
  detailLoading = ref(false),
  saving = ref(false);
const items = ref<Api.Admin.RefundItem[]>([]),
  total = ref(0),
  detail = ref<Api.Admin.RefundItem | null>(null),
  target = ref<Api.Admin.RefundItem | null>(null);
const detailVisible = ref(false),
  createVisible = ref(false),
  reviewVisible = ref(false),
  formRef = ref<FormInst | null>(null);
const filters = reactive({ page: 1, page_size: 20, keyword: '', status: '' });
const createForm = reactive({ order_no: '', reason: '' });
const reviewForm = reactive<Api.Admin.ReviewRefundParams>({
  decision: 'approved',
  review_note: '',
  provider_refund_no: ''
});
const money = (v: number) =>
  `¥${(v / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const number = (v: number) => new Intl.NumberFormat('zh-CN').format(v || 0);
const date = (v: string) => (v ? new Date(v).toLocaleString('zh-CN') : '-');
const statusLabel: Record<string, string> = { pending: '待复核', approved: '已核准', rejected: '已驳回' };
const statusType = (v: string) =>
  (({ pending: 'warning', approved: 'success', rejected: 'error' }) as const)[v] || 'default';
const canCreate = () => authStore.userInfo.buttons.includes('refund:create');
const canReview = () => authStore.userInfo.buttons.includes('refund:review');
async function load() {
  loading.value = true;
  const { data } = await fetchAdminRefunds({
    ...filters,
    keyword: filters.keyword.trim() || undefined,
    status: filters.status || undefined
  });
  if (data) {
    items.value = data.items;
    total.value = data.total;
  }
  loading.value = false;
}
async function openDetail(r: Api.Admin.RefundItem) {
  detailVisible.value = true;
  detailLoading.value = true;
  const { data } = await fetchAdminRefundDetail(r.refund_no);
  if (data) detail.value = data;
  detailLoading.value = false;
}
function openCreate() {
  createForm.order_no = '';
  createForm.reason = '';
  createVisible.value = true;
}
async function createRefund() {
  await formRef.value?.validate();
  saving.value = true;
  const { error } = await fetchCreateAdminRefund(createForm.order_no.trim(), createForm.reason.trim());
  saving.value = false;
  if (!error) {
    window.$message?.success('退款申请已创建，等待财务复核');
    createVisible.value = false;
    await load();
  }
}
function openReview(r: Api.Admin.RefundItem) {
  target.value = r;
  reviewForm.decision = 'approved';
  reviewForm.review_note = '';
  reviewForm.provider_refund_no = '';
  reviewVisible.value = true;
}
async function review() {
  await formRef.value?.validate();
  if (!target.value) return;
  saving.value = true;
  const { error } = await fetchReviewAdminRefund(target.value.refund_no, {
    ...reviewForm,
    review_note: reviewForm.review_note.trim(),
    provider_refund_no: reviewForm.provider_refund_no.trim()
  });
  saving.value = false;
  if (!error) {
    window.$message?.success(reviewForm.decision === 'approved' ? '退款已核准并回收字符' : '退款申请已驳回');
    reviewVisible.value = false;
    await load();
  }
}
const columns: DataTableColumns<Api.Admin.RefundItem> = [
  {
    title: '退款单',
    key: 'refund_no',
    width: 230,
    render: r => h('div', { class: 'stack-cell' }, [h('strong', r.refund_no), h('span', r.order_no)])
  },
  {
    title: '用户',
    key: 'username',
    width: 150,
    render: r => (r.nickname ? `${r.nickname}（${r.username}）` : r.username)
  },
  { title: '商品', key: 'product_name', width: 150, ellipsis: { tooltip: true } },
  { title: '金额', key: 'amount_cents', width: 110, render: r => money(r.amount_cents) },
  { title: '回收字符', key: 'characters_to_revoke', width: 120, render: r => number(r.characters_to_revoke) },
  {
    title: '状态',
    key: 'status',
    width: 100,
    render: r => h(NTag, { size: 'small', type: statusType(r.status) }, { default: () => statusLabel[r.status] })
  },
  { title: '申请时间', key: 'requested_at', width: 170, render: r => date(r.requested_at) },
  {
    title: '操作',
    key: 'actions',
    width: 170,
    fixed: 'right',
    render: r =>
      h(
        NSpace,
        { size: 8 },
        {
          default: () => [
            h(NButton, { size: 'small', onClick: () => openDetail(r) }, { default: () => '详情' }),
            h(
              NButton,
              {
                size: 'small',
                type: 'warning',
                secondary: true,
                disabled: r.status !== 'pending' || !canReview(),
                onClick: () => openReview(r)
              },
              { default: () => '复核' }
            )
          ]
        }
      )
  }
];
load();
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="page-intro">
      <div>
        <p>REFUND REVIEW</p>
        <h1>支付与退款</h1>
        <span>退款申请、财务复核、订单状态和字符回收在同一事务中闭环。</span>
      </div>
      <NButton type="primary" :disabled="!canCreate()" @click="openCreate">发起退款</NButton>
    </NCard>
    <NAlert type="warning" :bordered="false">
      当前支持未使用字符订单的自动全额退款；已消费订单不会自动退款，避免字符资产出现负数。
    </NAlert>
    <NCard :bordered="false">
      <div class="filter-bar">
        <NInput
          v-model:value="filters.keyword"
          clearable
          placeholder="退款单、订单号或用户"
          style="width: 280px"
          @keyup.enter="
            filters.page = 1;
            load();
          "
        />
        <NSelect
          v-model:value="filters.status"
          clearable
          placeholder="全部状态"
          style="width: 140px"
          :options="Object.entries(statusLabel).map(([value, label]) => ({ value, label }))"
        />
        <NButton
          type="primary"
          @click="
            filters.page = 1;
            load();
          "
        >
          查询
        </NButton>
      </div>
      <NDataTable :columns="columns" :data="items" :loading="loading" :scroll-x="1250" size="small" />
      <NPagination
        v-model:page="filters.page"
        :page-size="filters.page_size"
        :item-count="total"
        class="pagination"
        @update:page="load"
      />
    </NCard>
    <NDrawer v-model:show="detailVisible" :width="640">
      <NDrawerContent title="退款详情" closable>
        <NSpin :show="detailLoading">
          <NDescriptions v-if="detail" bordered :column="2" label-placement="top" size="small">
            <NDescriptionsItem label="退款单">{{ detail.refund_no }}</NDescriptionsItem>
            <NDescriptionsItem label="状态">
              <NTag :type="statusType(detail.status)">{{ statusLabel[detail.status] }}</NTag>
            </NDescriptionsItem>
            <NDescriptionsItem label="订单号" :span="2">{{ detail.order_no }}</NDescriptionsItem>
            <NDescriptionsItem label="用户">
              {{ detail.nickname || detail.username }} · {{ detail.user_id }}
            </NDescriptionsItem>
            <NDescriptionsItem label="商品">{{ detail.product_name }}</NDescriptionsItem>
            <NDescriptionsItem label="退款金额">{{ money(detail.amount_cents) }}</NDescriptionsItem>
            <NDescriptionsItem label="回收字符">
              {{ number(detail.characters_to_revoke) }}（当前批次剩余 {{ number(detail.grant_remaining) }}）
            </NDescriptionsItem>
            <NDescriptionsItem label="申请人">{{ detail.requested_by }}</NDescriptionsItem>
            <NDescriptionsItem label="复核人">{{ detail.reviewed_by || '-' }}</NDescriptionsItem>
            <NDescriptionsItem label="申请原因" :span="2">{{ detail.reason }}</NDescriptionsItem>
            <NDescriptionsItem label="复核意见" :span="2">{{ detail.review_note || '-' }}</NDescriptionsItem>
            <NDescriptionsItem label="渠道退款单号" :span="2">{{ detail.provider_refund_no || '-' }}</NDescriptionsItem>
          </NDescriptions>
        </NSpin>
      </NDrawerContent>
    </NDrawer>
    <NModal v-model:show="createVisible" preset="card" title="发起退款申请" style="width: 520px">
      <NForm ref="formRef" :model="createForm" label-placement="top">
        <NFormItem label="已支付订单号" path="order_no" :rule="{ required: true, message: '请输入订单号' }">
          <NInput v-model:value="createForm.order_no" />
        </NFormItem>
        <NFormItem
          label="退款原因"
          path="reason"
          :rule="{ required: true, min: 4, message: '请填写不少于 4 个字的原因' }"
        >
          <NInput v-model:value="createForm.reason" type="textarea" :rows="3" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="createVisible = false">取消</NButton>
          <NButton type="primary" :loading="saving" @click="createRefund">创建申请</NButton>
        </NSpace>
      </template>
    </NModal>
    <NModal v-model:show="reviewVisible" preset="card" title="退款复核" style="width: 540px">
      <NAlert type="warning" :bordered="false" class="mb-16px">
        核准会立即将订单设为已退款，并回收该订单全部未使用字符。
      </NAlert>
      <NForm ref="formRef" :model="reviewForm" label-placement="top">
        <NFormItem label="退款单">{{ target?.refund_no }} · {{ money(target?.amount_cents || 0) }}</NFormItem>
        <NFormItem label="复核决定">
          <NRadioGroup v-model:value="reviewForm.decision">
            <NRadio value="approved">核准</NRadio>
            <NRadio value="rejected">驳回</NRadio>
          </NRadioGroup>
        </NFormItem>
        <NFormItem
          label="复核意见"
          path="review_note"
          :rule="{ required: true, min: 4, message: '请填写不少于 4 个字的复核意见' }"
        >
          <NInput v-model:value="reviewForm.review_note" type="textarea" :rows="3" />
        </NFormItem>
        <NFormItem label="支付渠道退款单号">
          <NInput v-model:value="reviewForm.provider_refund_no" placeholder="线下退款可留空" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="reviewVisible = false">取消</NButton>
          <NButton :type="reviewForm.decision === 'approved' ? 'warning' : 'primary'" :loading="saving" @click="review">
            确认复核
          </NButton>
        </NSpace>
      </template>
    </NModal>
  </NSpace>
</template>

<style scoped>
.page-intro :deep(.n-card__content) {
  display: flex;
  align-items: center;
  justify-content: space-between;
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
.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 16px;
}
.pagination {
  justify-content: flex-end;
  margin-top: 16px;
}
:deep(.stack-cell) {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
:deep(.stack-cell span) {
  color: var(--n-text-color-3);
  font-size: 10px;
}
</style>

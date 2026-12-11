<script setup lang="ts">
// Route domain: commercial.
import { h, reactive, ref } from 'vue';
import type { DataTableColumns, FormInst } from 'naive-ui';
import { NButton, NSpace, NTag } from 'naive-ui';
import { fetchCloseOrder, fetchOrderCenter, fetchOrderDetail } from '@/service/api';
import { useAuthStore } from '@/store/modules/auth';

defineOptions({ name: 'Orders' });
const authStore = useAuthStore();
const loading = ref(false);
const detailLoading = ref(false);
const saving = ref(false);
const items = ref<Api.Admin.OrderItem[]>([]);
const total = ref(0);
const detail = ref<Api.Admin.OrderDetail | null>(null);
const detailVisible = ref(false);
const closeVisible = ref(false);
const closeTarget = ref<Api.Admin.OrderItem | null>(null);
const formRef = ref<FormInst | null>(null);
const closeForm = reactive({ reason: '' });
const filters = reactive({ page: 1, page_size: 20, keyword: '', status: '', product_type: '' });
const canClose = () => authStore.userInfo.buttons.includes('order:close');
const money = (v: number) =>
  `¥${(v / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const number = (v: number) => new Intl.NumberFormat('zh-CN').format(v || 0);
const date = (v: string) => (v ? new Date(v).toLocaleString('zh-CN') : '-');
const statusLabel: Record<string, string> = { pending: '待支付', paid: '已支付', closed: '已关闭', refunded: '已退款' };
const paymentLabel = (v: string) =>
  (({ redemption: '兑换码兑换', alipay: '支付宝', wechat: '微信支付', admin: '后台发放' }) as Record<string, string>)[
    v
  ] ||
  v ||
  '-';
const orderAmount = (row: Api.Admin.OrderItem) => money(row.amount_cents);
const orderStatus = (row: Api.Admin.OrderItem) =>
  row.payment_method === 'redemption' && row.status === 'paid' ? '已兑换' : statusLabel[row.status] || row.status;
const statusType = (v: string) =>
  (({ paid: 'success', pending: 'warning', closed: 'default', refunded: 'error' }) as const)[v] || 'default';
async function load() {
  loading.value = true;
  const { data } = await fetchOrderCenter({
    ...filters,
    keyword: filters.keyword.trim() || undefined,
    status: filters.status || undefined,
    product_type: filters.product_type || undefined
  });
  if (data) {
    items.value = data.items;
    total.value = data.total;
  }
  loading.value = false;
}
async function openDetail(row: Api.Admin.OrderItem) {
  detailVisible.value = true;
  detailLoading.value = true;
  const { data } = await fetchOrderDetail(row.order_no);
  if (data) detail.value = data;
  detailLoading.value = false;
}
function openClose(row: Api.Admin.OrderItem) {
  closeTarget.value = row;
  closeForm.reason = '';
  closeVisible.value = true;
}
async function closeOrder() {
  await formRef.value?.validate();
  if (!closeTarget.value) return;
  saving.value = true;
  const { error } = await fetchCloseOrder(closeTarget.value.order_no, closeForm.reason.trim());
  saving.value = false;
  if (!error) {
    window.$message?.success('订单已关闭并写入审计日志');
    closeVisible.value = false;
    await load();
  }
}
const columns: DataTableColumns<Api.Admin.OrderItem> = [
  {
    title: '订单',
    key: 'order_no',
    width: 230,
    render: row => h('div', { class: 'stack-cell' }, [h('strong', row.product_name), h('span', row.order_no)])
  },
  {
    title: '用户',
    key: 'username',
    width: 150,
    render: row =>
      h('div', { class: 'stack-cell' }, [
        h('strong', row.nickname ? `${row.nickname}（${row.username}）` : row.username),
        h('span', row.external_user_id)
      ])
  },
  {
    title: '商品',
    key: 'product_type',
    width: 110,
    render: row => (row.product_type === 'membership' ? '会员套餐' : '字符加油包')
  },
  { title: '字符', key: 'characters', width: 120, render: row => number(row.characters) },
  { title: '金额', key: 'amount_cents', width: 110, render: orderAmount },
  {
    title: '状态',
    key: 'status',
    width: 90,
    render: row => h(NTag, { size: 'small', type: statusType(row.status) }, { default: () => orderStatus(row) })
  },
  { title: '支付方式', key: 'payment_method', width: 110, render: row => paymentLabel(row.payment_method) },
  { title: '创建时间', key: 'created_at', width: 170, render: row => date(row.created_at) },
  { title: '兑换时间', key: 'redeemed_at', width: 170, render: row => date(row.redeemed_at) },
  {
    title: '操作',
    key: 'actions',
    width: 170,
    fixed: 'right',
    render: row =>
      h(
        NSpace,
        { size: 8 },
        {
          default: () => [
            h(NButton, { size: 'small', onClick: () => openDetail(row) }, { default: () => '详情' }),
            h(
              NButton,
              {
                size: 'small',
                type: 'warning',
                secondary: true,
                disabled: row.status !== 'pending' || !canClose(),
                onClick: () => openClose(row)
              },
              { default: () => '关闭订单' }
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
        <p>REVENUE LEDGER</p>
        <h1>订单中心</h1>
        <span>从商品、支付状态到字符发放结果，按订单号形成完整交易视图。</span>
      </div>
      <div class="headline">
        <strong>{{ total }}</strong>
        <span>笔订单</span>
      </div>
    </NCard>
    <NCard :bordered="false">
      <div class="filter-bar">
        <NInput
          v-model:value="filters.keyword"
          clearable
          placeholder="订单号、账号 ID、用户名或昵称"
          style="width: 300px"
          @keyup.enter="
            filters.page = 1;
            load();
          "
        />
        <NSelect
          v-model:value="filters.status"
          clearable
          placeholder="全部状态"
          style="width: 130px"
          :options="[
            { label: '待支付', value: 'pending' },
            { label: '已完成（支付/兑换）', value: 'paid' },
            { label: '已关闭', value: 'closed' },
            { label: '已退款', value: 'refunded' }
          ]"
        />
        <NSelect
          v-model:value="filters.product_type"
          clearable
          placeholder="全部商品"
          style="width: 140px"
          :options="[
            { label: '会员套餐', value: 'membership' },
            { label: '字符加油包', value: 'fuel_pack' }
          ]"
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
      <NDataTable :columns="columns" :data="items" :loading="loading" :scroll-x="1520" size="small" />
      <NPagination
        v-model:page="filters.page"
        :page-size="filters.page_size"
        :item-count="total"
        class="pagination"
        @update:page="load"
      />
    </NCard>
    <NDrawer v-model:show="detailVisible" :width="580">
      <NDrawerContent title="订单详情" closable>
        <NSpin :show="detailLoading">
          <template v-if="detail">
            <div class="order-head">
              <div>
                <span>{{ detail.order.order_no }}</span>
                <h2>{{ detail.order.product_name }}</h2>
              </div>
              <NTag :type="statusType(detail.order.status)">{{ orderStatus(detail.order) }}</NTag>
            </div>
            <NDescriptions bordered :column="2" size="small" label-placement="top">
              <NDescriptionsItem label="用户">
                {{ `${detail.order.nickname || detail.order.username}（${detail.order.username}）` }} ·
                {{ detail.external_user_id }}
              </NDescriptionsItem>
              <NDescriptionsItem label="商品类型">
                {{ detail.order.product_type === 'membership' ? '会员套餐' : '字符加油包' }}
              </NDescriptionsItem>
              <NDescriptionsItem label="字符数">{{ number(detail.order.characters) }}</NDescriptionsItem>
              <NDescriptionsItem label="支付金额">{{ orderAmount(detail.order) }}</NDescriptionsItem>
              <NDescriptionsItem label="支付方式">{{ paymentLabel(detail.order.payment_method) }}</NDescriptionsItem>
              <NDescriptionsItem label="支付单号">{{ detail.payment_no || '-' }}</NDescriptionsItem>
              <NDescriptionsItem v-if="detail.order.redemption_id" label="兑换记录 ID">
                {{ detail.order.redemption_id }}
              </NDescriptionsItem>
              <NDescriptionsItem v-if="detail.order.redeemed_at" label="兑换时间">
                {{ date(detail.order.redeemed_at) }}
              </NDescriptionsItem>
              <NDescriptionsItem label="支付时间">{{ date(detail.order.paid_at) }}</NDescriptionsItem>
              <NDescriptionsItem label="创建时间">{{ date(detail.order.created_at) }}</NDescriptionsItem>
              <NDescriptionsItem label="过期时间">{{ date(detail.expires_at) }}</NDescriptionsItem>
              <NDescriptionsItem label="已发放剩余">{{ number(detail.grant_remaining) }}</NDescriptionsItem>
              <NDescriptionsItem label="额度到期">{{ date(detail.grant_expires_at) }}</NDescriptionsItem>
            </NDescriptions>
          </template>
        </NSpin>
      </NDrawerContent>
    </NDrawer>
    <NModal v-model:show="closeVisible" preset="card" title="关闭待支付订单" style="width: 520px">
      <NAlert type="warning" :bordered="false" class="mb-16px">关闭后订单不能继续支付，该操作会写入审计日志。</NAlert>
      <NForm ref="formRef" :model="closeForm" label-placement="top">
        <NFormItem label="订单">{{ closeTarget?.order_no }}</NFormItem>
        <NFormItem
          label="关闭原因"
          path="reason"
          :rule="{ required: true, min: 4, message: '请填写不少于 4 个字的关闭原因' }"
        >
          <NInput v-model:value="closeForm.reason" type="textarea" :rows="3" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="closeVisible = false">取消</NButton>
          <NButton type="warning" :loading="saving" @click="closeOrder">确认关闭</NButton>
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
.headline {
  text-align: right;
}
.headline strong {
  display: block;
  font-size: 26px;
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
.order-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 18px;
}
.order-head h2 {
  margin: 4px 0 0;
  font-size: 21px;
}
.order-head span {
  color: var(--n-text-color-3);
  font-size: 10px;
}
</style>

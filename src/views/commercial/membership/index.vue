<script setup lang="ts">
// Route domain: commercial.
import { computed, h, reactive, ref, watch } from 'vue';
import type { DataTableColumns, FormInst } from 'naive-ui';
import { NButton, NSpace, NTag } from 'naive-ui';
import {
  fetchAdjustUserQuota,
  fetchAdminSummary,
  fetchCreateRedemptionCode,
  fetchDisableRedemptionCode,
  fetchFuelPacks,
  fetchMembershipOrders,
  fetchMembershipPlans,
  fetchQuotaUsers,
  fetchRedemptionCodes,
  fetchUpdateFuelPack,
  fetchUpdateMembershipPlan
} from '@/service/api';
import { useAuthStore } from '@/store/modules/auth';

defineOptions({ name: 'Membership' });

const authStore = useAuthStore();
const activeTab = ref('plans');
const summary = ref<Api.Admin.DashboardSummary | null>(null);
const plans = ref<Api.Admin.MembershipPlan[]>([]);
const fuelPacks = ref<Api.Admin.FuelPack[]>([]);
const users = ref<Api.Admin.QuotaUserItem[]>([]);
const orders = ref<Api.Admin.OrderItem[]>([]);
const redemptionCodes = ref<Api.Admin.RedemptionCode[]>([]);
const redemptionTotal = ref(0);
const redemptionLoading = ref(false);
const redemptionPagination = reactive({ page: 1, page_size: 20 });
let redemptionRequestId = 0;
const usersTotal = ref(0);
const ordersTotal = ref(0);
const usersLoading = ref(false);
const ordersLoading = ref(false);
const catalogLoading = ref(false);
const canWriteCatalog = computed(() => authStore.userInfo.buttons.includes('membership:write'));
const canAdjustQuota = computed(() => authStore.userInfo.buttons.includes('quota:adjust'));

const userFilters = reactive({ page: 1, page_size: 20, keyword: '', plan_code: '', status: 0 });
const orderFilters = reactive({ page: 1, page_size: 20, keyword: '', status: '', product_type: '' });

const planModalVisible = ref(false);
const planFormRef = ref<FormInst | null>(null);
const editingPlanCode = ref('');
const planForm = reactive({
  name: '',
  description: '',
  monthly_price_cents: 0,
  yearly_price_cents: 0,
  monthly_chars: 0,
  yearly_chars: 0,
  monthly_purchase_url: '',
  yearly_purchase_url: '',
  generation_concurrency: 1,
  generation_starts_per_minute: 2,
  generation_priority: 3,
  max_collaborators: 5,
  storage_quota_mb: 2048,
  max_file_versions: 15,
  max_upload_file_mb: 50,
  featuresText: '',
  badge: '',
  is_recommended: false,
  status: 1
});

const fuelModalVisible = ref(false);
const fuelFormRef = ref<FormInst | null>(null);
const editingFuelCode = ref('');
const fuelForm = reactive({
  purchase_url: '',
  name: '',
  description: '',
  characters: 0,
  price_cents: 0,
  validity_days: 365,
  badge: '',
  status: 1
});

const adjustModalVisible = ref(false);
const adjustFormRef = ref<FormInst | null>(null);
const adjustingUser = ref<Api.Admin.QuotaUserItem | null>(null);
const adjustForm = reactive({ change_chars: 0, reason: '' });
const saving = ref(false);
const redemptionModalVisible = ref(false);
const redemptionFormRef = ref<FormInst | null>(null);
const redemptionForm = reactive<Api.Admin.RedemptionCodeParams>({
  code: '',
  description: '',
  characters: 0,
  plan_code: '',
  billing_cycle: '',
  validity_days: 365,
  max_redemptions: 1,
  expires_at: ''
});

const overviewItems = computed(() => [
  { label: '有效会员', value: summary.value?.active_memberships || 0, icon: 'mdi:card-account-details-star-outline' },
  { label: '待支付订单', value: summary.value?.pending_orders || 0, icon: 'mdi:receipt-text-clock-outline' },
  { label: '已消耗字符', value: summary.value?.characters_consumed || 0, icon: 'mdi:text-box-check-outline' },
  { label: '未消耗字符', value: summary.value?.characters_remaining || 0, icon: 'mdi:database-clock-outline' }
]);

function formatNumber(value: number) {
  return new Intl.NumberFormat('zh-CN').format(value || 0);
}
function formatMoney(cents: number) {
  return `¥${(cents / 100).toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`;
}
function formatBytesShort(bytes: number) {
  const n = Number(bytes || 0);
  if (n >= 1024 ** 3) {
    const gb = n / 1024 ** 3;
    return `${Number.isInteger(gb) ? gb : gb.toFixed(1)} GB`;
  }
  return `${Math.round(n / 1024 ** 2)} MB`;
}
function formatDate(value: string) {
  return value ? new Date(value).toLocaleString('zh-CN') : '-';
}
function productLabel(type: string) {
  return type === 'membership' ? '会员套餐' : '字符加油包';
}

async function loadSummary() {
  const { data } = await fetchAdminSummary();
  if (data) summary.value = data;
}
async function loadCatalog() {
  catalogLoading.value = true;
  const [planResult, fuelResult] = await Promise.all([fetchMembershipPlans(), fetchFuelPacks()]);
  if (planResult.data) plans.value = planResult.data;
  if (fuelResult.data) fuelPacks.value = fuelResult.data;
  catalogLoading.value = false;
}
async function loadUsers() {
  usersLoading.value = true;
  const { data } = await fetchQuotaUsers({
    ...userFilters,
    plan_code: userFilters.plan_code || undefined,
    keyword: userFilters.keyword || undefined,
    status: userFilters.status || undefined
  });
  if (data) {
    users.value = data.items;
    usersTotal.value = data.total;
  }
  usersLoading.value = false;
}
async function loadOrders() {
  ordersLoading.value = true;
  const { data } = await fetchMembershipOrders({
    ...orderFilters,
    keyword: orderFilters.keyword || undefined,
    status: orderFilters.status || undefined,
    product_type: orderFilters.product_type || undefined
  });
  if (data) {
    orders.value = data.items;
    ordersTotal.value = data.total;
  }
  ordersLoading.value = false;
}
async function loadRedemptionCodes() {
  const requestId = ++redemptionRequestId;
  redemptionLoading.value = true;
  try {
    const { data } = await fetchRedemptionCodes({ ...redemptionPagination });
    if (data && requestId === redemptionRequestId) {
      redemptionCodes.value = data.items;
      redemptionTotal.value = data.total;
    }
  } finally {
    if (requestId === redemptionRequestId) redemptionLoading.value = false;
  }
}
function changeRedemptionPageSize(size: number) {
  redemptionPagination.page_size = size;
  redemptionPagination.page = 1;
  void loadRedemptionCodes();
}
function openRedemptionEditor() {
  Object.assign(redemptionForm, {
    code: '',
    description: '',
    characters: 0,
    plan_code: '',
    billing_cycle: '',
    validity_days: 365,
    max_redemptions: 1,
    expires_at: ''
  });
  redemptionModalVisible.value = true;
}
async function saveRedemptionCode() {
  await redemptionFormRef.value?.validate();
  saving.value = true;
  const { error } = await fetchCreateRedemptionCode({
    ...redemptionForm,
    characters: Number(redemptionForm.characters),
    validity_days: Number(redemptionForm.validity_days),
    max_redemptions: Number(redemptionForm.max_redemptions),
    plan_code: redemptionForm.plan_code || undefined,
    billing_cycle: redemptionForm.billing_cycle || undefined,
    expires_at: redemptionForm.expires_at || undefined
  });
  saving.value = false;
  if (!error) {
    window.$message?.success('兑换码已创建');
    redemptionModalVisible.value = false;
    redemptionPagination.page = 1;
    await loadRedemptionCodes();
  }
}
async function disableRedemptionCode(code: string) {
  const { error } = await fetchDisableRedemptionCode(code);
  if (!error) {
    window.$message?.success('兑换码已停用');
    await loadRedemptionCodes();
  }
}

function openPlanEditor(row: Api.Admin.MembershipPlan) {
  editingPlanCode.value = row.code;
  Object.assign(planForm, {
    ...row,
    storage_quota_mb: Math.max(100, Math.round((row.storage_quota_bytes || 200 * 1024 * 1024) / (1024 * 1024))),
    max_file_versions: row.max_file_versions || 15,
    max_upload_file_mb: Math.max(5, Math.round((row.max_upload_file_bytes || 50 * 1024 * 1024) / (1024 * 1024))),
    featuresText: row.features.join('\n')
  });
  planModalVisible.value = true;
}
async function savePlan() {
  await planFormRef.value?.validate();
  saving.value = true;
  const { error } = await fetchUpdateMembershipPlan(editingPlanCode.value, {
    name: planForm.name,
    description: planForm.description,
    monthly_price_cents: Number(planForm.monthly_price_cents),
    yearly_price_cents: Number(planForm.yearly_price_cents),
    monthly_chars: Number(planForm.monthly_chars),
    yearly_chars: Number(planForm.yearly_chars),
    monthly_purchase_url: planForm.monthly_purchase_url.trim(),
    yearly_purchase_url: planForm.yearly_purchase_url.trim(),
    generation_concurrency: Number(planForm.generation_concurrency),
    generation_starts_per_minute: Number(planForm.generation_starts_per_minute),
    generation_priority: Number(planForm.generation_priority),
    max_collaborators: Number(planForm.max_collaborators),
    storage_quota_bytes: Math.round(Number(planForm.storage_quota_mb) * 1024 * 1024),
    max_file_versions: Number(planForm.max_file_versions),
    max_upload_file_bytes: Math.round(Number(planForm.max_upload_file_mb) * 1024 * 1024),
    features: planForm.featuresText
      .split('\n')
      .map(item => item.trim())
      .filter(Boolean),
    badge: planForm.badge,
    is_recommended: planForm.is_recommended,
    status: planForm.status
  });
  saving.value = false;
  if (!error) {
    window.$message?.success('套餐配置已更新');
    planModalVisible.value = false;
    await loadCatalog();
  }
}

function openFuelEditor(row: Api.Admin.FuelPack) {
  editingFuelCode.value = row.code;
  Object.assign(fuelForm, row);
  fuelModalVisible.value = true;
}
async function saveFuel() {
  await fuelFormRef.value?.validate();
  saving.value = true;
  const { error } = await fetchUpdateFuelPack(editingFuelCode.value, {
    purchase_url: fuelForm.purchase_url.trim(),
    name: fuelForm.name,
    description: fuelForm.description,
    characters: Number(fuelForm.characters),
    price_cents: Number(fuelForm.price_cents),
    validity_days: Number(fuelForm.validity_days),
    badge: fuelForm.badge,
    status: fuelForm.status
  });
  saving.value = false;
  if (!error) {
    window.$message?.success('加油包配置已更新');
    fuelModalVisible.value = false;
    await loadCatalog();
  }
}

function openAdjust(row: Api.Admin.QuotaUserItem) {
  adjustingUser.value = row;
  adjustForm.change_chars = 0;
  adjustForm.reason = '';
  adjustModalVisible.value = true;
}
async function saveAdjustment() {
  await adjustFormRef.value?.validate();
  if (!adjustingUser.value) return;
  saving.value = true;
  const { error } = await fetchAdjustUserQuota(adjustingUser.value.id, {
    change_chars: Number(adjustForm.change_chars),
    reason: adjustForm.reason.trim()
  });
  saving.value = false;
  if (!error) {
    window.$message?.success('字符额度已调整并写入审计日志');
    adjustModalVisible.value = false;
    await Promise.all([loadUsers(), loadSummary()]);
  }
}

const planColumns: DataTableColumns<Api.Admin.MembershipPlan> = [
  {
    title: '套餐',
    key: 'name',
    render: row => h('div', { class: 'name-cell' }, [h('strong', row.name), h('span', row.code)])
  },
  {
    title: '月付',
    key: 'monthly_price_cents',
    render: row => `${formatMoney(row.monthly_price_cents)} / ${formatNumber(row.monthly_chars)} 字符`
  },
  {
    title: '年付',
    key: 'yearly_price_cents',
    render: row => `${formatMoney(row.yearly_price_cents)} / ${formatNumber(row.yearly_chars)} 字符`
  },
  {
    title: '执行与资源配额',
    key: 'generation_concurrency',
    render: row =>
      `${row.generation_concurrency} 并发 · 优先级 ${row.generation_priority} · 协作 ${row.max_collaborators} 人 · 存储 ${formatBytesShort(row.storage_quota_bytes)} · ${row.max_file_versions} 版本 · 单文件 ${formatBytesShort(row.max_upload_file_bytes)}`
  },
  {
    title: '状态',
    key: 'status',
    width: 90,
    render: row =>
      h(
        NTag,
        { size: 'small', type: row.status === 1 ? 'success' : 'default' },
        { default: () => (row.status === 1 ? '上架' : '下架') }
      )
  },
  { title: '更新', key: 'updated_at', width: 170, render: row => formatDate(row.updated_at) },
  {
    title: '操作',
    key: 'action',
    width: 90,
    render: row =>
      h(
        NButton,
        { size: 'small', disabled: !canWriteCatalog.value, onClick: () => openPlanEditor(row) },
        { default: () => '编辑' }
      )
  }
];

const fuelColumns: DataTableColumns<Api.Admin.FuelPack> = [
  {
    title: '加油包',
    key: 'name',
    render: row => h('div', { class: 'name-cell' }, [h('strong', row.name), h('span', row.code)])
  },
  { title: '字符', key: 'characters', render: row => formatNumber(row.characters) },
  { title: '价格', key: 'price_cents', render: row => formatMoney(row.price_cents) },
  { title: '有效期', key: 'validity_days', render: row => `${row.validity_days} 天` },
  {
    title: '状态',
    key: 'status',
    width: 90,
    render: row =>
      h(
        NTag,
        { size: 'small', type: row.status === 1 ? 'success' : 'default' },
        { default: () => (row.status === 1 ? '上架' : '下架') }
      )
  },
  {
    title: '操作',
    key: 'action',
    width: 90,
    render: row =>
      h(
        NButton,
        { size: 'small', disabled: !canWriteCatalog.value, onClick: () => openFuelEditor(row) },
        { default: () => '编辑' }
      )
  }
];

const userColumns: DataTableColumns<Api.Admin.QuotaUserItem> = [
  {
    title: '用户',
    key: 'username',
    render: row =>
      h('div', { class: 'name-cell' }, [
        h('strong', row.nickname || row.username),
        h('span', `${row.username} · ${row.user_id}`)
      ])
  },
  {
    title: '套餐',
    key: 'plan_name',
    width: 110,
    render: row => h(NTag, { size: 'small', bordered: false }, { default: () => row.plan_name })
  },
  { title: '可用字符', key: 'balance', render: row => formatNumber(row.balance) },
  {
    title: '会员 / 加油包',
    key: 'breakdown',
    render: row => `${formatNumber(row.membership_remaining)} / ${formatNumber(row.fuel_pack_remaining)}`
  },
  { title: '累计消耗', key: 'total_consumed', render: row => formatNumber(row.total_consumed) },
  { title: '注册时间', key: 'created_at', width: 170, render: row => formatDate(row.created_at) },
  {
    title: '操作',
    key: 'action',
    width: 100,
    render: row =>
      h(
        NButton,
        {
          size: 'small',
          type: 'primary',
          secondary: true,
          disabled: !canAdjustQuota.value,
          onClick: () => openAdjust(row)
        },
        { default: () => '调整额度' }
      )
  }
];

const orderColumns: DataTableColumns<Api.Admin.OrderItem> = [
  { title: '订单号', key: 'order_no', width: 230, ellipsis: { tooltip: true } },
  {
    title: '用户',
    key: 'username',
    render: row => (row.nickname ? `${row.nickname} (${row.username})` : row.username)
  },
  {
    title: '商品',
    key: 'product_name',
    render: row =>
      h('div', { class: 'name-cell' }, [h('strong', row.product_name), h('span', productLabel(row.product_type))])
  },
  { title: '字符', key: 'characters', render: row => formatNumber(row.characters) },
  { title: '金额', key: 'amount_cents', render: row => formatMoney(row.amount_cents) },
  {
    title: '状态',
    key: 'status',
    width: 90,
    render: row =>
      h(
        NTag,
        {
          size: 'small',
          type:
            ({ paid: 'success', pending: 'warning', closed: 'default', refunded: 'error' } as const)[row.status] ||
            'default'
        },
        {
          default: () =>
            row.payment_method === 'redemption' && row.status === 'paid'
              ? '已兑换'
              : ({ paid: '已支付', pending: '待支付', closed: '已关闭', refunded: '已退款' } as Record<string, string>)[
                  row.status
                ] || row.status
        }
      )
  },
  { title: '创建时间', key: 'created_at', width: 170, render: row => formatDate(row.created_at) }
];
const redemptionColumns: DataTableColumns<Api.Admin.RedemptionCode> = [
  { title: '兑换码', key: 'code', render: row => h('strong', row.code) },
  {
    title: '权益',
    key: 'reward',
    render: row =>
      row.plan_code
        ? `${plans.value.find(plan => plan.code === row.plan_code)?.name || row.plan_code} · ${row.billing_cycle === 'yearly' ? '年付' : '月付'}`
        : `${formatNumber(row.characters)} 字符`
  },
  { title: '使用次数', key: 'uses', render: row => `${row.redeemed_count} / ${row.max_redemptions}` },
  {
    title: '有效期',
    key: 'validity_days',
    render: row => `${row.validity_days} 天${row.expires_at ? ` · ${formatDate(row.expires_at)}` : ''}`
  },
  {
    title: '状态',
    key: 'status',
    render: row =>
      h(
        NTag,
        { size: 'small', type: row.status === 1 && row.redeemed_count < row.max_redemptions ? 'success' : 'default' },
        { default: () => (row.status === 1 && row.redeemed_count < row.max_redemptions ? '可用' : '已停用/用尽') }
      )
  },
  {
    title: '操作',
    key: 'action',
    width: 90,
    render: row =>
      h(
        NButton,
        {
          size: 'small',
          disabled: row.status !== 1 || !canWriteCatalog.value,
          onClick: () => disableRedemptionCode(row.code)
        },
        { default: () => '停用' }
      )
  }
];

watch(activeTab, tab => {
  if (tab === 'redemption') void loadRedemptionCodes();
});
Promise.all([loadSummary(), loadCatalog(), loadUsers(), loadOrders()]);
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="membership-header">
      <div class="header-row">
        <div>
          <p>MEMBERSHIP OPERATIONS</p>
          <h1>会员运营</h1>
          <span>配置商品、查看订单，并通过审计操作调整用户字符。</span>
        </div>
        <div class="summary-strip">
          <div v-for="item in overviewItems" :key="item.label">
            <SvgIcon :icon="item.icon" />
            <span>{{ item.label }}</span>
            <strong>{{ formatNumber(item.value) }}</strong>
          </div>
        </div>
      </div>
    </NCard>

    <NCard :bordered="false" class="content-card">
      <NTabs v-model:value="activeTab" type="line" animated>
        <NTabPane name="plans" tab="会员套餐">
          <NDataTable :columns="planColumns" :data="plans" :loading="catalogLoading" size="small" :scroll-x="1000" />
        </NTabPane>
        <NTabPane name="fuel" tab="字符加油包">
          <NDataTable :columns="fuelColumns" :data="fuelPacks" :loading="catalogLoading" size="small" />
        </NTabPane>
        <NTabPane name="users" tab="用户额度">
          <NSpace class="filter-bar" wrap>
            <NInput
              v-model:value="userFilters.keyword"
              clearable
              placeholder="用户名、昵称或用户 ID"
              style="width: 240px"
              @keyup.enter="
                userFilters.page = 1;
                loadUsers();
              "
            />
            <NSelect
              v-model:value="userFilters.plan_code"
              clearable
              placeholder="全部套餐"
              style="width: 150px"
              :options="[{ label: '体验版', value: 'trial' }, ...plans.map(p => ({ label: p.name, value: p.code }))]"
            />
            <NButton
              type="primary"
              @click="
                userFilters.page = 1;
                loadUsers();
              "
            >
              查询
            </NButton>
          </NSpace>
          <NDataTable :columns="userColumns" :data="users" :loading="usersLoading" size="small" :scroll-x="1150" />
          <NPagination
            v-model:page="userFilters.page"
            :page-size="userFilters.page_size"
            :item-count="usersTotal"
            class="pagination"
            @update:page="loadUsers"
          />
        </NTabPane>
        <NTabPane name="orders" tab="会员订单">
          <NSpace class="filter-bar" wrap>
            <NInput
              v-model:value="orderFilters.keyword"
              clearable
              placeholder="订单号、用户名或昵称"
              style="width: 240px"
              @keyup.enter="
                orderFilters.page = 1;
                loadOrders();
              "
            />
            <NSelect
              v-model:value="orderFilters.status"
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
              v-model:value="orderFilters.product_type"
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
                orderFilters.page = 1;
                loadOrders();
              "
            >
              查询
            </NButton>
          </NSpace>
          <NDataTable :columns="orderColumns" :data="orders" :loading="ordersLoading" size="small" :scroll-x="1150" />
          <NPagination
            v-model:page="orderFilters.page"
            :page-size="orderFilters.page_size"
            :item-count="ordersTotal"
            class="pagination"
            @update:page="loadOrders"
          />
        </NTabPane>
        <NTabPane name="redemption" tab="兑换码">
          <NSpace justify="space-between" align="center" class="filter-bar">
            <span>可创建字符兑换码或会员权益兑换码，兑换码由用户在前端会员中心兑换。</span>
            <NButton type="primary" :disabled="!canWriteCatalog" @click="openRedemptionEditor">创建兑换码</NButton>
          </NSpace>
          <NDataTable
            :columns="redemptionColumns"
            :data="redemptionCodes"
            :loading="redemptionLoading"
            :row-key="(row: Api.Admin.RedemptionCode) => row.code"
            size="small"
            :scroll-x="1000"
          />
          <NSpace justify="space-between" align="center" class="pagination">
            <span>共 {{ formatNumber(redemptionTotal) }} 个兑换码</span>
            <NPagination
              v-model:page="redemptionPagination.page"
              :page-size="redemptionPagination.page_size"
              :item-count="redemptionTotal"
              :page-sizes="[20, 50, 100]"
              show-size-picker
              :disabled="redemptionLoading"
              @update:page="loadRedemptionCodes"
              @update:page-size="changeRedemptionPageSize"
            />
          </NSpace>
        </NTabPane>
      </NTabs>
    </NCard>

    <NModal v-model:show="planModalVisible" preset="card" title="编辑会员套餐" style="width: 680px">
      <NForm ref="planFormRef" :model="planForm" label-placement="left" label-width="110">
        <NGrid cols="2" :x-gap="16">
          <NGi>
            <NFormItem label="套餐名称" path="name" :rule="{ required: true, message: '请输入套餐名称' }">
              <NInput v-model:value="planForm.name" />
            </NFormItem>
          </NGi>
          <NGi>
            <NFormItem label="状态">
              <NSwitch v-model:value="planForm.status" :checked-value="1" :unchecked-value="0" />
            </NFormItem>
          </NGi>
        </NGrid>
        <NFormItem label="说明"><NInput v-model:value="planForm.description" /></NFormItem>
        <NGrid cols="2" :x-gap="16">
          <NGi>
            <NFormItem label="月付价格（分）">
              <NInputNumber v-model:value="planForm.monthly_price_cents" :min="0" />
            </NFormItem>
          </NGi>
          <NGi>
            <NFormItem label="月付字符"><NInputNumber v-model:value="planForm.monthly_chars" :min="1" /></NFormItem>
          </NGi>
          <NGi>
            <NFormItem label="年付价格（分）">
              <NInputNumber v-model:value="planForm.yearly_price_cents" :min="0" />
            </NFormItem>
          </NGi>
          <NGi>
            <NFormItem label="年付字符"><NInputNumber v-model:value="planForm.yearly_chars" :min="1" /></NFormItem>
          </NGi>
        </NGrid>
        <NGrid cols="2" :x-gap="16">
          <NGi>
            <NFormItem label="初稿并发">
              <NInputNumber v-model:value="planForm.generation_concurrency" :min="1" :max="20" />
            </NFormItem>
          </NGi>
          <NGi>
            <NFormItem label="每分钟启动">
              <NInputNumber v-model:value="planForm.generation_starts_per_minute" :min="1" :max="120" />
            </NFormItem>
          </NGi>
          <NGi>
            <NFormItem label="优先级">
              <NInputNumber v-model:value="planForm.generation_priority" :min="1" :max="4" />
            </NFormItem>
          </NGi>
          <NGi>
            <NFormItem label="单文档协作上限">
              <NInputNumber v-model:value="planForm.max_collaborators" :min="1" :max="200" />
            </NFormItem>
          </NGi>
          <NGi>
            <NFormItem label="云端存储(MB)">
              <NInputNumber v-model:value="planForm.storage_quota_mb" :min="100" :max="1048576" />
            </NFormItem>
          </NGi>
          <NGi>
            <NFormItem label="历史版本留存">
              <NInputNumber v-model:value="planForm.max_file_versions" :min="1" :max="500" />
            </NFormItem>
          </NGi>
          <NGi>
            <NFormItem label="单文件上限(MB)">
              <NInputNumber v-model:value="planForm.max_upload_file_mb" :min="5" :max="1024" />
            </NFormItem>
          </NGi>
        </NGrid>
        <p class="text-12px mb-16px">
          优先级 1 最高、4 最低；体验版默认单文档协作 2 人、存储 200 MB、历史版本 5 个、单文件 20 MB。
        </p>
        <NFormItem label="月付购买链接">
          <NInput v-model:value="planForm.monthly_purchase_url" placeholder="月付兑换码商品链接，留空暂停购买" />
        </NFormItem>
        <NFormItem label="年付购买链接">
          <NInput v-model:value="planForm.yearly_purchase_url" placeholder="年付兑换码商品链接，留空暂停购买" />
        </NFormItem>
        <p class="text-12px mb-16px">
          用户在商品页付款并获取兑换码，返回网站兑换后权益到账。请分别配置月付与年付商品。
        </p>
        <NFormItem label="权益列表">
          <NInput v-model:value="planForm.featuresText" type="textarea" :rows="5" placeholder="每行一项权益" />
        </NFormItem>
        <NGrid cols="2" :x-gap="16">
          <NGi>
            <NFormItem label="角标"><NInput v-model:value="planForm.badge" /></NFormItem>
          </NGi>
          <NGi>
            <NFormItem label="推荐套餐"><NSwitch v-model:value="planForm.is_recommended" /></NFormItem>
          </NGi>
        </NGrid>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="planModalVisible = false">取消</NButton>
          <NButton type="primary" :loading="saving" @click="savePlan">保存配置</NButton>
        </NSpace>
      </template>
    </NModal>

    <NModal v-model:show="fuelModalVisible" preset="card" title="编辑字符加油包" style="width: 600px">
      <NForm ref="fuelFormRef" :model="fuelForm" label-placement="left" label-width="110">
        <NFormItem label="名称" path="name" :rule="{ required: true, message: '请输入名称' }">
          <NInput v-model:value="fuelForm.name" />
        </NFormItem>
        <NFormItem label="说明"><NInput v-model:value="fuelForm.description" /></NFormItem>
        <NGrid cols="2" :x-gap="16">
          <NGi>
            <NFormItem label="字符数"><NInputNumber v-model:value="fuelForm.characters" :min="1" /></NFormItem>
          </NGi>
          <NGi>
            <NFormItem label="价格（分）"><NInputNumber v-model:value="fuelForm.price_cents" :min="1" /></NFormItem>
          </NGi>
          <NGi>
            <NFormItem label="有效天数"><NInputNumber v-model:value="fuelForm.validity_days" :min="1" /></NFormItem>
          </NGi>
          <NGi>
            <NFormItem label="上架">
              <NSwitch v-model:value="fuelForm.status" :checked-value="1" :unchecked-value="0" />
            </NFormItem>
          </NGi>
        </NGrid>
        <NFormItem label="购买链接">
          <NInput v-model:value="fuelForm.purchase_url" placeholder="该字数包的兑换码商品链接，留空暂停购买" />
        </NFormItem>
        <NFormItem label="角标"><NInput v-model:value="fuelForm.badge" /></NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="fuelModalVisible = false">取消</NButton>
          <NButton type="primary" :loading="saving" @click="saveFuel">保存配置</NButton>
        </NSpace>
      </template>
    </NModal>

    <NModal v-model:show="adjustModalVisible" preset="card" title="调整用户字符额度" style="width: 520px">
      <NAlert type="warning" :bordered="false" class="mb-16px">
        该操作会立即改变余额并写入管理员审计日志。负数表示扣减。
      </NAlert>
      <NDescriptions :column="1" size="small" class="mb-16px">
        <NDescriptionsItem label="用户">
          {{ adjustingUser?.nickname || adjustingUser?.username }}（{{ adjustingUser?.username }}）
        </NDescriptionsItem>
        <NDescriptionsItem label="当前余额">{{ formatNumber(adjustingUser?.balance || 0) }} 字符</NDescriptionsItem>
      </NDescriptions>
      <NForm ref="adjustFormRef" :model="adjustForm" label-placement="left" label-width="90">
        <NFormItem
          label="变动字符"
          path="change_chars"
          :rule="{ validator: (_r, v) => v !== 0, message: '调整字符数不能为 0' }"
        >
          <NInputNumber v-model:value="adjustForm.change_chars" :min="-10000000" :max="10000000" />
        </NFormItem>
        <NFormItem
          label="调整原因"
          path="reason"
          :rule="{ required: true, min: 4, message: '请填写不少于 4 个字的原因' }"
        >
          <NInput
            v-model:value="adjustForm.reason"
            type="textarea"
            :rows="3"
            placeholder="例如：客服核实生成失败，补偿字符"
          />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="adjustModalVisible = false">取消</NButton>
          <NButton type="primary" :loading="saving" @click="saveAdjustment">确认调整</NButton>
        </NSpace>
      </template>
    </NModal>
    <NModal v-model:show="redemptionModalVisible" preset="card" title="创建权益兑换码" style="width: 620px">
      <NForm ref="redemptionFormRef" :model="redemptionForm" label-placement="left" label-width="110">
        <NFormItem label="兑换码"><NInput v-model:value="redemptionForm.code" placeholder="留空自动生成" /></NFormItem>
        <NFormItem label="说明">
          <NInput v-model:value="redemptionForm.description" placeholder="例如：秋季活动赠送" />
        </NFormItem>
        <NGrid cols="2" :x-gap="16">
          <NGi>
            <NFormItem label="字符数"><NInputNumber v-model:value="redemptionForm.characters" :min="0" /></NFormItem>
          </NGi>
          <NGi>
            <NFormItem label="使用次数">
              <NInputNumber v-model:value="redemptionForm.max_redemptions" :min="1" />
            </NFormItem>
          </NGi>
          <NGi>
            <NFormItem label="权益有效天数">
              <NInputNumber v-model:value="redemptionForm.validity_days" :min="1" />
            </NFormItem>
          </NGi>
          <NGi>
            <NFormItem label="会员套餐">
              <NSelect
                v-model:value="redemptionForm.plan_code"
                clearable
                placeholder="不绑定会员"
                :options="plans.map(plan => ({ label: plan.name, value: plan.code }))"
              />
            </NFormItem>
          </NGi>
          <NGi>
            <NFormItem label="会员周期">
              <NSelect
                v-model:value="redemptionForm.billing_cycle"
                clearable
                placeholder="选择套餐后设置"
                :options="[
                  { label: '月付', value: 'monthly' },
                  { label: '年付', value: 'yearly' }
                ]"
              />
            </NFormItem>
          </NGi>
        </NGrid>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="redemptionModalVisible = false">取消</NButton>
          <NButton type="primary" :loading="saving" @click="saveRedemptionCode">创建并生成</NButton>
        </NSpace>
      </template>
    </NModal>
  </NSpace>
</template>

<style scoped>
.membership-header :deep(.n-card__content) {
  padding: 22px 24px;
}
.header-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 28px;
}
.header-row p {
  margin: 0 0 4px;
  color: rgb(var(--primary-500-color));
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.16em;
}
.header-row h1 {
  margin: 0;
  font-size: 24px;
}
.header-row > div > span {
  display: block;
  margin-top: 6px;
  color: var(--n-text-color-3);
  font-size: 12px;
}
.summary-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(110px, 1fr));
  border: 1px solid var(--n-border-color);
  border-radius: 10px;
  overflow: hidden;
}
.summary-strip div {
  min-width: 120px;
  padding: 10px 14px;
  border-right: 1px solid var(--n-border-color);
}
.summary-strip div:last-child {
  border-right: 0;
}
.summary-strip svg {
  color: rgb(var(--primary-500-color));
}
.summary-strip span {
  display: block;
  margin: 3px 0;
  color: var(--n-text-color-3);
  font-size: 9px;
}
.summary-strip strong {
  font-size: 15px;
  font-variant-numeric: tabular-nums;
}
.content-card :deep(.n-card__content) {
  padding-top: 8px;
}
.filter-bar {
  margin-bottom: 14px;
}
.pagination {
  margin-top: 16px;
  justify-content: flex-end;
}
:deep(.name-cell) {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
:deep(.name-cell strong) {
  font-size: 12px;
}
:deep(.name-cell span) {
  color: var(--n-text-color-3);
  font-size: 10px;
}
@media (max-width: 1000px) {
  .header-row {
    align-items: flex-start;
    flex-direction: column;
  }
  .summary-strip {
    width: 100%;
    grid-template-columns: repeat(2, 1fr);
  }
  .summary-strip div:nth-child(2) {
    border-right: 0;
  }
  .summary-strip div:nth-child(-n + 2) {
    border-bottom: 1px solid var(--n-border-color);
  }
}
</style>

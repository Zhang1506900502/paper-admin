<script setup lang="ts">
import { computed, h, reactive, ref } from 'vue';
import type { DataTableColumns, FormInst, FormRules } from 'naive-ui';
import { NButton, NSpace, NTag } from 'naive-ui';
import CodingLedgerDrawer from '@/components/coding/CodingLedgerDrawer.vue';
import CodingQuotaModal from '@/components/coding/CodingQuotaModal.vue';
import type { CodingTargetUser } from '@/components/coding/CodingQuotaModal.vue';
import {
  fetchAdminUserDetail,
  fetchAdminUsers,
  fetchCharacterLedger,
  fetchCreateAdminUser,
  fetchGrantAdminUserMembership,
  fetchMembershipPlans,
  fetchUpdateAdminUserStatus
} from '@/service/api';
import { useAuthStore } from '@/store/modules/auth';

defineOptions({ name: 'Users' });

const authStore = useAuthStore();
const loading = ref(false);
const detailLoading = ref(false);
const saving = ref(false);
const creating = ref(false);
const createVisible = ref(false);
const createFormRef = ref<FormInst | null>(null);
const defaultCreateForm = (): Api.Admin.CreateUserParams => ({
  username: '',
  password: '',
  nickname: '',
  email: '',
  phone: '',
  status: 1,
  initial_characters: 10000,
  reason: ''
});
const createForm = reactive(defaultCreateForm());
const canCreateUser = computed(() => authStore.userInfo.buttons.includes('user:create'));
const createRules: FormRules = {
  username: [
    {
      required: true,
      validator: (_rule, value: string) => {
        const username = value.trim();
        const chars = [...username];
        const hasInvalidChar = chars.some(ch => {
          const code = ch.charCodeAt(0);
          return /\s/u.test(ch) || code <= 0x1f || code === 0x7f;
        });
        return chars.length >= 3 && chars.length <= 50 && !hasInvalidChar
          ? true
          : new Error('登录账号须为 3 至 50 个字符，且不能包含空白字符');
      },
      trigger: ['blur', 'input']
    }
  ],
  password: [
    {
      required: true,
      validator: (_rule, value: string) =>
        [...value].length >= 6 && new TextEncoder().encode(value).length <= 72 && Boolean(value.trim())
          ? true
          : new Error('初始密码至少 6 个字符，且不能超过 72 字节'),
      trigger: ['blur', 'input']
    }
  ],
  email: [
    {
      validator: (_rule, value: string) =>
        !value.trim() || /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/u.test(value.trim())
          ? true
          : new Error('请输入有效的邮箱地址'),
      trigger: 'blur'
    }
  ],
  initial_characters: [
    {
      required: true,
      type: 'number',
      validator: (_rule, value: number | null) =>
        value !== null && Number.isInteger(value) && value >= 0 && value <= 10000000
          ? true
          : new Error('初始字符须为 0 至 1000 万之间的整数'),
      trigger: ['blur', 'change']
    }
  ],
  reason: [
    {
      required: true,
      validator: (_rule, value: string) =>
        [...value.trim()].length >= 4 && [...value.trim()].length <= 500
          ? true
          : new Error('请填写 4 至 500 个字的创建原因'),
      trigger: ['blur', 'input']
    }
  ]
};
const users = ref<Api.Admin.UserListItem[]>([]);
const total = ref(0);
const plans = ref<Api.Admin.MembershipPlan[]>([]);
const detailVisible = ref(false);
const detail = ref<Api.Admin.UserDetail | null>(null);
const statusVisible = ref(false);
const statusFormRef = ref<FormInst | null>(null);
const statusTarget = ref<Api.Admin.UserListItem | null>(null);
const statusForm = reactive({ status: 0, reason: '' });
const membershipVisible = ref(false);
const membershipFormRef = ref<FormInst | null>(null);
const membershipTarget = ref<Api.Admin.UserListItem | null>(null);
const membershipForm = reactive<Api.Admin.GrantUserMembershipParams>({
  plan_code: '',
  billing_cycle: 'monthly',
  reason: ''
});
const filters = reactive({ page: 1, page_size: 20, keyword: '', status: -1, plan_code: '' });
const ledgerVisible = ref(false);
const ledgerLoading = ref(false);
const ledgerTarget = ref<Api.Admin.UserListItem | null>(null);
const ledgerItems = ref<Api.Admin.CharacterLedgerItem[]>([]);
const ledgerTotal = ref(0);
const ledgerPage = ref(1);
let ledgerRequest = 0;
const canReadCharacters = computed(() => authStore.userInfo.buttons.includes('character:read'));
const canAdjustQuota = computed(() => authStore.userInfo.buttons.includes('quota:adjust'));
const codingQuotaVisible = ref(false);
const codingQuotaTarget = ref<CodingTargetUser | null>(null);
const codingLedgerVisible = ref(false);
const codingLedgerTarget = ref<CodingTargetUser | null>(null);
const codingLedgerDrawerRef = ref<InstanceType<typeof CodingLedgerDrawer> | null>(null);

function toCodingTarget(row: Api.Admin.UserListItem): CodingTargetUser {
  return {
    id: row.id,
    user_id: row.user_id,
    username: row.username,
    nickname: row.nickname
  };
}

function openCodingQuota(user: CodingTargetUser) {
  codingQuotaTarget.value = user;
  codingQuotaVisible.value = true;
}

function openCodingLedger(user: CodingTargetUser) {
  codingLedgerTarget.value = user;
  codingLedgerVisible.value = true;
}

async function handleCodingUpdated() {
  await loadUsers();
  if (detailVisible.value && detail.value && detail.value.user.id === codingQuotaTarget.value?.id) {
    const { data: refreshedDetail } = await fetchAdminUserDetail(detail.value.user.id);
    if (refreshedDetail) detail.value = refreshedDetail;
  }
  if (codingLedgerVisible.value && codingLedgerTarget.value?.id === codingQuotaTarget.value?.id) {
    codingLedgerDrawerRef.value?.refresh();
  }
}

async function loadLedger() {
  if (!ledgerTarget.value) return;
  const request = ++ledgerRequest;
  ledgerLoading.value = true;
  ledgerItems.value = [];
  try {
    const { data } = await fetchCharacterLedger(ledgerTarget.value.id, { page: ledgerPage.value, page_size: 20 });
    if (request !== ledgerRequest) return;
    ledgerItems.value = data?.items || [];
    ledgerTotal.value = data?.total || 0;
  } finally {
    if (request === ledgerRequest) ledgerLoading.value = false;
  }
}

function openLedger(row: Api.Admin.UserListItem) {
  ledgerTarget.value = row;
  ledgerPage.value = 1;
  ledgerTotal.value = 0;
  ledgerVisible.value = true;
  void loadLedger();
}

const ledgerActions: Record<string, string> = {
  grant: '发放',
  consume: '扣除',
  refund: '退回',
  expire: '到期',
  adjust: '人工调整',
  revoke: '回收'
};
const ledgerBusinesses: Record<string, string> = {
  generation: '文档 / PPT 生成',
  text_enhance: '润色 / 扩写 / 降重',
  ai_chat: 'AI 对话',
  ai_planning: '选题 / 提纲 / 关键词',
  document_enhance: '整篇文档降重',
  pdf_translation: 'PDF 翻译',
  welcome: '注册赠送',
  membership: '会员额度',
  fuel_pack: '字符加油包',
  manual: '人工调整',
  activity: '活动奖励',
  redemption: '兑换',
  refund: '退款',
  admin_initial: '创建用户初始字符'
};
const ledgerColumns: DataTableColumns<Api.Admin.CharacterLedgerItem> = [
  { title: '时间', key: 'created_at', width: 175, render: row => formatDate(row.created_at) },
  { title: '类型', key: 'action', width: 90, render: row => ledgerActions[row.action] || row.action },
  { title: '业务', key: 'biz_type', width: 170, render: row => ledgerBusinesses[row.biz_type] || row.biz_type || '-' },
  {
    title: '字符变动',
    key: 'change_chars',
    width: 115,
    render: row =>
      h(
        NTag,
        { size: 'small', bordered: false, type: row.change_chars > 0 ? 'success' : 'warning' },
        { default: () => `${row.change_chars > 0 ? '+' : ''}${formatNumber(row.change_chars)}` }
      )
  },
  { title: '变动后余额', key: 'balance_after', width: 120, render: row => formatNumber(row.balance_after) },
  { title: '说明', key: 'description', width: 230, ellipsis: { tooltip: true } },
  { title: '业务编号', key: 'biz_id', width: 220, ellipsis: { tooltip: true } }
];

const canManageStatus = computed(() => authStore.userInfo.buttons.includes('user:status'));
const canGrantMembership = computed(() => authStore.userInfo.buttons.includes('membership:write'));
const planOptions = computed(() => [
  { label: '体验版', value: 'trial' },
  ...plans.value.map(item => ({ label: item.name, value: item.code }))
]);
const membershipPlanOptions = computed(() =>
  plans.value.map(item => ({
    label: `${item.name}${item.status === 1 ? '' : '（已下架）'}`,
    value: item.code
  }))
);
const selectedMembershipPlan = computed(() => plans.value.find(item => item.code === membershipForm.plan_code));
const membershipCharacters = computed(() => {
  const plan = selectedMembershipPlan.value;
  if (!plan) return 0;
  return membershipForm.billing_cycle === 'yearly' ? plan.yearly_chars : plan.monthly_chars;
});

function formatNumber(value: number) {
  return new Intl.NumberFormat('zh-CN').format(value || 0);
}

function formatBytes(value: number) {
  if (!value) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  return `${(value / 1024 ** index).toFixed(index > 1 ? 1 : 0)} ${units[index]}`;
}

function formatDate(value: string) {
  return value ? new Date(value).toLocaleString('zh-CN') : '-';
}

function activityLabel(action: string) {
  const labels: Record<string, string> = {
    login: '登录',
    upload: '上传文件',
    download: '下载文件',
    create: '创建',
    update: '更新',
    delete: '删除'
  };
  return labels[action] || action || '用户操作';
}

async function loadUsers() {
  loading.value = true;
  const { data } = await fetchAdminUsers({
    page: filters.page,
    page_size: filters.page_size,
    status: filters.status,
    keyword: filters.keyword.trim() || undefined,
    plan_code: filters.plan_code || undefined
  });
  if (data) {
    users.value = data.items;
    total.value = data.total;
  }
  loading.value = false;
}

async function loadPlans() {
  const { data } = await fetchMembershipPlans();
  if (data) plans.value = data;
}

function openCreateUser() {
  Object.assign(createForm, defaultCreateForm());
  createFormRef.value?.restoreValidation();
  createVisible.value = true;
}

function closeCreateUser() {
  if (creating.value) return;
  createVisible.value = false;
  createForm.password = '';
}

async function saveCreateUser() {
  if (creating.value || !canCreateUser.value) return;
  try {
    await createFormRef.value?.validate();
  } catch {
    return;
  }
  creating.value = true;
  try {
    const { data, error } = await fetchCreateAdminUser({
      ...createForm,
      username: createForm.username.trim(),
      nickname: createForm.nickname.trim(),
      email: createForm.email.trim(),
      phone: createForm.phone.trim(),
      reason: createForm.reason.trim()
    });
    if (error || !data) return;
    window.$message?.success(`用户 ${data.username} 已创建，初始字符 ${formatNumber(data.balance)}`);
    createVisible.value = false;
    createForm.password = '';
    Object.assign(filters, { page: 1, keyword: data.username, status: -1, plan_code: '' });
    await loadUsers();
  } finally {
    creating.value = false;
  }
}

async function openDetail(row: Api.Admin.UserListItem) {
  detailVisible.value = true;
  detailLoading.value = true;
  detail.value = null;
  const { data } = await fetchAdminUserDetail(row.id);
  if (data) detail.value = data;
  detailLoading.value = false;
}

function openStatusEditor(row: Api.Admin.UserListItem) {
  statusTarget.value = row;
  statusForm.status = row.status === 1 ? 0 : 1;
  statusForm.reason = '';
  statusVisible.value = true;
}

async function saveStatus() {
  await statusFormRef.value?.validate();
  if (!statusTarget.value) return;
  saving.value = true;
  const { error } = await fetchUpdateAdminUserStatus(statusTarget.value.id, {
    status: statusForm.status,
    reason: statusForm.reason.trim()
  });
  saving.value = false;
  if (!error) {
    window.$message?.success(statusForm.status === 1 ? '用户已启用' : '用户已停用');
    statusVisible.value = false;
    await loadUsers();
    if (detail.value?.user.id === statusTarget.value.id) await openDetail(statusTarget.value);
  }
}

function openMembershipEditor(row: Api.Admin.UserListItem) {
  membershipTarget.value = row;
  const defaultPlan =
    plans.value.find(item => item.code === row.plan_code) ||
    plans.value.find(item => item.is_recommended) ||
    plans.value[0];
  membershipForm.plan_code = defaultPlan?.code || '';
  membershipForm.billing_cycle = 'monthly';
  membershipForm.reason = '';
  membershipVisible.value = true;
}

async function saveMembership() {
  await membershipFormRef.value?.validate();
  if (!membershipTarget.value) return;
  saving.value = true;
  const { data, error } = await fetchGrantAdminUserMembership(membershipTarget.value.id, {
    plan_code: membershipForm.plan_code,
    billing_cycle: membershipForm.billing_cycle,
    reason: membershipForm.reason.trim()
  });
  saving.value = false;
  if (!error) {
    window.$message?.success(`已开通${data?.plan_name || '会员'}，发放 ${formatNumber(data?.characters || 0)} 字符`);
    membershipVisible.value = false;
    await loadUsers();
    if (detail.value?.user.id === membershipTarget.value.id) {
      const { data: refreshedDetail } = await fetchAdminUserDetail(membershipTarget.value.id);
      if (refreshedDetail) detail.value = refreshedDetail;
    }
  }
}

function search() {
  filters.page = 1;
  loadUsers();
}

function resetFilters() {
  Object.assign(filters, { page: 1, page_size: 20, keyword: '', status: -1, plan_code: '' });
  loadUsers();
}

const columns: DataTableColumns<Api.Admin.UserListItem> = [
  {
    title: '用户档案',
    key: 'username',
    width: 230,
    fixed: 'left',
    render: row =>
      h('div', { class: 'identity-cell' }, [
        h('strong', row.nickname || row.username),
        h('span', `@${row.username} · ${row.user_id}`)
      ])
  },
  {
    title: '联系方式',
    key: 'contact',
    width: 200,
    render: row =>
      h('div', { class: 'identity-cell' }, [h('span', row.email || '未绑定邮箱'), h('span', row.phone || '未绑定手机')])
  },
  {
    title: '会员',
    key: 'plan_name',
    width: 110,
    render: row =>
      h(
        NTag,
        { size: 'small', bordered: false, type: row.plan_code === 'trial' ? 'default' : 'info' },
        { default: () => row.plan_name }
      )
  },
  {
    title: '可用字符',
    key: 'balance',
    width: 130,
    render: row => h('strong', { class: 'numeric' }, formatNumber(row.balance))
  },
  {
    title: 'Coding 额度',
    key: 'coding_balance',
    width: 170,
    render: row => {
      if (!row.coding_initialized) {
        return h(NTag, { size: 'small', bordered: false, type: 'default' }, { default: () => '未开通' });
      }
      return h('div', { class: 'identity-cell' }, [
        h(
          NSpace,
          { size: 6, align: 'center' },
          {
            default: () => [
              h('strong', { class: 'numeric' }, formatNumber(row.coding_balance)),
              row.coding_status === 'locked'
                ? h(NTag, { size: 'tiny', bordered: false, type: 'error' }, { default: () => '已锁定' })
                : null
            ]
          }
        ),
        h('span', row.coding_plan_name || 'LogicPaw Coding')
      ]);
    }
  },
  {
    title: '内容资产',
    key: 'assets',
    width: 180,
    render: row => `${row.file_count} 个文件 · ${formatBytes(row.storage_used)}`
  },
  {
    title: '知识 / 团队',
    key: 'relations',
    width: 130,
    render: row => `${row.knowledge_count} / ${row.team_count}`
  },
  { title: '最近活动', key: 'last_activity_at', width: 170, render: row => formatDate(row.last_activity_at) },
  {
    title: '状态',
    key: 'status',
    width: 90,
    render: row =>
      h(
        NTag,
        { size: 'small', type: row.status === 1 ? 'success' : 'error' },
        { default: () => (row.status === 1 ? '正常' : '已停用') }
      )
  },
  {
    title: '操作',
    key: 'actions',
    width: 455,
    fixed: 'right',
    render: row =>
      h(
        NSpace,
        { size: 8 },
        {
          default: () => [
            h(NButton, { size: 'small', onClick: () => openDetail(row) }, { default: () => '查看档案' }),
            h(
              NButton,
              { size: 'small', disabled: !canReadCharacters.value, onClick: () => openLedger(row) },
              { default: () => '字符明细' }
            ),
            h(
              NButton,
              {
                size: 'small',
                type: 'info',
                secondary: true,
                disabled: !canAdjustQuota.value,
                onClick: () => openCodingQuota(toCodingTarget(row))
              },
              { default: () => 'Coding 额度' }
            ),
            h(
              NButton,
              {
                size: 'small',
                type: 'primary',
                secondary: true,
                disabled: !canGrantMembership.value,
                onClick: () => openMembershipEditor(row)
              },
              { default: () => '加会员' }
            ),
            h(
              NButton,
              {
                size: 'small',
                secondary: true,
                type: row.status === 1 ? 'error' : 'success',
                disabled: !canManageStatus.value || row.username === authStore.userInfo.userName,
                onClick: () => openStatusEditor(row)
              },
              { default: () => (row.status === 1 ? '停用' : '启用') }
            )
          ]
        }
      )
  }
];

Promise.all([loadUsers(), loadPlans()]);
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="page-intro">
      <div>
        <p>USER DOSSIER</p>
        <h1>用户管理</h1>
        <span>统一查看用户身份、会员、字符与内容资产，并执行可审计的状态控制。</span>
      </div>
      <div class="intro-total">
        <span>符合当前筛选</span>
        <strong>{{ formatNumber(total) }}</strong>
        <small>位用户</small>
      </div>
    </NCard>

    <NCard :bordered="false" class="content-card">
      <div class="filter-bar">
        <NInput
          v-model:value="filters.keyword"
          clearable
          placeholder="用户名、昵称、邮箱、手机或用户 ID"
          style="width: 300px"
          @keyup.enter="search"
        />
        <NSelect
          v-model:value="filters.status"
          :options="[
            { label: '全部状态', value: -1 },
            { label: '正常', value: 1 },
            { label: '已停用', value: 0 }
          ]"
          style="width: 130px"
        />
        <NSelect
          v-model:value="filters.plan_code"
          clearable
          placeholder="全部会员"
          :options="planOptions"
          style="width: 150px"
        />
        <NButton type="primary" @click="search">查询用户</NButton>
        <NButton @click="resetFilters">重置</NButton>
        <NButton v-if="canCreateUser" type="primary" secondary @click="openCreateUser">创建用户</NButton>
      </div>

      <NDataTable :columns="columns" :data="users" :loading="loading" :scroll-x="1875" size="small" striped />
      <NPagination
        v-model:page="filters.page"
        :page-size="filters.page_size"
        :item-count="total"
        show-size-picker
        :page-sizes="[20, 50, 100]"
        class="pagination"
        @update:page="loadUsers"
        @update:page-size="
          value => {
            filters.page_size = value;
            filters.page = 1;
            loadUsers();
          }
        "
      />
    </NCard>

    <NModal
      :show="createVisible"
      preset="card"
      title="创建用户"
      style="width: 600px; max-width: calc(100vw - 32px)"
      :closable="!creating"
      :mask-closable="!creating"
      :close-on-esc="!creating"
      @update:show="
        value => {
          if (!value) closeCreateUser();
        }
      "
    >
      <NAlert type="info" :bordered="false" class="mb-16px">
        用户可使用登录账号与初始密码登录。初始字符即创建后的可用总额度，支持设为 0，首次登录不会额外赠送字符。
      </NAlert>
      <NForm ref="createFormRef" :model="createForm" :rules="createRules" label-placement="top" :disabled="creating">
        <NFormItem label="登录账号" path="username">
          <NInput
            v-model:value="createForm.username"
            :maxlength="50"
            placeholder="3 至 50 个字符，可使用邮箱作为账号"
            autocomplete="off"
          />
        </NFormItem>
        <NFormItem label="初始密码" path="password">
          <NInput
            v-model:value="createForm.password"
            type="password"
            show-password-on="click"
            placeholder="至少 6 个字符"
            autocomplete="new-password"
          />
        </NFormItem>
        <NGrid :cols="2" :x-gap="16">
          <NFormItemGi label="昵称（选填）" path="nickname">
            <NInput v-model:value="createForm.nickname" :maxlength="50" placeholder="用户显示名称" />
          </NFormItemGi>
          <NFormItemGi label="手机（选填）" path="phone">
            <NInput v-model:value="createForm.phone" :maxlength="20" placeholder="联系手机" />
          </NFormItemGi>
        </NGrid>
        <NFormItem label="邮箱（选填）" path="email">
          <NInput v-model:value="createForm.email" :maxlength="100" placeholder="邮箱账号留空时自动使用登录账号" />
        </NFormItem>
        <NGrid :cols="2" :x-gap="16">
          <NFormItemGi label="初始字符额度" path="initial_characters">
            <NInputNumber
              v-model:value="createForm.initial_characters"
              :min="0"
              :max="10000000"
              :precision="0"
              :step="1000"
              class="w-full"
            />
          </NFormItemGi>
          <NFormItemGi label="账号状态" path="status">
            <NSelect
              v-model:value="createForm.status"
              :options="[
                { label: '正常', value: 1 },
                { label: '已停用', value: 0 }
              ]"
            />
          </NFormItemGi>
        </NGrid>
        <NFormItem label="创建原因" path="reason">
          <NInput
            v-model:value="createForm.reason"
            type="textarea"
            :rows="2"
            :maxlength="500"
            placeholder="至少 4 个字，例如：客服协助开通账号"
          />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton :disabled="creating" @click="closeCreateUser">取消</NButton>
          <NButton type="primary" :loading="creating" @click="saveCreateUser">确认创建</NButton>
        </NSpace>
      </template>
    </NModal>

    <NDrawer v-model:show="ledgerVisible" width="min(960px, 100vw)">
      <NDrawerContent title="查看字符明细" closable>
        <div class="dossier-head">
          <div>
            <h2>{{ ledgerTarget?.nickname || ledgerTarget?.username }}</h2>
            <span>@{{ ledgerTarget?.username }} · {{ ledgerTarget?.user_id }}</span>
          </div>
          <NButton :loading="ledgerLoading" @click="loadLedger">刷新明细</NButton>
        </div>
        <NDataTable
          :columns="ledgerColumns"
          :data="ledgerItems"
          :loading="ledgerLoading"
          :row-key="row => row.id"
          :scroll-x="1220"
          size="small"
          striped
        />
        <NPagination
          v-model:page="ledgerPage"
          :page-size="20"
          :item-count="ledgerTotal"
          :disabled="ledgerLoading"
          class="pagination"
          @update:page="loadLedger"
        />
      </NDrawerContent>
    </NDrawer>

    <NDrawer v-model:show="detailVisible" :width="620">
      <NDrawerContent title="用户档案" closable>
        <NSpin :show="detailLoading">
          <template v-if="detail">
            <div class="dossier-head">
              <div>
                <p>{{ detail.user.user_id }}</p>
                <h2>{{ detail.user.nickname || detail.user.username }}</h2>
                <span>@{{ detail.user.username }} · 注册于 {{ formatDate(detail.user.created_at) }}</span>
              </div>
              <NTag :type="detail.user.status === 1 ? 'success' : 'error'">
                {{ detail.user.status === 1 ? '正常使用' : '已停用' }}
              </NTag>
            </div>

            <NDescriptions bordered :column="2" size="small" label-placement="top" class="section-block">
              <NDescriptionsItem label="邮箱">{{ detail.user.email || '未绑定' }}</NDescriptionsItem>
              <NDescriptionsItem label="手机">{{ detail.user.phone || '未绑定' }}</NDescriptionsItem>
              <NDescriptionsItem label="当前会员">{{ detail.user.plan_name }}</NDescriptionsItem>
              <NDescriptionsItem label="会员到期">{{ formatDate(detail.membership_expires_at) }}</NDescriptionsItem>
            </NDescriptions>

            <h3 class="section-title">资产账本</h3>
            <div class="metric-grid">
              <div>
                <span>可用字符</span>
                <strong>{{ formatNumber(detail.user.balance) }}</strong>
              </div>
              <div>
                <span>累计发放</span>
                <strong>{{ formatNumber(detail.total_granted) }}</strong>
              </div>
              <div>
                <span>累计消耗</span>
                <strong>{{ formatNumber(detail.total_consumed) }}</strong>
              </div>
              <div>
                <span>会员 / 加油包</span>
                <strong>
                  {{ formatNumber(detail.membership_remaining) }} / {{ formatNumber(detail.fuel_pack_remaining) }}
                </strong>
              </div>
              <div>
                <span>文件与存储</span>
                <strong>{{ detail.user.file_count }} / {{ formatBytes(detail.user.storage_used) }}</strong>
              </div>
              <div>
                <span>文献 / 生成任务</span>
                <strong>{{ detail.literature_count }} / {{ detail.generation_job_count }}</strong>
              </div>
            </div>

            <div class="section-header-row">
              <h3 class="section-title">LogicCoding 独立额度（内测）</h3>
              <NSpace :size="8">
                <NButton
                  size="tiny"
                  :disabled="!canReadCharacters"
                  @click="openCodingLedger(toCodingTarget(detail.user))"
                >
                  查看 Coding 流水
                </NButton>
                <NButton
                  size="tiny"
                  type="primary"
                  secondary
                  :disabled="!canAdjustQuota"
                  @click="openCodingQuota(toCodingTarget(detail.user))"
                >
                  配置 Coding 额度
                </NButton>
              </NSpace>
            </div>
            <div class="metric-grid">
              <div>
                <span>可用 Coding 额度</span>
                <strong>{{ detail.user.coding_initialized ? formatNumber(detail.user.coding_balance) : '未开通' }}</strong>
              </div>
              <div>
                <span>累计发放 / 累计消耗</span>
                <strong>
                  {{ formatNumber(detail.coding_total_granted) }} / {{ formatNumber(detail.coding_total_consumed) }}
                </strong>
              </div>
              <div>
                <span>Coding 套餐</span>
                <strong>{{ detail.user.coding_initialized ? detail.user.coding_plan_name : '首次登录自动开通（送 5 万）' }}</strong>
              </div>
              <div>
                <span>Coding 账户状态</span>
                <strong>
                  <NTag
                    size="small"
                    :bordered="false"
                    :type="!detail.user.coding_initialized ? 'default' : detail.user.coding_status === 'locked' ? 'error' : 'success'"
                  >
                    {{ !detail.user.coding_initialized ? '未开通' : detail.user.coding_status === 'locked' ? '已锁定' : '正常' }}
                  </NTag>
                </strong>
              </div>
            </div>
            <NAlert v-if="detail.coding_lock_reason" type="error" :bordered="false" class="mt-12px">
              Coding 账户锁定原因：{{ detail.coding_lock_reason }}
            </NAlert>

            <h3 class="section-title">最近活动</h3>
            <NEmpty v-if="!detail.recent_activities.length" description="暂无可追溯的用户活动" />
            <NTimeline v-else>
              <NTimelineItem
                v-for="item in detail.recent_activities"
                :key="`${item.action}-${item.resource_id}-${item.created_at}`"
                :title="activityLabel(item.action)"
                :content="`${item.resource_type}${item.resource_id ? ` · ${item.resource_id}` : ''}${item.ip_address ? ` · ${item.ip_address}` : ''}`"
                :time="formatDate(item.created_at)"
              />
            </NTimeline>
          </template>
        </NSpin>
      </NDrawerContent>
    </NDrawer>

    <NModal
      v-model:show="statusVisible"
      preset="card"
      :title="statusForm.status === 1 ? '启用用户' : '停用用户'"
      style="width: 520px"
    >
      <NAlert :type="statusForm.status === 1 ? 'success' : 'warning'" :bordered="false" class="mb-16px">
        {{
          statusForm.status === 1
            ? '启用后用户可以重新登录并使用平台。'
            : '停用后现有用户令牌将立即失效，用户无法继续访问平台。'
        }}
      </NAlert>
      <NDescriptions :column="1" size="small" class="mb-16px">
        <NDescriptionsItem label="用户">
          {{ statusTarget?.nickname || statusTarget?.username }}（{{ statusTarget?.username }}）
        </NDescriptionsItem>
      </NDescriptions>
      <NForm ref="statusFormRef" :model="statusForm" label-placement="top">
        <NFormItem
          label="操作原因"
          path="reason"
          :rule="{ required: true, min: 4, message: '请填写不少于 4 个字的操作原因' }"
        >
          <NInput
            v-model:value="statusForm.reason"
            type="textarea"
            :rows="4"
            placeholder="例如：账号异常登录，经客服核实后临时停用"
          />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="statusVisible = false">取消</NButton>
          <NButton :type="statusForm.status === 1 ? 'success' : 'error'" :loading="saving" @click="saveStatus">
            {{ statusForm.status === 1 ? '确认启用' : '确认停用' }}
          </NButton>
        </NSpace>
      </template>
    </NModal>

    <NModal v-model:show="membershipVisible" preset="card" title="给用户开通会员" style="width: 560px">
      <NAlert type="info" :bordered="false" class="mb-16px">
        会员从当前时间开始生效，并同步发放所选周期的套餐字符；用户已有的未过期字符会保留。
      </NAlert>
      <NDescriptions :column="2" size="small" bordered class="mb-16px">
        <NDescriptionsItem label="用户">
          {{ membershipTarget?.nickname || membershipTarget?.username }}（{{ membershipTarget?.username }}）
        </NDescriptionsItem>
        <NDescriptionsItem label="当前会员">{{ membershipTarget?.plan_name }}</NDescriptionsItem>
      </NDescriptions>
      <NForm ref="membershipFormRef" :model="membershipForm" label-placement="top">
        <NFormItem label="会员档位" path="plan_code" :rule="{ required: true, message: '请选择会员档位' }">
          <NSelect
            v-model:value="membershipForm.plan_code"
            :options="membershipPlanOptions"
            placeholder="选择轻享版、学术版或专业版"
          />
        </NFormItem>
        <NFormItem label="会员周期" path="billing_cycle">
          <NRadioGroup v-model:value="membershipForm.billing_cycle">
            <NSpace>
              <NRadio value="monthly">月付会员</NRadio>
              <NRadio value="yearly">年付会员</NRadio>
            </NSpace>
          </NRadioGroup>
        </NFormItem>
        <NDescriptions v-if="selectedMembershipPlan" :column="2" size="small" bordered class="mb-16px">
          <NDescriptionsItem label="开通套餐">{{ selectedMembershipPlan.name }}</NDescriptionsItem>
          <NDescriptionsItem label="本次发放">{{ formatNumber(membershipCharacters) }} 字符</NDescriptionsItem>
        </NDescriptions>
        <NFormItem
          label="开通原因"
          path="reason"
          :rule="{ required: true, min: 4, message: '请填写不少于 4 个字的开通原因' }"
        >
          <NInput
            v-model:value="membershipForm.reason"
            type="textarea"
            :rows="3"
            placeholder="例如：联调专业版年付会员功能"
          />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="membershipVisible = false">取消</NButton>
          <NButton type="primary" :loading="saving" :disabled="!membershipForm.plan_code" @click="saveMembership">
            确认开通
          </NButton>
        </NSpace>
      </template>
    </NModal>

    <CodingQuotaModal
      v-model:show="codingQuotaVisible"
      :user="codingQuotaTarget"
      @updated="handleCodingUpdated"
    />

    <CodingLedgerDrawer
      ref="codingLedgerDrawerRef"
      v-model:show="codingLedgerVisible"
      :user="codingLedgerTarget"
      :can-adjust="canAdjustQuota"
      @open-adjust="openCodingQuota"
    />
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
.page-intro > :deep(.n-card__content) > div > span {
  display: block;
  margin-top: 6px;
  color: var(--n-text-color-3);
  font-size: 12px;
}
.intro-total {
  min-width: 150px;
  padding-left: 24px;
  border-left: 1px solid var(--n-border-color);
  text-align: right;
}
.intro-total span,
.intro-total small {
  color: var(--n-text-color-3);
  font-size: 11px;
}
.intro-total strong {
  display: inline-block;
  margin: 0 6px;
  font-size: 28px;
  font-variant-numeric: tabular-nums;
}
.content-card :deep(.n-card__content) {
  padding-top: 18px;
}
.filter-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 16px;
}
.pagination {
  justify-content: flex-end;
  margin-top: 16px;
}
:deep(.identity-cell) {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
:deep(.identity-cell strong) {
  font-size: 12px;
}
:deep(.identity-cell span) {
  color: var(--n-text-color-3);
  font-size: 10px;
}
:deep(.numeric) {
  font-variant-numeric: tabular-nums;
}
.dossier-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--n-border-color);
}
.dossier-head p {
  margin: 0 0 4px;
  color: rgb(var(--primary-500-color));
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
}
.dossier-head h2 {
  margin: 0;
  font-size: 22px;
}
.dossier-head span {
  display: block;
  margin-top: 4px;
  color: var(--n-text-color-3);
  font-size: 11px;
}
.section-block {
  margin-top: 20px;
}
.section-title {
  margin: 24px 0 12px;
  font-size: 14px;
}
.section-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 24px 0 12px;
}
.section-header-row .section-title {
  margin: 0;
}
.metric-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  border: 1px solid var(--n-border-color);
  border-radius: 10px;
  overflow: hidden;
}
.metric-grid div {
  padding: 14px;
  border-right: 1px solid var(--n-border-color);
  border-bottom: 1px solid var(--n-border-color);
}
.metric-grid div:nth-child(2n) {
  border-right: 0;
}
.metric-grid div:nth-last-child(-n + 2) {
  border-bottom: 0;
}
.metric-grid span {
  display: block;
  margin-bottom: 6px;
  color: var(--n-text-color-3);
  font-size: 10px;
}
.metric-grid strong {
  font-size: 16px;
  font-variant-numeric: tabular-nums;
}
@media (max-width: 760px) {
  .page-intro :deep(.n-card__content) {
    align-items: flex-start;
    flex-direction: column;
  }
  .intro-total {
    width: 100%;
    padding: 12px 0 0;
    border-top: 1px solid var(--n-border-color);
    border-left: 0;
    text-align: left;
  }
  .metric-grid {
    grid-template-columns: 1fr;
  }
  .metric-grid div {
    border-right: 0;
  }
  .metric-grid div:nth-last-child(2) {
    border-bottom: 1px solid var(--n-border-color);
  }
}
</style>

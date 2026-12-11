<script setup lang="ts">
// Route domain: governance.
import { computed, h, reactive, ref } from 'vue';
import type { DataTableColumns, FormInst } from 'naive-ui';
import { NButton, NSpace, NTag } from 'naive-ui';
import {
  fetchAdminManagers,
  fetchAdminUsers,
  fetchCreateAdminManager,
  fetchRevokeAdminSessions,
  fetchUpdateAdminManager
} from '@/service/api';
import { useAuthStore } from '@/store/modules/auth';

defineOptions({ name: 'Admins' });

const authStore = useAuthStore();
const loading = ref(false);
const saving = ref(false);
const total = ref(0);
const items = ref<Api.Admin.AdminManagerItem[]>([]);
const users = ref<Api.Admin.UserListItem[]>([]);
const filters = reactive({ page: 1, page_size: 20, keyword: '', role_code: '', status: -1 });
const modalVisible = ref(false);
const modalMode = ref<'create' | 'edit' | 'revoke'>('create');
const formRef = ref<FormInst | null>(null);
const target = ref<Api.Admin.AdminManagerItem | null>(null);
const form = reactive({ user_id: null as number | null, role_code: 'operator', status: 1, reason: '' });

const roleOptions = [
  { label: '超级管理员', value: 'super_admin' },
  { label: '运营', value: 'operator' },
  { label: '财务', value: 'finance' },
  { label: '客服', value: 'support' }
];
const currentUsername = computed(() => authStore.userInfo.userName);
const userOptions = computed(() =>
  users.value.map(item => ({
    label: `${item.nickname || item.username}（${item.username} · ${item.user_id}）`,
    value: item.id,
    disabled: items.value.some(admin => admin.user_id === item.id)
  }))
);

function roleLabel(value: string) {
  return roleOptions.find(item => item.value === value)?.label || value;
}
function formatDate(value: string) {
  return value ? new Date(value).toLocaleString('zh-CN') : '-';
}

async function loadData() {
  loading.value = true;
  const { data } = await fetchAdminManagers({
    ...filters,
    keyword: filters.keyword.trim() || undefined,
    role_code: filters.role_code || undefined
  });
  if (data) {
    items.value = data.items;
    total.value = data.total;
  }
  loading.value = false;
}

async function loadUsers() {
  const { data } = await fetchAdminUsers({ page: 1, page_size: 100, status: 1 });
  if (data) users.value = data.items;
}

function openCreate() {
  target.value = null;
  modalMode.value = 'create';
  Object.assign(form, { user_id: null, role_code: 'operator', status: 1, reason: '' });
  modalVisible.value = true;
}
function openEdit(row: Api.Admin.AdminManagerItem) {
  target.value = row;
  modalMode.value = 'edit';
  Object.assign(form, { user_id: row.user_id, role_code: row.role_code, status: row.status, reason: '' });
  modalVisible.value = true;
}
function openRevoke(row: Api.Admin.AdminManagerItem) {
  target.value = row;
  modalMode.value = 'revoke';
  Object.assign(form, { user_id: row.user_id, role_code: row.role_code, status: row.status, reason: '' });
  modalVisible.value = true;
}

async function save() {
  await formRef.value?.validate();
  saving.value = true;
  let result;
  if (modalMode.value === 'create') {
    result = await fetchCreateAdminManager({
      user_id: Number(form.user_id),
      role_code: form.role_code,
      reason: form.reason.trim()
    });
  } else if (modalMode.value === 'edit' && target.value) {
    result = await fetchUpdateAdminManager(target.value.user_id, {
      role_code: form.role_code,
      status: form.status,
      reason: form.reason.trim()
    });
  } else if (target.value) {
    result = await fetchRevokeAdminSessions(target.value.user_id, form.reason.trim());
  }
  saving.value = false;
  if (result && !result.error) {
    window.$message?.success(modalMode.value === 'revoke' ? '该管理员已被强制下线' : '管理员配置已保存');
    modalVisible.value = false;
    await Promise.all([loadData(), loadUsers()]);
  }
}

const columns: DataTableColumns<Api.Admin.AdminManagerItem> = [
  {
    title: '管理员',
    key: 'username',
    render: row =>
      h('div', { class: 'stack-cell' }, [
        h('strong', row.nickname || row.username),
        h('span', `${row.username} · ${row.external_id}`)
      ])
  },
  {
    title: '角色',
    key: 'role_code',
    width: 120,
    render: row =>
      h(
        NTag,
        { size: 'small', type: row.role_code === 'super_admin' ? 'warning' : 'info', bordered: false },
        { default: () => roleLabel(row.role_code) }
      )
  },
  {
    title: '状态',
    key: 'status',
    width: 90,
    render: row =>
      h(
        NTag,
        { size: 'small', type: row.status === 1 ? 'success' : 'error' },
        { default: () => (row.status === 1 ? '启用' : '停用') }
      )
  },
  { title: '令牌版本', key: 'token_version', width: 100 },
  { title: '最后登录', key: 'last_login_at', width: 170, render: row => formatDate(row.last_login_at) },
  { title: '创建时间', key: 'created_at', width: 170, render: row => formatDate(row.created_at) },
  {
    title: '操作',
    key: 'actions',
    width: 180,
    fixed: 'right',
    render: row =>
      h(
        NSpace,
        { size: 8 },
        {
          default: () => [
            h(
              NButton,
              { size: 'small', disabled: row.username === currentUsername.value, onClick: () => openEdit(row) },
              { default: () => '编辑' }
            ),
            h(
              NButton,
              {
                size: 'small',
                secondary: true,
                disabled: row.username === currentUsername.value,
                onClick: () => openRevoke(row)
              },
              { default: () => '强制下线' }
            )
          ]
        }
      )
  }
];

Promise.all([loadData(), loadUsers()]);
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="page-intro">
      <div>
        <p>PRIVILEGED ACCESS</p>
        <h1>管理员管理</h1>
        <span>管理员身份独立于普通用户状态，角色变更会立即撤销已有登录凭证。</span>
      </div>
      <NButton type="primary" @click="openCreate">新增管理员</NButton>
    </NCard>
    <NCard :bordered="false">
      <div class="filter-bar">
        <NInput
          v-model:value="filters.keyword"
          clearable
          placeholder="用户名、昵称或用户 ID"
          style="width: 260px"
          @keyup.enter="
            filters.page = 1;
            loadData();
          "
        />
        <NSelect
          v-model:value="filters.role_code"
          clearable
          placeholder="全部角色"
          :options="roleOptions"
          style="width: 150px"
        />
        <NSelect
          v-model:value="filters.status"
          :options="[
            { label: '全部状态', value: -1 },
            { label: '启用', value: 1 },
            { label: '停用', value: 0 }
          ]"
          style="width: 130px"
        />
        <NButton
          type="primary"
          @click="
            filters.page = 1;
            loadData();
          "
        >
          查询
        </NButton>
      </div>
      <NDataTable :columns="columns" :data="items" :loading="loading" :scroll-x="1050" size="small" />
      <NPagination
        v-model:page="filters.page"
        :page-size="filters.page_size"
        :item-count="total"
        class="pagination"
        @update:page="loadData"
      />
    </NCard>
    <NModal
      v-model:show="modalVisible"
      preset="card"
      :title="modalMode === 'create' ? '新增管理员' : modalMode === 'edit' ? '修改管理员' : '强制管理员下线'"
      style="width: 540px"
    >
      <NAlert v-if="modalMode === 'revoke'" type="warning" :bordered="false" class="mb-16px">
        该管理员所有已签发令牌会立即失效，需要重新登录。
      </NAlert>
      <NForm ref="formRef" :model="form" label-placement="top">
        <NFormItem
          v-if="modalMode === 'create'"
          label="选择用户"
          path="user_id"
          :rule="{ required: true, type: 'number', message: '请选择用户' }"
        >
          <NSelect v-model:value="form.user_id" filterable :options="userOptions" placeholder="选择一个现有用户" />
        </NFormItem>
        <NFormItem v-if="modalMode !== 'revoke'" label="管理员角色">
          <NSelect v-model:value="form.role_code" :options="roleOptions" />
        </NFormItem>
        <NFormItem v-if="modalMode === 'edit'" label="账号状态">
          <NSwitch v-model:value="form.status" :checked-value="1" :unchecked-value="0" />
        </NFormItem>
        <NFormItem
          label="操作原因"
          path="reason"
          :rule="{ required: true, min: 4, message: '请填写不少于 4 个字的操作原因' }"
        >
          <NInput v-model:value="form.reason" type="textarea" :rows="3" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="modalVisible = false">取消</NButton>
          <NButton type="primary" :loading="saving" @click="save">确认操作</NButton>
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

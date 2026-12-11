<script setup lang="ts">
// Route domain: content.
import { h, reactive, ref } from 'vue';
import type { DataTableColumns, FormInst } from 'naive-ui';
import { NButton, NSpace, NTag } from 'naive-ui';
import { fetchAdminTeamDetail, fetchAdminTeams, fetchUpdateAdminTeamStatus } from '@/service/api';
import { useAuthStore } from '@/store/modules/auth';
defineOptions({ name: 'TeamsAdmin' });
const authStore = useAuthStore();
const loading = ref(false),
  detailLoading = ref(false),
  saving = ref(false);
const items = ref<Api.Admin.TeamItem[]>([]),
  total = ref(0),
  detail = ref<Api.Admin.TeamItem | null>(null),
  target = ref<Api.Admin.TeamItem | null>(null);
const detailVisible = ref(false),
  actionVisible = ref(false),
  formRef = ref<FormInst | null>(null);
const filters = reactive({ page: 1, page_size: 20, keyword: '', status: '' });
const form = reactive({ status: 1, reason: '' });
const date = (v: string) => (v ? new Date(v).toLocaleString('zh-CN') : '-');
const canManage = () => authStore.userInfo.buttons.includes('team:status');
async function load() {
  loading.value = true;
  const { data } = await fetchAdminTeams({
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
async function openDetail(r: Api.Admin.TeamItem) {
  detailVisible.value = true;
  detailLoading.value = true;
  const { data } = await fetchAdminTeamDetail(r.team_id);
  if (data) detail.value = data;
  detailLoading.value = false;
}
function openAction(r: Api.Admin.TeamItem) {
  target.value = r;
  form.status = r.status === 1 ? 0 : 1;
  form.reason = '';
  actionVisible.value = true;
}
async function save() {
  await formRef.value?.validate();
  if (!target.value) return;
  saving.value = true;
  const { error } = await fetchUpdateAdminTeamStatus(target.value.team_id, form.status, form.reason.trim());
  saving.value = false;
  if (!error) {
    window.$message?.success('团队状态已更新');
    actionVisible.value = false;
    await load();
  }
}
const columns: DataTableColumns<Api.Admin.TeamItem> = [
  {
    title: '团队',
    key: 'team_name',
    width: 260,
    render: r => h('div', { class: 'stack-cell' }, [h('strong', r.team_name), h('span', r.team_id)])
  },
  { title: '所有者', key: 'owner_name', width: 150 },
  { title: '成员', key: 'member_count', width: 90 },
  { title: '文件', key: 'file_count', width: 90 },
  {
    title: '状态',
    key: 'status',
    width: 90,
    render: r =>
      h(
        NTag,
        { size: 'small', type: r.status === 1 ? 'success' : 'default' },
        { default: () => (r.status === 1 ? '启用' : '停用') }
      )
  },
  { title: '更新时间', key: 'updated_at', width: 170, render: r => date(r.updated_at) },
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
                type: r.status === 1 ? 'warning' : 'primary',
                secondary: true,
                disabled: !canManage(),
                onClick: () => openAction(r)
              },
              { default: () => (r.status === 1 ? '停用' : '启用') }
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
        <p>COLLABORATION SPACES</p>
        <h1>团队空间运营</h1>
        <span>从所有者、成员和共享文件三个维度管理协作空间的可用状态。</span>
      </div>
      <div class="headline">
        <strong>{{ total }}</strong>
        <span>个团队</span>
      </div>
    </NCard>
    <NCard :bordered="false">
      <div class="filter-bar">
        <NInput
          v-model:value="filters.keyword"
          clearable
          placeholder="团队名、团队 ID 或所有者"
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
          style="width: 140px"
          :options="[
            { label: '启用', value: '1' },
            { label: '停用', value: '0' }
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
      <NDataTable :columns="columns" :data="items" :loading="loading" :scroll-x="1050" size="small" />
      <NPagination
        v-model:page="filters.page"
        :page-size="filters.page_size"
        :item-count="total"
        class="pagination"
        @update:page="load"
      />
    </NCard>
    <NDrawer v-model:show="detailVisible" :width="620">
      <NDrawerContent title="团队详情" closable>
        <NSpin :show="detailLoading">
          <NDescriptions v-if="detail" bordered :column="2" label-placement="top" size="small">
            <NDescriptionsItem label="团队名称" :span="2">{{ detail.team_name }}</NDescriptionsItem>
            <NDescriptionsItem label="团队 ID" :span="2">{{ detail.team_id }}</NDescriptionsItem>
            <NDescriptionsItem label="所有者">{{ detail.owner_name }} · {{ detail.owner_id }}</NDescriptionsItem>
            <NDescriptionsItem label="状态">
              <NTag :type="detail.status === 1 ? 'success' : 'default'">
                {{ detail.status === 1 ? '启用' : '停用' }}
              </NTag>
            </NDescriptionsItem>
            <NDescriptionsItem label="有效成员">{{ detail.member_count }}</NDescriptionsItem>
            <NDescriptionsItem label="共享文件">{{ detail.file_count }}</NDescriptionsItem>
            <NDescriptionsItem label="说明" :span="2">{{ detail.description || '未填写' }}</NDescriptionsItem>
            <NDescriptionsItem label="创建时间">{{ date(detail.created_at) }}</NDescriptionsItem>
            <NDescriptionsItem label="更新时间">{{ date(detail.updated_at) }}</NDescriptionsItem>
          </NDescriptions>
        </NSpin>
      </NDrawerContent>
    </NDrawer>
    <NModal v-model:show="actionVisible" preset="card" title="变更团队状态" style="width: 520px">
      <NAlert type="warning" :bordered="false" class="mb-16px">
        停用团队会阻止其继续作为正常协作空间使用，操作会写入审计日志。
      </NAlert>
      <NForm ref="formRef" :model="form" label-placement="top">
        <NFormItem label="团队">{{ target?.team_name }}</NFormItem>
        <NFormItem label="目标状态">
          <NRadioGroup v-model:value="form.status">
            <NRadio :value="1">启用</NRadio>
            <NRadio :value="0">停用</NRadio>
          </NRadioGroup>
        </NFormItem>
        <NFormItem
          label="操作原因"
          path="reason"
          :rule="{ required: true, min: 4, message: '请填写不少于 4 个字的原因' }"
        >
          <NInput v-model:value="form.reason" type="textarea" :rows="3" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="actionVisible = false">取消</NButton>
          <NButton type="primary" :loading="saving" @click="save">保存状态</NButton>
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
.page-intro span,
.headline span {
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
</style>

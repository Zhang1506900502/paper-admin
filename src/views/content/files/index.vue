<script setup lang="ts">
// Route domain: content.
import { h, reactive, ref } from 'vue';
import type { DataTableColumns, FormInst } from 'naive-ui';
import { NButton, NSpace, NTag } from 'naive-ui';
import { fetchAdminFileDetail, fetchAdminFiles, fetchUpdateAdminFileStatus } from '@/service/api';
import { useAuthStore } from '@/store/modules/auth';
defineOptions({ name: 'FilesAdmin' });
const authStore = useAuthStore();
const loading = ref(false),
  detailLoading = ref(false),
  saving = ref(false);
const items = ref<Api.Admin.FileItem[]>([]),
  total = ref(0),
  detail = ref<Api.Admin.FileItem | null>(null),
  target = ref<Api.Admin.FileItem | null>(null);
const detailVisible = ref(false),
  actionVisible = ref(false),
  formRef = ref<FormInst | null>(null);
const filters = reactive({ page: 1, page_size: 20, keyword: '', status: '' });
const form = reactive({ status: 1, reason: '' });
const date = (v: string) => (v ? new Date(v).toLocaleString('zh-CN') : '-');
const size = (v: number) =>
  v < 1024 ? `${v} B` : v < 1048576 ? `${(v / 1024).toFixed(1)} KB` : `${(v / 1048576).toFixed(1)} MB`;
const statusLabel: Record<number, string> = { 1: '正常', 2: '回收站', 3: '已删除' };
const statusType = (v: number) => (v === 1 ? 'success' : v === 2 ? 'warning' : 'error');
const canManage = () => authStore.userInfo.buttons.includes('file:status');
async function load() {
  loading.value = true;
  const { data } = await fetchAdminFiles({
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
async function openDetail(r: Api.Admin.FileItem) {
  detailVisible.value = true;
  detailLoading.value = true;
  const { data } = await fetchAdminFileDetail(r.file_id);
  if (data) detail.value = data;
  detailLoading.value = false;
}
function openAction(r: Api.Admin.FileItem) {
  target.value = r;
  form.status = r.status === 1 ? 2 : 1;
  form.reason = '';
  actionVisible.value = true;
}
async function save() {
  await formRef.value?.validate();
  if (!target.value) return;
  saving.value = true;
  const { error } = await fetchUpdateAdminFileStatus(target.value.file_id, form.status, form.reason.trim());
  saving.value = false;
  if (!error) {
    window.$message?.success('文件状态已更新');
    actionVisible.value = false;
    await load();
  }
}
const columns: DataTableColumns<Api.Admin.FileItem> = [
  {
    title: '文件',
    key: 'file_name',
    width: 260,
    render: r => h('div', { class: 'stack-cell' }, [h('strong', r.file_name), h('span', r.file_id)])
  },
  {
    title: '用户',
    key: 'username',
    width: 150,
    render: r => (r.nickname ? `${r.nickname}（${r.username}）` : r.username)
  },
  { title: '类型', key: 'file_type', width: 100 },
  { title: '大小', key: 'file_size', width: 100, render: r => size(r.file_size) },
  { title: '版本 / 分享', key: 'counts', width: 120, render: r => `${r.version_count} / ${r.share_count}` },
  {
    title: '状态',
    key: 'status',
    width: 90,
    render: r =>
      h(NTag, { size: 'small', type: statusType(r.status) }, { default: () => statusLabel[r.status] || r.status })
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
                disabled: r.status === 3 || !canManage(),
                onClick: () => openAction(r)
              },
              { default: () => (r.status === 1 ? '移入回收站' : '恢复') }
            )
          ]
        }
      )
  }
];
load();
</script>

<template>
  <NSpace vertical :size="12">
    <NCard :bordered="false">
      <p class="library-note">
        用户文献的原文附件请在
        <RouterLink :to="{ name: 'content_literature' }">文献库</RouterLink>
        查看。
      </p>
      <div class="filter-bar">
        <NInput
          v-model:value="filters.keyword"
          clearable
          placeholder="文件名、文件 ID 或用户"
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
          :options="[
            { label: '正常', value: '1' },
            { label: '回收站', value: '2' },
            { label: '已删除', value: '3' }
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
      <NDataTable :columns="columns" :data="items" :loading="loading" :scroll-x="1200" size="small" />
      <NPagination
        v-model:page="filters.page"
        :page-size="filters.page_size"
        :item-count="total"
        class="pagination"
        @update:page="load"
      />
    </NCard>
    <NDrawer v-model:show="detailVisible" :width="620">
      <NDrawerContent title="文件详情" closable>
        <NSpin :show="detailLoading">
          <NDescriptions v-if="detail" bordered :column="2" label-placement="top" size="small">
            <NDescriptionsItem label="文件名" :span="2">{{ detail.file_name }}</NDescriptionsItem>
            <NDescriptionsItem label="文件 ID" :span="2">{{ detail.file_id }}</NDescriptionsItem>
            <NDescriptionsItem label="所有者">
              {{ detail.nickname || detail.username }} · {{ detail.user_id }}
            </NDescriptionsItem>
            <NDescriptionsItem label="状态">
              <NTag :type="statusType(detail.status)">{{ statusLabel[detail.status] }}</NTag>
            </NDescriptionsItem>
            <NDescriptionsItem label="类型 / 大小">
              {{ detail.file_type }} · {{ size(detail.file_size) }}
            </NDescriptionsItem>
            <NDescriptionsItem label="版本 / 分享">
              {{ detail.version_count }} / {{ detail.share_count }}
            </NDescriptionsItem>
            <NDescriptionsItem label="存储路径" :span="2">{{ detail.path }}</NDescriptionsItem>
            <NDescriptionsItem label="创建时间">{{ date(detail.created_at) }}</NDescriptionsItem>
            <NDescriptionsItem label="更新时间">{{ date(detail.updated_at) }}</NDescriptionsItem>
          </NDescriptions>
        </NSpin>
      </NDrawerContent>
    </NDrawer>
    <NModal v-model:show="actionVisible" preset="card" title="变更文件状态" style="width: 520px">
      <NAlert type="warning" :bordered="false" class="mb-16px">
        后台仅允许在“正常”和“回收站”之间切换，不执行硬删除。
      </NAlert>
      <NForm ref="formRef" :model="form" label-placement="top">
        <NFormItem label="文件">{{ target?.file_name }}</NFormItem>
        <NFormItem label="目标状态">
          <NRadioGroup v-model:value="form.status">
            <NRadio :value="1">正常</NRadio>
            <NRadio :value="2">回收站</NRadio>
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
.library-note {
  margin: 0 0 14px;
  color: var(--n-text-color-3);
  font-size: 13px;
}
.library-note a {
  color: rgb(var(--primary-500-color));
  text-decoration: none;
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

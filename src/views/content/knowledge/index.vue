<script setup lang="ts">
// Route domain: content.
import { h, reactive, ref } from 'vue';
import type { DataTableColumns, FormInst } from 'naive-ui';
import { NButton, NSpace, NTag } from 'naive-ui';
import { fetchAdminKnowledge, fetchAdminKnowledgeDetail, fetchUpdateAdminKnowledgeStatus } from '@/service/api';
import { useAuthStore } from '@/store/modules/auth';
defineOptions({ name: 'KnowledgeAdmin' });
const authStore = useAuthStore();
const loading = ref(false),
  detailLoading = ref(false),
  saving = ref(false);
const items = ref<Api.Admin.KnowledgeItem[]>([]),
  total = ref(0),
  detail = ref<Api.Admin.KnowledgeItem | null>(null),
  target = ref<Api.Admin.KnowledgeItem | null>(null);
const detailVisible = ref(false),
  actionVisible = ref(false),
  formRef = ref<FormInst | null>(null);
const filters = reactive({ page: 1, page_size: 20, keyword: '', status: '' });
const form = reactive({ status: 1, reason: '' });
const date = (v: string) => (v ? new Date(v).toLocaleString('zh-CN') : '-');
const canManage = () => authStore.userInfo.buttons.includes('knowledge:status');
async function load() {
  loading.value = true;
  const { data } = await fetchAdminKnowledge({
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
async function openDetail(r: Api.Admin.KnowledgeItem) {
  detailVisible.value = true;
  detailLoading.value = true;
  const { data } = await fetchAdminKnowledgeDetail(r.knowledge_id);
  if (data) detail.value = data;
  detailLoading.value = false;
}
function openAction(r: Api.Admin.KnowledgeItem) {
  target.value = r;
  form.status = r.status === 1 ? 0 : 1;
  form.reason = '';
  actionVisible.value = true;
}
async function save() {
  await formRef.value?.validate();
  if (!target.value) return;
  saving.value = true;
  const { error } = await fetchUpdateAdminKnowledgeStatus(target.value.knowledge_id, form.status, form.reason.trim());
  saving.value = false;
  if (!error) {
    window.$message?.success('知识状态已更新');
    actionVisible.value = false;
    await load();
  }
}
const columns: DataTableColumns<Api.Admin.KnowledgeItem> = [
  {
    title: '知识条目',
    key: 'title',
    width: 280,
    render: r => h('div', { class: 'stack-cell' }, [h('strong', r.title), h('span', r.knowledge_id)])
  },
  {
    title: '用户',
    key: 'username',
    width: 150,
    render: r => (r.nickname ? `${r.nickname}（${r.username}）` : r.username)
  },
  { title: '分块', key: 'chunk_count', width: 90 },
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
        <p>KNOWLEDGE INDEX</p>
        <h1>知识库运营</h1>
        <span>查看知识内容、向量分块规模与启用状态，处理异常或不合规条目。</span>
      </div>
      <div class="headline">
        <strong>{{ total }}</strong>
        <span>条知识</span>
      </div>
    </NCard>
    <NCard :bordered="false">
      <div class="filter-bar">
        <NInput
          v-model:value="filters.keyword"
          clearable
          placeholder="标题、知识 ID 或用户"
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
    <NDrawer v-model:show="detailVisible" :width="680">
      <NDrawerContent title="知识详情" closable>
        <NSpin :show="detailLoading">
          <template v-if="detail">
            <NDescriptions bordered :column="2" label-placement="top" size="small">
              <NDescriptionsItem label="标题" :span="2">{{ detail.title }}</NDescriptionsItem>
              <NDescriptionsItem label="知识 ID">{{ detail.knowledge_id }}</NDescriptionsItem>
              <NDescriptionsItem label="分块数量">{{ detail.chunk_count }}</NDescriptionsItem>
              <NDescriptionsItem label="所有者">
                {{ detail.nickname || detail.username }} · {{ detail.user_id }}
              </NDescriptionsItem>
              <NDescriptionsItem label="状态">
                <NTag :type="detail.status === 1 ? 'success' : 'default'">
                  {{ detail.status === 1 ? '启用' : '停用' }}
                </NTag>
              </NDescriptionsItem>
            </NDescriptions>
            <h3 class="section-title">原始内容</h3>
            <div class="content-preview">{{ detail.content }}</div>
          </template>
        </NSpin>
      </NDrawerContent>
    </NDrawer>
    <NModal v-model:show="actionVisible" preset="card" title="变更知识状态" style="width: 520px">
      <NForm ref="formRef" :model="form" label-placement="top">
        <NFormItem label="知识条目">{{ target?.title }}</NFormItem>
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
.section-title {
  margin: 22px 0 10px;
  font-size: 14px;
}
.content-preview {
  max-height: 440px;
  padding: 16px;
  overflow: auto;
  border: 1px solid var(--n-border-color);
  border-radius: 8px;
  line-height: 1.8;
  white-space: pre-wrap;
}
</style>

<script setup lang="ts">
// Route domain: customer operations.
import { h, reactive, ref } from 'vue';
import type { DataTableColumns, FormInst } from 'naive-ui';
import { NButton, NSpace, NTag } from 'naive-ui';
import {
  fetchAdminAnnouncementDetail,
  fetchAdminAnnouncements,
  fetchCreateAdminAnnouncement,
  fetchPublishAdminAnnouncement,
  fetchUpdateAdminAnnouncement,
  fetchWithdrawAdminAnnouncement
} from '@/service/api';
import { useAuthStore } from '@/store/modules/auth';
defineOptions({ name: 'Announcements' });
const authStore = useAuthStore();
const loading = ref(false),
  detailLoading = ref(false),
  saving = ref(false);
const items = ref<Api.Admin.AnnouncementItem[]>([]),
  total = ref(0),
  detail = ref<Api.Admin.AnnouncementItem | null>(null),
  target = ref<Api.Admin.AnnouncementItem | null>(null);
const detailVisible = ref(false),
  editVisible = ref(false),
  actionVisible = ref(false),
  editFormRef = ref<FormInst | null>(null),
  actionFormRef = ref<FormInst | null>(null),
  previewVisible = ref(false),
  editing = ref(false),
  action = ref<'publish' | 'withdraw'>('publish');
const filters = reactive({ page: 1, page_size: 20, keyword: '', status: '', audience: '' });
const form = reactive<Api.Admin.AnnouncementWriteParams>({ title: '', summary: '', content: '', audience: 'all' });
const actionForm = reactive({ reason: '' });
const date = (v: string) => (v ? new Date(v).toLocaleString('zh-CN') : '-');
const statusLabel: Record<string, string> = { draft: '草稿', published: '已发布', withdrawn: '已撤回' };
const audienceLabel: Record<string, string> = { all: '全部用户', active_members: '有效会员', free_users: '免费用户' };
const statusTypes = { published: 'success', draft: 'warning', withdrawn: 'default' } as const;
const statusType = (v: string) => statusTypes[v as keyof typeof statusTypes] || 'default';
const canManage = () => authStore.userInfo.buttons.includes('announcement:write');
async function load() {
  loading.value = true;
  const { data } = await fetchAdminAnnouncements({
    ...filters,
    keyword: filters.keyword.trim() || undefined,
    status: filters.status || undefined,
    audience: filters.audience || undefined
  });
  if (data) {
    items.value = data.items;
    total.value = data.total;
  }
  loading.value = false;
}
async function openDetail(r: Api.Admin.AnnouncementItem) {
  detailVisible.value = true;
  detailLoading.value = true;
  detail.value = null;
  const { data } = await fetchAdminAnnouncementDetail(r.announcement_no);
  if (data) detail.value = data;
  detailLoading.value = false;
}
function openCreate() {
  editing.value = false;
  target.value = null;
  Object.assign(form, { title: '', summary: '', content: '', audience: 'all' });
  editVisible.value = true;
}
function openEdit(r: Api.Admin.AnnouncementItem) {
  editing.value = true;
  target.value = r;
  Object.assign(form, { title: r.title, summary: r.summary, content: r.content, audience: r.audience });
  editVisible.value = true;
}
async function save() {
  if (
    !(await editFormRef.value
      ?.validate()
      .then(() => true)
      .catch(() => false))
  )
    return;
  saving.value = true;
  const result =
    editing.value && target.value
      ? await fetchUpdateAdminAnnouncement(target.value.announcement_no, { ...form })
      : await fetchCreateAdminAnnouncement({ ...form });
  saving.value = false;
  if (!result.error) {
    window.$message?.success(editing.value ? '公告草稿已更新' : '公告草稿已创建');
    editVisible.value = false;
    await load();
  }
}
function openAction(r: Api.Admin.AnnouncementItem, next: 'publish' | 'withdraw') {
  target.value = r;
  action.value = next;
  actionForm.reason = '';
  actionVisible.value = true;
}
async function changeStatus() {
  if (
    !(await actionFormRef.value
      ?.validate()
      .then(() => true)
      .catch(() => false))
  )
    return;
  if (!target.value) return;
  saving.value = true;
  const result =
    action.value === 'publish'
      ? await fetchPublishAdminAnnouncement(target.value.announcement_no, actionForm.reason.trim())
      : await fetchWithdrawAdminAnnouncement(target.value.announcement_no, actionForm.reason.trim());
  saving.value = false;
  if (!result.error) {
    window.$message?.success(action.value === 'publish' ? '公告已发布' : '公告已撤回');
    actionVisible.value = false;
    await load();
  }
}
const columns: DataTableColumns<Api.Admin.AnnouncementItem> = [
  {
    title: '公告',
    key: 'title',
    width: 320,
    render: r => h('div', { class: 'stack-cell' }, [h('strong', r.title), h('span', r.announcement_no)])
  },
  { title: '目标人群', key: 'audience', width: 120, render: r => audienceLabel[r.audience] },
  {
    title: '状态',
    key: 'status',
    width: 100,
    render: r => h(NTag, { size: 'small', type: statusType(r.status) }, { default: () => statusLabel[r.status] })
  },
  { title: '更新人', key: 'updated_by', width: 120 },
  { title: '发布时间', key: 'published_at', width: 170, render: r => date(r.published_at) },
  { title: '更新时间', key: 'updated_at', width: 170, render: r => date(r.updated_at) },
  {
    title: '操作',
    key: 'actions',
    width: 250,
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
              { size: 'small', disabled: r.status === 'published' || !canManage(), onClick: () => openEdit(r) },
              { default: () => '编辑' }
            ),
            r.status === 'published'
              ? h(
                  NButton,
                  {
                    size: 'small',
                    type: 'warning',
                    secondary: true,
                    disabled: !canManage(),
                    onClick: () => openAction(r, 'withdraw')
                  },
                  { default: () => '撤回' }
                )
              : h(
                  NButton,
                  {
                    size: 'small',
                    type: 'primary',
                    secondary: true,
                    disabled: !canManage(),
                    onClick: () => openAction(r, 'publish')
                  },
                  { default: () => '发布' }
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
        <p>NOTICE BOARD</p>
        <h1>公告管理</h1>
        <span>发布后显示在用户端顶部铃铛中；支持草稿、分人群发布与撤回。</span>
      </div>
      <NButton type="primary" :disabled="!canManage()" @click="openCreate">新建公告</NButton>
    </NCard>
    <NCard :bordered="false">
      <div class="filter-bar">
        <NInput
          v-model:value="filters.keyword"
          clearable
          placeholder="公告编号或标题"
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
          style="width: 130px"
          :options="Object.entries(statusLabel).map(([value, label]) => ({ value, label }))"
        />
        <NSelect
          v-model:value="filters.audience"
          clearable
          placeholder="全部人群"
          style="width: 140px"
          :options="Object.entries(audienceLabel).map(([value, label]) => ({ value, label }))"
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
      <NDataTable :columns="columns" :data="items" :loading="loading" :scroll-x="1320" size="small" />
      <NPagination
        v-model:page="filters.page"
        :page-size="filters.page_size"
        :item-count="total"
        class="pagination"
        @update:page="load"
      />
    </NCard>
    <NDrawer v-model:show="detailVisible" width="min(680px, 100vw)">
      <NDrawerContent title="公告详情" closable>
        <NSpin :show="detailLoading">
          <template v-if="detail">
            <div class="notice-head">
              <div>
                <span>{{ detail.announcement_no }}</span>
                <h2>{{ detail.title }}</h2>
              </div>
              <NTag :type="statusType(detail.status)">{{ statusLabel[detail.status] }}</NTag>
            </div>
            <NDescriptions bordered :column="2" size="small" label-placement="top">
              <NDescriptionsItem label="目标人群">{{ audienceLabel[detail.audience] }}</NDescriptionsItem>
              <NDescriptionsItem label="更新人">{{ detail.updated_by }}</NDescriptionsItem>
              <NDescriptionsItem label="摘要" :span="2">{{ detail.summary || '-' }}</NDescriptionsItem>
            </NDescriptions>
            <div class="notice-content">{{ detail.content }}</div>
          </template>
        </NSpin>
      </NDrawerContent>
    </NDrawer>
    <NModal
      v-model:show="editVisible"
      preset="card"
      :title="editing ? '编辑公告草稿' : '新建公告草稿'"
      style="width: min(700px, calc(100vw - 32px))"
    >
      <NForm ref="editFormRef" :model="form" label-placement="top">
        <NFormItem label="标题" path="title" :rule="{ required: true, min: 2, message: '请输入公告标题' }">
          <NInput v-model:value="form.title" :maxlength="200" show-count placeholder="例如：写作功能更新与使用说明" />
        </NFormItem>
        <NFormItem label="目标人群">
          <NSelect
            v-model:value="form.audience"
            :options="Object.entries(audienceLabel).map(([value, label]) => ({ value, label }))"
          />
        </NFormItem>
        <NFormItem label="摘要">
          <NInput
            v-model:value="form.summary"
            type="textarea"
            :maxlength="500"
            show-count
            :rows="2"
            placeholder="可选，用于公告列表预览；留空时自动截取正文"
          />
        </NFormItem>
        <NFormItem label="正文" path="content" :rule="{ required: true, min: 4, message: '请填写不少于 4 个字的正文' }">
          <NInput v-model:value="form.content" type="textarea" :rows="8" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="editVisible = false">取消</NButton>
          <NButton @click="previewVisible = true">用户端预览</NButton>
          <NButton type="primary" :loading="saving" @click="save">保存草稿</NButton>
        </NSpace>
      </template>
    </NModal>
    <NModal
      v-model:show="actionVisible"
      preset="card"
      :title="action === 'publish' ? '发布公告' : '撤回公告'"
      style="width: min(520px, calc(100vw - 32px))"
    >
      <NAlert :type="action === 'publish' ? 'info' : 'warning'" :bordered="false" class="mb-16px">
        {{
          action === 'publish'
            ? '发布后显示在目标用户顶部铃铛中，并提示未读。重新发布会再次提示未读。'
            : '撤回后公告不再作为有效通知展示，可继续编辑后重新发布。'
        }}
      </NAlert>
      <NForm ref="actionFormRef" :model="actionForm" label-placement="top">
        <NFormItem
          label="操作原因"
          path="reason"
          :rule="{ required: true, min: 4, message: '请填写不少于 4 个字的原因' }"
        >
          <NInput v-model:value="actionForm.reason" type="textarea" :rows="3" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="actionVisible = false">取消</NButton>
          <NButton :type="action === 'publish' ? 'primary' : 'warning'" :loading="saving" @click="changeStatus">
            确认{{ action === 'publish' ? '发布' : '撤回' }}
          </NButton>
        </NSpace>
      </template>
    </NModal>
    <NModal
      v-model:show="previewVisible"
      preset="card"
      title="用户端预览"
      style="width: min(460px, calc(100vw - 32px))"
    >
      <div class="user-preview">
        <div class="preview-meta">
          <span>站内公告 · {{ audienceLabel[form.audience] }}</span>
          <span>发布后显示时间</span>
        </div>
        <h2>{{ form.title.trim() || '公告标题' }}</h2>
        <p v-if="form.summary.trim()" class="preview-summary">{{ form.summary }}</p>
        <div class="preview-content">{{ form.content || '在这里预览公告正文' }}</div>
      </div>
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
.notice-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 18px;
}
.notice-head span {
  color: var(--n-text-color-3);
  font-size: 10px;
}
.notice-head h2 {
  margin: 4px 0 0;
  font-size: 22px;
}
.notice-content {
  margin-top: 20px;
  padding: 18px;
  border: 1px solid var(--n-border-color);
  border-radius: 9px;
  line-height: 1.9;
  white-space: pre-wrap;
}
.user-preview {
  padding: 8px 0;
}
.preview-meta {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  color: var(--n-text-color-3);
  font-size: 11px;
}
.user-preview h2 {
  margin: 18px 0;
  font-size: 21px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.preview-summary {
  padding: 4px 12px;
  border-left: 2px solid var(--n-color-target);
  color: var(--n-text-color-3);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.preview-content {
  margin-top: 22px;
  font-size: 13px;
  line-height: 1.95;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>

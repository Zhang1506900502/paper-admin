<script setup lang="ts">
// Route domain: customer operations.
import { h, reactive, ref } from 'vue';
import type { DataTableColumns, FormInst } from 'naive-ui';
import { NButton, NSpace, NTag } from 'naive-ui';
import {
  fetchAdminTicketDetail,
  fetchAdminTickets,
  fetchCreateAdminTicket,
  fetchUpdateAdminTicket,
  fetchAdminManagers as fetchAdmins
} from '@/service/api';
defineOptions({ name: 'Tickets' });
const loading = ref(false),
  detailLoading = ref(false),
  saving = ref(false);
const items = ref<Api.Admin.TicketItem[]>([]),
  total = ref(0),
  detail = ref<Api.Admin.TicketDetail | null>(null),
  admins = ref<Api.Admin.AdminManagerItem[]>([]),
  target = ref<Api.Admin.TicketItem | null>(null);
const detailVisible = ref(false),
  createVisible = ref(false),
  updateVisible = ref(false),
  formRef = ref<FormInst | null>(null);
const filters = reactive({ page: 1, page_size: 20, keyword: '', status: '', category: '', priority: '' });
const createForm = reactive<Api.Admin.CreateTicketParams>({
  user_id: 0,
  category: 'feedback',
  priority: 'normal',
  subject: '',
  content: '',
  contact: '',
  attachment_urls: []
});
const updateForm = reactive<Api.Admin.UpdateTicketParams>({
  status: 'processing',
  priority: 'normal',
  assigned_admin_id: 0,
  note: ''
});
const date = (v: string) => (v ? new Date(v).toLocaleString('zh-CN') : '-');
const statusLabel: Record<string, string> = {
  open: '待处理',
  processing: '处理中',
  resolved: '已解决',
  closed: '已关闭'
};
const categoryLabel: Record<string, string> = {
  feedback: '意见反馈',
  billing: '支付计费',
  generation: '生成任务',
  content: '内容资产',
  account: '账户问题',
  other: '其他'
};
const priorityLabel: Record<string, string> = { low: '低', normal: '普通', high: '高', urgent: '紧急' };
const statusType = (v: string) =>
  (({ open: 'warning', processing: 'info', resolved: 'success', closed: 'default' }) as const)[v] || 'default';
const priorityType = (v: string) =>
  (({ urgent: 'error', high: 'warning', normal: 'info', low: 'default' }) as const)[v] || 'default';
async function load() {
  loading.value = true;
  const { data } = await fetchAdminTickets({
    ...filters,
    keyword: filters.keyword.trim() || undefined,
    status: filters.status || undefined,
    category: filters.category || undefined,
    priority: filters.priority || undefined
  });
  if (data) {
    items.value = data.items;
    total.value = data.total;
  }
  loading.value = false;
}
async function loadAdmins() {
  const { data } = await fetchAdmins({ page: 1, page_size: 100, status: 1 });
  if (data) admins.value = data.items;
}
async function openDetail(r: Api.Admin.TicketItem) {
  detailVisible.value = true;
  detailLoading.value = true;
  const { data } = await fetchAdminTicketDetail(r.ticket_no);
  if (data) detail.value = data;
  detailLoading.value = false;
}
function openCreate() {
  Object.assign(createForm, {
    user_id: 0,
    category: 'feedback',
    priority: 'normal',
    subject: '',
    content: '',
    contact: '',
    attachment_urls: []
  });
  createVisible.value = true;
}
async function createTicket() {
  await formRef.value?.validate();
  saving.value = true;
  const { error } = await fetchCreateAdminTicket({ ...createForm, user_id: Number(createForm.user_id) || 0 });
  saving.value = false;
  if (!error) {
    window.$message?.success('工单已创建');
    createVisible.value = false;
    await load();
  }
}
function openUpdate(r: Api.Admin.TicketItem) {
  target.value = r;
  Object.assign(updateForm, {
    status: r.status === 'open' ? 'processing' : r.status,
    priority: r.priority,
    assigned_admin_id: r.assigned_admin_id || 0,
    note: ''
  });
  updateVisible.value = true;
}
async function update() {
  await formRef.value?.validate();
  if (!target.value) return;
  saving.value = true;
  const { error } = await fetchUpdateAdminTicket(target.value.ticket_no, {
    ...updateForm,
    assigned_admin_id: Number(updateForm.assigned_admin_id) || 0,
    note: updateForm.note.trim()
  });
  saving.value = false;
  if (!error) {
    window.$message?.success('工单已更新');
    updateVisible.value = false;
    await load();
  }
}
const columns: DataTableColumns<Api.Admin.TicketItem> = [
  {
    title: '工单',
    key: 'subject',
    width: 300,
    render: r =>
      h('div', { class: 'stack-cell' }, [
        h('strong', r.subject),
        h('span', `${r.ticket_no} · ${categoryLabel[r.category]}`)
      ])
  },
  {
    title: '用户',
    key: 'username',
    width: 150,
    render: r => (r.user_id ? (r.nickname ? `${r.nickname}（${r.username}）` : r.username) : '未关联用户')
  },
  {
    title: '优先级',
    key: 'priority',
    width: 90,
    render: r =>
      h(NTag, { size: 'small', type: priorityType(r.priority) }, { default: () => priorityLabel[r.priority] })
  },
  {
    title: '状态',
    key: 'status',
    width: 100,
    render: r => h(NTag, { size: 'small', type: statusType(r.status) }, { default: () => statusLabel[r.status] })
  },
  { title: '处理人', key: 'assigned_admin_name', width: 120, render: r => r.assigned_admin_name || '未分派' },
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
              { size: 'small', type: 'primary', secondary: true, onClick: () => openUpdate(r) },
              { default: () => '处理' }
            )
          ]
        }
      )
  }
];
Promise.all([load(), loadAdmins()]);
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="page-intro">
      <div>
        <p>SUPPORT DESK</p>
        <h1>用户反馈与工单</h1>
        <span>把反馈、责任人、状态推进和处理记录收拢到同一条时间线。</span>
      </div>
      <NButton type="primary" @click="openCreate">创建工单</NButton>
    </NCard>
    <NCard :bordered="false">
      <div class="filter-bar">
        <NInput
          v-model:value="filters.keyword"
          clearable
          placeholder="工单号、标题或用户"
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
          v-model:value="filters.category"
          clearable
          placeholder="全部分类"
          style="width: 140px"
          :options="Object.entries(categoryLabel).map(([value, label]) => ({ value, label }))"
        />
        <NSelect
          v-model:value="filters.priority"
          clearable
          placeholder="全部优先级"
          style="width: 130px"
          :options="Object.entries(priorityLabel).map(([value, label]) => ({ value, label }))"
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
    <NDrawer v-model:show="detailVisible" :width="700">
      <NDrawerContent title="工单档案" closable>
        <NSpin :show="detailLoading">
          <template v-if="detail">
            <div class="ticket-head">
              <div>
                <span>{{ detail.ticket.ticket_no }}</span>
                <h2>{{ detail.ticket.subject }}</h2>
              </div>
              <NTag :type="statusType(detail.ticket.status)">{{ statusLabel[detail.ticket.status] }}</NTag>
            </div>
            <NDescriptions bordered :column="2" size="small" label-placement="top">
              <NDescriptionsItem label="分类 / 优先级">
                {{ categoryLabel[detail.ticket.category] }} · {{ priorityLabel[detail.ticket.priority] }}
              </NDescriptionsItem>
              <NDescriptionsItem label="处理人">{{ detail.ticket.assigned_admin_name || '未分派' }}</NDescriptionsItem>
              <NDescriptionsItem label="用户">
                {{ detail.ticket.user_id ? detail.ticket.nickname || detail.ticket.username : '未关联用户' }}
              </NDescriptionsItem>
              <NDescriptionsItem label="联系方式">{{ detail.ticket.contact || '-' }}</NDescriptionsItem>
              <NDescriptionsItem label="内容" :span="2">
                <div class="ticket-content">{{ detail.ticket.content }}</div>
              </NDescriptionsItem>
            </NDescriptions>
            <h3 class="section-title">处理时间线</h3>
            <NTimeline>
              <NTimelineItem
                v-for="record in detail.records"
                :key="record.id"
                :title="`${record.admin_name} · ${record.action}`"
                :time="date(record.created_at)"
                :content="`${record.content}${record.from_status || record.to_status ? `（${statusLabel[record.from_status] || record.from_status || '创建'} → ${statusLabel[record.to_status] || record.to_status}）` : ''}`"
              />
            </NTimeline>
          </template>
        </NSpin>
      </NDrawerContent>
    </NDrawer>
    <NModal v-model:show="createVisible" preset="card" title="创建反馈工单" style="width: 620px">
      <NForm ref="formRef" :model="createForm" label-placement="top">
        <NGrid :cols="2" :x-gap="12">
          <NFormItemGi label="关联用户数字 ID">
            <NInputNumber v-model:value="createForm.user_id" :min="0" />
          </NFormItemGi>
          <NFormItemGi label="联系方式"><NInput v-model:value="createForm.contact" /></NFormItemGi>
          <NFormItemGi label="分类">
            <NSelect
              v-model:value="createForm.category"
              :options="Object.entries(categoryLabel).map(([value, label]) => ({ value, label }))"
            />
          </NFormItemGi>
          <NFormItemGi label="优先级">
            <NSelect
              v-model:value="createForm.priority"
              :options="Object.entries(priorityLabel).map(([value, label]) => ({ value, label }))"
            />
          </NFormItemGi>
        </NGrid>
        <NFormItem label="标题" path="subject" :rule="{ required: true, min: 2, message: '请输入工单标题' }">
          <NInput v-model:value="createForm.subject" />
        </NFormItem>
        <NFormItem
          label="反馈内容"
          path="content"
          :rule="{ required: true, min: 4, message: '请填写不少于 4 个字的内容' }"
        >
          <NInput v-model:value="createForm.content" type="textarea" :rows="4" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="createVisible = false">取消</NButton>
          <NButton type="primary" :loading="saving" @click="createTicket">创建工单</NButton>
        </NSpace>
      </template>
    </NModal>
    <NModal v-model:show="updateVisible" preset="card" title="处理工单" style="width: 560px">
      <NForm ref="formRef" :model="updateForm" label-placement="top">
        <NGrid :cols="2" :x-gap="12">
          <NFormItemGi label="状态">
            <NSelect
              v-model:value="updateForm.status"
              :options="Object.entries(statusLabel).map(([value, label]) => ({ value, label }))"
            />
          </NFormItemGi>
          <NFormItemGi label="优先级">
            <NSelect
              v-model:value="updateForm.priority"
              :options="Object.entries(priorityLabel).map(([value, label]) => ({ value, label }))"
            />
          </NFormItemGi>
        </NGrid>
        <NFormItem label="处理人">
          <NSelect
            v-model:value="updateForm.assigned_admin_id"
            clearable
            :options="admins.map(a => ({ label: a.nickname || a.username, value: a.user_id }))"
          />
        </NFormItem>
        <NFormItem
          label="处理记录"
          path="note"
          :rule="{ required: true, min: 4, message: '请填写不少于 4 个字的处理记录' }"
        >
          <NInput v-model:value="updateForm.note" type="textarea" :rows="4" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="updateVisible = false">取消</NButton>
          <NButton type="primary" :loading="saving" @click="update">保存处理</NButton>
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
.ticket-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 18px;
}
.ticket-head span {
  color: var(--n-text-color-3);
  font-size: 10px;
}
.ticket-head h2 {
  margin: 4px 0 0;
  font-size: 20px;
}
.ticket-content {
  line-height: 1.8;
  white-space: pre-wrap;
}
.section-title {
  margin: 24px 0 14px;
  font-size: 14px;
}
</style>

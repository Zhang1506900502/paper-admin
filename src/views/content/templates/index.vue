<script setup lang="ts">
import { computed, h, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import type { DataTableColumns } from 'naive-ui';
import { NButton, NPopconfirm, NSpace, NTag } from 'naive-ui';
import {
  deleteTemplate,
  fetchTemplates,
  fetchTemplatePreview,
  retryTemplate,
  updateTemplate,
  uploadTemplate
} from '@/service/api/templates';
import type { DocumentTemplate, TemplateMetadata, TemplatePage } from '@/service/api/templates';
import { useAuthStore } from '@/store/modules/auth';

defineOptions({ name: 'TemplateAdmin' });
const authStore = useAuthStore();
const canManage = computed(() => authStore.userInfo.buttons.includes('template:manage'));
const purpose = ref<'template' | 'draft-example'>('template');
const isExample = computed(() => purpose.value === 'draft-example');
const draftTypes = [
  { value: 'ai-smart', label: '智能写作' },
  { value: 'graduation-thesis', label: '毕业论文' },
  { value: 'journal-paper', label: '期刊论文' },
  { value: 'professional-title-paper', label: '职称论文' },
  { value: 'course-paper', label: '课程论文' },
  { value: 'topic-selection', label: '论文选题' },
  { value: 'opening-report', label: '开题报告' },
  { value: 'task-book', label: '任务书' },
  { value: 'midterm-report', label: '中期检查报告' },
  { value: 'research-proposal', label: '课题申报书' },
  { value: 'closing-report', label: '结题报告' },
  { value: 'feasibility-report', label: '可行性研究报告' },
  { value: 'literature-review', label: '文献综述' },
  { value: 'lab-report', label: '实验报告' },
  { value: 'survey-report', label: '调研报告' },
  { value: 'practice-report', label: '实践报告' },
  { value: 'internship-report', label: '实习报告' },
  { value: 'book-report', label: '读书报告' },
  { value: 'business-plan', label: '商业计划书' },
  { value: 'career-plan', label: '职业规划书' },
  { value: 'lesson-plan', label: '教学设计' },
  { value: 'work-summary', label: '工作总结' },
  { value: 'reflection', label: '心得体会' },
  { value: 'party-application', label: '入党申请书' },
  { value: 'thought-report', label: '思想汇报' },
  { value: 'acknowledgement', label: '论文致谢' },
  { value: 'speech', label: '演讲稿' },
  { value: 'defense-ppt', label: '演示文稿' },
  { value: 'argumentation-report', label: '论证报告' }
];
const categories = [
  { label: '学位论文', value: 'degree' },
  { label: '期刊投稿', value: 'journal' },
  { label: '研究报告', value: 'report' }
];
const statusLabels = { pending: '等待生成', processing: '生成中', ready: '已生成', failed: '生成失败' };
const items = ref<DocumentTemplate[]>([]);
const total = ref(0);
const loading = ref(false);
const saving = ref(false);
const editing = ref<DocumentTemplate | null>(null);
const showForm = ref(false);
const showPreview = ref(false);
const previewLoading = ref(false);
const previewTitle = ref('');
const previewPages = ref<TemplatePage[]>([]);
const file = ref<File | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const filters = reactive({ page: 1, keyword: '', category: '' });
const form = reactive<TemplateMetadata>({
  purpose: 'template',
  draft_type: '',
  name: '',
  school: '',
  category: 'degree',
  summary: '',
  sort_order: 0,
  enabled: false
});
let timer: ReturnType<typeof setInterval> | undefined;
let previewRequest = 0;
let listRequest = 0;

async function load() {
  if (!canManage.value) return;
  const requestId = ++listRequest;
  loading.value = true;
  try {
    const { data } = await fetchTemplates({ ...filters, purpose: purpose.value });
    if (requestId === listRequest && data) {
      items.value = data.items;
      total.value = data.total;
    }
  } finally {
    if (requestId === listRequest) loading.value = false;
  }
}

function openForm(item: DocumentTemplate | null = null) {
  editing.value = item;
  Object.assign(
    form,
    item
      ? {
          purpose: item.purpose,
          draft_type: item.draft_type,
          name: item.name,
          school: item.school,
          category: item.category,
          summary: item.summary,
          sort_order: item.sort_order,
          enabled: item.enabled
        }
      : {
          purpose: purpose.value,
          draft_type: isExample.value ? draftTypes[0].value : '',
          name: '',
          school: '',
          category: isExample.value ? 'report' : 'degree',
          summary: '',
          sort_order: 0,
          enabled: false
        }
  );
  file.value = null;
  if (fileInput.value) fileInput.value.value = '';
  showForm.value = true;
}

function selectFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const selected = input.files?.[0];
  file.value = null;
  if (!selected) return;
  if (!selected.name.toLowerCase().endsWith('.docx') || selected.size > 20 * 1024 * 1024) {
    window.$message?.error('请选择不超过 20 MB 的 DOCX 文件');
    input.value = '';
    return;
  }
  file.value = selected;
  if (!form.name) form.name = selected.name.replace(/\.docx$/i, '');
}

async function save() {
  if (!form.name.trim() || (!editing.value && !file.value)) {
    window.$message?.warning('请填写名称并选择 DOCX 文件');
    return;
  }
  saving.value = true;
  try {
    const { error } = editing.value
      ? await updateTemplate(editing.value.id, { ...form })
      : await uploadTemplate(file.value!, { ...form });
    if (!error) {
      window.$message?.success(editing.value ? '模板配置已保存' : '上传成功，后台正在生成缩略图；完成后可预览并上架');
      showForm.value = false;
      await load();
    }
  } finally {
    saving.value = false;
  }
}

async function preview(item: DocumentTemplate) {
  const requestId = ++previewRequest;
  previewTitle.value = item.name;
  previewPages.value = [];
  showPreview.value = true;
  previewLoading.value = true;
  try {
    const { data } = await fetchTemplatePreview(item.id);
    if (requestId === previewRequest && data) previewPages.value = data;
  } finally {
    if (requestId === previewRequest) previewLoading.value = false;
  }
}

async function retry(item: DocumentTemplate) {
  const { error } = await retryTemplate(item.id);
  if (!error) {
    window.$message?.success('已重新排队');
    await load();
  }
}

async function remove(item: DocumentTemplate) {
  const { error } = await deleteTemplate(item.id);
  if (!error) {
    window.$message?.success('模板已删除');
    await load();
  }
}

const columns = computed<DataTableColumns<DocumentTemplate>>(() => [
  { title: '模板名称', key: 'name', minWidth: 180 },
  isExample.value
    ? {
        title: '初稿类型',
        key: 'draft_type',
        minWidth: 160,
        render: item => draftTypes.find(type => type.value === item.draft_type)?.label || item.draft_type || ''
      }
    : { title: '学校', key: 'school', minWidth: 160, render: item => item.school || '通用模板' },
  {
    title: '分类',
    key: 'category',
    width: 100,
    render: item => categories.find(category => category.value === item.category)?.label || item.category
  },
  { title: '排序', key: 'sort_order', width: 70 },
  {
    title: '缩略图',
    key: 'status',
    width: 110,
    render: item =>
      h(
        NTag,
        {
          type: item.status === 'failed' ? 'error' : item.status === 'ready' ? 'success' : 'warning',
          title: item.error
        },
        { default: () => statusLabels[item.status] }
      )
  },
  { title: '展示', key: 'enabled', width: 80, render: item => (item.enabled ? '已上架' : '未上架') },
  {
    title: '操作',
    key: 'actions',
    width: 320,
    render: item =>
      h(
        NSpace,
        {},
        {
          default: () => [
            h(
              NButton,
              { size: 'small', disabled: item.status !== 'ready', onClick: () => preview(item) },
              { default: () => '预览' }
            ),
            h(NButton, { size: 'small', onClick: () => openForm(item) }, { default: () => '配置' }),
            ...(isExample.value
              ? [
                  h(
                    NButton,
                    {
                      size: 'small',
                      onClick: () => {
                        openForm();
                        form.draft_type = item.draft_type;
                      }
                    },
                    { default: () => '上传新版本' }
                  )
                ]
              : []),
            ...(item.status === 'failed'
              ? [h(NButton, { size: 'small', onClick: () => retry(item) }, { default: () => '重试' })]
              : []),
            h(
              NPopconfirm,
              { onPositiveClick: () => remove(item) },
              {
                trigger: () =>
                  h(
                    NButton,
                    { size: 'small', type: 'error', quaternary: true, disabled: !canManage.value },
                    { default: () => '删除' }
                  ),
                default: () => `确认删除「${item.name}」吗？删除后无法恢复。`
              }
            )
          ]
        }
      )
  }
]);

watch(purpose, () => {
  filters.page = 1;
  filters.keyword = '';
  filters.category = '';
  items.value = [];
  total.value = 0;
  showForm.value = false;
  load();
});

function pollPendingItems() {
  if (document.hidden || loading.value) return;
  if (items.value.some(item => item.status === 'pending' || item.status === 'processing')) load();
}

function handleVisibilityChange() {
  if (!document.hidden) pollPendingItems();
}

onMounted(() => {
  load();
  timer = setInterval(pollPendingItems, 4000);
  document.addEventListener('visibilitychange', handleVisibilityChange);
});
onUnmounted(() => {
  clearInterval(timer);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  previewRequest++;
  listRequest++;
});
</script>

<template>
  <NSpace vertical :size="16">
    <NCard title="文档模板与示例">
      <NTabs v-model:value="purpose" type="line" class="mb-4">
        <NTab name="template">学校模板</NTab>
        <NTab name="draft-example">AI 初稿示例</NTab>
      </NTabs>
      <template #header-extra>
        <NButton type="primary" :disabled="!canManage" @click="openForm()">
          {{ isExample ? '上传 DOCX 示例' : '上传 DOCX 模板' }}
        </NButton>
      </template>
      <NAlert v-if="!canManage" type="warning">仅超级管理员和运营管理员可管理文档模板与示例。</NAlert>
      <NAlert v-if="isExample" type="info" :bordered="false">
        为每种初稿类型上传真实生成的 DOCX
        文档。预览确认后，在配置中开启发布；同一类型只展示一份，发布新版本会自动替换旧版本。用户预览文档页面，点击“去 AI
        编辑器查看”后，将原文件复制到其写作并打开编辑器。
      </NAlert>
      <NAlert v-else type="info" :bordered="false">
        仅维护 DOCX 文件；上传时自动解析字体、段落与页面参数，应用时直接使用参数并保留当前正文。上传后自动生成前 20
        页缩略图，第一页用作封面。预览确认后上架，编辑器模板库即可展示；后续新增学校无需修改前端代码。
      </NAlert>
      <NSpace class="mt-4" align="center">
        <NInput
          v-model:value="filters.keyword"
          clearable
          :placeholder="isExample ? '搜索示例名称' : '搜索学校或模板名称'"
          @keyup.enter="
            filters.page = 1;
            load();
          "
        />
        <NSelect
          v-if="!isExample"
          v-model:value="filters.category"
          :options="[{ label: '全部分类', value: '' }, ...categories]"
          style="width: 150px"
        />
        <NButton
          @click="
            filters.page = 1;
            load();
          "
        >
          查询
        </NButton>
        <NButton :loading="loading" @click="load">刷新</NButton>
      </NSpace>
      <NDataTable class="mt-4" :columns="columns" :data="items" :loading="loading" :scroll-x="1020" />
      <NPagination v-model:page="filters.page" class="mt-4" :page-size="24" :item-count="total" @update:page="load" />
    </NCard>
    <NModal
      v-model:show="showForm"
      preset="card"
      :title="editing ? (isExample ? '配置初稿示例' : '配置模板') : isExample ? '上传初稿示例' : '上传模板'"
      style="width: min(620px, 95vw)"
    >
      <NForm :model="form" label-placement="top">
        <NFormItem :label="isExample ? '示例名称' : '模板名称'" required>
          <NInput v-model:value="form.name" :maxlength="120" />
        </NFormItem>
        <NFormItem v-if="isExample" label="初稿类型" required>
          <NSelect v-model:value="form.draft_type" :options="draftTypes" :disabled="Boolean(editing)" />
        </NFormItem>
        <NFormItem v-else label="学校（留空表示通用）">
          <NInput v-model:value="form.school" :maxlength="120" />
        </NFormItem>
        <NFormItem v-if="!isExample" label="分类">
          <NSelect v-model:value="form.category" :options="categories" />
        </NFormItem>
        <NFormItem label="说明"><NInput v-model:value="form.summary" type="textarea" :maxlength="1000" /></NFormItem>
        <NFormItem label="排序（数字越小越靠前）">
          <NInputNumber v-model:value="form.sort_order" :min="0" :max="1000000" :precision="0" />
        </NFormItem>
        <NFormItem v-if="!editing" label="DOCX 文件" required>
          <input ref="fileInput" type="file" accept=".docx" @change="selectFile" />
        </NFormItem>
        <NFormItem v-else :label="isExample ? '发布到 AI 初稿' : '上架到编辑器'">
          <NSwitch v-model:value="form.enabled" :disabled="editing.status !== 'ready'" />
        </NFormItem>
        <NAlert v-if="editing?.error" type="error">{{ editing.error }}</NAlert>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton :disabled="saving" @click="showForm = false">取消</NButton>
          <NButton type="primary" :loading="saving" @click="save">
            {{ editing ? '保存配置' : '上传并生成缩略图' }}
          </NButton>
        </NSpace>
      </template>
    </NModal>
    <NModal
      v-model:show="showPreview"
      preset="card"
      :title="previewTitle"
      style="width: min(1000px, 95vw); max-height: 90vh; overflow-y: auto"
    >
      <NSpin :show="previewLoading">
        <NImageGroup>
          <div class="preview-pages">
            <figure v-for="(page, index) in previewPages" :key="index">
              <NImage :src="page.imageUrl" :alt="page.title" width="180" />
              <figcaption>{{ index === 0 ? '封面 · ' : '' }}{{ page.title }}</figcaption>
            </figure>
          </div>
        </NImageGroup>
      </NSpin>
    </NModal>
  </NSpace>
</template>

<style scoped>
.preview-pages {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  min-height: 120px;
}
.preview-pages figure {
  margin: 0;
}
.preview-pages figcaption {
  margin-top: 8px;
  text-align: center;
}
</style>

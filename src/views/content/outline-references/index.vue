<script setup lang="ts">
import { computed, h, onMounted, onUnmounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { NButton, NSpace, NTag } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import {
  deleteReferenceOutline,
  fetchReferenceOutlines,
  researchTypes,
  parseReferenceOutline,
  saveReferenceOutline,
  setReferenceOutlineEnabled
} from '@/service/api/outline-references';
import type {
  ReferenceOutline,
  ReferenceOutlineMetadata,
  ReferenceOutlineChapter
} from '@/service/api/outline-references';
import { useAuthStore } from '@/store/modules/auth';

defineOptions({ name: 'OutlineReferenceAdmin' });
const router = useRouter();
const auth = useAuthStore();
const canManage = computed(() => auth.userInfo.buttons.includes('outline:manage'));
const items = ref<ReferenceOutline[]>([]);
const total = ref(0);
const loading = ref(false);
const saving = ref(false);
const showForm = ref(false);
const editingId = ref<string>();
const editorTab = ref('outline');
const activeChapterIndex = ref(0);
const filters = reactive({ page: 1, page_size: 20, keyword: '', research_type: '', enabled: '' });
const emptyForm = (): ReferenceOutlineMetadata => ({
  title: '',
  research_type: 'cross-sectional',
  disciplines: [],
  levels: [],
  keywords: [],
  methods: [],
  word_min: 0,
  word_max: 0,
  applies_when: '',
  source_title: '',
  source_url: '',
  origin: 'editorial-prototype',
  outline_text: '',
  chapters: [],
  enabled: true,
  sort_order: 100
});
const form = reactive(emptyForm());
const activeChapter = computed(() => form.chapters[activeChapterIndex.value]);
const importText = ref('');
const showImport = ref(false);
const parsing = ref(false);
const importError = ref('');
let importRequest = 0;
const roleOptions = [
  ['introduction', '绪论'],
  ['related_work', '相关研究'],
  ['methods', '研究方法'],
  ['results', '结果'],
  ['discussion', '讨论'],
  ['results_discussion', '结果与讨论'],
  ['conclusion', '结论'],
  ['analysis', '分析'],
  ['recommendations', '建议'],
  ['requirements', '需求'],
  ['design', '系统设计'],
  ['implementation', '实现'],
  ['evaluation', '评价'],
  ['theory', '理论'],
  ['interpretation', '解释'],
  ['normative', '规范分析'],
  ['creation', '创作'],
  ['synthesis', '综合分析'],
  ['algorithm', '算法']
].map(([value, label]) => ({ value, label }));
const importExamples = {
  plain:
    '1 绪论\n1.1 研究背景\n2 对象与方法\n2.1 研究对象\n3 调查结果\n3.1 知信行水平\n4 讨论\n4.1 结果解释与局限\n5 结论\n5.1 主要结论',
  notes:
    '1 绪论\n说明：介绍背景与研究问题，不提前展开结果。\n1.1 研究背景\n说明：交代研究对象和问题背景。\n2 对象与方法：说明调查对象与统计方法。\n2.1 研究对象：说明纳入与排除条件。\n3 调查结果\n3.1 知信行水平\n4 讨论\n说明：解释发现、比较文献并说明局限。\n4.1 结果解释与局限\n5 结论\n说明：简短回答研究问题。\n5.1 主要结论',
  json: JSON.stringify(
    {
      chapters: [
        { title: '绪论', desc: '介绍研究背景与问题', children: [{ title: '研究背景', desc: '说明研究背景' }] },
        { title: '分析', desc: '依据材料分析问题', children: [{ title: '材料分析', desc: '分析已有材料' }] },
        { title: '结论', desc: '回答研究问题', children: [{ title: '主要结论', desc: '简短归纳' }] }
      ]
    },
    null,
    2
  )
};
const origins = [
  { label: '编辑整理的结构', value: 'editorial-prototype' },
  { label: '真实论文目录', value: 'published-outline' },
  { label: '学校 / 机构模板', value: 'institutional-template' }
];
const levels = [
  { label: '大专', value: 'junior' },
  { label: '本科', value: 'bachelor' },
  { label: '本科-学术天才', value: 'bachelor-elite' },
  { label: '硕士', value: 'master' },
  { label: '博士', value: 'phd' }
];
const statusOptions = [
  { label: '全部状态', value: '' },
  { label: '已启用', value: 'true' },
  { label: '已停用', value: 'false' }
];
let listRequest = 0;
async function load() {
  if (!canManage.value) return;
  const requestId = ++listRequest;
  loading.value = true;
  try {
    const { data } = await fetchReferenceOutlines({ ...filters });
    if (data && requestId === listRequest) {
      items.value = data.items;
      total.value = data.total;
    }
  } finally {
    if (requestId === listRequest) loading.value = false;
  }
}
function search() {
  filters.page = 1;
  load();
}
function edit(item?: ReferenceOutline) {
  editingId.value = item?.id;
  const defaults = emptyForm();
  for (const key of Object.keys(defaults) as Array<keyof ReferenceOutlineMetadata>) {
    Object.assign(form, { [key]: item ? JSON.parse(JSON.stringify(item[key])) : defaults[key] });
  }
  editorTab.value = 'outline';
  activeChapterIndex.value = 0;
  importRequest++;
  showImport.value = false;
  importText.value = '';
  importError.value = '';
  showForm.value = true;
}
const preview = computed(() =>
  form.chapters.flatMap((chapter, index) => [
    { section: false, text: `${index + 1} ${chapter.title || '未填写章标题'}` },
    ...chapter.children.map((child, at) => ({
      section: true,
      text: `${index + 1}.${at + 1} ${child.title || '未填写节标题'}`
    }))
  ])
);
async function save() {
  if (!form.title.trim() || !form.chapters.length) {
    window.$message?.warning('请填写参考题目或名称，并添加章节或导入提纲');
    return;
  }
  saving.value = true;
  try {
    const { error } = await saveReferenceOutline(
      { ...form, outline_text: preview.value.map(line => line.text).join('\n') },
      editingId.value
    );
    if (!error) {
      window.$message?.success('已保存，下一次提纲生成将使用最新参考库');
      showForm.value = false;
      await load();
    }
  } finally {
    saving.value = false;
  }
}
async function toggle(item: ReferenceOutline) {
  const { error } = await setReferenceOutlineEnabled(item.id, !item.enabled);
  if (!error) {
    window.$message?.success(item.enabled ? '已停用' : '已启用');
    await load();
  }
}
function remove(item: ReferenceOutline) {
  window.$dialog?.warning({
    title: '删除参考提纲',
    content: `删除“${item.title}”后，后续生成将不再检索此条目。`,
    positiveText: '删除',
    negativeText: '取消',
    onPositiveClick: async () => {
      const { error } = await deleteReferenceOutline(item.id);
      if (error) return false;
      window.$message?.success('已删除');
      await load();
      return true;
    }
  });
}
function openImport() {
  importError.value = '';
  showImport.value = true;
}
async function importOutline() {
  const requestId = ++importRequest;
  parsing.value = true;
  importError.value = '';
  try {
    const { data, error } = await parseReferenceOutline(importText.value);
    if (requestId !== importRequest || !showForm.value) return;
    if (data && !error) {
      form.chapters = data.chapters;
      activeChapterIndex.value = 0;
      editorTab.value = 'outline';
      form.outline_text = data.outline_text;
      showImport.value = false;
      window.$message?.success('已将标题和职责说明分别填入，可继续编辑');
    } else {
      importError.value = '解析失败，请根据错误提示调整粘贴内容。';
    }
  } finally {
    if (requestId === importRequest) parsing.value = false;
  }
}
function addChapter() {
  if (form.chapters.length >= 8) return;
  form.chapters.push({ title: '', role: '', desc: '', children: [] });
  activeChapterIndex.value = form.chapters.length - 1;
}
function addSection(chapter: ReferenceOutlineChapter) {
  if (chapter.children.length < 6) chapter.children.push({ title: '', desc: '' });
}
function moveChapter(direction: number) {
  const next = activeChapterIndex.value + direction;
  if (next < 0 || next >= form.chapters.length) return;
  const [chapter] = form.chapters.splice(activeChapterIndex.value, 1);
  form.chapters.splice(next, 0, chapter);
  activeChapterIndex.value = next;
}
function removeChapter() {
  form.chapters.splice(activeChapterIndex.value, 1);
  activeChapterIndex.value = Math.max(0, Math.min(activeChapterIndex.value, form.chapters.length - 1));
}
const columns: DataTableColumns<ReferenceOutline> = [
  { title: '参考题目 / 名称', key: 'title', minWidth: 230 },
  {
    title: '研究类型',
    key: 'research_type',
    width: 145,
    render: item => researchTypes.find(type => type.value === item.research_type)?.label || item.research_type
  },
  {
    title: '学历层次',
    key: 'levels',
    width: 190,
    render: item =>
      item.levels?.length
        ? h(
            NSpace,
            { size: 4 },
            {
              default: () =>
                item.levels.map(level =>
                  h(
                    NTag,
                    { size: 'small' },
                    { default: () => levels.find(option => option.value === level)?.label || level }
                  )
                )
            }
          )
        : '学历不限'
  },
  {
    title: '专业与关键词',
    key: 'keywords',
    minWidth: 240,
    render: item => [...item.disciplines, ...item.keywords].join('、') || '通用'
  },
  {
    title: '资料性质',
    key: 'origin',
    width: 150,
    render: item => origins.find(origin => origin.value === item.origin)?.label || item.origin
  },
  { title: '结构', key: 'chapters', width: 70, render: item => `${item.chapters.length} 章` },
  {
    title: '状态',
    key: 'enabled',
    width: 90,
    render: item =>
      h(NTag, { type: item.enabled ? 'success' : 'default' }, { default: () => (item.enabled ? '已启用' : '已停用') })
  },
  {
    title: '操作',
    key: 'actions',
    width: 235,
    render: item =>
      h(
        NSpace,
        {},
        {
          default: () => [
            h(NButton, { size: 'small', onClick: () => edit(item) }, { default: () => '查看 / 编辑' }),
            h(
              NButton,
              { size: 'small', onClick: () => toggle(item) },
              { default: () => (item.enabled ? '停用' : '启用') }
            ),
            h(
              NButton,
              { size: 'small', type: 'error', ghost: true, onClick: () => remove(item) },
              { default: () => '删除' }
            )
          ]
        }
      )
  }
];
onMounted(load);
onUnmounted(() => {
  listRequest++;
  importRequest++;
});
</script>

<template>
  <NSpace vertical :size="16">
    <NAlert type="info" show-icon>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span>该模块已统一收编至【写作语义中心】（L0～L4 统一管理），点击前往写作语义中心</span>
        <NButton size="small" type="primary" secondary @click="router.push('/content/writing-materials')">
          前往写作语义中心 →
        </NButton>
      </div>
    </NAlert>
    <NCard title="参考提纲库">
      <template #header-extra>
        <NButton type="primary" :disabled="!canManage" @click="edit()">新增参考提纲</NButton>
      </template>
      <NAlert v-if="!canManage" type="warning">仅超级管理员和运营管理员可管理参考提纲。</NAlert>
      <NAlert type="info" :bordered="false">
        把好的论文目录整理到这里。生成时会选择适用当前学历层次或学历不限的资料，优先使用学历匹配的资料，再结合题目、研究类型和关键词调整结构；保存后立即用于后续生成。
      </NAlert>
      <NSpace class="mt-4" align="center">
        <NInput
          v-model:value="filters.keyword"
          clearable
          placeholder="搜索题目、专业或关键词"
          style="width: 260px"
          @keyup.enter="search"
        />
        <NSelect
          v-model:value="filters.research_type"
          :options="[{ label: '全部研究类型', value: '' }, ...researchTypes]"
          style="width: 180px"
        />
        <NSelect v-model:value="filters.enabled" :options="statusOptions" style="width: 140px" />
        <NButton :loading="loading" @click="search">查询</NButton>
      </NSpace>
      <NDataTable class="mt-4" :columns="columns" :data="items" :loading="loading" :scroll-x="1410" />
      <NPagination v-model:page="filters.page" class="mt-4" :page-size="20" :item-count="total" @update:page="load" />
    </NCard>
    <NDrawer v-model:show="showForm" width="min(1120px, 100vw)" :mask-closable="!saving">
      <NDrawerContent
        :title="editingId ? '编辑参考提纲' : '新增参考提纲'"
        closable
        :native-scrollbar="false"
        :body-content-style="{ padding: '16px 20px' }"
      >
        <NForm :model="form" label-placement="top" size="small" :show-feedback="false" class="outline-form">
          <div class="editor-basics">
            <NFormItem label="参考题目 / 名称" required>
              <NInput v-model:value="form.title" :maxlength="200" placeholder="例如：实习护士 ICU 谵妄知信行调查研究" />
            </NFormItem>
            <NFormItem label="研究类型" required>
              <NSelect v-model:value="form.research_type" :options="researchTypes" />
            </NFormItem>
          </div>
          <NTabs v-model:value="editorTab" type="line" size="small" animated class="editor-tabs">
            <NTabPane name="outline" tab="提纲结构">
              <div class="structure-toolbar">
                <span class="muted">{{ form.chapters.length }} 章 · 标题与职责说明分别编辑</span>
                <NSpace :size="8">
                  <NButton size="small" @click="openImport">粘贴解析</NButton>
                  <NButton size="small" :disabled="form.chapters.length >= 8" @click="addChapter">添加章节</NButton>
                </NSpace>
              </div>
              <div class="structure-workspace">
                <nav class="chapter-nav" aria-label="提纲章节导航">
                  <div class="nav-label">目录</div>
                  <p v-if="!form.chapters.length" class="empty-nav">导入提纲或添加章节</p>
                  <button
                    v-for="(chapter, index) in form.chapters"
                    :key="index"
                    type="button"
                    class="chapter-link"
                    :class="{ active: activeChapterIndex === index }"
                    :aria-current="activeChapterIndex === index ? 'true' : undefined"
                    @click="activeChapterIndex = index"
                  >
                    <span class="chapter-link-title">
                      <span class="chapter-number">{{ index + 1 }}</span>
                      {{ chapter.title || '未填写章标题' }}
                    </span>
                    <span v-for="(section, at) in chapter.children" :key="at" class="nav-section">
                      {{ index + 1 }}.{{ at + 1 }} {{ section.title || '未填写节标题' }}
                    </span>
                  </button>
                </nav>
                <div v-if="activeChapter" :key="activeChapterIndex" class="chapter-editor">
                  <div class="chapter-toolbar">
                    <strong>第 {{ activeChapterIndex + 1 }} 章</strong>
                    <NSpace :size="4">
                      <NButton size="tiny" quaternary :disabled="activeChapterIndex === 0" @click="moveChapter(-1)">
                        上移
                      </NButton>
                      <NButton
                        size="tiny"
                        quaternary
                        :disabled="activeChapterIndex === form.chapters.length - 1"
                        @click="moveChapter(1)"
                      >
                        下移
                      </NButton>
                      <NButton size="tiny" quaternary type="error" @click="removeChapter">删除章</NButton>
                    </NSpace>
                  </div>
                  <NFormItem label="章标题" required>
                    <NInput v-model:value="activeChapter.title" :maxlength="40" placeholder="例如：对象与方法" />
                  </NFormItem>
                  <NFormItem label="章职责说明">
                    <NInput
                      v-model:value="activeChapter.desc"
                      type="textarea"
                      :maxlength="1000"
                      :autosize="{ minRows: 2, maxRows: 4 }"
                      placeholder="本章写作任务与边界"
                    />
                  </NFormItem>
                  <div v-if="activeChapter.children.length" class="section-columns">
                    <span>小节标题</span>
                    <span>职责说明</span>
                    <span />
                  </div>
                  <div v-for="(section, at) in activeChapter.children" :key="at" class="section-editor">
                    <div class="section-title-cell">
                      <span class="section-number">{{ activeChapterIndex + 1 }}.{{ at + 1 }}</span>
                      <NInput
                        v-model:value="section.title"
                        :maxlength="40"
                        placeholder="节标题"
                        :input-props="{ 'aria-label': `第${activeChapterIndex + 1}.${at + 1}节标题` }"
                      />
                    </div>
                    <NInput
                      v-model:value="section.desc"
                      type="textarea"
                      :maxlength="1000"
                      :autosize="{ minRows: 1, maxRows: 4 }"
                      placeholder="本节写作任务与边界"
                      :input-props="{ 'aria-label': `第${activeChapterIndex + 1}.${at + 1}节职责说明` }"
                    />
                    <NButton
                      size="tiny"
                      quaternary
                      type="error"
                      :aria-label="`删除第${activeChapterIndex + 1}.${at + 1}节`"
                      @click="activeChapter.children.splice(at, 1)"
                    >
                      删除
                    </NButton>
                  </div>
                  <NButton
                    size="small"
                    dashed
                    class="add-section"
                    :disabled="activeChapter.children.length >= 6"
                    @click="addSection(activeChapter)"
                  >
                    ＋ 添加小节
                  </NButton>
                  <NCollapse class="chapter-options">
                    <NCollapseItem title="章节职责设置" name="role">
                      <NFormItem label="职责类型">
                        <NSelect
                          v-model:value="activeChapter.role"
                          clearable
                          :options="roleOptions"
                          placeholder="留空时按标题识别"
                        />
                      </NFormItem>
                      <NFormItem label="合并章覆盖职责">
                        <NSelect
                          v-model:value="activeChapter.covered_roles"
                          multiple
                          :options="roleOptions"
                          placeholder="仅合并多个职责时选择"
                        />
                      </NFormItem>
                    </NCollapseItem>
                  </NCollapse>
                </div>
                <NEmpty v-else class="empty-editor" description="粘贴提纲解析，或添加第一章">
                  <template #extra><NButton size="small" @click="openImport">粘贴解析</NButton></template>
                </NEmpty>
              </div>
              <p class="structure-hint">正文目录：3–8 章，每章最多 6 节；不含摘要、参考文献和致谢。</p>
            </NTabPane>
            <NTabPane name="metadata" tab="检索与来源">
              <div class="metadata-grid">
                <NFormItem label="专业标签"><NDynamicTags v-model:value="form.disciplines" size="small" /></NFormItem>
                <NFormItem label="关键词"><NDynamicTags v-model:value="form.keywords" size="small" /></NFormItem>
                <NFormItem label="研究方法"><NDynamicTags v-model:value="form.methods" size="small" /></NFormItem>
                <NFormItem label="学历层次（可多选）">
                  <NSelect v-model:value="form.levels" multiple clearable :options="levels" placeholder="学历不限" />
                </NFormItem>
                <NFormItem label="适用字数">
                  <div class="word-range">
                    <NInputNumber
                      v-model:value="form.word_min"
                      :min="0"
                      :max="100000"
                      :precision="0"
                      placeholder="最少字数"
                    />
                    <span>—</span>
                    <NInputNumber
                      v-model:value="form.word_max"
                      :min="0"
                      :max="100000"
                      :precision="0"
                      placeholder="最多字数"
                    />
                  </div>
                </NFormItem>
                <NFormItem label="排序（小值优先）">
                  <NInputNumber v-model:value="form.sort_order" :min="0" :max="100000" :precision="0" />
                </NFormItem>
              </div>
              <NFormItem label="适用条件">
                <NInput
                  v-model:value="form.applies_when"
                  type="textarea"
                  :maxlength="2000"
                  :autosize="{ minRows: 2, maxRows: 4 }"
                  placeholder="适用的研究问题、数据前提和不适用情况"
                />
              </NFormItem>
              <div class="metadata-grid">
                <NFormItem label="资料性质"><NSelect v-model:value="form.origin" :options="origins" /></NFormItem>
                <NFormItem :label="form.origin === 'editorial-prototype' ? '整理依据 / 参考规范' : '目录来源名称'">
                  <NInput v-model:value="form.source_title" :maxlength="300" placeholder="来源名称" />
                </NFormItem>
              </div>
              <NFormItem :label="form.origin === 'editorial-prototype' ? '参考规范链接' : '目录来源链接'">
                <NInput v-model:value="form.source_url" :maxlength="2000" placeholder="https://…" />
              </NFormItem>
              <p class="structure-hint">专业、层次和字数留空或设为 0 表示不限。</p>
              <NAlert v-if="form.origin === 'editorial-prototype'" :bordered="false" type="info" class="source-note">
                此条目是编辑整理的结构。参考规范链接不代表真实论文目录来源。
              </NAlert>
            </NTabPane>
          </NTabs>
        </NForm>
        <template #footer>
          <div class="editor-footer">
            <div class="enabled-control">
              <NSwitch v-model:value="form.enabled" size="small" />
              <span>参与生成检索</span>
            </div>
            <NSpace :size="8">
              <NButton size="small" :disabled="saving" @click="showForm = false">取消</NButton>
              <NButton size="small" type="primary" :loading="saving" @click="save">保存参考提纲</NButton>
            </NSpace>
          </div>
        </template>
      </NDrawerContent>
    </NDrawer>
    <NModal
      v-model:show="showImport"
      preset="card"
      title="粘贴并解析提纲"
      style="width: min(760px, 95vw)"
      :mask-closable="!parsing"
    >
      <NSpace class="mb-3">
        <NButton size="small" @click="importText = importExamples.plain">纯目录示例</NButton>
        <NButton size="small" @click="importText = importExamples.notes">目录与说明示例</NButton>
        <NButton size="small" @click="importText = importExamples.json">JSON 示例</NButton>
      </NSpace>
      <NAlert type="info" :bordered="false" class="mb-3">
        支持数字编号、中文章号与 Markdown 标题。说明可用“标题：说明”或标题下一行“说明：…”；JSON 使用
        title、desc、children 字段。解析后分别填入标题和职责说明，替换当前章节。
      </NAlert>
      <NInput
        v-model:value="importText"
        type="textarea"
        :maxlength="30000"
        :autosize="{ minRows: 16, maxRows: 24 }"
        placeholder="粘贴纯目录、带说明的提纲，或 chapters JSON"
        :disabled="parsing"
      />
      <NAlert v-if="importError" type="error" class="mt-3">{{ importError }}</NAlert>
      <template #footer>
        <NSpace justify="end">
          <NButton :disabled="parsing" @click="showImport = false">取消导入</NButton>
          <NButton type="primary" :loading="parsing" :disabled="!importText.trim()" @click="importOutline">
            解析并填入字段
          </NButton>
        </NSpace>
      </template>
    </NModal>
  </NSpace>
</template>

<style scoped>
.outline-form :deep(.n-form-item) {
  margin-bottom: 12px;
}
.outline-form :deep(.n-form-item-label) {
  padding-bottom: 4px;
  font-size: 12px;
  line-height: 18px;
}
.editor-basics {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 220px;
  gap: 16px;
}
.editor-tabs :deep(.n-tab-pane) {
  padding-top: 12px;
}
.structure-toolbar,
.chapter-toolbar,
.editor-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
.structure-toolbar {
  margin-bottom: 12px;
}
.muted,
.structure-hint,
.empty-nav {
  font-size: 12px;
  opacity: 0.6;
}
.structure-workspace {
  display: grid;
  grid-template-columns: 224px minmax(0, 1fr);
  border: 1px solid var(--n-border-color);
  border-radius: 8px;
  overflow: hidden;
  min-height: 360px;
}
.chapter-nav {
  padding: 12px 8px;
  border-right: 1px solid var(--n-border-color);
  max-height: min(640px, 65vh);
  overflow-y: auto;
}
.nav-label {
  padding: 0 10px 8px;
  font-size: 12px;
  opacity: 0.55;
}
.chapter-link {
  display: block;
  width: 100%;
  padding: 9px 10px;
  margin-bottom: 3px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: inherit;
  text-align: left;
  font: inherit;
  cursor: pointer;
}
.chapter-link:hover {
  background: rgba(128, 128, 128, 0.06);
}
.chapter-link.active {
  background: var(--n-primary-color-suppl, rgba(99, 102, 241, 0.08));
  background: color-mix(in srgb, var(--n-primary-color, #6466f1) 9%, transparent);
}
.chapter-link:focus-visible {
  outline: 2px solid var(--n-primary-color, #6466f1);
  outline-offset: -2px;
}
.chapter-link-title {
  display: flex;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.chapter-number {
  opacity: 0.55;
  font-variant-numeric: tabular-nums;
}
.nav-section {
  display: block;
  padding: 4px 0 0 17px;
  font-size: 12px;
  line-height: 18px;
  opacity: 0.65;
  overflow-wrap: anywhere;
}
.chapter-editor {
  min-width: 0;
  padding: 14px 16px;
}
.chapter-toolbar {
  margin-bottom: 12px;
}
.section-columns,
.section-editor {
  display: grid;
  grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr) 36px;
  gap: 10px;
}
.section-columns {
  padding: 3px 0 6px 30px;
  font-size: 12px;
  opacity: 0.6;
}
.section-editor {
  align-items: start;
  margin-bottom: 8px;
}
.section-title-cell {
  display: flex;
  gap: 6px;
  align-items: center;
  min-width: 0;
}
.section-number {
  flex: 0 0 24px;
  font-size: 12px;
  opacity: 0.5;
  font-variant-numeric: tabular-nums;
}
.add-section {
  margin: 2px 0 0 30px;
}
.chapter-options {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--n-border-color);
}
.chapter-options :deep(.n-collapse-item__header-main) {
  font-size: 12px;
}
.chapter-options :deep(.n-collapse-item__content-inner) {
  padding-top: 10px;
}
.empty-editor {
  align-self: center;
  padding: 30px 16px;
}
.structure-hint {
  margin: 10px 0 0;
  line-height: 20px;
}
.metadata-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 0 20px;
}
.word-range {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}
.word-range :deep(.n-input-number) {
  flex: 1;
  min-width: 0;
}
.source-note {
  margin-top: 12px;
}
.editor-footer {
  width: 100%;
}
.enabled-control {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}
@media (max-width: 720px) {
  .editor-basics {
    grid-template-columns: minmax(0, 1fr) 150px;
    gap: 12px;
  }
  .structure-workspace {
    grid-template-columns: 150px minmax(0, 1fr);
  }
  .chapter-editor {
    padding: 12px;
  }
  .nav-section {
    display: none;
  }
  .section-columns {
    display: none;
  }
  .section-editor {
    grid-template-columns: minmax(0, 1fr) 36px;
    gap: 6px;
    padding-top: 10px;
    border-top: 1px solid var(--n-border-color);
  }
  .section-title-cell {
    grid-column: 1;
  }
  .section-editor > :deep(.n-input--textarea) {
    grid-column: 1;
    grid-row: 2;
    margin-left: 30px;
    width: calc(100% - 30px);
  }
  .section-editor > :deep(.n-button) {
    grid-column: 2;
    grid-row: 1;
  }
}
@media (max-width: 480px) {
  .editor-basics,
  .metadata-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .structure-workspace {
    display: flex;
    flex-direction: column;
  }
  .chapter-nav {
    display: flex;
    gap: 4px;
    max-height: none;
    padding: 8px;
    overflow-x: auto;
    border-right: 0;
    border-bottom: 1px solid var(--n-border-color);
  }
  .nav-label {
    display: none;
  }
  .chapter-link {
    flex: 0 0 auto;
    width: auto;
    margin-bottom: 0;
    padding: 7px 10px;
  }
  .structure-toolbar {
    flex-wrap: wrap;
    gap: 8px;
  }
}
</style>

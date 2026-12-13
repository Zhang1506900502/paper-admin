<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { fetchAcademicSkills, publishAcademicSkills, type AcademicSkill } from '@/service/api/academic-skills';
import { useAuthStore } from '@/store/modules/auth';

defineOptions({ name: 'AcademicSkills' });
const router = useRouter();
const auth = useAuthStore();
const canWrite = computed(() => auth.userInfo.buttons.includes('config:write'));
const skills = ref<AcademicSkill[]>([]);
const version = ref(0),
  selected = ref(0),
  loading = ref(false),
  saving = ref(false),
  loaded = ref(false);
const error = ref(''),
  snapshot = ref(''),
  reason = ref('');
const active = computed(() => skills.value[selected.value]);
const dirty = computed(() => JSON.stringify(skills.value) !== snapshot.value);
const typeOptions = [
  { label: '学位论文', value: 'thesis' },
  { label: '研究论文', value: 'research' },
  { label: '综述', value: 'review' },
  { label: '方法论文', value: 'method' },
  { label: '案例研究', value: 'case-study' }
];
async function load() {
  loading.value = true;
  error.value = '';
  try {
    const result = await fetchAcademicSkills();
    if (result.error || !result.data) {
      error.value = '规范加载失败，请重试。';
      return;
    }
    skills.value = result.data.skills;
    version.value = result.data.version;
    snapshot.value = JSON.stringify(skills.value);
    selected.value = 0;
    loaded.value = true;
  } catch {
    error.value = '规范加载失败，请重试。';
  } finally {
    loading.value = false;
  }
}
function add() {
  skills.value.push({
    name: `discipline-${crypto.randomUUID().slice(0, 8)}`,
    description: '',
    content: '',
    disciplines: [],
    methods: [],
    paper_types: [],
    priority: 100,
    enabled: false,
    requires_data: false
  });
  selected.value = skills.value.length - 1;
}
function remove() {
  skills.value.splice(selected.value, 1);
  selected.value = Math.max(0, selected.value - 1);
}
async function publish() {
  if (!canWrite.value || !loaded.value || !dirty.value) return;
  if (reason.value.trim().length < 4) {
    window.$message?.warning('请填写至少 4 个字的修改原因');
    return;
  }
  saving.value = true;
  try {
    const result = await publishAcademicSkills({ skills: skills.value, version: version.value }, reason.value.trim());
    if (result.error || !result.data) return;
    version.value = result.data.version;
    skills.value = result.data.skills;
    snapshot.value = JSON.stringify(skills.value);
    reason.value = '';
    window.$message?.success('规范已发布，新生成任务立即生效');
  } finally {
    saving.value = false;
  }
}
onMounted(load);
</script>

<template>
  <div class="skills-page">
    <NAlert type="info" show-icon>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span>该模块已统一收编至【写作语义中心】（L0～L4 统一管理），点击前往写作语义中心</span>
        <NButton
          size="small"
          type="primary"
          secondary
          @click="router.push({ path: '/content/writing-materials', query: { view: 'l0' } })"
        >
          前往写作语义中心 →
        </NButton>
      </div>
    </NAlert>
    <header class="heading">
      <div>
        <h1>学科写作规范</h1>
        <p>定义证据、数据与写作要求，让论文自动匹配合适的规范。</p>
      </div>
      <NTag type="info">已发布 v{{ version }}</NTag>
    </header>
    <NAlert v-if="error" type="error">
      {{ error }}
      <NButton text @click="load">重新加载</NButton>
    </NAlert>
    <NSpin :show="loading">
      <div class="workspace">
        <nav class="skill-list" aria-label="规范列表">
          <div class="list-heading">
            <strong>规范目录</strong>
            <NButton size="small" :disabled="!canWrite || !loaded || saving" @click="add">新增</NButton>
          </div>
          <button
            v-for="(skill, index) in skills"
            :key="index"
            class="skill-item"
            :class="{ selected: selected === index }"
            @click="selected = index"
          >
            <span class="skill-name">{{ skill.name }}</span>
            <NTag size="small" :type="skill.enabled ? 'success' : 'default'">
              {{ skill.enabled ? '启用' : '停用' }}
            </NTag>
            <small>{{ skill.description || '填写描述，帮助 AI 判断何时加载' }}</small>
          </button>
        </nav>
        <section v-if="active" class="editor">
          <div class="editor-heading">
            <h2>规范内容</h2>
            <NSwitch v-model:value="active.enabled" :disabled="!canWrite || saving">
              <template #checked>启用</template>
              <template #unchecked>停用</template>
            </NSwitch>
          </div>
          <NForm label-placement="top" :disabled="!canWrite || saving">
            <NFormItem label="技能名称（英文小写与连字符，唯一）">
              <NInput v-model:value="active.name" maxlength="64" />
            </NFormItem>
            <NFormItem label="何时使用这条规范">
              <NInput
                v-model:value="active.description"
                type="textarea"
                :autosize="{ minRows: 2, maxRows: 4 }"
                maxlength="1024"
                show-count
                placeholder="说明适用学科、研究任务和证据要求，AI 会依据此描述按需加载。"
              />
            </NFormItem>
            <div class="fields">
              <NFormItem label="学科关键词（空白表示所有学科）">
                <NDynamicTags v-model:value="active.disciplines" />
              </NFormItem>
              <NFormItem label="方法关键词（空白表示所有方法）">
                <NDynamicTags v-model:value="active.methods" />
              </NFormItem>
            </div>
            <div class="fields">
              <NFormItem label="论文类型">
                <NSelect
                  v-model:value="active.paper_types"
                  multiple
                  :options="typeOptions"
                  placeholder="空白表示所有类型"
                />
              </NFormItem>
              <NFormItem label="执行顺序（小值优先）">
                <NInputNumber v-model:value="active.priority" :min="0" :max="1000" />
              </NFormItem>
            </div>
            <NFormItem label="数据要求">
              <NCheckbox v-model:checked="active.requires_data">生成正文前必须具备已校验数据</NCheckbox>
            </NFormItem>
            <NFormItem label="写作规范（Markdown）">
              <NInput
                v-model:value="active.content"
                class="markdown-editor"
                type="textarea"
                :autosize="{ minRows: 14, maxRows: 24 }"
                maxlength="20000"
                show-count
                placeholder="填写研究步骤、证据边界、图表口径与结论约束。"
              />
            </NFormItem>
          </NForm>
          <NButton type="error" quaternary :disabled="!canWrite || saving" @click="remove">移除本条规范</NButton>
        </section>
      </div>
    </NSpin>
    <footer class="publish-bar">
      <div>
        <strong>{{ dirty ? '有未发布修改' : '与已发布版本一致' }}</strong>
        <p>至少保留一条不限学科、方法和类型的通用规范。</p>
      </div>
      <NInput
        v-model:value="reason"
        :disabled="!canWrite || saving"
        placeholder="修改原因（至少 4 字）"
        class="reason"
      />
      <NButton type="primary" :loading="saving" :disabled="!canWrite || !loaded || !dirty" @click="publish">
        保存并发布
      </NButton>
    </footer>
  </div>
</template>

<style scoped>
.skills-page {
  --ink: #24364b;
  --line: #dce4ec;
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 4px;
  color: var(--ink);
}
.heading,
.editor-heading,
.list-heading,
.publish-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.heading h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 650;
}
.heading p,
.publish-bar p {
  margin: 6px 0 0;
  color: #69798b;
  font-size: 13px;
}
.workspace {
  min-width: 0;
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr);
  gap: 18px;
  align-items: start;
}
.skill-list,
.editor,
.publish-bar {
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 20px;
}
.skill-list {
  padding: 14px;
}
.list-heading {
  margin-bottom: 12px;
}
.skill-item {
  width: 100%;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  text-align: left;
  border: 1px solid transparent;
  border-radius: 6px;
  padding: 12px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  margin: 4px 0;
}
.skill-item:hover {
  background: #f3f6fa;
}
.skill-item.selected {
  border-color: #92b5da;
  background: #edf4fc;
}
.skill-name {
  font:
    600 12px ui-monospace,
    monospace;
  overflow-wrap: anywhere;
  flex: 1;
}
.skill-item small {
  width: 100%;
  font-size: 12px;
  color: #63768b;
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.fields {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}
h2 {
  font-size: 16px;
  margin: 0 0 16px;
}
.editor-heading h2 {
  margin: 0;
}
.editor {
  min-width: 0;
}
.editor-heading {
  margin-bottom: 20px;
}
.markdown-editor :deep(textarea) {
  font-family: ui-monospace, monospace;
  font-size: 13px;
  line-height: 1.7;
}
.publish-bar {
  position: sticky;
  bottom: 0;
  flex-wrap: wrap;
  box-shadow: 0 -6px 24px #24364b09;
}
.reason {
  max-width: 320px;
}
.skill-item:focus-visible {
  outline: 2px solid #3279b9;
  outline-offset: 2px;
}
:global(.dark) .skills-page {
  --ink: #e0e8f3;
  --line: #394656;
}
:global(.dark) .skill-list,
:global(.dark) .editor,
:global(.dark) .publish-bar {
  background: #202a38;
}
:global(.dark) .skill-item.selected {
  background: #273d57;
}
@media (max-width: 1250px) {
  .workspace {
    grid-template-columns: 220px minmax(0, 1fr);
  }
}
@media (max-width: 700px) {
  .workspace {
    display: flex;
    flex-direction: column;
  }
  .skill-list,
  .editor {
    width: 100%;
    box-sizing: border-box;
  }
  .skill-list {
    max-height: 260px;
    overflow: auto;
  }
  .fields {
    grid-template-columns: 1fr;
  }
  .heading {
    align-items: flex-start;
  }
  .reason {
    max-width: none;
  }
  .publish-bar {
    position: static;
  }
}
</style>

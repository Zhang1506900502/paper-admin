<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { fetchAcademicSkills, publishAcademicSkills, type AcademicSkill } from '@/service/api/academic-skills';
import { useAuthStore } from '@/store/modules/auth';

defineOptions({ name: 'AcademicSkillsPanel' });

const auth = useAuthStore();

const isSuperRole = computed(() => Array.isArray(auth.userInfo?.roles) && auth.userInfo.roles.includes('R_SUPER'));
const canWrite = computed(
  () =>
    Boolean(
      (isSuperRole.value || auth.isStaticSuper) &&
      Array.isArray(auth.userInfo?.buttons) &&
      auth.userInfo.buttons.includes('config:write')
    ) || Boolean(Array.isArray(auth.userInfo?.buttons) && auth.userInfo.buttons.includes('config:write'))
);

const skills = ref<AcademicSkill[]>([]);
const version = ref(0);
const selected = ref(0);
const loading = ref(false);
const saving = ref(false);
const loaded = ref(false);
const loadError = ref('');
const permissionDenied = ref(false);
const snapshot = ref('');
const reason = ref('');

const active = computed(() => skills.value[selected.value]);
const enabledCount = computed(() => skills.value.filter(s => s.enabled).length);
const dirty = computed(() => loaded.value && JSON.stringify(skills.value) !== snapshot.value);

const typeOptions = [
  { label: '学位论文 (thesis)', value: 'thesis' },
  { label: '研究论文 (research)', value: 'research' },
  { label: '综述 (review)', value: 'review' },
  { label: '方法论文 (method)', value: 'method' },
  { label: '案例研究 (case-study)', value: 'case-study' }
];

async function load() {
  loading.value = true;
  loadError.value = '';
  permissionDenied.value = false;
  try {
    const result = await fetchAcademicSkills();
    if (result.error || !result.data) {
      const status = (result.error as { response?: { status?: number } } | null)?.response?.status;
      if (status === 401 || status === 403 || !canWrite.value) {
        permissionDenied.value = !canWrite.value;
        loadError.value = !canWrite.value
          ? '当前账号无超级管理员（R_SUPER）配置读取权限，无法拉取 L0 强制写作规范配置快照。'
          : 'L0 强制写作规范加载失败，请重试。';
      } else {
        loadError.value = 'L0 强制写作规范加载失败，请重试。';
      }
      return;
    }
    skills.value = Array.isArray(result.data.skills) ? result.data.skills : [];
    version.value = Number(result.data.version ?? 0);
    snapshot.value = JSON.stringify(skills.value);
    selected.value = 0;
    loaded.value = true;
  } catch {
    permissionDenied.value = !canWrite.value;
    loadError.value = !canWrite.value
      ? '当前账号无超级管理员（R_SUPER）配置权限，暂不可编辑 L0 强制写作规范。'
      : 'L0 强制写作规范加载失败，请重试。';
  } finally {
    loading.value = false;
  }
}

function addSkill() {
  if (!canWrite.value || !loaded.value || saving.value) return;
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

function removeSkill() {
  if (!canWrite.value || saving.value || !active.value) return;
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
    window.$message?.success('L0 强制写作规范快照已发布，新生成任务立即生效');
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="l0-skills-panel">
    <!-- Read-only notice for non-R_SUPER operators -->
    <NAlert v-if="!canWrite" type="info" show-icon>
      当前登录角色非超级管理员（缺少
      <code>R_SUPER</code>
      /
      <code>config:write</code>
      写权限），当前处于
      <strong>只读浏览模式</strong>
      ；如需调整 L0 强制红线规范或发布新快照版本，请由超级管理员操作。
    </NAlert>

    <NCard size="small" :bordered="true">
      <template #header>
        <div class="panel-header">
          <div>
            <div class="panel-title-row">
              <span class="panel-title">L0 强制写作规范（证据红线 · 数据门槛 · 快照约束）</span>
              <NTag v-if="loaded" size="small" type="info">已发布快照 v{{ version }}</NTag>
              <NTag v-if="loaded" size="small" :bordered="false" type="success">
                已启用 {{ enabledCount }} / {{ skills.length }} 条
              </NTag>
            </div>
            <p class="panel-subtitle">
              L0 规范优先级高于 L1～L4 语义素材，用于锁定学科证据边界、统计数据前置校验（requires_data）与反虚构红线。
            </p>
          </div>
          <NSpace :size="8">
            <NButton size="small" quaternary :loading="loading" @click="load">刷新快照</NButton>
            <NButton size="small" type="primary" secondary :disabled="!canWrite || !loaded || saving" @click="addSkill">
              + 新增规范
            </NButton>
          </NSpace>
        </div>
      </template>

      <NAlert v-if="loadError" :type="permissionDenied ? 'warning' : 'error'" class="mb-3" show-icon>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span>{{ loadError }}</span>
          <NButton v-if="!permissionDenied" size="tiny" secondary @click="load">重新加载</NButton>
        </div>
      </NAlert>

      <NSpin :show="loading">
        <div v-if="loaded && skills.length" class="workspace">
          <nav class="skill-list" aria-label="L0 强制规范目录">
            <div class="list-heading">
              <strong>规范目录 ({{ skills.length }})</strong>
              <span class="text-xs opacity-60">按 priority 注入</span>
            </div>
            <button
              v-for="(skill, index) in skills"
              :key="`${skill.name}-${index}`"
              type="button"
              class="skill-item"
              :class="{ selected: selected === index }"
              @click="selected = index"
            >
              <div class="skill-item-top">
                <span class="skill-name">{{ skill.name || 'unnamed-skill' }}</span>
                <NTag size="tiny" :type="skill.enabled ? 'success' : 'default'">
                  {{ skill.enabled ? '启用' : '停用' }}
                </NTag>
              </div>
              <div class="skill-badges">
                <NTag size="tiny" :bordered="false" type="info">P{{ skill.priority }}</NTag>
                <NTag v-if="skill.requires_data" size="tiny" :bordered="false" type="warning">requires_data</NTag>
                <NTag
                  v-if="!skill.disciplines.length && !skill.methods.length && !skill.paper_types.length"
                  size="tiny"
                  :bordered="false"
                >
                  全局通用
                </NTag>
                <NTag v-else-if="skill.disciplines.length" size="tiny" :bordered="false">
                  {{ skill.disciplines.slice(0, 2).join(' / ') }}{{ skill.disciplines.length > 2 ? '…' : '' }}
                </NTag>
              </div>
              <small>{{ skill.description || '填写适用场景描述，供生成管线按学科与方法匹配加载' }}</small>
            </button>
          </nav>

          <section v-if="active" class="editor">
            <div class="editor-heading">
              <div class="flex items-center gap-2 flex-wrap">
                <h3>规范详情 · {{ active.name }}</h3>
                <NTag v-if="active.requires_data" size="small" type="warning" :bordered="false">
                  强制要求已校验数据 (requires_data)
                </NTag>
              </div>
              <NSwitch v-model:value="active.enabled" :disabled="!canWrite || saving">
                <template #checked>已启用</template>
                <template #unchecked>已停用</template>
              </NSwitch>
            </div>

            <NForm label-placement="top" size="small" :disabled="!canWrite || saving">
              <div class="fields">
                <NFormItem label="规范标识名称（英文小写与连字符，全局唯一）">
                  <NInput v-model:value="active.name" maxlength="64" placeholder="如：empirical-quant-guard" />
                </NFormItem>
                <NFormItem label="执行优先级（priority · 数值越小越优先执行）">
                  <NInputNumber v-model:value="active.priority" :min="0" :max="1000" style="width: 100%" />
                </NFormItem>
              </div>

              <NFormItem label="适用触发条件描述（AI 路由与规则匹配依据）">
                <NInput
                  v-model:value="active.description"
                  type="textarea"
                  :autosize="{ minRows: 2, maxRows: 4 }"
                  maxlength="1024"
                  show-count
                  placeholder="说明适用学科、研究任务和证据要求，系统会依据此描述与下方标签加载规范。"
                />
              </NFormItem>

              <div class="fields">
                <NFormItem label="适用学科关键词（留空表示覆盖所有学科）">
                  <NDynamicTags v-model:value="active.disciplines" />
                </NFormItem>
                <NFormItem label="适用研究方法关键词（留空表示覆盖所有方法）">
                  <NDynamicTags v-model:value="active.methods" />
                </NFormItem>
              </div>

              <div class="fields">
                <NFormItem label="适用论文类型（留空表示覆盖所有类型）">
                  <NSelect
                    v-model:value="active.paper_types"
                    multiple
                    clearable
                    :options="typeOptions"
                    placeholder="留空表示所有论文类型"
                  />
                </NFormItem>
                <NFormItem label="数据前置硬门槛 (requires_data)">
                  <NCheckbox v-model:checked="active.requires_data">
                    生成正文前必须具备已校验真实/模拟标记数据
                  </NCheckbox>
                </NFormItem>
              </div>

              <NFormItem label="强制写作规范正文（Markdown）">
                <NInput
                  v-model:value="active.content"
                  class="markdown-editor"
                  type="textarea"
                  :autosize="{ minRows: 13, maxRows: 22 }"
                  maxlength="20000"
                  show-count
                  placeholder="填写研究步骤、证据边界、图表口径与结论红线约束…"
                />
              </NFormItem>
            </NForm>

            <div class="flex justify-end">
              <NButton size="small" type="error" quaternary :disabled="!canWrite || saving" @click="removeSkill">
                移除本条规范
              </NButton>
            </div>
          </section>
        </div>

        <NEmpty v-else-if="!loading && !loadError" description="当前暂无 L0 强制写作规范条目" class="py-10" />
      </NSpin>

      <footer v-if="loaded" class="publish-bar">
        <div>
          <div class="flex items-center gap-2">
            <span class="status-dot" :class="{ dirty }" />
            <strong>{{ dirty ? '存在未发布的规范变更' : `当前与线上快照 v${version} 一致` }}</strong>
          </div>
          <p class="publish-tip">建议至少保留一条不限学科、方法和论文类型的全局通用底线规范。</p>
        </div>
        <div class="publish-actions">
          <NInput
            v-model:value="reason"
            size="small"
            :disabled="!canWrite || saving || !dirty"
            placeholder="填写快照发布原因（至少 4 字）"
            class="reason-input"
          />
          <NButton
            size="small"
            type="primary"
            :loading="saving"
            :disabled="!canWrite || !loaded || !dirty"
            @click="publish"
          >
            保存并发布快照
          </NButton>
        </div>
      </footer>
    </NCard>
  </div>
</template>

<style scoped>
.l0-skills-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.panel-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.panel-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.panel-title {
  font-size: 15px;
  font-weight: 700;
}

.panel-subtitle {
  margin: 4px 0 0;
  font-size: 12px;
  opacity: 0.68;
}

.workspace {
  display: grid;
  grid-template-columns: 268px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.skill-list,
.editor {
  border: 1px solid var(--n-border-color, #e5e7eb);
  border-radius: 10px;
  background: var(--n-card-color, #ffffff);
}

.skill-list {
  padding: 12px;
  max-height: 760px;
  overflow-y: auto;
}

.list-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
  padding: 0 4px;
  font-size: 13px;
}

.skill-item {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;
  text-align: left;
  border: 1px solid transparent;
  border-radius: 8px;
  padding: 10px 11px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  margin-bottom: 4px;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease;
}

.skill-item:hover {
  background: rgba(148, 163, 184, 0.08);
}

.skill-item.selected {
  border-color: var(--n-primary-color, #4f46e5);
  background: color-mix(in srgb, var(--n-primary-color, #4f46e5) 8%, transparent);
}

.skill-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
}

.skill-name {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.skill-badges {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

.skill-item small {
  font-size: 11.5px;
  opacity: 0.68;
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.editor {
  min-width: 0;
  padding: 16px 18px;
}

.editor-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  margin-bottom: 14px;
  border-bottom: 1px solid var(--n-border-color, #e5e7eb);
  flex-wrap: wrap;
}

.editor-heading h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
}

.fields {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 14px;
}

.markdown-editor :deep(textarea) {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12.5px;
  line-height: 1.65;
}

.publish-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-top: 16px;
  padding: 12px 16px;
  border-radius: 10px;
  border: 1px solid var(--n-border-color, #e5e7eb);
  background: rgba(148, 163, 184, 0.06);
  flex-wrap: wrap;
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: #10b981;
}

.status-dot.dirty {
  background: #f59e0b;
}

.publish-tip {
  margin: 3px 0 0;
  font-size: 12px;
  opacity: 0.65;
}

.publish-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.reason-input {
  width: 280px;
  max-width: 100%;
}

@media (max-width: 900px) {
  .workspace {
    grid-template-columns: minmax(0, 1fr);
  }
  .skill-list {
    max-height: 240px;
  }
  .fields {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

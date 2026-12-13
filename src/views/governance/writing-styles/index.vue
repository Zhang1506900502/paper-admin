<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { fetchWritingStyles, publishWritingStyles, type WritingStyleItem } from '@/service/api/writing-styles';
import { useAuthStore } from '@/store/modules/auth';

defineOptions({ name: 'GovernanceWritingStyles' });

const router = useRouter();
const DEFAULT_STYLE_ID = 'general-exposition';
const LABEL_LEAD_HINT_RE = /^(?:\*\*|__)?[\u4e00-\u9fff]{2,8}(?:\*\*|__)?\s*(?:[。：:]|——)\s*[^\s].{8,}/;

const auth = useAuthStore();
const canWrite = computed(() => auth.userInfo.buttons.includes('config:write'));

const styles = ref<WritingStyleItem[]>([]);
const version = ref(0);
const loading = ref(false);
const saving = ref(false);
const loaded = ref(false);
const error = ref('');
const snapshot = ref('');
const reason = ref('');

// Gallery filtering
const keyword = ref('');
const selectedTag = ref('');

// Canvas drawer editing state
const activeIndex = ref<number | null>(null);
const drawerOpen = computed({
  get: () => activeIndex.value !== null && Boolean(styles.value[activeIndex.value]),
  set: (val: boolean) => {
    if (!val) activeIndex.value = null;
  }
});
const active = computed(() => (activeIndex.value !== null ? styles.value[activeIndex.value] : undefined));
const isDefaultActive = computed(() => active.value?.id === DEFAULT_STYLE_ID);

// Inline tag composer
const addingTag = ref(false);
const draftTag = ref('');
const tagInputRef = ref<HTMLInputElement | null>(null);

// Quick snippet composer & batch paste
const quickSourceType = ref('公开文章精选语域');
const quickSnippet = ref('');
const batchOpen = ref(false);
const batchSourceType = ref('公开文章精选语域');
const batchText = ref('');

// Agent tool simulator drawer
const testerOpen = ref(false);
const testInput = ref({
  style_id: '',
  genre: '技术架构解析',
  domain: '人工智能',
  purpose: '解释顺序流水线模式的运行机制与适用边界'
});

const dirty = computed(() => loaded.value && JSON.stringify(styles.value) !== snapshot.value);

const allTags = computed(() => {
  const counts = new Map<string, number>();
  for (const style of styles.value) {
    for (const tag of style.tags) {
      const t = tag.trim();
      if (t) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 18)
    .map(([tag]) => tag);
});

const filteredStyles = computed(() => {
  const q = keyword.value.trim().toLowerCase();
  const tag = selectedTag.value;
  return styles.value
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => {
      if (tag && !item.tags.includes(tag)) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.tags.some(t => t.toLowerCase().includes(q)) ||
        item.exemplars.some(ex => ex.text.toLowerCase().includes(q))
      );
    });
});

function hasLabelLeadRisk(text: string): boolean {
  return text
    .split(/\n\s*\n/)
    .map(p => p.trim())
    .some(p => LABEL_LEAD_HINT_RE.test(p) && !/^(?:注|说明|关键词|摘要|图\d+|表\d+)/.test(p));
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const result = await fetchWritingStyles();
    if (result.error || !result.data) {
      error.value = '风格范本库加载失败，请重试。';
      return;
    }
    styles.value = result.data.styles;
    version.value = result.data.version;
    snapshot.value = JSON.stringify(styles.value);
    loaded.value = true;
  } catch {
    error.value = '风格范本库加载失败，请重试。';
  } finally {
    loading.value = false;
  }
}

function openCanvas(index: number) {
  activeIndex.value = index;
  addingTag.value = false;
  draftTag.value = '';
  batchOpen.value = false;
}

function createStyle() {
  const id = `style-${crypto.randomUUID().slice(0, 6)}`;
  styles.value.push({
    id,
    name: '未命名风格',
    enabled: true,
    description: '一句话说明适用体裁与写作场景，供 Agent 工具识别选用。',
    tags: ['自定义风格'],
    guidance: ['以完整主谓句自然推进，避免四字短词加句号或冒号起段。'],
    exemplars: [
      {
        sourceType: '精选语域参考',
        text: '请粘贴至少 20 字以上的高质量人类写作自然段，用于锚定长短句节奏与段间过渡。'
      }
    ],
    contrast: {
      bad: '核心要点。先贴标签再写短句。',
      good: '把背景、机制与具体例子融进连贯自然段，让过渡顺着语义展开。'
    }
  });
  openCanvas(styles.value.length - 1);
}

function removeActiveStyle() {
  if (activeIndex.value === null || isDefaultActive.value) return;
  styles.value.splice(activeIndex.value, 1);
  activeIndex.value = null;
}

function startAddTag() {
  if (!canWrite.value || saving.value) return;
  addingTag.value = true;
  draftTag.value = '';
  nextTick(() => tagInputRef.value?.focus());
}

function commitTag() {
  const val = draftTag.value.trim();
  if (val && active.value && !active.value.tags.includes(val) && active.value.tags.length < 30) {
    active.value.tags.push(val);
  }
  draftTag.value = '';
  addingTag.value = false;
}

function removeTag(tagIndex: number) {
  if (!canWrite.value || saving.value || !active.value) return;
  active.value.tags.splice(tagIndex, 1);
}

function addGuidance(afterIndex?: number) {
  if (!canWrite.value || saving.value || !active.value || active.value.guidance.length >= 12) return;
  const target = afterIndex === undefined ? active.value.guidance.length : afterIndex + 1;
  active.value.guidance.splice(target, 0, '');
}

function removeGuidance(index: number) {
  if (!canWrite.value || saving.value || !active.value || active.value.guidance.length <= 1) return;
  active.value.guidance.splice(index, 1);
}

function addQuickSnippet() {
  if (!canWrite.value || saving.value || !active.value) return;
  const text = quickSnippet.value.trim();
  if (text.length < 20) {
    window.$message?.warning('范文段落至少需要 20 个字');
    return;
  }
  if (active.value.exemplars.length >= 12) {
    window.$message?.warning('单套风格最多保留 12 段范文');
    return;
  }
  active.value.exemplars.unshift({
    sourceType: quickSourceType.value.trim() || '公开文章精选语域',
    text
  });
  quickSnippet.value = '';
  window.$message?.success('已加入范文卡片流');
}

function importBatchSnippets() {
  if (!canWrite.value || saving.value || !active.value) return;
  const chunks = batchText.value
    .split(/\n\s*\n/)
    .map(part => part.trim())
    .filter(part => part.length >= 20);
  if (!chunks.length) {
    window.$message?.warning('未识别到有效段落（按空行分段，每段至少 20 字）');
    return;
  }
  const remain = Math.max(0, 12 - active.value.exemplars.length);
  const accepted = chunks.slice(0, remain);
  const source = batchSourceType.value.trim() || '公开文章精选语域';
  for (const text of accepted) {
    active.value.exemplars.push({ sourceType: source, text });
  }
  batchText.value = '';
  batchOpen.value = false;
  window.$message?.success(`已批量导入 ${accepted.length} 段范文`);
}

function removeExemplar(index: number) {
  if (!canWrite.value || saving.value || !active.value || active.value.exemplars.length <= 1) return;
  active.value.exemplars.splice(index, 1);
}

// Mirrors Mastra's get_writing_style_exemplars matching & fallback logic for instant preview.
function extractTokens(text: string): string[] {
  const cleaned = text
    .trim()
    .toLowerCase()
    .replace(/[，,。；;：:、（）()[\]【】/\-_\s]+/g, ' ')
    .trim();
  if (!cleaned) return [];
  const tokens = new Set<string>();
  for (const part of cleaned.split(/\s+/).filter(Boolean)) {
    tokens.add(part);
    if (/^[\u4e00-\u9fff]{4,}$/.test(part)) {
      for (let i = 0; i <= part.length - 2; i += 2) tokens.add(part.slice(i, i + 2));
    }
  }
  return [...tokens];
}

function scoreOverlap(query: string, target: string, weight: number): number {
  const q = query.trim().toLowerCase();
  const t = target.trim().toLowerCase();
  if (!q || !t) return 0;
  if (q === t) return weight * 3;
  if (q.includes(t) || t.includes(q)) return weight * 2;
  let score = 0;
  for (const token of extractTokens(q)) {
    if (token.length >= 2 && t.includes(token)) score += weight;
  }
  return score;
}

const simulatedMatch = computed(() => {
  const enabled = styles.value.filter(s => s.enabled);
  const fallback = enabled.find(s => s.id === DEFAULT_STYLE_ID) ?? enabled[0];
  if (!fallback) return null;

  const sid = testInput.value.style_id.trim().toLowerCase();
  if (sid) {
    const exact = enabled.find(s => s.id.toLowerCase() === sid);
    if (exact) return { style: exact, isFallback: exact.id === DEFAULT_STYLE_ID, score: 99 };
  }

  const { genre, domain, purpose } = testInput.value;
  if (!genre.trim() && !domain.trim() && !purpose.trim()) {
    return { style: fallback, isFallback: true, score: 0 };
  }

  let best: WritingStyleItem | undefined;
  let bestScore = 0;
  for (const style of enabled) {
    if (style.id === DEFAULT_STYLE_ID) continue;
    let score = 0;
    score += scoreOverlap(genre, style.name, 5);
    score += scoreOverlap(genre, style.description, 2);
    score += scoreOverlap(purpose, style.name, 3);
    score += scoreOverlap(purpose, style.description, 2);
    score += scoreOverlap(domain, style.description, 2);
    for (const tag of style.tags) {
      score += scoreOverlap(genre, tag, 5);
      score += scoreOverlap(domain, tag, 4);
      score += scoreOverlap(purpose, tag, 3);
    }
    if (score > bestScore) {
      bestScore = score;
      best = style;
    }
  }
  if (best && bestScore >= 4) return { style: best, isFallback: false, score: bestScore };
  return { style: fallback, isFallback: true, score: 0 };
});

async function publish() {
  if (!canWrite.value || !loaded.value || !dirty.value) return;
  if (reason.value.trim().length < 4) {
    window.$message?.warning('请填写至少 4 个字的修改原因');
    return;
  }
  saving.value = true;
  try {
    const result = await publishWritingStyles({ styles: styles.value, version: version.value }, reason.value.trim());
    if (result.error || !result.data) return;
    version.value = result.data.version;
    styles.value = result.data.styles;
    snapshot.value = JSON.stringify(styles.value);
    reason.value = '';
    window.$message?.success('风格范本库已发布，Agent 工具将在 30 秒内热生效');
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="studio-page">
    <NAlert type="info" show-icon>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span>该模块已统一收编至【写作语义中心】（L0～L4 统一管理），点击前往写作语义中心</span>
        <NButton size="small" type="primary" secondary @click="router.push('/content/writing-materials')">
          前往写作语义中心 →
        </NButton>
      </div>
    </NAlert>
    <header class="hero">
      <div class="hero-copy">
        <div class="hero-title-row">
          <h1>写作风格范本库</h1>
          <span class="version-pill">v{{ version }}</span>
        </div>
        <p>
          以卡片画廊整理各领域精选人类段落；所有写作与编辑 Agent 通过
          <code>get_writing_style_exemplars</code>
          按体裁、领域与意图主动检索范本，未命中自动回退通用风格。
        </p>
      </div>
      <div class="hero-actions">
        <NButton secondary @click="testerOpen = true">试调 Agent 工具</NButton>
        <NButton type="primary" :disabled="!canWrite || !loaded || saving" @click="createStyle">+ 新建风格</NButton>
      </div>
    </header>

    <NAlert v-if="error" type="error" :bordered="false">
      {{ error }}
      <NButton text type="primary" @click="load">重新加载</NButton>
    </NAlert>

    <section class="filter-bar">
      <input v-model="keyword" class="search-input" type="search" placeholder="搜索风格名称、标签或范文关键词…" />
      <div class="tag-ribbon">
        <button class="ribbon-chip" :class="{ active: !selectedTag }" @click="selectedTag = ''">
          全部 ({{ styles.length }})
        </button>
        <button
          v-for="tag in allTags"
          :key="tag"
          class="ribbon-chip"
          :class="{ active: selectedTag === tag }"
          @click="selectedTag = selectedTag === tag ? '' : tag"
        >
          {{ tag }}
        </button>
      </div>
    </section>

    <NSpin :show="loading">
      <div class="gallery-grid">
        <article
          v-for="{ item, index } in filteredStyles"
          :key="item.id + '-' + index"
          class="style-card"
          :class="{ disabled: !item.enabled, fallback: item.id === DEFAULT_STYLE_ID }"
          @click="openCanvas(index)"
        >
          <div class="card-top">
            <div class="card-title-group">
              <div class="card-heading">
                <span class="status-dot" :class="{ on: item.enabled }" />
                <h3>{{ item.name || '未命名风格' }}</h3>
              </div>
              <div class="card-id">{{ item.id }}</div>
            </div>
            <div class="card-badges" @click.stop>
              <span v-if="item.id === DEFAULT_STYLE_ID" class="default-badge">默认兜底</span>
              <NSwitch
                v-model:value="item.enabled"
                size="small"
                :disabled="!canWrite || saving || item.id === DEFAULT_STYLE_ID"
              />
            </div>
          </div>

          <p class="card-desc">{{ item.description }}</p>

          <blockquote v-if="item.exemplars[0]" class="card-excerpt">
            <p>{{ item.exemplars[0].text }}</p>
          </blockquote>

          <footer class="card-footer">
            <div class="card-tags">
              <span v-for="tag in item.tags.slice(0, 4)" :key="tag" class="mini-tag">{{ tag }}</span>
              <span v-if="item.tags.length > 4" class="mini-tag muted">+{{ item.tags.length - 4 }}</span>
            </div>
            <div class="card-meta-row">
              <span class="card-meta">{{ item.exemplars.length }} 段范文 · {{ item.guidance.length }} 条要点</span>
              <span class="card-edit-hint">点击编辑 →</span>
            </div>
          </footer>
        </article>
      </div>
    </NSpin>

    <!-- Floating publish bar when edits exist -->
    <footer class="publish-dock" :class="{ dirty }">
      <div class="dock-status">
        <span class="dock-dot" :class="{ dirty }" />
        <div>
          <strong>{{ dirty ? '有未发布的风格调整' : '当前与线上已发布版本一致' }}</strong>
          <small>
            至少保留且启用通用兜底风格
            <code>general-exposition</code>
          </small>
        </div>
      </div>
      <div class="dock-actions">
        <NInput
          v-model:value="reason"
          :disabled="!canWrite || saving || !dirty"
          placeholder="填写本次发布原因（至少 4 字）"
          class="reason-input"
        />
        <NButton type="primary" :loading="saving" :disabled="!canWrite || !loaded || !dirty" @click="publish">
          保存并发布
        </NButton>
      </div>
    </footer>

    <!-- Notion-like Borderless Canvas Drawer -->
    <NDrawer v-model:show="drawerOpen" :width="780" placement="right" :auto-focus="false">
      <NDrawerContent v-if="active" :native-scrollbar="false" body-content-style="padding: 0;">
        <div class="canvas-shell">
          <div class="canvas-topbar">
            <div class="canvas-meta-left">
              <span class="mono-prefix">ID</span>
              <input
                v-model="active.id"
                class="id-inline-input"
                :disabled="!canWrite || saving || isDefaultActive"
                placeholder="english-slug-id"
                maxlength="64"
              />
              <span v-if="isDefaultActive" class="default-badge">默认通用兜底（不可删除/停用）</span>
            </div>
            <div class="canvas-meta-right">
              <NButton size="small" quaternary @click="batchOpen = !batchOpen">
                {{ batchOpen ? '收起批量粘贴' : '批量粘贴范文' }}
              </NButton>
              <NSwitch v-model:value="active.enabled" size="small" :disabled="!canWrite || saving || isDefaultActive">
                <template #checked>启用</template>
                <template #unchecked>停用</template>
              </NSwitch>
              <NButton
                v-if="!isDefaultActive"
                size="small"
                quaternary
                type="error"
                :disabled="!canWrite || saving"
                @click="removeActiveStyle"
              >
                删除
              </NButton>
            </div>
          </div>

          <div class="canvas-doc">
            <!-- Inline Title & Subtitle -->
            <input
              v-model="active.name"
              class="doc-title-input"
              :disabled="!canWrite || saving"
              placeholder="输入风格名称…"
              maxlength="80"
            />
            <textarea
              v-model="active.description"
              class="doc-desc-input"
              :disabled="!canWrite || saving"
              rows="2"
              maxlength="600"
              placeholder="一句话说明何时选用这套风格（会展示在 Agent 的风格工具目录中）…"
            />

            <!-- Inline Tag Chips -->
            <div class="doc-tags">
              <span v-for="(tag, idx) in active.tags" :key="tag + idx" class="doc-tag">
                {{ tag }}
                <button
                  v-if="canWrite && !saving"
                  class="tag-x"
                  type="button"
                  aria-label="删除标签"
                  @click="removeTag(idx)"
                >
                  ×
                </button>
              </span>
              <input
                v-if="addingTag"
                ref="tagInputRef"
                v-model="draftTag"
                class="tag-inline-input"
                placeholder="回车添加标签"
                maxlength="40"
                @keydown.enter.prevent="commitTag"
                @blur="commitTag"
              />
              <button v-else-if="canWrite && !saving" class="add-tag-btn" type="button" @click="startAddTag">
                + 标签
              </button>
            </div>

            <!-- Batch Paste Panel -->
            <section v-if="batchOpen" class="batch-box">
              <div class="batch-head">
                <strong>批量粘贴多段网文</strong>
                <input
                  v-model="batchSourceType"
                  class="source-inline-input"
                  placeholder="统一语域来源（如：公开深度报道语域）"
                />
              </div>
              <textarea
                v-model="batchText"
                class="batch-textarea"
                rows="5"
                placeholder="直接粘贴从网上搜集的多段优质文章，用空行分隔，系统会自动拆成多张范文卡（每段至少 20 字）…"
              />
              <div class="batch-foot">
                <span>支持一次追加至多 {{ Math.max(0, 12 - active.exemplars.length) }} 段</span>
                <NButton size="small" type="primary" :disabled="!canWrite || saving" @click="importBatchSnippets">
                  拆分并入库
                </NButton>
              </div>
            </section>

            <!-- Exemplar Reading Cards Stream -->
            <section class="canvas-section">
              <div class="section-label">
                <h4>示范段落流</h4>
                <span>Agent 调用工具后直接参考的语流与节奏样本（点击正文即可原位改写）</span>
              </div>

              <!-- Quick Single Paste Composer -->
              <div v-if="canWrite && !saving" class="quick-paste">
                <div class="quick-paste-top">
                  <input
                    v-model="quickSourceType"
                    class="source-inline-input"
                    placeholder="语域/来源类别（例如：公开工程博客语域）"
                    maxlength="120"
                  />
                  <span v-if="quickSnippet && hasLabelLeadRisk(quickSnippet)" class="risk-pill">
                    检测到段首短标签，建议顺成完整主谓句
                  </span>
                </div>
                <textarea
                  v-model="quickSnippet"
                  class="quick-paste-input"
                  rows="3"
                  placeholder="从网上复制一段自然流畅的文章粘贴到这里，按 ⌘+Enter 或点击右侧快速入库…"
                  @keydown.meta.enter.prevent="addQuickSnippet"
                  @keydown.ctrl.enter.prevent="addQuickSnippet"
                />
                <div class="quick-paste-foot">
                  <span>{{ quickSnippet.trim().length }} 字</span>
                  <NButton size="small" secondary type="primary" @click="addQuickSnippet">+ 加入范文流</NButton>
                </div>
              </div>

              <div class="exemplar-stream">
                <article v-for="(ex, idx) in active.exemplars" :key="idx" class="exemplar-card">
                  <div class="exemplar-head">
                    <span class="exemplar-num">#{{ idx + 1 }}</span>
                    <input
                      v-model="ex.sourceType"
                      class="exemplar-source"
                      :disabled="!canWrite || saving"
                      placeholder="语域说明"
                      maxlength="120"
                    />
                    <span v-if="hasLabelLeadRisk(ex.text)" class="risk-pill">含标签起段风险</span>
                    <span class="exemplar-len">{{ ex.text.trim().length }} 字</span>
                    <button
                      v-if="canWrite && !saving && active.exemplars.length > 1"
                      type="button"
                      class="subtle-remove"
                      @click="removeExemplar(idx)"
                    >
                      移除
                    </button>
                  </div>
                  <textarea
                    v-model="ex.text"
                    class="exemplar-body"
                    :disabled="!canWrite || saving"
                    rows="5"
                    maxlength="4000"
                    placeholder="范文正文…"
                  />
                </article>
              </div>
            </section>

            <!-- Contrast Bad vs Good -->
            <section class="canvas-section">
              <div class="section-label">
                <h4>反例与正例对照</h4>
                <span>直观纠偏“短词+句号”和生硬切段</span>
              </div>
              <div class="contrast-grid">
                <div class="contrast-card bad">
                  <span class="contrast-badge">禁止这样写</span>
                  <textarea
                    v-model="active.contrast.bad"
                    class="contrast-textarea"
                    :disabled="!canWrite || saving"
                    rows="5"
                    maxlength="1200"
                  />
                </div>
                <div class="contrast-card good">
                  <span class="contrast-badge">应当这样写</span>
                  <textarea
                    v-model="active.contrast.good"
                    class="contrast-textarea"
                    :disabled="!canWrite || saving"
                    rows="5"
                    maxlength="1200"
                  />
                </div>
              </div>
            </section>

            <!-- Guidance Checklist -->
            <section class="canvas-section">
              <div class="section-label">
                <h4>行文要点</h4>
                <span>回车新增一条，精简控制在 2~4 条最佳</span>
              </div>
              <div class="guidance-list">
                <div v-for="(_, idx) in active.guidance" :key="idx" class="guidance-row">
                  <span class="guidance-bullet">{{ idx + 1 }}</span>
                  <input
                    v-model="active.guidance[idx]"
                    class="guidance-input"
                    :disabled="!canWrite || saving"
                    maxlength="500"
                    placeholder="输入一条行文指导…"
                    @keydown.enter.prevent="addGuidance(idx)"
                  />
                  <button
                    v-if="canWrite && !saving && active.guidance.length > 1"
                    type="button"
                    class="subtle-remove"
                    @click="removeGuidance(idx)"
                  >
                    ×
                  </button>
                </div>
                <button
                  v-if="canWrite && !saving && active.guidance.length < 12"
                  type="button"
                  class="add-line-btn"
                  @click="addGuidance()"
                >
                  + 添加一条要点
                </button>
              </div>
            </section>
          </div>
        </div>
      </NDrawerContent>
    </NDrawer>

    <!-- Agent Tool Simulator Drawer -->
    <NDrawer v-model:show="testerOpen" :width="540" placement="right">
      <NDrawerContent title="试调 Agent 风格工具（get_writing_style_exemplars）" closable>
        <div class="tester-body">
          <p class="tester-intro">
            模拟 Agent 写作前传入的语义参数，即时查看当前草稿配置下会命中哪套风格及实际返回的示范段落。
          </p>
          <div class="tester-inputs">
            <label>
              <span>genre（体裁/场景）</span>
              <input v-model="testInput.genre" placeholder="如：技术架构解析、文献综述、实习报告" />
            </label>
            <label>
              <span>domain（领域/学科）</span>
              <input v-model="testInput.domain" placeholder="如：人工智能、经济学、法学" />
            </label>
            <label>
              <span>purpose（段落写作意图）</span>
              <input v-model="testInput.purpose" placeholder="如：解释运行机制与适用边界" />
            </label>
            <label>
              <span>style_id（可选：显式指定 ID）</span>
              <input v-model="testInput.style_id" placeholder="留空则按语义入参匹配" />
            </label>
          </div>

          <div v-if="simulatedMatch" class="tester-result">
            <div class="tester-result-head">
              <strong>命中风格：{{ simulatedMatch.style.name }}</strong>
              <span class="tester-pill" :class="{ fallback: simulatedMatch.isFallback }">
                {{
                  simulatedMatch.isFallback
                    ? '未命中专用风格 → 已回退通用兜底'
                    : `精确匹配 (${simulatedMatch.style.id})`
                }}
              </span>
            </div>
            <div v-for="(ex, i) in simulatedMatch.style.exemplars" :key="i" class="tester-excerpt">
              <small>范例 {{ i + 1 }} · {{ ex.sourceType }}</small>
              <p>{{ ex.text }}</p>
            </div>
          </div>
        </div>
      </NDrawerContent>
    </NDrawer>
  </div>
</template>

<style scoped>
.studio-page {
  --ink: #1e293b;
  --muted: #64748b;
  --surface: #ffffff;
  --subtle: #f8fafc;
  --line: #e2e8f0;
  --accent: #2563eb;
  --accent-soft: #eff6ff;
  display: flex;
  flex-direction: column;
  gap: 24px;
  padding: 24px 28px 36px;
  color: var(--ink);
}

.hero {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
}
.hero-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.hero h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.hero p {
  margin: 8px 0 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.65;
}
.hero code {
  padding: 2px 7px;
  border-radius: 5px;
  background: var(--subtle);
  border: 1px solid var(--line);
  font-size: 12px;
}
.version-pill {
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  background: var(--accent-soft);
  color: var(--accent);
}
.hero-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-top: 2px;
}

.filter-bar {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px 20px;
  border-radius: 14px;
  background: var(--surface);
  border: 1px solid var(--line);
}
.search-input {
  width: 100%;
  max-width: 440px;
  padding: 9px 14px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--subtle);
  color: var(--ink);
  font-size: 13px;
  outline: none;
  transition:
    border-color 0.15s,
    background 0.15s;
}
.search-input:focus {
  border-color: var(--accent);
  background: var(--surface);
}
.tag-ribbon {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.ribbon-chip {
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--muted);
  border-radius: 999px;
  padding: 5px 13px;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.15s;
}
.ribbon-chip:hover {
  border-color: #cbd5e1;
  color: var(--ink);
}
.ribbon-chip.active {
  background: var(--ink);
  border-color: var(--ink);
  color: #fff;
}

.gallery-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
  align-items: stretch;
}
@media (min-width: 1700px) {
  .gallery-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (max-width: 1180px) {
  .gallery-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 720px) {
  .studio-page {
    padding: 16px;
  }
  .gallery-grid {
    grid-template-columns: 1fr;
  }
}
.style-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 22px 24px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  cursor: pointer;
  transition:
    transform 0.16s ease,
    box-shadow 0.16s ease,
    border-color 0.16s ease;
}
.style-card:hover {
  transform: translateY(-2px);
  border-color: #93c5fd;
  box-shadow: 0 10px 26px rgba(15, 23, 42, 0.06);
}
.style-card:hover .card-edit-hint {
  color: var(--accent);
}
.style-card.fallback {
  border-color: #fcd34d;
  background: linear-gradient(180deg, #fffdf5 0%, #ffffff 42%);
}
.style-card.disabled {
  opacity: 0.62;
}
.card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.card-title-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.card-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.card-heading h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 650;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #cbd5e1;
  flex-shrink: 0;
}
.status-dot.on {
  background: #10b981;
}
.card-badges {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.default-badge {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: #fef3c7;
  color: #b45309;
}
.card-id {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  color: #94a3b8;
  padding-left: 16px;
}
.card-desc {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
  line-height: 1.65;
  min-height: 42px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.card-excerpt {
  margin: 0;
  padding: 14px 16px;
  border-radius: 10px;
  background: var(--subtle);
  border-left: 3px solid #cbd5e1;
}
.card-excerpt p {
  margin: 0;
  font-size: 13px;
  line-height: 1.8;
  color: #334155;
  text-indent: 2em;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.card-footer {
  margin-top: auto;
  padding-top: 6px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.card-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.mini-tag {
  font-size: 11px;
  padding: 3px 9px;
  border-radius: 6px;
  background: #f1f5f9;
  color: #475569;
}
.mini-tag.muted {
  color: #94a3b8;
}
.card-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 12px;
  border-top: 1px solid #f1f5f9;
}
.card-meta {
  font-size: 12px;
  color: #94a3b8;
}
.card-edit-hint {
  font-size: 12px;
  color: #94a3b8;
  transition: color 0.15s;
}

.publish-dock {
  position: sticky;
  bottom: 12px;
  margin-top: 4px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
  padding: 18px 24px;
  border-radius: 14px;
  background: var(--surface);
  border: 1px solid var(--line);
  box-shadow: 0 8px 28px rgba(15, 23, 42, 0.08);
}
.publish-dock.dirty {
  border-color: #93c5fd;
}
.dock-status {
  display: flex;
  align-items: center;
  gap: 12px;
}
.dock-status strong {
  display: block;
  font-size: 13px;
}
.dock-status small {
  color: var(--muted);
  font-size: 12px;
}
.dock-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #10b981;
}
.dock-dot.dirty {
  background: #f59e0b;
}
.dock-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}
.reason-input {
  width: 280px;
}

/* Notion-like Borderless Canvas */
.canvas-shell {
  display: flex;
  flex-direction: column;
  min-height: 100%;
  background: #ffffff;
  color: #1e293b;
}
.canvas-topbar {
  position: sticky;
  top: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 28px;
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid #f1f5f9;
}
.canvas-meta-left,
.canvas-meta-right {
  display: flex;
  align-items: center;
  gap: 10px;
}
.mono-prefix {
  font-size: 11px;
  font-weight: 700;
  color: #94a3b8;
  letter-spacing: 0.06em;
}
.id-inline-input {
  border: none;
  background: #f8fafc;
  border-radius: 6px;
  padding: 4px 8px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  color: #334155;
  width: 190px;
  outline: none;
}
.id-inline-input:focus {
  background: #eff6ff;
}

.canvas-doc {
  padding: 28px 36px 48px;
  display: flex;
  flex-direction: column;
  gap: 24px;
}
.doc-title-input {
  border: none;
  outline: none;
  background: transparent;
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: #0f172a;
  width: 100%;
  padding: 0;
}
.doc-desc-input {
  border: none;
  outline: none;
  resize: none;
  background: transparent;
  font-size: 14px;
  line-height: 1.65;
  color: #64748b;
  width: 100%;
  padding: 0;
  margin-top: -14px;
}

.doc-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: -8px;
}
.doc-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  background: #f1f5f9;
  color: #334155;
  font-size: 12px;
}
.tag-x {
  border: none;
  background: transparent;
  color: #94a3b8;
  cursor: pointer;
  padding: 0;
  font-size: 14px;
  line-height: 1;
}
.tag-x:hover {
  color: #ef4444;
}
.tag-inline-input {
  border: 1px dashed #93c5fd;
  border-radius: 999px;
  padding: 4px 10px;
  font-size: 12px;
  outline: none;
  width: 130px;
}
.add-tag-btn {
  border: 1px dashed #cbd5e1;
  background: transparent;
  color: #64748b;
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 12px;
  cursor: pointer;
}
.add-tag-btn:hover {
  border-color: #2563eb;
  color: #2563eb;
}

.batch-box {
  padding: 16px;
  border-radius: 12px;
  background: #f8fafc;
  border: 1px dashed #93c5fd;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.batch-head,
.batch-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 12px;
  color: #64748b;
}
.batch-textarea {
  width: 100%;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 13px;
  line-height: 1.7;
  resize: vertical;
  outline: none;
}

.canvas-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.section-label {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid #f1f5f9;
  padding-bottom: 8px;
}
.section-label h4 {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
  color: #0f172a;
}
.section-label span {
  font-size: 12px;
  color: #94a3b8;
}

.quick-paste {
  padding: 14px 16px;
  border-radius: 12px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.quick-paste-top,
.quick-paste-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
  color: #94a3b8;
}
.source-inline-input {
  border: none;
  background: transparent;
  font-size: 12px;
  color: #475569;
  outline: none;
  width: 240px;
  border-bottom: 1px dashed #cbd5e1;
  padding-bottom: 2px;
}
.quick-paste-input {
  border: none;
  background: transparent;
  resize: vertical;
  outline: none;
  font-size: 13.5px;
  line-height: 1.75;
  color: #1e293b;
}

.exemplar-stream {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.exemplar-card {
  padding: 16px 20px;
  border-radius: 12px;
  background: #fcfcfd;
  border: 1px solid #e2e8f0;
  transition: border-color 0.15s;
}
.exemplar-card:focus-within {
  border-color: #93c5fd;
  background: #ffffff;
}
.exemplar-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}
.exemplar-num {
  font-size: 11px;
  font-weight: 700;
  color: #2563eb;
  background: #eff6ff;
  padding: 2px 7px;
  border-radius: 6px;
}
.exemplar-source {
  flex: 1;
  border: none;
  background: transparent;
  outline: none;
  font-size: 12px;
  color: #64748b;
}
.exemplar-len {
  font-size: 11px;
  color: #94a3b8;
}
.exemplar-body {
  width: 100%;
  border: none;
  background: transparent;
  outline: none;
  resize: vertical;
  font-size: 14px;
  line-height: 1.85;
  color: #1e293b;
  text-indent: 2em;
}
.risk-pill {
  padding: 2px 8px;
  border-radius: 999px;
  background: #fef2f2;
  color: #dc2626;
  font-size: 11px;
  font-weight: 500;
}
.subtle-remove {
  border: none;
  background: transparent;
  color: #94a3b8;
  font-size: 12px;
  cursor: pointer;
}
.subtle-remove:hover {
  color: #ef4444;
}

.contrast-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
.contrast-card {
  padding: 14px 16px;
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.contrast-card.bad {
  background: #fef2f2;
  border: 1px solid #fecaca;
}
.contrast-card.good {
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
}
.contrast-badge {
  font-size: 11px;
  font-weight: 700;
}
.contrast-card.bad .contrast-badge {
  color: #b91c1c;
}
.contrast-card.good .contrast-badge {
  color: #15803d;
}
.contrast-textarea {
  width: 100%;
  border: none;
  background: transparent;
  outline: none;
  resize: vertical;
  font-size: 13px;
  line-height: 1.75;
  color: #1e293b;
}

.guidance-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.guidance-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  border-radius: 8px;
  background: #f8fafc;
}
.guidance-bullet {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #e2e8f0;
  color: #475569;
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.guidance-input {
  flex: 1;
  border: none;
  background: transparent;
  outline: none;
  font-size: 13px;
  color: #1e293b;
}
.add-line-btn {
  align-self: flex-start;
  border: none;
  background: transparent;
  color: #2563eb;
  font-size: 12px;
  cursor: pointer;
  padding: 4px 2px;
}

.tester-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.tester-intro {
  margin: 0;
  font-size: 13px;
  color: #64748b;
  line-height: 1.6;
}
.tester-inputs {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.tester-inputs label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: #475569;
}
.tester-inputs input {
  padding: 8px 12px;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
  font-size: 13px;
  outline: none;
}
.tester-inputs input:focus {
  border-color: #2563eb;
}
.tester-result {
  padding: 16px;
  border-radius: 12px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.tester-result-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.tester-pill {
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: #dcfce7;
  color: #15803d;
}
.tester-pill.fallback {
  background: #fef3c7;
  color: #b45309;
}
.tester-excerpt {
  padding: 12px 14px;
  border-radius: 8px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
}
.tester-excerpt small {
  color: #64748b;
  font-size: 11px;
}
.tester-excerpt p {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.75;
  text-indent: 2em;
  color: #1e293b;
}

:global(.dark) .studio-page {
  --ink: #e2e8f0;
  --muted: #94a3b8;
  --surface: #1e293b;
  --subtle: #0f172a;
  --line: #334155;
}
:global(.dark) .style-card.fallback {
  background: linear-gradient(180deg, #2b2618 0%, #1e293b 45%);
}
:global(.dark) .card-excerpt p,
:global(.dark) .mini-tag {
  color: #cbd5e1;
}
:global(.dark) .mini-tag {
  background: #0f172a;
}
:global(.dark) .card-meta-row {
  border-top-color: #334155;
}

@media (max-width: 720px) {
  .contrast-grid {
    grid-template-columns: 1fr;
  }
  .reason-input {
    width: 100%;
  }
}
</style>

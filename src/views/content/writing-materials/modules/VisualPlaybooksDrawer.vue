<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { fetchVisualPlaybooks, type DisciplineVisualRule } from '@/service/api/writing-materials';
import { chartLabel } from './visual-labels';

const emit = defineEmits<{ close: [] }>();
const loading = ref(true);
const rules = ref<DisciplineVisualRule[]>([]);
const selected = ref('');
const active = computed(() => rules.value.find(rule => rule.cluster === selected.value));
const policies: Record<string, string> = {
  optional_mechanism: '组成结构或工作原理',
  optional_architecture: '复杂模型或部署架构',
  forbidden: '禁止 AI 配图',
  strict_restraint: '设计实践或特定空间场景',
  mechanism_only: '仅纯机理研究，排除临床与流调'
};

async function loadRules() {
  loading.value = true;
  try {
    const { data, error } = await fetchVisualPlaybooks();
    rules.value = !error && Array.isArray(data) ? data : [];
    selected.value = rules.value[0]?.cluster ?? '';
  } finally {
    loading.value = false;
  }
}

onMounted(loadRules);
</script>

<template>
  <NDrawer show width="min(1040px, 98vw)" placement="right" @update:show="emit('close')">
    <NDrawerContent title="学科图表规则" closable :native-scrollbar="false">
      <NSpace vertical :size="16">
        <NText depth="2">
          来源：提纲生成服务（只读）。专业、题目和研究类型决定学科规则，L1 原型的推荐不能突破学科限制或数据条件。
        </NText>
        <NSpin v-if="loading" size="small" />
        <NAlert v-else-if="!active" type="warning" title="暂时无法读取生成服务的图表规则">
          <NButton size="small" secondary @click="loadRules">
            <template #icon><SvgIcon icon="mdi:refresh" /></template>
            重新加载
          </NButton>
        </NAlert>
        <template v-else>
          <div class="matrix">
            <NTable size="small" :single-line="true">
              <thead>
                <tr>
                  <th>学科</th>
                  <th>全篇 AI 用图上限</th>
                  <th>优先矢量图</th>
                  <th>有数据时优先</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="rule in rules" :key="rule.cluster" :class="{ selected: rule === active }">
                  <td>
                    <NButton
                      text
                      :type="rule === active ? 'primary' : 'default'"
                      :aria-pressed="rule === active"
                      @click="selected = rule.cluster"
                    >
                      <template #icon>
                        <SvgIcon :icon="rule === active ? 'mdi:chevron-down' : 'mdi:chevron-right'" />
                      </template>
                      {{ rule.clusterLabel.split('（')[0] }}
                    </NButton>
                  </td>
                  <td>
                    <NText :type="rule.exception ? 'warning' : rule.maxAiImages ? 'success' : 'error'" strong>
                      {{
                        rule.exception
                          ? `默认 ${rule.maxAiImages} 张，例外 ${rule.exception.maxAiImages} 张`
                          : `${rule.maxAiImages} 张`
                      }}
                    </NText>
                    <div class="condition">{{ policies[rule.aiImagePolicy] || rule.aiImagePolicy }}</div>
                  </td>
                  <td>{{ rule.structuralExamples.map(item => chartLabel(item.type)).join('、') }}</td>
                  <td>{{ rule.primaryDataChartTypes.map(chartLabel).join('、') }}</td>
                </tr>
              </tbody>
            </NTable>
          </div>
          <NText depth="2" class="legend">
            矢量图和常规统计图不扣生图额度。AI
            整图与重绘按生图计费。无数据时不分配统计图，待填模式仅预留位置，模拟数据须标明来源。
          </NText>
          <section aria-live="polite">
            <h3>{{ active.clusterLabel }}</h3>
            <p v-if="active.exception">
              例外选题：{{ active.exception.title }}，最多 {{ active.exception.maxAiImages }} 张。
            </p>
            <div class="examples">
              <div>
                <h4>矢量图适用场景</h4>
                <div v-for="example in active.structuralExamples" :key="example.type" class="scenario">
                  <NText type="primary">{{ chartLabel(example.type) }}</NText>
                  <span>{{ example.scenario }}</span>
                </div>
              </div>
              <div>
                <h4>推荐三线表</h4>
                <ul>
                  <li v-for="table in active.recommendedTables" :key="table">{{ table }}</li>
                </ul>
              </div>
            </div>
            <h4>分配红线</h4>
            <ul>
              <li v-for="rule in active.forbiddenRules" :key="rule">{{ rule }}</li>
            </ul>
          </section>
        </template>
      </NSpace>
    </NDrawerContent>
  </NDrawer>
</template>

<style scoped>
.matrix {
  overflow-x: auto;
}
.matrix table {
  min-width: 800px;
}
.matrix .selected td {
  background: color-mix(in srgb, rgb(var(--primary-500-color)) 7%, transparent);
}
.condition,
.legend {
  font-size: 12px;
}
.examples {
  display: grid;
  grid-template-columns: 1.2fr 1fr;
  gap: 20px;
}
.scenario {
  display: grid;
  grid-template-columns: 54px 1fr;
  gap: 6px;
}
section {
  line-height: 1.8;
  overflow-wrap: anywhere;
}
h3,
h4 {
  font-weight: 600;
}
h3 {
  font-size: 16px;
}
h4 {
  margin: 12px 0 4px;
}
ul {
  list-style: disc;
  padding-left: 1.3em;
}
@media (max-width: 700px) {
  .examples {
    grid-template-columns: 1fr;
    gap: 0;
  }
}
</style>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useThemeVars } from 'naive-ui';
import auroraCover from '@/assets/ppt-templates/aurora-fluid.png';
import monoCover from '@/assets/ppt-templates/mono-architecture.png';
import springCover from '@/assets/ppt-templates/spring-botanical.png';
import scholarCover from '@/assets/ppt-templates/scholar-blue.png';
import paperCover from '@/assets/ppt-templates/paper-minimal.png';
import editorialCover from '@/assets/ppt-templates/editorial-red.png';
import midnightCover from '@/assets/ppt-templates/midnight-tech.png';
import { fetchPresentationTemplates, updatePresentationTemplate } from '@/service/api/templates';
import type { PresentationTemplate } from '@/service/api/templates';
import { useAuthStore } from '@/store/modules/auth';

defineOptions({ name: 'PresentationTemplateAdmin' });

const themeVars = useThemeVars();
const galleryStyle = computed(() => ({
  '--template-card-color': themeVars.value.cardColor,
  '--template-border-color': themeVars.value.borderColor,
  '--template-muted-color': themeVars.value.textColor3
}));
const authStore = useAuthStore();
const canManage = computed(() => authStore.userInfo.buttons.includes('template:manage'));
const categories = [
  { label: '商务', value: 'business' },
  { label: '学术', value: 'academic' },
  { label: '科技', value: 'technology' },
  { label: '创意', value: 'creative' },
  { label: '教育', value: 'education' }
];
const templateCovers: Record<string, string> = {
  'aurora-fluid': auroraCover,
  'mono-architecture': monoCover,
  'spring-botanical': springCover,
  'scholar-blue': scholarCover,
  'paper-minimal': paperCover,
  'editorial-red': editorialCover,
  'midnight-tech': midnightCover
};
const items = ref<PresentationTemplate[]>([]);
const loading = ref(false);
const saving = ref(false);
const pendingIds = ref<Set<string>>(new Set());
const editing = ref<PresentationTemplate | null>(null);
const showForm = ref(false);
const form = reactive<PresentationTemplate>({
  id: '',
  name: '',
  description: '',
  category: 'business',
  badge: '',
  featured: false,
  enabled: true,
  sort_order: 0
});

async function load() {
  if (!canManage.value) return;
  loading.value = true;
  try {
    const { data } = await fetchPresentationTemplates();
    if (data) items.value = data.items;
  } finally {
    loading.value = false;
  }
}

function openForm(item: PresentationTemplate) {
  editing.value = item;
  Object.assign(form, item);
  showForm.value = true;
}

function isPending(id: string) {
  return pendingIds.value.has(id);
}

function setPending(id: string, pending: boolean) {
  const next = new Set(pendingIds.value);
  if (pending) next.add(id);
  else next.delete(id);
  pendingIds.value = next;
}

async function quickUpdate(item: PresentationTemplate, patch: Partial<PresentationTemplate>, successMessage: string) {
  setPending(item.id, true);
  try {
    const next = { ...item, ...patch };
    const { data, error } = await updatePresentationTemplate(item.id, next);
    if (!error) {
      const index = items.value.findIndex(value => value.id === item.id);
      if (index >= 0) items.value[index] = data || next;
      window.$message?.success(successMessage);
    }
  } finally {
    setPending(item.id, false);
  }
}

async function save() {
  if (!editing.value || !form.name.trim()) {
    window.$message?.warning('请填写模板名称');
    return;
  }
  saving.value = true;
  try {
    const { error } = await updatePresentationTemplate(editing.value.id, { ...form });
    if (!error) {
      window.$message?.success('PPT 模板配置已保存');
      showForm.value = false;
      await load();
    }
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <NSpace vertical :size="16">
    <NCard title="PPT 模板管理">
      <template #header-extra>
        <NButton :loading="loading" :disabled="!canManage" @click="load">刷新</NButton>
      </template>
      <NAlert v-if="!canManage" type="warning">仅超级管理员和运营管理员可管理 PPT 模板。</NAlert>
      <NAlert type="info" :bordered="false">
        管理 PPT 生成页展示的模板名称、分类、推荐位、排序和上下架。模板 ID 对应生成服务内置的可编辑版式，不能随意修改。
      </NAlert>
      <div v-if="canManage" class="template-list-wrapper" :style="galleryStyle">
        <NSpin :show="loading">
          <div v-if="items.length" class="template-gallery" aria-label="PPT 模板">
            <article v-for="item in items" :key="item.id" class="template-card">
              <div class="template-cover">
                <NImage
                  :src="templateCovers[item.id]"
                  :alt="`${item.name} PPT 模板封面`"
                  width="100%"
                  height="100%"
                  object-fit="contain"
                  :img-props="{ loading: 'lazy' }"
                />
              </div>
              <div class="template-info">
                <div class="template-heading">
                  <h3>{{ item.name }}</h3>
                  <NTag size="small" :bordered="false" :type="item.enabled ? 'success' : 'default'">
                    {{ item.enabled ? '已上架' : '已下架' }}
                  </NTag>
                </div>
                <p class="template-description">{{ item.description }}</p>
                <div class="template-tags">
                  <NTag size="small" :bordered="false">
                    {{ categories.find(category => category.value === item.category)?.label || item.category }}
                  </NTag>
                  <NTag v-if="item.badge" size="small" :bordered="false">{{ item.badge }}</NTag>
                  <NTag v-if="item.featured" size="small" type="info" :bordered="false">推荐</NTag>
                  <span class="template-order">排序 {{ item.sort_order }}</span>
                </div>
              </div>
              <div class="template-actions">
                <NButton
                  size="small"
                  :type="item.enabled ? 'warning' : 'success'"
                  secondary
                  :loading="isPending(item.id)"
                  :disabled="isPending(item.id) || !canManage"
                  @click="
                    quickUpdate(
                      item,
                      item.enabled ? { enabled: false, featured: false } : { enabled: true },
                      item.enabled ? '模板已下架' : '模板已上架'
                    )
                  "
                >
                  {{ item.enabled ? '下架' : '上架' }}
                </NButton>
                <NButton
                  size="small"
                  :type="item.featured ? 'default' : 'primary'"
                  secondary
                  :disabled="isPending(item.id) || !canManage"
                  @click="
                    quickUpdate(
                      item,
                      item.featured ? { featured: false } : { featured: true, enabled: true },
                      item.featured ? '已取消推荐' : '模板已设为推荐'
                    )
                  "
                >
                  {{ item.featured ? '取消推荐' : '设为推荐' }}
                </NButton>
                <NButton size="small" :disabled="isPending(item.id) || !canManage" @click="openForm(item)">
                  配置
                </NButton>
              </div>
            </article>
          </div>
          <NEmpty v-else class="template-empty" description="暂无 PPT 模板" />
        </NSpin>
      </div>
    </NCard>

    <NModal v-model:show="showForm" preset="card" title="配置 PPT 模板" style="width: min(620px, 95vw)">
      <NForm :model="form" label-placement="top">
        <NFormItem label="模板 ID"><NInput :value="form.id" disabled /></NFormItem>
        <NFormItem label="模板名称" required><NInput v-model:value="form.name" :maxlength="80" /></NFormItem>
        <NFormItem label="分类"><NSelect v-model:value="form.category" :options="categories" /></NFormItem>
        <NFormItem label="说明">
          <NInput v-model:value="form.description" type="textarea" :maxlength="240" :rows="3" />
        </NFormItem>
        <NFormItem label="角标"><NInput v-model:value="form.badge" :maxlength="30" /></NFormItem>
        <NFormItem label="排序（数字越小越靠前）">
          <NInputNumber v-model:value="form.sort_order" :min="0" :max="1000000" :precision="0" />
        </NFormItem>
        <NFormItem label="展示设置">
          <NSpace>
            <NCheckbox v-model:checked="form.featured">在生成页优先展示</NCheckbox>
            <NSwitch v-model:value="form.enabled">
              <template #checked>已上架</template>
              <template #unchecked>已下架</template>
            </NSwitch>
          </NSpace>
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton :disabled="saving" @click="showForm = false">取消</NButton>
          <NButton type="primary" :loading="saving" @click="save">保存配置</NButton>
        </NSpace>
      </template>
    </NModal>
  </NSpace>
</template>

<style scoped>
.template-list-wrapper {
  container-type: inline-size;
  margin-top: 20px;
}

.template-gallery {
  --template-columns: 1;
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
}

.template-card {
  display: flex;
  flex: 0 0 calc((100% - (var(--template-columns) - 1) * 20px) / var(--template-columns));
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--template-border-color);
  border-radius: 10px;
  background: var(--template-card-color);
}

.template-cover {
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-bottom: 1px solid var(--template-border-color);
  background: #fff;
}

.template-cover :deep(.n-image) {
  display: flex;
  width: 100%;
  height: 100%;
}

.template-info {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
}

.template-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.template-heading h3 {
  min-width: 0;
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.template-heading :deep(.n-tag) {
  flex-shrink: 0;
}

.template-description {
  margin: 0;
  color: var(--template-muted-color);
  font-size: 12px;
  line-height: 1.7;
  overflow-wrap: anywhere;
}

.template-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: auto;
}

.template-order {
  margin-left: auto;
  color: var(--template-muted-color);
  font-size: 12px;
}

.template-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid var(--template-border-color);
}

.template-actions :deep(.n-button) {
  flex: 1;
}

.template-empty {
  padding: 64px 0;
}

@container (min-width: 620px) {
  .template-gallery {
    --template-columns: 2;
  }
}

@container (min-width: 940px) {
  .template-gallery {
    --template-columns: 3;
  }
}

@container (min-width: 1260px) {
  .template-gallery {
    --template-columns: 4;
  }
}

@container (min-width: 1580px) {
  .template-gallery {
    --template-columns: 5;
  }
}

@container (min-width: 1900px) {
  .template-gallery {
    --template-columns: 6;
  }
}
</style>

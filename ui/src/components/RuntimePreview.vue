<script setup lang="ts">
import { nextTick, watch } from 'vue'
import { VAlert, VButton, VLoading } from '@halo-dev/components'
import IconSpinner from '~icons/mingcute/loading-line'
import type { PageDocument } from '../api/generated'
import type { PreviewDevice } from '../editor/preview-canvas'
import { usePreviewFrame } from '../composables/usePreviewFrame'
import FixedPreviewViewport from './FixedPreviewViewport.vue'

const props = defineProps<{
  src: string
  document: PageDocument
  device: PreviewDevice
  pageVersion: number
  dirty: boolean
  saving: boolean
  save?: () => Promise<boolean>
}>()
const { loading, error, generation, reload } = usePreviewFrame(() => props.src)
// The endpoint renders the saved draft and layout, so reload when either changes.
watch(() => [props.document, props.pageVersion], reload)
async function saveAndRerun() {
  if (props.saving || !props.save) return
  const before = [props.document, props.pageVersion] as const
  if (!(await props.save())) return
  // The saved detail normally reloads this preview through the watcher; only
  // refresh explicitly when the host did not hand back a newer draft.
  await nextTick()
  if (props.document === before[0] && props.pageVersion === before[1]) await reload()
}
defineExpose({ refresh: reload })
</script>

<template>
  <section class="flex h-full min-h-0 flex-col bg-surface-muted p-3" aria-label="主题运行预览">
    <div
      v-if="dirty"
      class="mb-3 flex shrink-0 flex-wrap items-center gap-2 rounded-lg border border-warning/20 bg-warning-soft px-3 py-2 text-xs leading-5 text-warning-strong"
      role="status"
    >
      <span class="min-w-0 flex-1">当前有未保存的修改，运行视图显示的是上次保存的草稿。</span>
      <button
        type="button"
        class="apb-btn-primary h-7 px-2.5 text-xs"
        :disabled="saving"
        @click="saveAndRerun"
      >
        <IconSpinner v-if="saving" class="animate-spin text-sm" />
        {{ saving ? '正在保存…' : '保存并重新运行' }}
      </button>
    </div>
    <VAlert v-if="error" type="error" title="预览加载失败" :description="error">
      <template #actions>
        <VButton @click="reload">重新加载</VButton>
      </template>
    </VAlert>
    <VLoading v-else-if="loading" />
    <FixedPreviewViewport v-else-if="src" :device="device">
      <iframe
        :key="generation"
        :src="src"
        class="block h-full w-full border-0 bg-surface"
        title="页面运行预览"
        sandbox="allow-scripts"
        referrerpolicy="no-referrer"
      />
    </FixedPreviewViewport>
  </section>
</template>

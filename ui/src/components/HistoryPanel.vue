<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { Toast, VAlert, VButton, VEmpty, VLoading, VModal } from '@halo-dev/components'
import IconLink from '~icons/mingcute/link-line'
import IconExternal from '~icons/mingcute/external-link-line'
import IconEye from '~icons/mingcute/eye-line'
import IconCode from '~icons/mingcute/code-line'
import IconDesktop from '~icons/mingcute/computer-line'
import IconTablet from '~icons/mingcute/pad-line'
import IconMobile from '~icons/mingcute/cellphone-line'
import { aiPageBuilderApi, revisionPreviewUrl } from '../api/clients'
import { pageKeys, queryClient } from '../lib/query-client'
import type { PageDocument, RevisionSummary } from '../api/generated'
import { initialPreviewDevice, type PreviewDevice } from '../editor/preview-canvas'
import SourceComparison from './SourceComparison.vue'
import FixedPreviewViewport from './FixedPreviewViewport.vue'
import { usePreviewFrame } from '../composables/usePreviewFrame'
import { fullTime, sourceLabel, timeAgo } from '../editor/revision-display'
import RevisionList from './history/RevisionList.vue'
import ApbSegmented from './ui/ApbSegmented.vue'

const props = defineProps<{
  name: string
  current: PageDocument
  busy: boolean
  draftRevision?: string
  publishedRevision?: string | null
}>()
const emit = defineEmits<{ close: []; restore: [revision: string] }>()
const modal = useTemplateRef<InstanceType<typeof VModal>>('modal')
const selected = shallowRef<RevisionSummary>()
const revisionsQuery = useQuery({
  queryKey: computed(() => pageKeys.revisions(props.name)),
  queryFn: async () => (await aiPageBuilderApi.listPageRevisions({ name: props.name })).data,
  queryClient,
})
const revisions = computed(() => revisionsQuery.data.value ?? [])
watch(
  () => revisionsQuery.data.value,
  (revisions) => {
    if (!selected.value && revisions?.length) selected.value = revisions[0]
  },
  // Data may already be cached when the panel reopens.
  { immediate: true },
)
const detailQuery = useQuery({
  queryKey: computed(() => pageKeys.revision(props.name, selected.value?.name || '')),
  queryFn: async () =>
    (await aiPageBuilderApi.getPageRevision({ name: props.name, revision: selected.value!.name }))
      .data,
  enabled: computed(() => !!selected.value),
  queryClient,
})
const document = computed(() => detailQuery.data.value?.document)

const view = shallowRef<'preview' | 'diff'>('preview')
const viewOptions = [
  { value: 'preview', label: '预览', icon: IconEye },
  { value: 'diff', label: '代码差异', icon: IconCode },
] as const
const device = shallowRef<PreviewDevice>(initialPreviewDevice())
const deviceOptions = [
  {
    value: 'desktop',
    label: '桌面',
    icon: IconDesktop,
    title: '桌面 1280px',
    labelClass: 'md:hidden',
  },
  {
    value: 'tablet',
    label: '平板',
    icon: IconTablet,
    title: '平板 768px',
    labelClass: 'md:hidden',
  },
  {
    value: 'mobile',
    label: '手机',
    icon: IconMobile,
    title: '手机 390px',
    labelClass: 'md:hidden',
  },
] as const

// The diff tab compares against the revision's own parent revision, not the current draft
// or the adjacent list entry: a failed save can leave an orphan revision in the
// chronologically sorted list, but spec.parentRevision always records the true parent.
// The first revision has no parent, so an empty document is used as "before".
// Taken from the list item (not the detail) so both detail queries can run in parallel.
const parentRevision = computed(() => selected.value?.parentRevision || undefined)
const previousDetailQuery = useQuery({
  queryKey: computed(() => pageKeys.revision(props.name, parentRevision.value || '')),
  queryFn: async () =>
    (
      await aiPageBuilderApi.getPageRevision({
        name: props.name,
        revision: parentRevision.value!,
      })
    ).data,
  enabled: computed(() => !!parentRevision.value && view.value === 'diff'),
  queryClient,
})
const previousDocument = computed(() => previousDetailQuery.data.value?.document)
const EMPTY_DOCUMENT: Pick<PageDocument, 'html' | 'css' | 'js'> = { html: '', css: '', js: '' }

const previewLink = computed(() =>
  selected.value ? revisionPreviewUrl(props.name, selected.value.name) : '',
)
const previewSrc = computed(() => (view.value === 'preview' ? previewLink.value : ''))
// Load the revision preview directly, exactly like the "运行" tab: the server sets a
// sandbox CSP (opaque origin, public APIs and feeds only), and the iframe adds allow-scripts
// without allow-same-origin. Scripts run in isolation, and theme assets load via the CORS
// filter.
const {
  loading: previewLoading,
  error: previewError,
  generation: previewGeneration,
  reload: reloadPreview,
} = usePreviewFrame(() => previewSrc.value)

async function copyPreviewLink() {
  try {
    await navigator.clipboard.writeText(location.origin + previewLink.value)
    Toast.success('预览链接已复制，仅超级管理员可访问')
  } catch {
    Toast.error('复制失败，请通过「在新窗口打开预览」后复制地址栏链接')
  }
}
function openPreview() {
  window.open(previewLink.value, '_blank', 'noopener')
}
function refetchDetails() {
  detailQuery.refetch()
  if (parentRevision.value) previousDetailQuery.refetch()
}
</script>

<template>
  <VModal
    title="历史版本"
    :width="1280"
    height="calc(100vh - 20px)"
    centered
    :body-class="['!p-0']"
    @close="emit('close')"
    ref="modal"
  >
    <!-- Wrap conditional content in a stable container for VModal's default slot. -->
    <div class="h-full">
      <VLoading v-if="revisionsQuery.isLoading.value" class="m-4" />
      <VAlert v-if="revisionsQuery.isError.value" type="error" title="历史版本加载失败" class="m-4"
        ><template #actions
          ><VButton @click="revisionsQuery.refetch()">重新加载</VButton></template
        ></VAlert
      >
      <VEmpty
        v-if="!revisionsQuery.isLoading.value && !revisionsQuery.isError.value && !revisions.length"
        title="暂无历史版本"
        class="m-4"
      />
      <div v-if="revisions.length" class="flex h-full min-h-0 flex-col md:flex-row">
        <RevisionList
          :revisions="revisions"
          :selected-name="selected?.name"
          :draft-revision="draftRevision"
          :published-revision="publishedRevision"
          @select="selected = $event"
        />
        <section v-if="selected" class="flex min-h-0 min-w-0 flex-1 flex-col">
          <header
            class="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-4 py-3"
          >
            <div class="min-w-0 flex-1 basis-40">
              <h3 class="truncate text-sm font-semibold text-foreground">
                {{ fullTime(selected.createdAt) }}
              </h3>
              <p
                class="truncate text-xs text-foreground-muted"
                :title="fullTime(selected.createdAt)"
              >
                {{ timeAgo(selected.createdAt) }} · {{ sourceLabel(selected.source) }} ·
                {{ selected.createdBy }}
                <template v-if="selected.theme">
                  · 主题：{{ selected.theme.displayName || selected.theme.name }}
                </template>
              </p>
            </div>
            <ApbSegmented
              v-if="view === 'preview'"
              v-model="device"
              :options="deviceOptions"
              touch
              aria-label="预览设备"
            />
            <ApbSegmented v-model="view" :options="viewOptions" touch aria-label="历史视图" />
            <div class="flex items-center gap-1">
              <button
                type="button"
                class="apb-icon-btn"
                v-tooltip="'复制预览链接'"
                aria-label="复制预览链接"
                @click="copyPreviewLink"
              >
                <IconLink />
              </button>
              <button
                type="button"
                class="apb-icon-btn"
                v-tooltip="'在新窗口打开预览'"
                aria-label="在新窗口打开预览"
                @click="openPreview"
              >
                <IconExternal />
              </button>
              <VButton
                size="sm"
                type="secondary"
                :disabled="!document || busy || detailQuery.isFetching.value"
                @click="emit('restore', selected.name)"
                >恢复为新草稿</VButton
              >
            </div>
          </header>
          <p class="px-4 py-2 text-xs text-foreground-muted">
            历史只记录页面内容，预览使用当前页面属性；恢复不会更改标题、描述、路径或布局。
          </p>
          <div
            v-if="view === 'preview'"
            class="relative flex min-h-0 flex-1 flex-col bg-surface-muted p-4"
          >
            <VAlert
              v-if="previewError"
              type="error"
              title="预览加载失败"
              :description="previewError"
            >
              <template #actions>
                <VButton @click="reloadPreview">重新加载</VButton>
              </template>
            </VAlert>
            <VLoading v-else-if="previewLoading" class="m-auto" />
            <FixedPreviewViewport v-else :device="device" fit="width">
              <!-- 与「运行」一致的隔离方式：iframe 只放行脚本、不放行同源，服务端预览响应
                   另带 sandbox CSP，脚本在不透明源中执行，无法读取 Console 或站点数据。 -->
              <iframe
                :key="`${selected.name}-${previewGeneration}`"
                :src="previewLink"
                class="block h-full w-full rounded-lg border-0 bg-surface shadow-sm"
                title="历史版本预览"
                sandbox="allow-scripts"
                referrerpolicy="no-referrer"
              />
            </FixedPreviewViewport>
          </div>
          <div v-else class="min-h-0 flex-1 overflow-auto p-4">
            <VLoading v-if="detailQuery.isFetching.value || previousDetailQuery.isFetching.value" />
            <VAlert
              v-else-if="detailQuery.isError.value || previousDetailQuery.isError.value"
              type="error"
              title="版本内容加载失败"
              description="无法获取该版本的源码，暂不能对比或恢复。"
              ><template #actions
                ><VButton @click="refetchDetails">重新加载</VButton></template
              ></VAlert
            >
            <template v-else-if="document"
              ><p class="mb-3 text-xs text-foreground-muted">
                {{ parentRevision ? '上一版本 → 选中版本' : '首个版本，修改前无内容' }}
              </p>
              <SourceComparison :before="previousDocument ?? EMPTY_DOCUMENT" :after="document"
            /></template>
          </div>
        </section>
      </div>
    </div>
    <template #footer><VButton @click="modal?.close()">关闭</VButton></template>
  </VModal>
</template>

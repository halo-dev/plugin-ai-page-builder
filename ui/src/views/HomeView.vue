<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import { useMutation } from '@tanstack/vue-query'
import {
  Dialog,
  Toast,
  VAlert,
  VButton,
  VEmpty,
  VLoading,
  VPageHeader,
  VPagination,
} from '@halo-dev/components'
import { utils } from '@halo-dev/ui-shared'
import IconAddCircle from '~icons/mingcute/add-circle-line'
import IconFileAi from '~icons/tabler/file-ai'
import {
  aiPageBuilderApi,
  aiPageBuilderChatApi,
  pagePreviewUrl,
  type SilentRequestConfig,
} from '../api/clients'
import type { PageSummary } from '../api/generated'
import { errorMessage } from '../utils/error'
import { confirmDialog } from '../utils/confirm'
import { usePageWrites } from '../composables/usePageWrites'
import { usePageListQuery } from '../composables/usePageListQuery'
import { usePageSettingsEditor } from '../composables/usePageSettingsEditor'
import { usePublicSiteUrl } from '../composables/usePublicSiteUrl'
import { activeRunsKey, pageKeys, queryClient } from '../lib/query-client'
import ClonePageModal from '../components/ClonePageModal.vue'
import PageCard from '../components/PageCard.vue'
import PageSettings from '../components/PageSettings.vue'
import CreatePagePanel from '../components/create/CreatePagePanel.vue'

const router = useRouter()
const {
  page,
  size,
  keyword,
  status,
  sort,
  listQuery,
  items,
  total,
  currentTheme,
  activeRuns,
  showToolbar,
} = usePageListQuery()
const statusItems = [
  { label: '全部', value: undefined },
  { label: '已发布', value: 'published' },
  { label: '未发布', value: 'unpublished' },
]
const sortItems = [
  { label: '默认（最近更新）', value: undefined },
  { label: '最近创建', value: 'created' },
]
const cloneTarget = shallowRef<PageSummary>()

function openEditor(name: string) {
  void router.push({ name: 'AiPageBuilderEditor', params: { name } })
}
function cloned(name: string) {
  cloneTarget.value = undefined
  openEditor(name)
}
const { pageUrl } = usePublicSiteUrl()
function preview(item: PageSummary) {
  window.open(pagePreviewUrl(item.name), '_blank', 'noopener')
}
function open(item: PageSummary) {
  window.open(pageUrl(item.slug || item.name), '_blank', 'noopener')
}
const exportMutation = useMutation({
  mutationFn: async (item: PageSummary) => {
    const data = (
      await aiPageBuilderApi.exportPage({ name: item.name }, {
        responseType: 'blob',
        mute: true,
      } as SilentRequestConfig)
    ).data
    return { data, slug: item.slug || item.name }
  },
  onSuccess: ({ data, slug }) => {
    const url = URL.createObjectURL(new Blob([data], { type: 'application/zip' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `${slug}-${utils.date.format(new Date(), 'YYYYMMDD-HHmmss')}.zip`
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    Toast.success('已导出保存的草稿')
  },
  onError: (e) => Toast.error(errorMessage(e)),
  queryClient,
})
const stopRunMutation = useMutation({
  mutationFn: async (item: PageSummary) => {
    const run = activeRuns.value.get(item.name)
    if (!run) return undefined
    const { data } = await aiPageBuilderChatApi.cancelPageChatRun({
      name: item.name,
      runId: run.runId,
    })
    return data.status
  },
  onSuccess: (status) => {
    if (status === 'cancelled') Toast.success('已停止生成')
    else if (status) Toast.info('本轮已结束，无需停止')
    void queryClient.invalidateQueries({ queryKey: activeRunsKey })
    void queryClient.invalidateQueries({ queryKey: pageKeys.all })
  },
  queryClient,
})
const removeMutation = useMutation({
  mutationFn: async (item: PageSummary) => {
    await aiPageBuilderApi.deletePage({ name: item.name, version: item.version })
  },
  onSuccess: () => {
    void queryClient.invalidateQueries({ queryKey: pageKeys.all })
    Toast.success('页面已删除')
  },
  queryClient,
})
const pageWrites = usePageWrites()
async function publishUpdate(item: PageSummary) {
  pageWrites.reset(item)
  try {
    const detail = await pageWrites.refresh()
    if (!detail) return
    const result = await pageWrites.publishUpdate(
      async () =>
        !(detail.document.js ?? '').trim() ||
        (await confirmDialog(
          '发布包含脚本的页面？',
          '页面脚本会在访客浏览器中执行。请确认你信任这些内容。',
        )),
    )
    if (result) Toast.success('页面已发布')
  } catch (e) {
    // HTTP failures are already reported by the global interceptor; local errors
    // (for example a version mismatch detected before the request) still need a toast.
    if (!(e as { response?: unknown })?.response) Toast.error(errorMessage(e))
  }
}
const mutating = computed(
  () =>
    exportMutation.isPending.value || removeMutation.isPending.value || pageWrites.pending.value,
)
function remove(item: PageSummary) {
  Dialog.warning({
    title: `删除「${item.title}」？`,
    description: '页面会立即下线，所有历史版本和对话也会删除，此操作无法撤销。',
    confirmType: 'danger',
    confirmText: '删除',
    cancelText: '取消',
    onConfirm: () => removeMutation.mutate(item),
  })
}
async function confirmUnpublish(item: PageSummary) {
  pageWrites.reset(item)
  try {
    if (
      await pageWrites.unpublish(() => confirmDialog('取消发布此页面？', '访客将无法访问此页面。'))
    ) {
      Toast.success('已取消发布')
    }
  } catch (e) {
    if (!(e as { response?: unknown })?.response) Toast.error(errorMessage(e))
  }
}
const {
  detail: settingsDetail,
  saving: settingsSaving,
  open: openSettings,
  close: closeSettings,
  apply: applySettings,
  unpublish: unpublishFromSettings,
} = usePageSettingsEditor({ confirm: confirmDialog })
</script>
<template>
  <VPageHeader title="页面工坊">
    <template #icon><IconFileAi /></template>
    <template #actions>
      <VButton type="secondary" @click="router.push({ name: 'AiPageBuilderNew' })">
        <template #icon><IconAddCircle /></template>
        新建页面
      </VButton>
    </template>
  </VPageHeader>
  <div class="m-2 md:m-4">
    <div v-if="showToolbar" class="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div class="flex w-full flex-1 items-center sm:w-auto">
        <SearchInput v-model="keyword" placeholder="搜索标题或路径" />
      </div>
      <div class="flex flex-wrap items-center gap-6">
        <FilterDropdown v-model="status" label="状态" :items="statusItems" />
        <FilterDropdown v-model="sort" label="排序" :items="sortItems" />
      </div>
    </div>
    <VLoading v-if="listQuery.isLoading.value" />
    <VAlert v-else-if="listQuery.isError.value" type="error" title="页面列表加载失败">
      <template #actions><VButton @click="listQuery.refetch()">重试</VButton> </template>
    </VAlert>
    <VEmpty
      v-else-if="!items.length && total > 0"
      title="当前页没有内容"
      message="返回第一页看看。"
    >
      <template #actions>
        <VButton @click="page = 1">回到第一页</VButton>
      </template>
    </VEmpty>
    <VEmpty
      v-else-if="!items.length && (keyword || status)"
      title="没有找到匹配的页面"
      message="试试其它标题、路径或筛选条件。"
    />
    <CreatePagePanel v-else-if="!items.length" class="py-10" />
    <div
      v-else
      class="grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-[repeat(auto-fill,minmax(280px,1fr))]"
    >
      <PageCard
        v-for="item in items"
        :key="item.name"
        :item="item"
        :current-theme="currentTheme"
        :run="activeRuns.get(item.name)"
        :disabled="mutating"
        @open="openEditor(item.name)"
        @preview="preview"
        @visit="open"
        @settings="openSettings"
        @stop="stopRunMutation.mutate"
        @update="publishUpdate"
        @unpublish="confirmUnpublish"
        @clone="cloneTarget = $event"
        @export="exportMutation.mutate($event)"
        @remove="remove"
      />
    </div>
    <div v-if="total" class="mt-6">
      <VPagination
        :page="page"
        :size="size"
        :total="total"
        class="bg-transparent"
        :size-options="[10, 20, 50]"
        @update:page="page = $event"
        @update:size="((size = $event), (page = 1))"
      />
    </div>
  </div>
  <ClonePageModal
    v-if="cloneTarget"
    :page="cloneTarget"
    @close="cloneTarget = undefined"
    @created="cloned"
  />
  <PageSettings
    v-if="settingsDetail"
    :key="settingsDetail.page.name"
    :page="settingsDetail.page"
    :disabled="settingsSaving"
    :published="!!settingsDetail.page.publishedRevision"
    @close="closeSettings"
    @apply="applySettings"
    @unpublish="unpublishFromSettings"
  />
</template>

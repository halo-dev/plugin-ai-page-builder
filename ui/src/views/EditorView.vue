<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Toast, VButton, VLoading, VPageShell, VSegmentedControl } from '@halo-dev/components'
import IconClose from '~icons/mingcute/close-line'
import IconRefresh from '~icons/mingcute/refresh-2-line'
import IconChat from '~icons/mingcute/chat-3-line'
import IconCanvas from '~icons/mingcute/layout-grid-line'
import { pagePreviewUrl, aiPageBuilderApi } from '../api/clients'
import { errorMessage } from '../utils/error'
import { confirmDialog } from '../utils/confirm'
import { pageKeys, queryClient } from '../lib/query-client'
import AiPanel from '../components/AiPanel.vue'
import PageSettings from '../components/PageSettings.vue'
import SourceEditor from '../components/SourceEditor.vue'
import EditorHeader from '../components/editor/EditorHeader.vue'
import CanvasToolbar from '../components/editor/CanvasToolbar.vue'
import { useWorkingDocument } from '../composables/useWorkingDocument'
import { usePageAnnotations } from '../composables/usePageAnnotations'
import { useThemePreview } from '../composables/useThemePreview'
import { usePublicSiteUrl } from '../composables/usePublicSiteUrl'
import { useUnsavedChangesGuard } from '../composables/useUnsavedChangesGuard'
import { useEditorShortcuts } from '../composables/useEditorShortcuts'
import type { AnnotationTarget, PreparedPage } from '../editor/annotations'
import type { StreamingPreview } from '../composables/useStreamingPreview'
import { initialPreviewDevice, type PreviewDevice } from '../editor/preview-canvas'
import RuntimePreview from '../components/RuntimePreview.vue'
import StreamingCanvas from '../components/chat/StreamingCanvas.vue'

const HistoryPanel = defineAsyncComponent(() => import('../components/HistoryPanel.vue'))
const VisualEditor = defineAsyncComponent(() => import('../components/VisualEditor.vue'))
const route = useRoute()
const router = useRouter()
// One-shot handoff from the create-page dialog: start the assistant right away.
// Passed via history.state so it never pollutes the URL; stripped once read so a
// refresh cannot re-trigger it.
const pendingAiPrompt = shallowRef(String(history.state?.aiPrompt || ''))
const pendingAiModel = shallowRef(String(history.state?.aiModel || ''))
if (pendingAiPrompt.value || pendingAiModel.value) {
  const state = { ...history.state }
  delete state.aiPrompt
  delete state.aiModel
  history.replaceState(state, '')
}
const {
  detail,
  document: working,
  busy,
  saving,
  agentRunning,
  preparing,
  locked,
  dirty,
  error,
  validationError,
  validating,
  invalid,
  valid,
  editable,
  saveable,
  canUndo,
  canRedo,
  adopt,
  change,
  patch,
  applySettings,
  move,
  save,
  prepareAgent,
  restore: restoreDraft,
  resetSession,
  writes,
} = useWorkingDocument()
// The run keeps going on the server; only the brief pre-admission window must block leaving.
const agentAdmitted = shallowRef(true)
// Only a confirmed run is known to continue after leaving; the timeout fallback is not.
const agentConfirmed = shallowRef(true)
// A run keeps going after this editor closes; a session load does not.
const agentActive = shallowRef(false)
const {
  annotations,
  add: addAnnotation,
  remove: removeAnnotation,
  snapshot: annotationSnapshot,
  clear: clearAnnotations,
} = usePageAnnotations(working)
const streamPreview = shallowRef<StreamingPreview>()
async function prepareChat(): Promise<number | PreparedPage> {
  return prepareAgent(async (page) => ({
    version: page.page.version,
    ...(await annotationSnapshot(page.document)),
  }))
}
async function annotate(target: AnnotationTarget, comment: string) {
  if (locked.value) return
  try {
    await addAnnotation(target, comment)
    mobilePanel.value = 'chat'
  } catch (e) {
    Toast.info(errorMessage(e))
  }
}
const {
  themeContext,
  rootStates,
  rootState,
  previewModeIcon,
  cyclePreviewMode,
  refreshThemeContext,
} = useThemePreview()
// The site theme can change in another tab while this editor stays open; reload the
// identity the mismatch banner compares against whenever the tab regains focus.
onMounted(() => window.addEventListener('focus', refreshThemeContext))
const loading = shallowRef(true)
const settingsOpen = shallowRef(false)
const historyOpen = shallowRef(false)
const view = shallowRef<'visual' | 'source' | 'runtime'>('visual')
const runtimePreview = useTemplateRef<{ refresh: () => void }>('runtimePreview')
const { pageUrl } = usePublicSiteUrl()
const publicUrl = computed(() => {
  const page = detail.value?.page
  if (!page?.publishedRevision || !page.slug) return ''
  return pageUrl(page.slug)
})
const themeMismatch = computed(() => {
  const current = themeContext.value
  const revisionTheme = detail.value?.revisionTheme
  if (!detail.value?.page.themeLayout || !revisionTheme || !current?.themeName) return undefined
  if (revisionTheme.name === current.themeName) return undefined
  return {
    saved: revisionTheme.displayName || revisionTheme.name,
    current: current.displayName || current.themeName,
  }
})
function openPublicPage() {
  if (publicUrl.value) window.open(publicUrl.value, '_blank', 'noopener')
}
const mobilePanel = shallowRef<'chat' | 'canvas'>('canvas')
const mobilePanelOptions = [
  { value: 'chat', label: '对话', icon: IconChat },
  { value: 'canvas', label: '画布', icon: IconCanvas },
] as const
const pageName = computed(() => String(route.params.name || ''))
const device = shallowRef<PreviewDevice>(initialPreviewDevice())
let loadId = 0
async function load() {
  const name = String(route.params.name)
  const id = ++loadId
  resetSession()
  loading.value = true
  error.value = ''
  try {
    const result = await queryClient.fetchQuery({
      queryKey: pageKeys.detail(name),
      queryFn: async () => (await aiPageBuilderApi.getPage({ name })).data,
      staleTime: 30_000,
    })
    if (id === loadId) {
      adopt(result, true)
      streamPreview.value = undefined
      view.value = 'visual'
      settingsOpen.value = false
      historyOpen.value = false
    }
  } catch (e) {
    if (id === loadId) error.value = errorMessage(e)
  } finally {
    if (id === loadId) loading.value = false
  }
}
watch(() => route.params.name, load, { immediate: true })
useUnsavedChangesGuard({
  dirty: () => dirty.value,
  blocked: () =>
    busy.value || preparing.value
      ? '请等待当前操作完成'
      : agentRunning.value && !agentAdmitted.value
        ? '正在提交给助手，请稍候'
        : '',
  confirm: () => confirmDialog('离开工作台？', '当前修改尚未保存，离开将丢失这些修改。'),
})
useEditorShortcuts({
  save: saveDraft,
  move,
  undoDisabled: () => settingsOpen.value,
})
onBeforeUnmount(() => {
  loadId++
  // The run commits after this editor closes, so the cached detail is stale; the page
  // list watcher cannot invalidate it when no list is mounted.
  const name = detail.value?.page.name
  if (agentActive.value && name) {
    void queryClient.invalidateQueries({ queryKey: pageKeys.detail(name) })
  }
  window.removeEventListener('focus', refreshThemeContext)
})
async function reload() {
  if (locked.value) return
  if (
    dirty.value &&
    !(await confirmDialog('载入最新版本？', '当前未保存修改会被替换。取消可继续保留本地修改。'))
  )
    return
  const name = String(route.params.name)
  await queryClient.invalidateQueries({ queryKey: pageKeys.detail(name) })
  await load()
}
async function saveDraft() {
  await persistDraft('草稿已保存')
}
async function saveAndRerun() {
  return persistDraft('草稿已保存，运行视图正在刷新')
}
async function persistDraft(message: string) {
  try {
    if (await save()) {
      // The saved revision snapshots the current theme, so drop any stale identity.
      refreshThemeContext()
      Toast.success(message)
      return true
    }
  } catch (e) {
    Toast.error(errorMessage(e))
  }
  return false
}
function back() {
  if (agentActive.value)
    Toast.info(
      agentConfirmed.value
        ? '助手将在后台继续生成，可在页面列表查看进度。'
        : '尚未确认助手已接收本轮生成，离开可能会中断生成。',
    )
  void router.push({ name: 'AiPageBuilderPages' })
}
function preview() {
  if (!detail.value) return
  if (dirty.value) Toast.info('预览显示上一次保存的草稿。')
  window.open(pagePreviewUrl(detail.value.page.name), '_blank', 'noopener')
}
async function publish(unpublish = false) {
  if (!detail.value || locked.value || (!unpublish && (dirty.value || !saveable.value))) return
  if (!unpublish && !detail.value.page.publishedRevision) return
  const scripted = !!detail.value.document.js
  try {
    const result = unpublish
      ? await writes.unpublish(() => confirmDialog('取消发布？', '访客将无法访问此页面。'))
      : await writes.publishUpdate(
          async () =>
            !scripted ||
            (await confirmDialog(
              '发布包含脚本的页面？',
              '页面脚本会在访客浏览器中执行。请确认你信任这些内容。',
            )),
        )
    if (result) Toast.success(unpublish ? '已取消发布' : '页面已发布')
  } catch (e) {
    Toast.error(errorMessage(e))
  }
}
async function restore(revision: string) {
  try {
    const result = await restoreDraft(revision, () =>
      confirmDialog(
        '恢复选中版本？',
        '当前修改会先保存，选中版本将复制为新草稿。线上发布内容和当前页面属性不会改变。',
      ),
    )
    if (result) {
      historyOpen.value = false
      Toast.success('已恢复为新草稿')
    }
  } catch (e) {
    Toast.error(errorMessage(e))
  }
}
async function applySettingsAndClose(value: Parameters<typeof applySettings>[0]) {
  try {
    const result = await applySettings(value)
    if (result) {
      settingsOpen.value = false
      Toast.success('页面属性已保存')
    }
  } catch (e) {
    Toast.error(errorMessage(e))
    if ((e as { response?: { status?: number } }).response?.status === 409) {
      error.value = '页面已在别处修改，请载入最新版本后重试。当前未保存的内容仍保留。'
    }
  }
}
</script>

<template>
  <VPageShell
    fill
    bleed
    class="h-dvh overflow-clip bg-background text-foreground"
    style="overscroll-behavior: contain"
  >
    <template #header>
      <EditorHeader
        :page="detail?.page"
        :title="detail?.page.title || '页面工作台'"
        :busy="busy"
        :locked="locked"
        :dirty="dirty"
        :saveable="saveable"
        :can-undo="canUndo"
        :can-redo="canRedo"
        :ready="!!detail && !loading"
        :public-url="publicUrl"
        :scripted="!!working?.js"
        :writes="writes"
        @back="back"
        @undo="move('undo')"
        @redo="move('redo')"
        @settings="settingsOpen = true"
        @history="historyOpen = true"
        @preview="preview"
        @save="saveDraft"
        @publish="publish()"
        @open-public="openPublicPage"
      />
    </template>
    <main class="flex h-full min-h-0 flex-col overflow-hidden">
      <div
        v-if="error && detail"
        class="flex shrink-0 flex-wrap items-center gap-2 border-b border-danger/20 bg-danger-soft px-4 py-2 text-xs text-danger-strong"
        role="alert"
      >
        <span class="min-w-0 flex-1">{{ error }}</span>
        <button
          type="button"
          class="apb-btn-outline h-7 border-danger/30 bg-surface text-xs"
          :disabled="locked"
          @click="reload"
        >
          <IconRefresh class="text-sm" />载入最新版本
        </button>
        <VButton size="xs" color="danger" variant="ghost" label="关闭" @click="error = ''">
          <template #icon><IconClose class="text-sm" /></template>
        </VButton>
      </div>
      <div
        v-if="themeMismatch"
        class="shrink-0 border-b border-warning/20 bg-warning-soft px-4 py-2 text-xs leading-5 text-warning-strong"
        role="status"
      >
        当前草稿基于「{{ themeMismatch.saved }}」保存，站点当前主题为「{{
          themeMismatch.current
        }}」，页面样式可能已不适配。可以让 AI 调整以适配当前主题。
      </div>
      <VLoading v-if="loading" />
      <div
        v-else-if="error && !detail"
        class="flex min-h-0 flex-1 items-center justify-center overflow-auto px-4 py-10"
        role="alert"
      >
        <section
          class="w-full max-w-md rounded-xl border border-border bg-surface p-6 text-center shadow-sm"
        >
          <p class="text-sm font-semibold text-foreground">无法打开页面工作台</p>
          <p class="mt-2 text-sm leading-6 text-foreground-muted">{{ error }}</p>
          <p class="mt-1 text-xs leading-5 text-foreground-muted">页面标识：{{ pageName }}</p>
          <div class="mt-5 flex flex-wrap justify-center gap-2">
            <button type="button" class="apb-btn-primary" @click="reload">
              <IconRefresh class="text-sm" />
              重试
            </button>
            <button type="button" class="apb-btn-outline" @click="back">返回页面列表</button>
          </div>
        </section>
      </div>
      <template v-else-if="working && detail">
        <div class="border-b border-border bg-surface px-3 py-2 md:hidden">
          <VSegmentedControl
            v-model="mobilePanel"
            :options="mobilePanelOptions"
            size="sm"
            aria-label="工作台区域"
          />
        </div>
        <div
          class="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] md:grid-cols-[380px_minmax(0,1fr)]"
        >
          <AiPanel
            :key="detail.page.name"
            class="apb-workspace-pane border-r border-border"
            :class="{ 'apb-workspace-pane--mobile-active': mobilePanel === 'chat' }"
            :page-name="detail.page.name"
            :disabled="busy || preparing || !saveable || settingsOpen || historyOpen"
            :dirty="dirty"
            :page-version="detail.page.version"
            :prepare="prepareChat"
            :document="working"
            :annotations="annotations"
            :initial-prompt="pendingAiPrompt"
            :initial-model="pendingAiModel"
            @remove-annotation="removeAnnotation"
            @completed="clearAnnotations"
            @preview="streamPreview = $event"
            @running="agentRunning = $event"
            @active="agentActive = $event"
            @admitted="agentAdmitted = $event"
            @confirmed="agentConfirmed = $event"
            @committed="adopt($event)"
          />
          <section
            class="apb-workspace-pane min-h-0 min-w-0 flex-col"
            :class="{ 'apb-workspace-pane--mobile-active': mobilePanel === 'canvas' }"
            aria-label="页面编辑区"
          >
            <CanvasToolbar
              v-model:view="view"
              v-model:device="device"
              :locked="locked"
              :saving="saving"
              :dirty="dirty"
              :scripted="!!working?.js"
              :has-stream-preview="!!streamPreview"
              :root-state-count="rootStates.length"
              :preview-mode-icon="previewModeIcon"
              :theme-name="themeContext?.displayName || themeContext?.themeName"
              :theme-layout="detail.page.themeLayout"
              @refresh="runtimePreview?.refresh()"
              @cycle-preview-mode="cyclePreviewMode"
              @settings="settingsOpen = true"
            />
            <div class="relative min-h-0 flex-1">
              <!-- overlay: the validation notice must never push the canvas up and down -->
              <div
                v-if="validating || invalid"
                class="absolute inset-x-0 z-10 border-b px-4 py-2 text-xs leading-5"
                :class="[
                  view === 'source' && !streamPreview ? 'top-11' : 'top-0',
                  invalid
                    ? 'border-danger/20 bg-danger-soft text-danger-strong'
                    : 'border-warning/20 bg-warning-soft text-warning-strong',
                ]"
                role="status"
              >
                {{ invalid ? validationError : '正在校验源码…' }}
                <span v-if="invalid"> 画布保留上次有效内容，请修正源码。 </span>
              </div>
              <div class="h-full overflow-auto [&>*]:min-h-full">
                <StreamingCanvas
                  v-if="streamPreview && view !== 'runtime'"
                  :preview="streamPreview"
                  :device="device"
                  :preview-css="themeContext?.previewCss || ''"
                  :root-state="rootState"
                  :theme-layout="detail.page.themeLayout"
                />
                <RuntimePreview
                  v-if="view === 'runtime'"
                  ref="runtimePreview"
                  :src="pagePreviewUrl(detail.page.name)"
                  :document="detail.document"
                  :device="device"
                  :page-version="detail.page.version"
                  :dirty="dirty"
                  :saving="saving"
                  :save="saveAndRerun"
                />
                <VisualEditor
                  v-show="view === 'visual' && !streamPreview"
                  :name="detail.page.name"
                  :document="working"
                  :page-version="detail.page.version"
                  :validated="valid"
                  :validating="validating"
                  :active="view === 'visual' && !streamPreview"
                  :disabled="locked || !editable"
                  :device="device"
                  :root-state="rootState"
                  :root-states="rootStates"
                  :annotation-count="annotations.length"
                  @annotate="annotate"
                  @update:document="change"
                /><SourceEditor
                  v-show="view === 'source' && !streamPreview"
                  :document="working"
                  :disabled="locked"
                  @change="patch"
                />
              </div>
            </div>
          </section>
        </div>
      </template>
    </main>
  </VPageShell>
  <PageSettings
    v-if="settingsOpen && working && detail"
    :page="detail.page"
    :disabled="locked"
    :published="!!detail.page.publishedRevision"
    @close="settingsOpen = false"
    @apply="applySettingsAndClose"
    @unpublish="publish(true)"
  />
  <HistoryPanel
    v-if="historyOpen && working && detail"
    :name="detail.page.name"
    :current="working"
    :busy="locked || !saveable"
    :draft-revision="detail.page.draftRevision"
    :published-revision="detail.page.publishedRevision"
    @close="historyOpen = false"
    @restore="restore"
  />
</template>

<style scoped>
@layer halo-plugins.ai-page-builder.components {
  .apb-workspace-pane {
    display: none;
  }

  .apb-workspace-pane--mobile-active {
    display: flex;
  }

  @media (min-width: 48rem) {
    .apb-workspace-pane {
      display: flex;
    }
  }
}
</style>

<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, useTemplateRef, watch } from 'vue'
import { VButton } from '@halo-dev/components'
import IconClose from '~icons/mingcute/close-line'
import CanvasZoomControls from './editor/CanvasZoomControls.vue'
import ElementInspector from './editor/ElementInspector.vue'
import type { PageDocument } from '../api/generated'
import { pagePreviewUrl, renderPagePreview } from '../api/clients'
import { errorMessage } from '../utils/error'
import {
  canDuplicate,
  canEditText,
  editCanvasDocument,
  elementAtPath,
  elementPath,
  fingerprint,
  sameElementStructure,
  type CanvasEdit,
  type ElementPath,
} from '../editor/document'
import type { PreviewDevice } from '../editor/preview-canvas'
import { usePreviewScale } from '../composables/usePreviewScale'
import type { PreviewRootState } from '../editor/preview'
import type { AnnotationTarget } from '../editor/annotations'

const props = withDefaults(
  defineProps<{
    name: string
    document: PageDocument
    pageVersion: number
    validated: boolean
    validating?: boolean
    active?: boolean
    disabled?: boolean
    device?: PreviewDevice
    rootState?: PreviewRootState
    rootStates?: PreviewRootState[]
    annotationCount?: number
  }>(),
  { disabled: false, device: 'desktop', validating: false, active: true },
)
const emit = defineEmits<{
  'update:document': [document: PageDocument]
  annotate: [target: AnnotationTarget, comment: string]
}>()
// Use the server's complete theme render for each validated snapshot. Scripts
// stay disabled: editable DOM must retain the source document's node paths.
const rootId = computed(() => `ai-page-builder-${props.name}`)
const frame = shallowRef<HTMLIFrameElement>()
const frameWrap = useTemplateRef<HTMLElement>('frameWrap')
const stage = useTemplateRef<HTMLElement>('stage')
const rendered = shallowRef<PageDocument>()
const preview = shallowRef<{
  source: string
  snapshot: PageDocument
  name: string
  id: number
  pageVersion: number
}>()
const previewError = shallowRef('')
const refresh = shallowRef(0)
// Documents are immutable snapshots, so memoize their serialized form: the
// watcher, `editable` and the load handler compare the same objects repeatedly.
const digests = new WeakMap<PageDocument, string>()
function digest(document: PageDocument | undefined) {
  if (!document) return ''
  let value = digests.get(document)
  if (value === undefined) {
    value = fingerprint(document)
    digests.set(document, value)
  }
  return value
}
const sameDocument = (a: PageDocument | undefined, b: PageDocument) =>
  !!a && digest(a) === digest(b)
let requestId = 0
const ready = shallowRef(false)
const pending = shallowRef(false)
const unsupported = shallowRef(false)
const selectedPath = shallowRef<ElementPath>()
const selected = shallowRef<HTMLElement>()
// Remount the inspector only when the selection changes; document updates and
// layout refreshes must keep an in-progress annotation draft alive.
const selectionEpoch = shallowRef(0)
const outline = shallowRef<Record<string, string>>()
const box = shallowRef<{ left: number; top: number; width: number; height: number }>()
const hovered = shallowRef<HTMLElement>()
const hoverOutline = shallowRef<Record<string, string>>()
const HINT_KEY = 'ai-page-builder:canvas-hint-dismissed'
function hintWasDismissed() {
  try {
    return localStorage.getItem(HINT_KEY) === '1'
  } catch {
    return false
  }
}
const hintDismissed = shallowRef(hintWasDismissed())
const showHint = computed(() => editable.value && !hintDismissed.value)
const showHoverOutline = computed(
  () => editable.value && !!hoverOutline.value && hovered.value !== selected.value,
)
let originalRootState: { classes: Set<string>; attributes: Map<string, string | null> } | undefined
let cursorDocument: Document | undefined
let cursorSheet: CSSStyleSheet | undefined
let removeListeners = () => {}
let contentObserver: ResizeObserver | undefined

const { stageSize, viewport, scale, wrapStyle, frameStyle, zoom, fit } = usePreviewScale(
  () => props.device,
  stage,
)

function containerEl(): HTMLElement | undefined {
  return (
    (frame.value?.contentDocument?.getElementById(rootId.value) as HTMLElement | null) ?? undefined
  )
}
const selectedIsRootChild = computed(() => selected.value?.parentElement === containerEl())

const editable = computed(
  () =>
    !props.disabled &&
    ready.value &&
    !pending.value &&
    !unsupported.value &&
    !previewError.value &&
    sameDocument(rendered.value, props.document),
)
const textEditable = computed(() => !!selected.value && canEditText(selected.value))
const duplicateAllowed = computed(() => !!selected.value && canDuplicate(selected.value))

watch(
  () =>
    [
      props.name,
      // Working documents are replaced, never mutated, so identity is the cheapest change key.
      props.document,
      props.validated,
      refresh.value,
      props.pageVersion,
      props.active,
      props.validating,
    ] as const,
  async (_, previous, onCleanup) => {
    const id = ++requestId
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    if (previous && previous[0] !== props.name) {
      preview.value = undefined
      rendered.value = undefined
      ready.value = false
      pending.value = false
      select()
    }
    if (sameDocument(rendered.value, props.document)) pending.value = false
    // Validation and the theme render are separate round trips: wait for the
    // verdict before re-rendering, and never render while the canvas is hidden.
    if (!props.validated || props.validating || !props.active) return
    if (
      ready.value &&
      !unsupported.value &&
      sameDocument(rendered.value, props.document) &&
      sameDocument(preview.value?.snapshot, props.document) &&
      previous?.[3] === refresh.value &&
      preview.value?.pageVersion === props.pageVersion
    ) {
      previewError.value = ''
      pending.value = false
      return
    }
    const snapshot = JSON.parse(JSON.stringify(props.document)) as PageDocument
    const name = props.name
    const pageVersion = props.pageVersion
    if (!unsupported.value) previewError.value = ''
    try {
      const source = await renderPagePreview(name, snapshot, controller.signal)
      if (
        id !== requestId ||
        controller.signal.aborted ||
        !props.validated ||
        name !== props.name ||
        !sameDocument(snapshot, props.document)
      )
        return
      ready.value = false
      originalRootState = undefined
      pending.value = false
      selected.value = undefined
      outline.value = undefined
      box.value = undefined
      selectionEpoch.value++
      const page = new DOMParser().parseFromString(source, 'text/html')
      // Preserve the original markup: serializing a parsed <pre> can strip a
      // second leading newline when srcdoc parses it again.
      const base = page.createElement('base')
      base.href = new URL(pagePreviewUrl(name), window.location.href).href
      const markup = page.querySelector('base[href]')
        ? source
        : source.replace(/<head(?:\s[^>]*)?>/i, (head) => head + base.outerHTML)
      preview.value = {
        source: markup,
        snapshot,
        name,
        id,
        pageVersion,
      }
    } catch (e) {
      if (id === requestId && !controller.signal.aborted) previewError.value = errorMessage(e)
    }
  },
  { immediate: true },
)

function applyRootState() {
  const root = frame.value?.contentDocument?.documentElement
  if (!root || !originalRootState) return
  const states = [...(props.rootStates || []), ...(props.rootState ? [props.rootState] : [])]
  const classes = new Set(states.flatMap((state) => state.classes))
  const attributes = new Set(states.flatMap((state) => Object.keys(state.attributes)))
  for (const name of attributes) {
    if (!originalRootState.attributes.has(name))
      originalRootState.attributes.set(name, root.getAttribute(name))
  }
  for (const name of classes)
    root.classList.toggle(
      name,
      props.rootState
        ? props.rootState.classes.includes(name)
        : originalRootState.classes.has(name),
    )
  for (const name of attributes) {
    const value = props.rootState
      ? props.rootState.attributes[name]
      : originalRootState.attributes.get(name)
    if (value == null) root.removeAttribute(name)
    else root.setAttribute(name, value)
  }
}
watch(
  () => [props.rootState, props.rootStates],
  () => {
    applyRootState()
    updateOverlays()
  },
  { flush: 'post' },
)

const stageScroll = shallowRef({ left: 0, top: 0 })
function onStageScroll() {
  stageScroll.value = { left: stage.value?.scrollLeft || 0, top: stage.value?.scrollTop || 0 }
}
const POPPER_WIDTH = 288 // w-72
const POPPER_HEIGHT_EST = 340
const popperStyle = computed(() => {
  if (!box.value) return undefined
  const stageWidth = stage.value?.clientWidth || 800
  const stageHeight = stage.value?.clientHeight || 600
  const { left: scrollLeft, top: scrollTop } = stageScroll.value
  const left = Math.min(
    Math.max(scrollLeft + 8, box.value.left),
    Math.max(scrollLeft + 8, scrollLeft + stageWidth - POPPER_WIDTH - 8),
  )
  const belowTop = box.value.top + box.value.height + 8
  if (belowTop >= scrollTop + 8 && belowTop + POPPER_HEIGHT_EST <= scrollTop + stageHeight)
    return { left: `${left}px`, top: `${belowTop}px` }
  const aboveTop = box.value.top - 8
  if (aboveTop - POPPER_HEIGHT_EST >= scrollTop + 8 && aboveTop <= scrollTop + stageHeight - 8)
    return { left: `${left}px`, top: `${aboveTop}px`, transform: 'translateY(-100%)' }
  // Element fills the stage: neither side fits, overlay its top edge instead of clipping.
  return {
    left: `${left}px`,
    top: `${Math.min(Math.max(scrollTop + 8, box.value.top + 8), Math.max(scrollTop + 8, scrollTop + stageHeight - POPPER_HEIGHT_EST - 8))}px`,
  }
})
function updateOutline() {
  const element = selected.value
  if (!element?.isConnected) {
    outline.value = undefined
    box.value = undefined
    return
  }
  // Frame geometry is in the iframe's layout viewport; scale it back into
  // stage coordinates and add the wrapper's offset within the stage.
  const rect = element.getBoundingClientRect()
  const offsetLeft = frameWrap.value?.offsetLeft ?? 0
  const offsetTop = frameWrap.value?.offsetTop ?? 0
  const left = rect.left * scale.value + offsetLeft
  const top = rect.top * scale.value + offsetTop
  const width = rect.width * scale.value
  const height = rect.height * scale.value
  outline.value = {
    left: `${rect.left * scale.value}px`,
    top: `${rect.top * scale.value}px`,
    width: `${width}px`,
    height: `${height}px`,
  }
  box.value = { left, top, width, height }
}
function updateHoverOutline() {
  const element = hovered.value
  if (!editable.value || !element?.isConnected || element === selected.value) {
    hoverOutline.value = undefined
    return
  }
  const rect = element.getBoundingClientRect()
  hoverOutline.value = {
    left: `${rect.left * scale.value}px`,
    top: `${rect.top * scale.value}px`,
    width: `${rect.width * scale.value}px`,
    height: `${rect.height * scale.value}px`,
  }
}
function updateOverlays() {
  updateOutline()
  updateHoverOutline()
}
watch([scale, viewport, stageSize], updateOverlays, { flush: 'post' })
function hoverTarget(event: Event): HTMLElement | undefined {
  const target = event.target as HTMLElement | null
  const root = containerEl()
  if (!target || target.nodeType !== 1 || !root || target === root || !root.contains(target))
    return undefined
  return target
}
function onPointerOver(event: Event) {
  if (!editable.value) return
  const target = hoverTarget(event)
  if (target === hovered.value) return
  hovered.value = target
  updateHoverOutline()
}
function onPointerOut(event: Event) {
  if (!editable.value) return
  const related = (event as MouseEvent).relatedTarget as Node | null
  const root = containerEl()
  const NodeType = root?.ownerDocument.defaultView?.Node
  if (related && root && NodeType && related instanceof NodeType && root.contains(related)) return
  hovered.value = undefined
  updateHoverOutline()
}
function applyCanvasCursor() {
  const doc = frame.value?.contentDocument
  const view = doc?.defaultView
  if (!doc || !view) return
  if (doc !== cursorDocument) {
    cursorDocument = doc
    cursorSheet = undefined
  }
  // Adopted stylesheets style the iframe document without inserting a node, so the
  // editable DOM keeps exactly the structure the source paths were resolved against.
  if (!('adoptedStyleSheets' in doc)) return
  try {
    if (!cursorSheet) {
      cursorSheet = new view.CSSStyleSheet()
      doc.adoptedStyleSheets = [...(doc.adoptedStyleSheets || []), cursorSheet]
    }
    cursorSheet.replaceSync(
      editable.value
        ? 'html, html * { cursor: crosshair !important; } ' +
            'html a, html button, html input, html textarea, html select, html [role="button"] { cursor: pointer !important; }'
        : '',
    )
  } catch {
    // Older engines keep the page's own cursor; hover and the first-run hint remain.
    cursorSheet = undefined
  }
}
watch(editable, () => {
  if (!editable.value) {
    hovered.value = undefined
    hoverOutline.value = undefined
  }
  applyCanvasCursor()
})
function dismissHint() {
  hintDismissed.value = true
  try {
    localStorage.setItem(HINT_KEY, '1')
  } catch {
    // Storage can be unavailable in private contexts; the hint stays dismissed for this visit.
  }
}
function select(element?: HTMLElement) {
  const root = containerEl()
  // Paths only resolve inside the content container; clicks on theme chrome
  // (header/footer) or the container itself clear the selection.
  selectedPath.value = element && root ? elementPath(root, element) : undefined
  selected.value = selectedPath.value ? element : undefined
  if (selected.value) contentObserver?.observe(selected.value)
  selectionEpoch.value++
  if (selected.value && !hintDismissed.value) dismissHint()
  updateOverlays()
}
function closeInspector() {
  select()
  stage.value?.focus({ preventScroll: true })
}
function reveal(element: HTMLElement) {
  const stageEl = stage.value
  if (!stageEl) return
  const rect = element.getBoundingClientRect()
  const left = (frameWrap.value?.offsetLeft ?? 0) + rect.left * scale.value
  const top = (frameWrap.value?.offsetTop ?? 0) + rect.top * scale.value
  const right = left + rect.width * scale.value
  const bottom = top + rect.height * scale.value
  const margin = 24
  const nextLeft =
    left < stageEl.scrollLeft + margin
      ? Math.max(0, left - margin)
      : right > stageEl.scrollLeft + stageEl.clientWidth - margin
        ? Math.max(0, right - stageEl.clientWidth + margin)
        : stageEl.scrollLeft
  const nextTop =
    top < stageEl.scrollTop + margin
      ? Math.max(0, top - margin)
      : bottom > stageEl.scrollTop + stageEl.clientHeight - margin
        ? Math.max(0, bottom - stageEl.clientHeight + margin)
        : stageEl.scrollTop
  if (nextLeft !== stageEl.scrollLeft || nextTop !== stageEl.scrollTop)
    stageEl.scrollTo({ left: nextLeft, top: nextTop, behavior: 'smooth' })
}
function onStageKeydown(event: KeyboardEvent) {
  if (!editable.value || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey)
    return
  if (event.key === 'Escape') {
    if (!selected.value) return
    event.preventDefault()
    closeInspector()
    return
  }
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return
  const eventTarget = event.target as HTMLElement | null
  // Text fields keep their own arrow-key behavior while an annotation is being written.
  if (eventTarget?.closest('input, textarea, select, [contenteditable="true"]')) return
  const root = containerEl()
  if (!root) return
  event.preventDefault()
  const current = selected.value
  let target: HTMLElement | undefined
  if (!current) {
    target = (root.firstElementChild as HTMLElement | null) ?? undefined
  } else if (event.key === 'ArrowDown') {
    target = (current.nextElementSibling as HTMLElement | null) ?? undefined
  } else if (event.key === 'ArrowUp') {
    target = (current.previousElementSibling as HTMLElement | null) ?? undefined
  } else if (event.key === 'ArrowLeft') {
    const parent = current.parentElement
    target = parent && parent !== root ? parent : undefined
  } else {
    target = (current.firstElementChild as HTMLElement | null) ?? undefined
  }
  if (!target) return
  select(target)
  reveal(target)
}
function annotate(target: AnnotationTarget, comment: string) {
  emit('annotate', target, comment)
}
function selectParent() {
  select(selected.value?.parentElement || undefined)
}
function intercept(event: Event) {
  event.preventDefault()
  if (!editable.value || event.type !== 'click') return
  const target = event.target as HTMLElement | null
  if (target?.nodeType === 1) select(target)
}
function onLoad(event: Event) {
  if (event.target !== frame.value || !preview.value || preview.value.name !== props.name) return
  removeListeners()
  contentObserver?.disconnect()
  const doc = frame.value?.contentDocument
  const root = containerEl()
  if (!doc || !root) {
    // The theme does not honour the ai-page-builder template contract.
    unsupported.value = true
    return
  }
  unsupported.value = false
  if (sameDocument(preview.value.snapshot, props.document)) previewError.value = ''
  ready.value = true
  hovered.value = undefined
  hoverOutline.value = undefined
  originalRootState = { classes: new Set(doc.documentElement.classList), attributes: new Map() }
  applyRootState()
  const events = ['click', 'auxclick', 'submit', 'dragstart', 'drop', 'beforeinput']
  events.forEach((type) => doc.addEventListener(type, intercept, true))
  doc.addEventListener('mouseover', onPointerOver, true)
  doc.addEventListener('mouseout', onPointerOut, true)
  const layoutEvents = ['scroll', 'transitionend', 'transitioncancel']
  layoutEvents.forEach((type) => doc.addEventListener(type, updateOverlays, true))
  frame.value?.contentWindow?.addEventListener('resize', updateOverlays)
  removeListeners = () => {
    events.forEach((type) => doc.removeEventListener(type, intercept, true))
    doc.removeEventListener('mouseover', onPointerOver, true)
    doc.removeEventListener('mouseout', onPointerOut, true)
    layoutEvents.forEach((type) => doc.removeEventListener(type, updateOverlays, true))
    doc.defaultView?.removeEventListener('resize', updateOverlays)
  }
  rendered.value = preview.value!.snapshot
  const expected = doc.implementation.createHTMLDocument('').body
  expected.innerHTML = rendered.value.html
  // Source paths only depend on the element tree; attribute-only rewrites by the
  // render pipeline (Halo adds srcset/sizes to /upload images) are expected here.
  // Any theme-inserted node (including scripts) would still shift source paths.
  if (!sameElementStructure(root, expected)) {
    ready.value = false
    unsupported.value = true
    previewError.value = '页面正文与预览结构不一致，请检查 HTML 标签闭合或主题模板后重试。'
    return
  }
  selected.value = selectedPath.value ? elementAtPath(root, selectedPath.value) : undefined
  if (typeof ResizeObserver !== 'undefined') {
    contentObserver = new ResizeObserver(updateOverlays)
    contentObserver.observe(root)
    if (selected.value) contentObserver.observe(selected.value)
  }
  updateOverlays()
  applyCanvasCursor()
}
function apply(edit: CanvasEdit, path = selectedPath.value) {
  if (!editable.value) return
  const next = editCanvasDocument(props.document, path, edit)
  if (next === props.document) return
  // Mirror the edit into the live DOM before the server render returns. Editing
  // then only pauses until the parent adopts this snapshot, not for a round trip.
  const root = containerEl()
  const element = root && path ? elementAtPath(root, path) : undefined
  if (element) {
    mirrorEdit(element, edit)
    rendered.value = next
    if (edit.type !== 'text' && edit.type !== 'attribute') select()
    else updateOverlays()
  }
  // Freeze synchronously: another event cannot edit the old DOM before props update.
  pending.value = true
  emit('update:document', next)
}
function mirrorEdit(element: HTMLElement, edit: CanvasEdit) {
  switch (edit.type) {
    case 'text':
      element.textContent = edit.value
      break
    case 'attribute':
      if (edit.value) element.setAttribute(edit.name, edit.value)
      else element.removeAttribute(edit.name)
      if (edit.name === 'target' && edit.value === '_blank') {
        const rel = new Set((element.getAttribute('rel') || '').split(/\s+/).filter(Boolean))
        rel.add('noopener')
        rel.add('noreferrer')
        element.setAttribute('rel', [...rel].join(' '))
      }
      break
    case 'duplicate':
      element.after(element.cloneNode(true))
      break
    case 'delete':
      element.remove()
      break
    case 'up':
      element.previousElementSibling?.before(element)
      break
    case 'down':
      element.nextElementSibling?.after(element)
      break
  }
}
onBeforeUnmount(() => {
  requestId++
  removeListeners()
  contentObserver?.disconnect()
})
</script>

<template>
  <div class="flex h-full min-w-0 flex-col">
    <div class="relative min-h-0 flex-1 bg-surface-muted p-3">
      <div
        v-if="showHint"
        class="absolute left-1/2 top-3 z-[3] flex w-[min(92%,30rem)] -translate-x-1/2 items-start gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs leading-5 text-foreground-muted shadow-sm"
        role="status"
      >
        <span class="min-w-0 flex-1"
          >点击画布元素即可编辑或添加批注；聚焦画布后可用方向键选择。</span
        >
        <VButton
          class="shrink-0"
          size="xs"
          variant="ghost"
          label="不再显示画布提示"
          @click="dismissHint"
        >
          <template #icon><IconClose class="text-sm" /></template>
        </VButton>
      </div>
      <div
        ref="stage"
        class="relative h-full overflow-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        tabindex="0"
        role="group"
        aria-label="页面画布：点击元素编辑，或聚焦后使用方向键选择"
        @scroll="onStageScroll"
        @keydown="onStageKeydown"
      >
        <div ref="frameWrap" class="relative mx-auto bg-surface" :style="wrapStyle">
          <iframe
            v-if="preview"
            :key="preview.id"
            ref="frame"
            class="absolute left-0 top-0 block border-0"
            :style="frameStyle"
            :srcdoc="preview.source"
            sandbox="allow-same-origin"
            title="页面编辑画布"
            @load="onLoad"
          />
          <div class="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <div
              v-if="showHoverOutline"
              class="absolute z-[1] border border-primary bg-primary/5"
              :style="hoverOutline"
            />
            <div
              v-if="outline && editable"
              class="absolute z-[1] border-2 border-primary"
              :style="outline"
            />
          </div>
        </div>
        <ElementInspector
          v-if="box && selected && selectedPath"
          :key="selectionEpoch"
          :selected="selected"
          :selected-path="selectedPath"
          :editable="editable"
          :text-editable="textEditable"
          :duplicate-allowed="duplicateAllowed"
          :is-root-child="selectedIsRootChild"
          :annotation-count="annotationCount"
          :document="document"
          :popper-style="popperStyle"
          @edit="apply"
          @annotate="annotate"
          @select-parent="selectParent"
          @close="closeInspector"
        />
      </div>
      <div v-if="!editable" class="absolute inset-3 z-[2]" aria-hidden="true" />
      <CanvasZoomControls :scale="scale" @zoom="zoom" @fit="fit" />
      <div
        v-if="unsupported || previewError"
        class="absolute inset-3 z-[4] flex flex-col items-center justify-center gap-3 bg-surface text-sm text-foreground-muted"
      >
        <p>{{ previewError || '当前主题不支持画布内预览，编辑请使用源码模式。' }}</p>
        <p v-if="!validated">请先修正源码并等待校验通过。</p>
        <button type="button" class="apb-btn-outline" :disabled="!validated" @click="refresh++">
          重新加载画布
        </button>
        <a
          class="apb-btn-outline h-7 px-3 text-xs"
          :href="pagePreviewUrl(name)"
          target="_blank"
          rel="noopener"
          >新窗口打开预览</a
        >
      </div>
    </div>
  </div>
</template>

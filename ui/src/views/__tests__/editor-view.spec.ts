import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import EditorView from '../EditorView.vue'
import SourceEditor from '../../components/SourceEditor.vue'
import { queryClient } from '../../lib/query-client'

const mocks = vi.hoisted(() => ({
  get: vi.fn<(...args: unknown[]) => unknown>(),
}))
vi.mock('../../api/clients', () => ({
  aiPageBuilderApi: { getPage: mocks.get },
  aiPageBuilderChatApi: {
    getThemeContext: vi.fn(),
    validatePageContent: vi.fn(),
  },
  pagePreviewUrl: (name: string) => `/preview/${name}`,
  getPublicSiteUrl: () => Promise.resolve('http://localhost'),
  renderPagePreview: vi.fn(),
}))
vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { name: 'demo' } }),
  useRouter: () => ({ push: vi.fn<(location: unknown) => void>() }),
}))
vi.mock('@halo-dev/components', async () => {
  const { defineComponent: component, h: render } = await import('vue')
  return {
    VLoading: component({
      setup: () => () => render('div', { class: 'loading' }),
    }),
    Toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
    Dialog: { warning: vi.fn() },
  }
})
vi.mock('../../composables/useUnsavedChangesGuard', () => ({
  useUnsavedChangesGuard: vi.fn(),
}))
vi.mock('../../composables/useEditorShortcuts', () => ({
  useEditorShortcuts: vi.fn(),
}))
vi.mock('../../composables/useThemePreview', async () => {
  const { computed, shallowRef } = await import('vue')
  return {
    useThemePreview: () => ({
      themeContext: shallowRef(undefined),
      rootStates: computed(() => []),
      rootState: computed(() => undefined),
      previewModeIcon: computed(() => ({ icon: {}, title: '' })),
      cyclePreviewMode: vi.fn(),
      refreshThemeContext: vi.fn(),
    }),
  }
})

vi.mock('../../components/editor/CanvasToolbar.vue', async () => {
  const { defineComponent: component } = await import('vue')
  return {
    default: component({
      name: 'CanvasToolbar',
      props: { view: String },
      emits: ['update:view'],
      template: `<div>
        <button class="to-source" @click="$emit('update:view', 'source')">source</button>
        <button class="to-visual" @click="$emit('update:view', 'visual')">visual</button>
      </div>`,
    }),
  }
})

const codeMirrorMounts = vi.hoisted(() => ({ count: 0 }))
const VCodemirror = defineComponent({
  name: 'VCodemirror',
  props: ['modelValue', 'language', 'height'],
  emits: ['update:modelValue'],
  setup() {
    codeMirrorMounts.count++
    return () => h('div', { class: 'codemirror-stub' })
  },
})

const detail = {
  page: {
    name: 'demo',
    title: 'Demo',
    description: '',
    slug: 'demo',
    version: 1,
    themeLayout: true,
    authorizeRequired: false,
    draftRevision: 'r1',
    updatedAt: '2026-11-29T00:00:00Z',
    hasUnpublishedChanges: false,
  },
  document: { schemaVersion: 2, mode: 'code', html: '<p>Saved</p>', css: '', js: '' },
}

function mountEditor() {
  return mount(EditorView, {
    global: {
      components: { VCodemirror },
      stubs: {
        AiPanel: true,
        VisualEditor: true,
        HistoryPanel: true,
        PageSettings: true,
        RuntimePreview: true,
        StreamingCanvas: true,
        EditorHeader: true,
      },
    },
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  queryClient.clear()
  codeMirrorMounts.count = 0
  mocks.get.mockResolvedValue({ data: detail })
})

describe('editor view', () => {
  it('keeps the source editor mounted when switching views', async () => {
    const wrapper = mountEditor()
    await flushPromises()
    expect(wrapper.findComponent(SourceEditor).exists()).toBe(true)
    expect(codeMirrorMounts.count).toBe(1)
    const source = wrapper.findComponent(SourceEditor).element as HTMLElement
    expect(source.style.display).toBe('none')

    await wrapper.get('.to-source').trigger('click')
    await nextTick()
    expect(source.style.display).toBe('')
    await wrapper.get('.to-visual').trigger('click')
    await nextTick()
    await wrapper.get('.to-source').trigger('click')
    await nextTick()

    expect(wrapper.findComponent(SourceEditor).element).toBe(source)
    expect(codeMirrorMounts.count).toBe(1)
    wrapper.unmount()
  })
})

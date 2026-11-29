import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import RuntimePreview from '../RuntimePreview.vue'
import type { PageDocument } from '../../api/generated'

const mocks = vi.hoisted(() => ({
  reload: vi.fn<() => Promise<void>>(),
}))
vi.mock('../../composables/usePreviewFrame', async () => {
  const { ref } = await import('vue')
  return {
    usePreviewFrame: () => ({
      loading: ref(false),
      error: ref(''),
      generation: ref(0),
      reload: mocks.reload,
    }),
  }
})
vi.mock('@halo-dev/components', async () => {
  const { defineComponent, h } = await import('vue')
  const box = (name: string) =>
    defineComponent({
      name,
      setup:
        (_, { slots }) =>
        () =>
          h('div', slots.default?.()),
    })
  return {
    VAlert: box('VAlert'),
    VLoading: box('VLoading'),
    VButton: defineComponent({
      props: ['disabled'],
      setup:
        (props, { slots }) =>
        () =>
          h('button', { disabled: props.disabled }, slots.default?.()),
    }),
  }
})
vi.mock('../FixedPreviewViewport.vue', () => ({
  default: { template: '<div><slot /></div>' },
}))

const stored: PageDocument = {
  schemaVersion: 2,
  mode: 'code',
  html: '<p>Saved</p>',
  css: '',
  js: '',
}

function render(extra: Record<string, unknown> = {}) {
  return mount(RuntimePreview, {
    props: {
      src: '/preview/demo',
      document: stored,
      device: 'desktop',
      pageVersion: 1,
      dirty: false,
      saving: false,
      ...extra,
    },
  })
}
function saveButton(wrapper: ReturnType<typeof render>) {
  return wrapper.findAll('button').find((button) => /保存并重新运行|正在保存/.test(button.text()))!
}

beforeEach(() => {
  mocks.reload.mockReset().mockResolvedValue(undefined)
})

describe('runtime preview', () => {
  it('hides the stale-draft banner while the working copy is saved', () => {
    const wrapper = render()
    expect(wrapper.text()).not.toContain('当前有未保存的修改')
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('warns that the run view shows the saved draft and saves before refreshing', async () => {
    const save = vi.fn<() => Promise<boolean>>().mockResolvedValue(true)
    const wrapper = render({ dirty: true, save })
    expect(wrapper.text()).toContain('当前有未保存的修改，运行视图显示的是上次保存的草稿。')
    await saveButton(wrapper).trigger('click')
    await flushPromises()
    expect(save).toHaveBeenCalledTimes(1)
    expect(mocks.reload).toHaveBeenCalledTimes(1)
  })

  it('disables the action and shows progress while saving', () => {
    const wrapper = render({ dirty: true, saving: true, save: vi.fn<() => Promise<boolean>>() })
    const button = saveButton(wrapper)
    expect(button.attributes('disabled')).toBeDefined()
    expect(button.text()).toContain('正在保存…')
  })

  it('reloads the saved draft when the host hands back a newer version', async () => {
    let resolveSave!: (saved: boolean) => void
    const save = vi.fn<() => Promise<boolean>>(
      () =>
        new Promise<boolean>((resolve) => {
          resolveSave = resolve
        }),
    )
    const wrapper = render({ dirty: true, save })
    const clicked = saveButton(wrapper).trigger('click')
    await flushPromises()
    await wrapper.setProps({ pageVersion: 2 })
    resolveSave(true)
    await clicked
    await flushPromises()
    expect(save).toHaveBeenCalledTimes(1)
    expect(mocks.reload).toHaveBeenCalledTimes(1)
  })
})

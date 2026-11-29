import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shallowRef } from 'vue'
import AiPanel from '../../components/AiPanel.vue'
import type { PageDetail } from '../../api/generated'

const chat = vi.hoisted(() => ({
  sessionId: undefined as unknown as { value: string },
  send: vi.fn<(prompt: string) => Promise<boolean>>(),
  steer: vi.fn<(prompt: string) => Promise<boolean>>(),
}))

vi.mock('../../composables/usePageChat', async () => {
  const { shallowRef } = await import('vue')
  return {
    usePageChat: () => ({
      sessions: shallowRef([
        { sessionId: 'one', title: '会话一' },
        { sessionId: 'two', title: '会话二' },
      ]),
      sessionId: chat.sessionId,
      sessionBusy: shallowRef(false),
      hasMore: shallowRef(false),
      loadingEarlier: shallowRef(false),
      selectSession: vi.fn<(sessionId: string) => void>(),
      createSession: vi.fn<() => void>(),
      deleteSession: vi.fn<() => void>(),
      loadEarlier: vi.fn<() => void>(),
      messages: shallowRef([]),
      preview: shallowRef(undefined),
      recovery: shallowRef(undefined),
      resumeBlocked: shallowRef(''),
      canResume: shallowRef(false),
      resume: vi.fn<() => void>(),
      viewCheckpoint: vi.fn<() => void>(),
      previewLoading: shallowRef(false),
      viewingCheckpoint: shallowRef(false),
      loading: shallowRef(false),
      available: shallowRef(true),
      statusMessage: shallowRef(''),
      modelName: shallowRef('model'),
      runModelName: shallowRef(''),
      error: shallowRef(''),
      notice: shallowRef(''),
      running: shallowRef(false),
      admitted: shallowRef(false),
      confirmed: shallowRef(false),
      activeRun: shallowRef(undefined),
      waitingForUser: shallowRef(false),
      pendingQuestion: shallowRef(undefined),
      questions: shallowRef([]),
      answering: shallowRef(false),
      answerError: shallowRef(''),
      answerQuestion: vi.fn<(...args: unknown[]) => void>(),
      canSend: shallowRef(true),
      canSteer: shallowRef(true),
      steer: chat.steer,
      lastPrompt: shallowRef(''),
      recover: async () => {},
      checkStatus: vi.fn<() => void>(),
      send: chat.send,
      stop: vi.fn<() => void>(),
      reconcile: vi.fn<() => void>(),
      refreshError: shallowRef(''),
      refreshing: shallowRef(false),
      retryRefresh: vi.fn<() => void>(),
    }),
  }
})

vi.mock('@halo-dev/components', () => ({
  Dialog: {},
  VDropdown: { template: '<div><slot /></div>' },
  VDropdownItem: { template: '<button><slot /></button>' },
  VLoading: { template: '<span />' },
}))

const pageDocument = { schemaVersion: 2, mode: 'code', html: '', css: '' } as PageDetail['document']

async function panel() {
  const wrapper = mount(AiPanel, {
    props: {
      pageName: 'one',
      disabled: false,
      prepare: async () => 1,
      document: pageDocument,
      annotations: [],
    },
    global: { stubs: { FormKit: true }, directives: { 'close-popper': {} } },
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  chat.sessionId = shallowRef('one')
  chat.send.mockReset().mockResolvedValue(true)
  chat.steer.mockReset().mockResolvedValue(true)
})

describe('AI panel prompt drafts', () => {
  it('keeps a draft per session and restores it when switching back', async () => {
    const wrapper = await panel()
    await wrapper.get('textarea').setValue('会话一的草稿')
    chat.sessionId.value = 'two'
    await flushPromises()
    expect(wrapper.get('textarea').element.value).toBe('')
    await wrapper.get('textarea').setValue('会话二的草稿')
    chat.sessionId.value = 'one'
    await flushPromises()
    expect(wrapper.get('textarea').element.value).toBe('会话一的草稿')
    chat.sessionId.value = 'two'
    await flushPromises()
    expect(wrapper.get('textarea').element.value).toBe('会话二的草稿')
    wrapper.unmount()
  })

  it('clears the draft after a successful send', async () => {
    const wrapper = await panel()
    await wrapper.get('textarea').setValue('要发送的内容')
    await wrapper.get('button[aria-label="发送"]').trigger('click')
    await flushPromises()
    expect(chat.send).toHaveBeenCalledWith('要发送的内容')
    expect(wrapper.get('textarea').element.value).toBe('')
    chat.sessionId.value = 'two'
    await flushPromises()
    chat.sessionId.value = 'one'
    await flushPromises()
    expect(wrapper.get('textarea').element.value).toBe('')
    wrapper.unmount()
  })
})

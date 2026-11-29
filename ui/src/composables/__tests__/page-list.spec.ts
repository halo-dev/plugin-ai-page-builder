import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { activeRunsKey, pageKeys, queryClient } from '../../lib/query-client'
import { markRunStarted } from '../../lib/pending-runs'
import { usePageListQuery } from '../usePageListQuery'

const api = vi.hoisted(() => ({
  listPages: vi.fn<(...args: unknown[]) => unknown>(),
  activeRuns: vi.fn<(...args: unknown[]) => unknown>(),
}))
vi.mock('../../api/clients', () => ({
  aiPageBuilderApi: { listPages: api.listPages },
  aiPageBuilderChatApi: { listActivePageChatRuns: api.activeRuns },
}))
const route = vi.hoisted(() => ({
  queries: {} as Record<string, unknown>,
  raw: {} as Record<string, unknown>,
}))
vi.mock('@vueuse/router', async () => {
  const { computed, ref } = await import('vue')
  return {
    useRouteQuery: (
      key: string,
      defaultValue: unknown,
      options?: { transform?: (value: unknown) => unknown },
    ) => {
      if (route.queries[key]) return route.queries[key]
      const raw = ref(defaultValue)
      const query = computed({
        get: () => (options?.transform ? options.transform(raw.value) : raw.value),
        set: (next: unknown) => {
          raw.value = options?.transform ? options.transform(next) : next
        },
      })
      route.raw[key] = raw
      route.queries[key] = query
      return query
    },
  }
})

const Harness = defineComponent({
  setup() {
    const state = usePageListQuery()
    return () => h('div', String(state.activeRuns.value.size))
  },
})

const run = {
  pageName: 'page',
  sessionId: 'page',
  runId: 'run',
  status: 'running',
  startedAt: '2026-10-26T00:00:00Z',
}

beforeEach(() => {
  vi.resetAllMocks()
  route.queries = {}
  route.raw = {}
  queryClient.clear()
  api.listPages.mockResolvedValue({
    data: { items: [{ name: 'page', title: 'Page', version: 1 }], total: 1 },
  })
})

describe('page list runs', () => {
  it('refreshes the list when a cached run finishes after remounting', async () => {
    api.activeRuns.mockResolvedValue({ data: { items: [run] } })
    const first = mount(Harness)
    await flushPromises()
    expect(first.text()).toBe('1')
    first.unmount()

    // The cached run is already listed, so no watcher fires until it disappears.
    api.activeRuns.mockResolvedValue({ data: { items: [] } })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const second = mount(Harness)
    await flushPromises()
    await queryClient.refetchQueries({ queryKey: activeRunsKey })
    await flushPromises()
    expect(second.text()).toBe('0')
    expect(invalidate).toHaveBeenCalledWith({ queryKey: pageKeys.all })
    second.unmount()
    invalidate.mockRestore()
  })

  it('refreshes the list when a locally started run finishes before the first poll', async () => {
    // The list mounts after the run already completed, so it never sees the run active.
    api.activeRuns.mockResolvedValue({ data: { items: [] } })
    markRunStarted('page')
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const wrapper = mount(Harness)
    await flushPromises()
    expect(invalidate).toHaveBeenCalledWith({ queryKey: pageKeys.all })
    wrapper.unmount()
    invalidate.mockRestore()
  })

  it('refreshes the list when another run takes over the same page', async () => {
    api.activeRuns.mockResolvedValue({ data: { items: [run] } })
    const first = mount(Harness)
    await flushPromises()
    expect(first.text()).toBe('1')
    first.unmount()

    api.activeRuns.mockResolvedValue({ data: { items: [{ ...run, runId: 'next' }] } })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const second = mount(Harness)
    await flushPromises()
    await queryClient.refetchQueries({ queryKey: activeRunsKey })
    await flushPromises()
    expect(second.text()).toBe('1')
    expect(invalidate).toHaveBeenCalledWith({ queryKey: pageKeys.all })
    second.unmount()
    invalidate.mockRestore()
  })
})

describe('page list paging', () => {
  it('resets to the first page after the keyword debounce', async () => {
    const wrapper = mount(Harness)
    await flushPromises()
    vi.useFakeTimers()
    const page = route.raw.page as { value: number }
    const keyword = route.raw.keyword as { value: string }
    page.value = 3
    keyword.value = '关于'
    await nextTick()
    expect(page.value).toBe(3)
    await vi.advanceTimersByTimeAsync(299)
    expect(page.value).toBe(3)
    await vi.advanceTimersByTimeAsync(1)
    expect(page.value).toBe(1)
    wrapper.unmount()
    vi.useRealTimers()
  })

  it('caps the page size at the backend limit', async () => {
    const wrapper = mount(Harness)
    await flushPromises()
    const size = route.queries.size as { value: number }
    size.value = 500
    expect((route.raw.size as { value: number }).value).toBe(100)
    expect(size.value).toBe(100)
    wrapper.unmount()
  })
})

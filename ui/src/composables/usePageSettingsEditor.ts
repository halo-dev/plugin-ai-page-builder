import { Toast } from '@halo-dev/components'
import { aiPageBuilderApi } from '../api/clients'
import type { PageSummary } from '../api/generated'
import { pageKeys, queryClient } from '../lib/query-client'
import { errorMessage } from '../utils/error'
import { usePageWrites, type PagePropertiesPatch } from './usePageWrites'

export function usePageSettingsEditor(options: {
  confirm: (title: string, description: string) => Promise<boolean>
}) {
  // All page properties take effect immediately without changing the content draft.
  const writes = usePageWrites()
  let generation = 0

  function close() {
    generation++
    writes.reset()
  }

  async function open(item: PageSummary) {
    const current = ++generation
    writes.reset()
    try {
      const detail = await queryClient.fetchQuery({
        queryKey: pageKeys.detail(item.name),
        queryFn: async () => (await aiPageBuilderApi.getPage({ name: item.name })).data,
        staleTime: 0,
      })
      if (current === generation) writes.reset(detail)
    } catch (e) {
      if (current === generation && !(e as { response?: unknown })?.response)
        Toast.error(errorMessage(e))
    }
  }

  const isConflict = (e: unknown) =>
    (e as { response?: { status?: number } })?.response?.status === 409

  function refreshAfterConflict(e: unknown) {
    if (isConflict(e)) void writes.refresh().catch(() => {})
  }

  async function apply(patch: PagePropertiesPatch) {
    const current = writes.detail.value
    if (!current) return
    if (!Object.keys(patch).length) {
      close()
      return
    }
    try {
      const result = await writes.updateProperties(patch)
      if (result) {
        close()
        Toast.success('设置已保存')
      }
    } catch (e) {
      if (!(e as { response?: unknown })?.response) Toast.error(errorMessage(e))
      refreshAfterConflict(e)
    }
  }

  async function unpublish() {
    try {
      const result = await writes.unpublish(
        () => options.confirm('取消发布此页面？', '访客将无法访问此页面。'),
        true,
      )
      if (result) Toast.success('已取消发布')
    } catch (e) {
      if (!(e as { response?: unknown })?.response) Toast.error(errorMessage(e))
      refreshAfterConflict(e)
    }
  }

  return {
    detail: writes.detail,
    saving: writes.pending,
    open,
    close,
    apply,
    unpublish,
  }
}

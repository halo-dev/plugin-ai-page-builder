import { computed, onScopeDispose, shallowRef } from 'vue'
import { aiPageBuilderChatApi, type SilentRequestConfig } from '../api/clients'
import { usePageWrites, type PagePropertiesPatch } from './usePageWrites'
import { errorMessage } from '../utils/error'
import type { PageDetail, PageDocument } from '../api/generated'
import {
  cloneDocument,
  createDocumentHistory,
  fingerprint,
  updateDocument,
} from '../editor/document'

export function useWorkingDocument() {
  const document = shallowRef<PageDocument>()
  const saving = shallowRef(false)
  const agentRunning = shallowRef(false)
  const preparing = shallowRef(false)
  const error = shallowRef('')
  const validationError = shallowRef('')
  const validationState = shallowRef<'valid' | 'invalid'>('valid')
  const validating = shallowRef(false)
  const savedFingerprint = shallowRef('')
  const historyVersion = shallowRef(0)
  let history: ReturnType<typeof createDocumentHistory> | undefined
  let sequence = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let controller: AbortController | undefined
  const writes = usePageWrites((result, content) => {
    if (content) applyDocument(result)
  })
  const { detail, pending: busy } = writes
  const dirty = computed(
    () =>
      !!detail.value && !!document.value && fingerprint(document.value) !== savedFingerprint.value,
  )
  const locked = computed(() => busy.value || agentRunning.value || preparing.value)
  // The canvas keeps the last server verdict: a new request must not turn it
  // read-only while the user is still typing.
  const invalid = computed(() => validationState.value === 'invalid')
  const valid = computed(() => !invalid.value)
  const editable = computed(() => !invalid.value)
  // Writes wait for the in-flight verdict, even when the last one was valid.
  const saveable = computed(() => !validating.value && validationState.value === 'valid')
  const canUndo = computed(() => {
    void historyVersion.value
    return !!history?.canUndo
  })
  const canRedo = computed(() => {
    void historyVersion.value
    return !!history?.canRedo
  })

  function cancelValidation() {
    sequence++
    clearTimeout(timer)
    controller?.abort()
    validating.value = false
  }
  function validate() {
    cancelValidation()
    const snapshot = document.value
    if (!snapshot) return
    const request = sequence
    validating.value = true
    timer = setTimeout(async () => {
      controller = new AbortController()
      try {
        await aiPageBuilderChatApi.validatePageContent(
          {
            validatePageContentRequest: {
              html: snapshot.html,
              css: snapshot.css,
              js: snapshot.js ?? '',
            },
          },
          {
            signal: controller.signal,
            // The first failure may still raise the global login-expired dialog; once the
            // document is already invalid the inline banner is enough and typing must not
            // stack a toast per keystroke.
            mute: validationState.value === 'invalid',
          } as SilentRequestConfig,
        )
        if (request === sequence) {
          validationState.value = 'valid'
          validating.value = false
          validationError.value = ''
        }
      } catch (e) {
        if (request !== sequence) return
        validationState.value = 'invalid'
        validating.value = false
        validationError.value = errorMessage(e)
      }
    }, 400)
  }
  function applyDocument(result: PageDetail, reset = false) {
    cancelValidation()
    if (!history || reset) history = createDocumentHistory(result.document)
    else history.push(result.document)
    document.value = cloneDocument(result.document)
    savedFingerprint.value = fingerprint(result.document)
    validationState.value = 'valid'
    validating.value = false
    validationError.value = ''
    historyVersion.value++
  }
  function adopt(result: PageDetail, reset = false) {
    if (reset || !writes.target.value) {
      writes.reset(result)
      applyDocument(result, true)
    } else writes.receive(result)
  }
  function resetSession() {
    cancelValidation()
    writes.reset()
  }
  function change(next: PageDocument) {
    if (locked.value || !document.value || fingerprint(next) === fingerprint(document.value)) return
    const contentChanged =
      next.html !== document.value.html ||
      next.css !== document.value.css ||
      (next.js ?? '') !== (document.value.js ?? '')
    history?.push(next)
    document.value = cloneDocument(next)
    historyVersion.value++
    if (contentChanged) validate()
  }
  function patch(value: Partial<Pick<PageDocument, 'html' | 'css' | 'js'>>) {
    if (document.value) change(updateDocument(document.value, value))
  }
  async function applySettings(properties: PagePropertiesPatch) {
    if (locked.value || !detail.value) return undefined
    return writes.updateProperties(properties)
  }
  function move(direction: 'undo' | 'redo') {
    if (locked.value || !history || !(direction === 'undo' ? history.canUndo : history.canRedo))
      return
    document.value = history[direction]()
    historyVersion.value++
    validate()
  }
  async function save(internal = false) {
    if (
      busy.value ||
      agentRunning.value ||
      (preparing.value && !internal) ||
      !detail.value ||
      !document.value
    )
      return undefined
    if (!saveable.value)
      throw new Error(validating.value ? '正在校验源码，请稍候。' : '请先修正源码并等待校验通过。')
    if (!dirty.value) return detail.value
    saving.value = true
    error.value = ''
    try {
      return await writes.save({ document: document.value })
    } finally {
      saving.value = false
    }
  }
  async function restore(revision: string, confirm: () => Promise<boolean>) {
    if (locked.value || !detail.value || !saveable.value) return undefined
    return writes.restore(
      revision,
      () => {
        if (agentRunning.value || preparing.value) throw new Error('页面尚未就绪。')
        if (!saveable.value) throw new Error('请先修正源码并等待校验通过。')
        return dirty.value && document.value ? { document: document.value } : undefined
      },
      confirm,
    )
  }
  async function prepareAgent<T = number>(
    snapshot?: (page: PageDetail) => Promise<T>,
  ): Promise<T | number> {
    if (locked.value) throw new Error('页面尚未就绪。')
    preparing.value = true
    try {
      const result = await save(true)
      if (!result) throw new Error('页面尚未就绪。')
      return snapshot ? await snapshot(result) : result.page.version
    } finally {
      preparing.value = false
    }
  }
  onScopeDispose(cancelValidation)
  return {
    detail,
    document,
    busy,
    saving,
    agentRunning,
    preparing,
    locked,
    dirty,
    error,
    validationError,
    validationState,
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
    restore,
    resetSession,
    writes,
  }
}

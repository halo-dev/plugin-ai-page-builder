type ErrorResponse = {
  status?: number
  data?: { detail?: string; message?: string }
}

type ProblemDetail = {
  detail?: string
  message?: string
  title?: string
  status?: number
}

const CONFLICT_FALLBACK = '页面已被其他操作更新。本地内容已保留，请查看最新版本后重试。'
const REQUEST_FALLBACK = '请求无法完成，请检查输入后重试。'

const KNOWN_DETAILS: Record<string, string> = {
  'Slug already exists': '访问路径已被占用，请更换路径。',
  'Slug is being changed; retry after the current operation': '访问路径正在修改，请稍后重试。',
  'Request body is required': '请求内容不完整，请重试。',
  'Invalid page': '页面内容无效，请检查后重试。',
  'version is required': '缺少页面版本信息，请刷新后重试。',
  'Super administrator access is required': '需要超级管理员权限。',
  'Page or revision not found': '页面或历史版本不存在。',
  'Page changed; reload before saving': CONFLICT_FALLBACK,
}

function hasChinese(value: string) {
  return /[\u3400-\u9fff]/.test(value)
}

function translateDetail(detail: string) {
  const trimmed = detail.trim()
  const exact = KNOWN_DETAILS[trimmed]
  if (exact) return exact
  for (const [key, value] of Object.entries(KNOWN_DETAILS)) {
    if (trimmed.startsWith(`${key}:`) || trimmed.startsWith(`${key} `)) return value
  }
  return undefined
}

function problemFromMessage(rawMessage: string): ProblemDetail | undefined {
  if (!rawMessage.trim().startsWith('{')) return undefined
  try {
    return JSON.parse(rawMessage) as ProblemDetail
  } catch {
    return undefined
  }
}

export function errorMessage(error: unknown): string {
  const candidate = error as {
    response?: ErrorResponse
    code?: string
    message?: string
    request?: unknown
  }
  const response = candidate?.response
  const rawMessage = error instanceof Error ? error.message : ''
  const parsed = problemFromMessage(rawMessage)
  const problem: ProblemDetail | undefined =
    response?.data && typeof response.data === 'object' ? (response.data as ProblemDetail) : parsed
  const status = response?.status ?? problem?.status
  const detail = problem?.detail || problem?.message
  if (candidate?.code === 'ERR_CANCELED') return '请求已取消。'
  if (candidate?.code === 'ECONNABORTED' || (!response && /timeout/i.test(rawMessage)))
    return '请求超时，服务器响应较慢，请稍后重试。'
  if (
    (!response && !!candidate?.request) ||
    candidate?.code === 'ERR_NETWORK' ||
    /^network error$/i.test(rawMessage) ||
    /^failed to fetch$/i.test(rawMessage)
  )
    return '网络连接失败，请检查网络后重试。'
  if (status === 401) return '登录状态已失效，请重新登录后再试。'
  if (status === 403) return '没有权限执行此操作，请联系管理员。'
  if (status === 404) return '请求的内容不存在或已被删除。'
  if (status === 429) return '请求过于频繁，请稍后再试。'
  if (status && status >= 500) return '服务器暂时不可用，请稍后重试。'
  if (status === 409) {
    if (detail && hasChinese(detail)) return detail
    const translated = detail ? translateDetail(detail) : undefined
    return translated || CONFLICT_FALLBACK
  }
  if (status === 400 || status === 422) {
    if (detail && hasChinese(detail)) return detail
    const translated = detail ? translateDetail(detail) : undefined
    if (translated) return translated
    if (detail && import.meta.env.DEV)
      console.warn('[errorMessage] unmapped client error detail', detail)
    return REQUEST_FALLBACK
  }
  if (detail) return detail
  // SDK HTTP errors retain the response body as their message.
  if (parsed) return parsed.detail || parsed.message || parsed.title || '请求失败，请稍后重试。'
  return rawMessage || '操作失败，请稍后重试。'
}

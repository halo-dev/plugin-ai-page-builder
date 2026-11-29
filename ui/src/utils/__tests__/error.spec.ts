import { describe, expect, it, vi } from 'vitest'
import { errorMessage } from '../error'

describe('errorMessage', () => {
  it('translates network and timeout failures', () => {
    expect(errorMessage({ request: {}, message: 'Network Error' })).toBe(
      '网络连接失败，请检查网络后重试。',
    )
    expect(
      errorMessage({ request: {}, code: 'ECONNABORTED', message: 'timeout of 0ms exceeded' }),
    ).toBe('请求超时，服务器响应较慢，请稍后重试。')
  })

  it('maps HTTP statuses to actionable Chinese copy', () => {
    expect(errorMessage({ response: { status: 401 } })).toContain('登录状态已失效')
    expect(errorMessage({ response: { status: 404 } })).toContain('不存在')
    expect(errorMessage({ response: { status: 503 } })).toContain('服务器暂时不可用')
  })

  it('keeps a server detail for ordinary validation failures', () => {
    expect(errorMessage({ response: { status: 400, data: { detail: '标题不能为空' } } })).toBe(
      '标题不能为空',
    )
  })

  it('keeps a Chinese 409 detail instead of the optimistic-lock fallback', () => {
    expect(
      errorMessage({
        response: { status: 409, data: { detail: '页面已有活动运行，请先结束当前聊天操作。' } },
      }),
    ).toBe('页面已有活动运行，请先结束当前聊天操作。')
    expect(errorMessage({ response: { status: 409, data: { detail: '访问路径已被占用' } } })).toBe(
      '访问路径已被占用',
    )
  })

  it('translates known English 409 details', () => {
    expect(
      errorMessage({ response: { status: 409, data: { detail: 'Slug already exists' } } }),
    ).toBe('访问路径已被占用，请更换路径。')
    expect(
      errorMessage({
        response: {
          status: 409,
          data: { detail: 'Slug is being changed; retry after the current operation' },
        },
      }),
    ).toBe('访问路径正在修改，请稍后重试。')
  })

  it('falls back to the optimistic-lock copy for other English 409 details', () => {
    const fallback = '页面已被其他操作更新。本地内容已保留，请查看最新版本后重试。'
    expect(
      errorMessage({
        response: { status: 409, data: { detail: 'Page changed; reload before saving' } },
      }),
    ).toBe(fallback)
    expect(errorMessage({ response: { status: 409, data: { detail: 'Unknown conflict' } } })).toBe(
      fallback,
    )
  })

  it('translates known 400/422 details and hides unknown English ones', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(
      errorMessage({ response: { status: 400, data: { detail: 'version is required' } } }),
    ).toBe('缺少页面版本信息，请刷新后重试。')
    expect(errorMessage({ response: { status: 422, data: { detail: 'Invalid page' } } })).toBe(
      '页面内容无效，请检查后重试。',
    )
    expect(
      errorMessage({ response: { status: 422, data: { detail: 'Some internal reason' } } }),
    ).toBe('请求无法完成，请检查输入后重试。')
    expect(warn).toHaveBeenCalledWith(
      '[errorMessage] unmapped client error detail',
      'Some internal reason',
    )
    expect(errorMessage({ response: { status: 400, data: { detail: '标题不能为空' } } })).toBe(
      '标题不能为空',
    )
    warn.mockRestore()
  })
})

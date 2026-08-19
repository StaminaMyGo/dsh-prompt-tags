/**
 * @dsh-external/dsh-prompt-tags — host 半区
 *
 * 常用提示词标签插件：在 Web GUI 对话框上栏提供常用提示词快捷标签栏。
 * host 职责：私有 webServer API（增删改查/排序）+ JSON 文件持久化 + 简写生成。
 * client（conversation.input.dock 标签栏）经同源 fetch 消费本 API。
 */
import type { Context } from 'cordis'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

/** 一条常用提示词。 */
export interface PromptTag {
  id: string
  text: string
  label: string
}

/** 磁盘存储结构。 */
interface PromptTagStore {
  version: 1
  tags: PromptTag[]
}

const MAX_TAGS = 200
const MAX_TEXT = 2000
const MAX_LABEL = 16
const MAX_BODY = 64 * 1024

/** webServer 服务的最小类型面（dsh 宿主服务，cordis 基础类型未声明）。 */
interface WebServerService {
  register(route: {
    kind: 'exact' | 'prefix'
    path: string
    handler: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void | Promise<void>
  }): () => void
}

type AppContext = Context & {
  webServer: WebServerService
}

export const name = 'dsh-prompt-tags'
export const inject = ['webServer']

/**
 * 从提示词生成标签简写：首行 → 去首尾空白 → 压缩连续空白 → 截取前 8 字符 → 超出加 …。
 * @param text - 完整提示词文本。
 * @returns 简写标签。
 */
export function makeLabel(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  const compact = firstLine.trim().replace(/\s+/g, ' ')
  return compact.length > 8 ? compact.slice(0, 8) + '…' : compact
}

export function apply(ctx: AppContext): void {
  const dshHome = process.env.DSH_HOME || join(homedir(), '.dsh')
  const file = join(dshHome, 'data', 'prompt-tags.json')

  const emptyStore = (): PromptTagStore => ({ version: 1, tags: [] })

  let store: PromptTagStore = emptyStore()
  try {
    if (existsSync(file)) {
      const parsed = JSON.parse(readFileSync(file, 'utf8')) as PromptTagStore
      if (parsed && Array.isArray(parsed.tags)) {
        store = {
          version: 1,
          tags: parsed.tags.filter((t) =>
            t && typeof t.id === 'string' && typeof t.text === 'string' && typeof t.label === 'string')
            .slice(0, MAX_TAGS),
        }
      }
    }
  } catch {
    // 文件缺失或损坏 → 空列表，下次写入时重建
    store = emptyStore()
  }

  // 写队列串行化原子写（tmp + rename，同一卷内原子）。
  let writeChain: Promise<void> = Promise.resolve()
  const save = (): void => {
    const tmp = file + '.tmp'
    writeChain = writeChain.then(() => {
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8')
      renameSync(tmp, file)
    }).catch((error: unknown) => {
      ctx.logger?.warn?.('[prompt-tags] save failed: ' + String(error))
    })
  }

  const send = (res: import('node:http').ServerResponse, status: number, body: unknown): void => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(body))
  }

  const readBody = async (req: import('node:http').IncomingMessage): Promise<unknown> => {
    const chunks: Buffer[] = []
    let size = 0
    for await (const chunk of req) {
      size += (chunk as Buffer).length
      if (size > MAX_BODY) throw new Error('body too large')
      chunks.push(chunk as Buffer)
    }
    if (chunks.length === 0) return {}
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  }

  const fail = (res: import('node:http').ServerResponse, message: string, status = 400): void => {
    send(res, status, { ok: false, error: message })
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: '/prompt-tags/api',
    handler: async (req, res) => {
      try {
        const url = new URL(req.url ?? '/', 'http://dsh.local')
        const route = url.pathname.slice('/prompt-tags/api'.length) || '/'

        if (req.method === 'GET' && route === '/list') {
          send(res, 200, { ok: true, tags: store.tags })
          return
        }

        if (req.method !== 'POST') {
          fail(res, 'method not allowed', 405)
          return
        }

        const body = (await readBody(req)) as Record<string, unknown>

        if (route === '/add') {
          const text = typeof body.text === 'string' ? body.text.trim() : ''
          if (!text) return fail(res, 'text is required')
          if (text.length > MAX_TEXT) return fail(res, 'text too long (max ' + MAX_TEXT + ')')
          if (store.tags.length >= MAX_TAGS) return fail(res, 'tag limit reached (' + MAX_TAGS + ')')
          if (store.tags.some((t) => t.text === text)) return fail(res, 'duplicate tag')
          const label = typeof body.label === 'string' ? body.label.trim() : ''
          const tag: PromptTag = {
            id: randomUUID(),
            text,
            label: label && label.length <= MAX_LABEL ? label : makeLabel(text),
          }
          store.tags.push(tag)
          save()
          send(res, 200, { ok: true, tag })
          return
        }

        if (route === '/remove') {
          const id = typeof body.id === 'string' ? body.id : ''
          const before = store.tags.length
          store.tags = store.tags.filter((t) => t.id !== id)
          if (store.tags.length === before) return fail(res, 'tag not found', 404)
          save()
          send(res, 200, { ok: true })
          return
        }

        if (route === '/move') {
          const id = typeof body.id === 'string' ? body.id : ''
          const index = store.tags.findIndex((t) => t.id === id)
          if (index < 0) return fail(res, 'tag not found', 404)
          const target = typeof body.to === 'number' ? Math.floor(body.to) : NaN
          if (Number.isNaN(target)) return fail(res, 'move requires id + to')
          const [moved] = store.tags.splice(index, 1)
          if (moved) store.tags.splice(Math.min(Math.max(0, target), store.tags.length), 0, moved)
          save()
          send(res, 200, { ok: true, tags: store.tags })
          return
        }

        if (route === '/update') {
          const id = typeof body.id === 'string' ? body.id : ''
          const tag = store.tags.find((t) => t.id === id)
          if (!tag) return fail(res, 'tag not found', 404)
          if (body.text !== undefined) {
            const text = typeof body.text === 'string' ? body.text.trim() : ''
            if (!text) return fail(res, 'text is required')
            if (text.length > MAX_TEXT) return fail(res, 'text too long (max ' + MAX_TEXT + ')')
            if (store.tags.some((t) => t.id !== id && t.text === text)) return fail(res, 'duplicate tag')
            tag.text = text
          }
          if (body.label !== undefined) {
            const label = typeof body.label === 'string' ? body.label.trim() : ''
            tag.label = label && label.length <= MAX_LABEL ? label : makeLabel(tag.text)
          }
          save()
          send(res, 200, { ok: true, tag })
          return
        }

        fail(res, 'unknown route: ' + route, 404)
      } catch (error) {
        fail(res, String(error instanceof Error ? error.message : error), 400)
      }
    },
  }), '@dsh-external/dsh-prompt-tags: api')
}

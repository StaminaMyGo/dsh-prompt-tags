/**
 * dsh-prompt-tags — client 半区
 *
 * 对话框上栏「常用提示词」标签栏：
 * - 挂载点 conversation.input.dock（输入框正上方整行带，order 30，紧贴输入卡）
 * - 左：标签胶囊最多 5 个 + 「更多 (N)」；右：「＋」添加按钮
 * - 更多菜单 / 添加弹层均向上展开（absolute bottom: 100%）
 * - 点击标签经 inputActions.setDraft 覆盖填入输入框草稿（官方通道，可撤销）
 * - 胶囊拖拽排序；更多菜单内 上移/下移/编辑/删除；数据经同源 fetch 与 host 同步
 *
 * 构建：npm run build:client（tsdown → lib/client.js，react 走共享模块 require）
 */
import * as React from 'react'
import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'

export const inject = ['slots']

const API = '/prompt-tags/api'
const SHOW_MAX = 5
const TEXT_MAX = 2000

interface PromptTag {
  id: string
  text: string
  label: string
}

/** dock 槽位组件实际消费的最小 props 面（标准 props 之一：inputActions）。 */
interface DockEntryProps {
  inputActions?: {
    setDraft(text: string): void
  }
}

function makeLabel(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  const compact = firstLine.trim().replace(/\s+/g, ' ')
  return compact.length > 8 ? compact.slice(0, 8) + '…' : compact
}

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(API + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = (await res.json()) as { ok: boolean; error?: string } & T
  if (!data.ok) throw new Error(data.error ?? 'request failed')
  return data
}

// 样式：模块级引用计数注入（多会话挂载共享一份 <style>）。
let styleEl: HTMLStyleElement | null = null
let styleRefs = 0

function mountStyle(css: string): void {
  if (styleRefs === 0) {
    styleEl = document.createElement('style')
    styleEl.textContent = css
    document.head.appendChild(styleEl)
  }
  styleRefs += 1
}

function unmountStyle(): void {
  styleRefs -= 1
  if (styleRefs <= 0 && styleEl !== null) {
    styleEl.remove()
    styleEl = null
    styleRefs = 0
  }
}

const CSS = `
.pt-bar{position:relative;display:flex;align-items:center;gap:6px;padding:6px 10px;margin:0;
  background:var(--dsw-alias-bg-layer-1,#1a1d24);border:1px solid var(--dsw-alias-border-l1,#2c313d);
  border-radius:10px;min-height:34px;font-size:12px}
.pt-bar .pt-left{display:flex;align-items:center;gap:6px;flex:1;min-width:0;overflow:hidden}
.pt-bar .pt-right{display:flex;align-items:center;gap:6px;flex:none}
.pt-chip{display:inline-flex;align-items:center;gap:4px;flex:none;max-width:150px;
  padding:3px 10px;border-radius:999px;cursor:pointer;user-select:none;
  background:var(--dsw-alias-bg-layer-2,#21252e);border:1px solid var(--dsw-alias-border-l1,#2c313d);
  color:var(--dsw-alias-label-primary,#e8eaf0);white-space:nowrap}
.pt-chip:hover{border-color:var(--dsw-alias-border-l2,#3a4150)}
.pt-chip.dragging{opacity:.45}
.pt-chip .pt-label{overflow:hidden;text-overflow:ellipsis}
.pt-chip .pt-x{display:none;width:14px;height:14px;border-radius:50%;flex:none;align-items:center;
  justify-content:center;font-size:10px;line-height:1;color:var(--dsw-alias-label-secondary,#9aa1af);
  background:transparent;border:none;cursor:pointer;padding:0}
.pt-chip:hover .pt-x{display:inline-flex;background:rgba(239,106,106,.15);color:var(--dsw-alias-state-error-primary,#ef6a6a)}
.pt-btn{flex:none;height:22px;border-radius:999px;cursor:pointer;display:inline-flex;align-items:center;gap:4px;
  font-size:12px;color:var(--dsw-alias-label-secondary,#9aa1af);background:transparent;
  border:1px dashed var(--dsw-alias-border-l2,#3a4150);padding:0 10px;white-space:nowrap}
.pt-btn:hover{color:var(--dsw-alias-brand-primary,#4d9fff);border-color:var(--dsw-alias-brand-primary,#4d9fff)}
.pt-addbtn{width:24px;padding:0;justify-content:center;font-size:14px;font-weight:600;border-style:solid}
.pt-hint{color:var(--dsw-alias-label-secondary,#9aa1af);font-size:12px}
.pt-float{position:absolute;left:10px;right:10px;bottom:calc(100% + 8px);z-index:50;
  background:var(--dsw-alias-bg-overlay,#262b36);border:1px solid var(--dsw-alias-border-l2,#3a4150);
  border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,.45);overflow:hidden}
.pt-float.right{left:auto;right:0;width:min(340px,calc(100vw - 80px))}
.pt-item{display:flex;align-items:center;gap:8px;padding:8px 12px;font-size:12.5px;cursor:pointer;
  border-bottom:1px solid var(--dsw-alias-border-l1,#2c313d)}
.pt-item:last-child{border-bottom:none}
.pt-item:hover{background:var(--dsw-alias-bg-layer-2,#21252e)}
.pt-item .pt-item-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary,#e8eaf0)}
.pt-item .pt-item-full{flex:none;max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  color:var(--dsw-alias-label-secondary,#9aa1af);font-size:11px}
.pt-item .pt-ops{display:flex;gap:2px;flex:none}
.pt-op{width:22px;height:22px;border-radius:6px;font-size:11px;color:var(--dsw-alias-label-secondary,#9aa1af);
  display:inline-flex;align-items:center;justify-content:center;border:1px solid transparent;cursor:pointer;background:transparent;padding:0}
.pt-op:hover{color:var(--dsw-alias-label-primary,#e8eaf0);background:var(--dsw-alias-bg-layer-2,#21252e);border-color:var(--dsw-alias-border-l1,#2c313d)}
.pt-op.del:hover{color:var(--dsw-alias-state-error-primary,#ef6a6a);border-color:rgba(239,106,106,.4)}
.pt-form{padding:12px;display:flex;flex-direction:column;gap:10px}
.pt-form .pt-fld{font-size:11px;color:var(--dsw-alias-label-secondary,#9aa1af);margin-bottom:4px}
.pt-form textarea{width:100%;height:88px;resize:none;border-radius:8px;box-sizing:border-box;
  background:var(--dsw-alias-bg-layer-2,#21252e);border:1px solid var(--dsw-alias-border-l2,#3a4150);
  color:var(--dsw-alias-label-primary,#e8eaf0);padding:8px 10px;font-size:12.5px;font-family:inherit;line-height:1.55;outline:none}
.pt-form textarea:focus{border-color:var(--dsw-alias-brand-primary,#4d9fff)}
.pt-form input{width:100%;border-radius:8px;box-sizing:border-box;background:var(--dsw-alias-bg-layer-2,#21252e);
  border:1px solid var(--dsw-alias-border-l2,#3a4150);color:var(--dsw-alias-label-primary,#e8eaf0);
  padding:6px 10px;font-size:12.5px;font-family:inherit;outline:none}
.pt-form input:focus{border-color:var(--dsw-alias-brand-primary,#4d9fff)}
.pt-form .pt-actions{display:flex;justify-content:flex-end;gap:8px}
.pt-action{border:1px solid var(--dsw-alias-border-l2,#3a4150);border-radius:8px;padding:5px 14px;font-size:12.5px;cursor:pointer;
  background:var(--dsw-alias-bg-layer-2,#21252e);color:var(--dsw-alias-label-secondary,#9aa1af)}
.pt-action:hover{color:var(--dsw-alias-label-primary,#e8eaf0)}
.pt-action.primary{background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary,#4d9fff));border-color:transparent;color:var(--dsw-alias-label-primary-foreground,#fff);font-weight:600}
.pt-action.primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}
.pt-action:disabled{opacity:.5;cursor:not-allowed}
.pt-error{padding:4px 10px;font-size:11px;color:var(--dsw-alias-state-error-primary,#ef6a6a);border-top:1px solid var(--dsw-alias-border-l1,#2c313d)}
.pt-error-inline{color:var(--dsw-alias-state-error-primary,#ef6a6a)}
.pt-counter{font-size:11px;color:var(--dsw-alias-label-secondary,#9aa1af);text-align:right}
`

function PromptTagsBar(props: DockEntryProps): React.ReactElement {
  const [tags, setTags] = React.useState<PromptTag[]>([])
  const [loaded, setLoaded] = React.useState(false)
  const [moreOpen, setMoreOpen] = React.useState(false)
  const [formOpen, setFormOpen] = React.useState(false)
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [text, setText] = React.useState('')
  const [label, setLabel] = React.useState('')
  const [labelTouched, setLabelTouched] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const rootRef = React.useRef<HTMLDivElement | null>(null)
  const dragId = React.useRef<string | null>(null)

  React.useEffect(() => {
    mountStyle(CSS)
    let alive = true
    api<{ tags: PromptTag[] }>('/list')
      .then((d) => { if (alive) { setTags(d.tags); setLoaded(true) } })
      .catch((e) => { if (alive) { setError(String(e)); setLoaded(true) } })
    return () => { alive = false; unmountStyle() }
  }, [])

  // 关闭浮层：点击外部 / Esc
  React.useEffect(() => {
    if (!moreOpen && !formOpen) return
    const onDown = (e: MouseEvent): void => {
      const el = rootRef.current
      if (el && e.target instanceof Node && !el.contains(e.target)) {
        setMoreOpen(false)
        setFormOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        setMoreOpen(false)
        setFormOpen(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [moreOpen, formOpen])

  const refresh = async (): Promise<void> => {
    const d = await api<{ tags: PromptTag[] }>('/list')
    setTags(d.tags)
  }

  const setErrorAnd = (e: unknown): void => {
    setError(String(e instanceof Error ? e.message : e))
  }

  const insert = (tag: PromptTag): void => {
    props.inputActions?.setDraft(tag.text)
  }

  const remove = async (id: string): Promise<void> => {
    try {
      await api('/remove', { id })
      setTags((prev) => prev.filter((t) => t.id !== id))
    } catch (e) {
      setErrorAnd(e)
      void refresh().catch(setErrorAnd)
    }
  }

  const move = async (id: string, to: number): Promise<void> => {
    setTags((prev) => {
      const from = prev.findIndex((t) => t.id === id)
      if (from < 0) return prev
      const next = [...prev]
      const [moved] = next.splice(from, 1)
      if (!moved) return prev
      next.splice(Math.min(Math.max(0, to), next.length), 0, moved)
      return next
    })
    try {
      await api('/move', { id, to })
    } catch (e) {
      setErrorAnd(e)
      void refresh().catch(() => undefined)
    }
  }

  const openAdd = (edit?: PromptTag): void => {
    setMoreOpen(false)
    setEditingId(edit?.id ?? null)
    setText(edit?.text ?? '')
    setLabel(edit?.label ?? '')
    setLabelTouched(edit !== undefined)
    setError(null)
    setFormOpen(true)
  }

  const onTextChange = (value: string): void => {
    setText(value)
    if (!labelTouched) setLabel(makeLabel(value))
  }

  const submit = async (): Promise<void> => {
    const trimmed = text.trim()
    if (!trimmed) { setError('提示词不能为空'); return }
    if (trimmed.length > TEXT_MAX) { setError('提示词过长（上限 ' + TEXT_MAX + ' 字符）'); return }
    setBusy(true)
    setError(null)
    try {
      if (editingId !== null) {
        await api('/update', { id: editingId, text: trimmed, label: label.trim() })
      } else {
        await api('/add', { text: trimmed, label: label.trim() })
      }
      setFormOpen(false)
      await refresh()
    } catch (e) {
      setErrorAnd(e)
    } finally {
      setBusy(false)
    }
  }

  const visible = tags.slice(0, SHOW_MAX)
  const extra = tags.slice(SHOW_MAX)

  const chip = (tag: PromptTag, index: number): React.ReactElement =>
    React.createElement('span', {
      key: tag.id,
      className: 'pt-chip' + (dragId.current === tag.id ? ' dragging' : ''),
      draggable: true,
      title: tag.text,
      onClick: () => insert(tag),
      onDragStart: (e: React.DragEvent) => { dragId.current = tag.id; e.dataTransfer.setData('text/plain', tag.id) },
      onDragOver: (e: React.DragEvent) => e.preventDefault(),
      onDragEnd: () => { dragId.current = null },
      onDrop: (e: React.DragEvent) => {
        e.preventDefault()
        e.stopPropagation()
        const id = dragId.current ?? e.dataTransfer.getData('text/plain')
        dragId.current = null
        if (id && id !== tag.id) void move(id, index)
      },
    }, [
      React.createElement('span', { key: 'l', className: 'pt-label' }, tag.label),
      React.createElement('button', {
        key: 'x',
        className: 'pt-x',
        title: '删除',
        onClick: (e: React.MouseEvent) => { e.stopPropagation(); void remove(tag.id) },
      }, '✕'),
    ])

  const moreButton = tags.length > SHOW_MAX
    ? React.createElement('button', {
        key: 'more',
        className: 'pt-btn',
        onClick: () => { setFormOpen(false); setMoreOpen(!moreOpen) },
        title: '更多常用提示词',
      }, '更多 (' + (tags.length - SHOW_MAX) + ') ' + (moreOpen ? '▴' : '▾'))
    : null

  const moreMenu = moreOpen && extra.length > 0
    ? React.createElement('div', { key: 'more-menu', className: 'pt-float' },
        extra.map((tag, i) => {
          const globalIndex = SHOW_MAX + i
          return React.createElement('div', {
            key: tag.id,
            className: 'pt-item',
            title: tag.text,
            onClick: () => insert(tag),
          }, [
            React.createElement('span', { key: 'l', className: 'pt-item-label' }, tag.label),
            React.createElement('span', { key: 'f', className: 'pt-item-full' }, tag.text),
            React.createElement('span', {
              key: 'ops',
              className: 'pt-ops',
              onClick: (e: React.MouseEvent) => e.stopPropagation(),
            }, [
              React.createElement('button', {
                key: 'up',
                className: 'pt-op',
                title: '上移',
                disabled: globalIndex === 0,
                onClick: () => void move(tag.id, globalIndex - 1),
              }, '↑'),
              React.createElement('button', {
                key: 'down',
                className: 'pt-op',
                title: '下移',
                disabled: globalIndex === tags.length - 1,
                onClick: () => void move(tag.id, globalIndex + 1),
              }, '↓'),
              React.createElement('button', {
                key: 'edit',
                className: 'pt-op',
                title: '编辑',
                onClick: () => openAdd(tag),
              }, '✎'),
              React.createElement('button', {
                key: 'del',
                className: 'pt-op del',
                title: '删除',
                onClick: () => void remove(tag.id),
              }, '✕'),
            ]),
          ])
        }),
      )
    : null

  const form = formOpen
    ? React.createElement('div', { key: 'form', className: 'pt-float right' }, [
        React.createElement('div', { key: 'body', className: 'pt-form' }, [
          React.createElement('div', { key: 't' }, [
            React.createElement('div', { key: 'l', className: 'pt-fld' }, editingId !== null ? '编辑常用提示词' : '常用提示词（粘贴关键词）'),
            React.createElement('textarea', {
              key: 'a',
              value: text,
              placeholder: '例如：请用中文回答我的问题，并给出要点列表',
              onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => onTextChange(e.target.value),
            }),
          ]),
          React.createElement('div', { key: 'label' }, [
            React.createElement('div', { key: 'l', className: 'pt-fld' }, '标签简写（自动生成，可修改）'),
            React.createElement('input', {
              key: 'i',
              value: label,
              placeholder: '自动生成',
              maxLength: 16,
              onChange: (e: React.ChangeEvent<HTMLInputElement>) => { setLabel(e.target.value); setLabelTouched(true) },
            }),
          ]),
          React.createElement('div', { key: 'c', className: 'pt-counter' }, text.length + ' / ' + TEXT_MAX),
          React.createElement('div', { key: 'a', className: 'pt-actions' }, [
            React.createElement('button', {
              key: 'cancel',
              className: 'pt-action',
              onClick: () => setFormOpen(false),
            }, '取消'),
            React.createElement('button', {
              key: 'ok',
              className: 'pt-action primary',
              disabled: busy,
              onClick: () => void submit(),
            }, '完成'),
          ]),
        ]),
        error !== null ? React.createElement('div', { key: 'e', className: 'pt-error' }, error) : null,
      ])
    : null

  const hint = !loaded
    ? React.createElement('span', { key: 'h', className: 'pt-hint' }, '常用提示词加载中…')
    : tags.length === 0
      ? React.createElement('span', { key: 'h', className: 'pt-hint' }, '常用提示词')
      : null

  const errorInline = error !== null && !formOpen
    ? React.createElement('span', { key: 'e', className: 'pt-hint pt-error-inline' }, error)
    : null

  return React.createElement('div', { ref: rootRef, className: 'pt-bar' }, [
    React.createElement('div', { key: 'left', className: 'pt-left' }, [
      hint,
      errorInline,
      ...visible.map(chip),
      moreButton,
    ]),
    React.createElement('div', { key: 'right', className: 'pt-right' }, [
      React.createElement('button', {
        key: 'add',
        className: 'pt-btn pt-addbtn',
        title: '添加常用提示词',
        onClick: () => { setMoreOpen(false); openAdd() },
      }, '＋'),
    ]),
    moreMenu,
    form,
  ])
}

export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.slots.inject('conversation.input.dock', () =>
    ctx.slots.register({ name: 'conversation.input.dock', id: 'prompt-tags', order: 30 },
      (props: DockEntryProps) => React.createElement(PromptTagsBar, props),
    ),
  ), 'dsh-prompt-tags: dock')
}

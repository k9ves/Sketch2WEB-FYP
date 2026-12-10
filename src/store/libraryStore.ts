// Saved components ("My library"). Kept in localStorage, apart from the
// website, so they can be reused across websites and page reloads.

import { create } from 'zustand'
import { isComponentNode } from '../schema/types'
import type { ComponentNode } from '../schema/types'
import { withoutFreePosition } from './websiteStore'

export interface LibraryItem {
  id: string
  name: string
  /** True once the user typed a name; sync then keeps it. */
  renamed?: boolean
  /** Last save or sync time (ms since epoch). */
  savedAt: number
  /** Snapshot of the component. Its root has no free position. */
  node: ComponentNode
}

interface LibraryState {
  items: LibraryItem[]
  /** Canvas node id -> id of the library item it was saved as or added from. */
  links: Record<string, string>
  /** Last storage problem, shown in the editor; null when all is fine. */
  error: string | null
  /** Saves a snapshot as a new item linked to the node; returns its id. */
  saveNode: (node: ComponentNode, typeLabel: string) => string
  /**
   * Replaces an item's snapshot with the node's current state. An automatic
   * name follows the new text; a name the user typed is kept.
   */
  syncItem: (itemId: string, node: ComponentNode, typeLabel: string) => void
  renameItem: (itemId: string, name: string) => void
  /** Goes back to the automatic name (from the saved component's text). */
  resetItemName: (itemId: string, typeLabel: string) => void
  removeItem: (itemId: string) => void
  /** Links a canvas node to an item (e.g. after adding it to the canvas). */
  linkNode: (nodeId: string, itemId: string) => void
}

const STORAGE_KEY = 'sketch2web.library.v1'
const NAME_LENGTH = 32

interface StoredLibrary {
  items: LibraryItem[]
  links: Record<string, string>
}

function containsWebsiteNode(node: ComponentNode): boolean {
  return node.type === 'website' || node.children.some(containsWebsiteNode)
}

function isLibraryItem(value: unknown): value is LibraryItem {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return (
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    typeof item.savedAt === 'number' &&
    (item.renamed === undefined || typeof item.renamed === 'boolean') &&
    isComponentNode(item.node) &&
    !containsWebsiteNode(item.node)
  )
}

function loadLibrary(): StoredLibrary {
  const empty: StoredLibrary = { items: [], links: {} }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === null) return empty
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return empty
    const data = parsed as Record<string, unknown>
    const items = Array.isArray(data.items)
      ? data.items.filter(isLibraryItem)
      : []
    const itemIds = new Set(items.map((item) => item.id))
    const links: Record<string, string> = {}
    if (typeof data.links === 'object' && data.links !== null) {
      for (const [nodeId, itemId] of Object.entries(data.links)) {
        if (typeof itemId === 'string' && itemIds.has(itemId)) {
          links[nodeId] = itemId
        }
      }
    }
    return { items, links }
  } catch {
    return empty
  }
}

/** Writes the library; returns an error message when the browser refuses. */
function storeLibrary(library: StoredLibrary): string | null {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(library))
    return null
  } catch {
    return 'The library could not be saved in this browser (storage may be full). It is kept until the page is closed.'
  }
}

/** First value of `key` in the subtree (depth first), ignoring blanks. */
function firstContent(node: ComponentNode, key: string): string | undefined {
  const own = node.content[key]
  if (own !== undefined && own.trim() !== '') return own.trim()
  for (const child of node.children) {
    const value = firstContent(child, key)
    if (value !== undefined) return value
  }
  return undefined
}

/** Visible text names a component best; image alt text is the fallback. */
function defaultName(node: ComponentNode, typeLabel: string): string {
  const text =
    firstContent(node, 'text') ??
    firstContent(node, 'title') ??
    firstContent(node, 'alt')
  if (text === undefined) return typeLabel
  const short =
    text.length > NAME_LENGTH ? `${text.slice(0, NAME_LENGTH - 1)}…` : text
  return `${typeLabel} – ${short}`
}

function snapshot(node: ComponentNode): ComponentNode {
  if (containsWebsiteNode(node)) {
    throw new Error('The website root cannot be saved to the library.')
  }
  return withoutFreePosition(node)
}

function sameRecord(
  a: Record<string, string>,
  b: Record<string, string>,
): boolean {
  const keys = Object.keys(a)
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => a[key] === b[key])
  )
}

function sameTree(a: ComponentNode, b: ComponentNode): boolean {
  return (
    a.type === b.type &&
    sameRecord(a.content, b.content) &&
    sameRecord(a.layout, b.layout) &&
    sameRecord(a.style, b.style) &&
    a.children.length === b.children.length &&
    a.children.every((child, index) => sameTree(child, b.children[index]))
  )
}

/** True when the canvas node matches the item's snapshot (ids ignored). */
export function matchesLibraryItem(
  node: ComponentNode,
  item: LibraryItem,
): boolean {
  return sameTree(withoutFreePosition(node), item.node)
}

const initial = loadLibrary()

export const useLibraryStore = create<LibraryState>((set, get) => {
  function commit(items: LibraryItem[], links: Record<string, string>) {
    set({ items, links, error: storeLibrary({ items, links }) })
  }

  return {
    items: initial.items,
    links: initial.links,
    error: null,
    saveNode: (node, typeLabel) => {
      const item: LibraryItem = {
        id: crypto.randomUUID(),
        name: defaultName(node, typeLabel),
        savedAt: Date.now(),
        node: snapshot(node),
      }
      const { items, links } = get()
      commit([item, ...items], { ...links, [node.id]: item.id })
      return item.id
    },
    syncItem: (itemId, node, typeLabel) => {
      const { items, links } = get()
      if (!items.some((item) => item.id === itemId)) {
        throw new Error(`Cannot sync library item "${itemId}": not found.`)
      }
      commit(
        items.map((item) =>
          item.id === itemId
            ? {
                ...item,
                name: item.renamed ? item.name : defaultName(node, typeLabel),
                node: snapshot(node),
                savedAt: Date.now(),
              }
            : item,
        ),
        { ...links, [node.id]: itemId },
      )
    },
    renameItem: (itemId, name) => {
      const { items, links } = get()
      commit(
        items.map((item) =>
          item.id === itemId ? { ...item, name, renamed: true } : item,
        ),
        links,
      )
    },
    resetItemName: (itemId, typeLabel) => {
      const { items, links } = get()
      commit(
        items.map((item) =>
          item.id === itemId
            ? {
                ...item,
                name: defaultName(item.node, typeLabel),
                renamed: false,
              }
            : item,
        ),
        links,
      )
    },
    removeItem: (itemId) => {
      const { items, links } = get()
      commit(
        items.filter((item) => item.id !== itemId),
        Object.fromEntries(
          Object.entries(links).filter(([, linked]) => linked !== itemId),
        ),
      )
    },
    linkNode: (nodeId, itemId) => {
      const { items, links } = get()
      if (!items.some((item) => item.id === itemId)) {
        throw new Error(`Cannot link to library item "${itemId}": not found.`)
      }
      commit(items, { ...links, [nodeId]: itemId })
    },
  }
})

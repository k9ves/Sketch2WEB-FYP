import type { ComponentNode } from '../../schema/types'
import { matchesLibraryItem, useLibraryStore } from '../../store/libraryStore'
import type { LibraryItem } from '../../store/libraryStore'
import { findPath } from '../../store/tree'
import { typeLabels } from '../typeLabels'

interface LibraryActionsProps {
  website: ComponentNode
  node: ComponentNode
}

interface LinkedComponent {
  node: ComponentNode
  item: LibraryItem
}

/** The node, or its nearest ancestor, that is linked to a library item. */
function findLinked(
  website: ComponentNode,
  node: ComponentNode,
  items: readonly LibraryItem[],
  links: Readonly<Record<string, string>>,
): LinkedComponent | undefined {
  const path = findPath(website, node.id) ?? []
  for (let index = path.length - 1; index > 0; index -= 1) {
    const candidate = path[index]
    const itemId = links[candidate.id]
    const item = items.find((entry) => entry.id === itemId)
    if (item) return { node: candidate, item }
  }
  return undefined
}

/** Right panel: save the selected component to the library, or sync it. */
function LibraryActions({ website, node }: LibraryActionsProps) {
  const items = useLibraryStore((state) => state.items)
  const links = useLibraryStore((state) => state.links)
  const error = useLibraryStore((state) => state.error)
  const saveNode = useLibraryStore((state) => state.saveNode)
  const syncItem = useLibraryStore((state) => state.syncItem)

  const linked = findLinked(website, node, items, links)
  const isOwnLink = linked?.node.id === node.id
  const isSynced = linked ? matchesLibraryItem(linked.node, linked.item) : false

  function sync(target: LinkedComponent) {
    if (
      window.confirm(
        `Replace saved "${target.item.name}" with the current version?`,
      )
    ) {
      syncItem(target.item.id, target.node, typeLabels[target.node.type])
    }
  }

  return (
    <section className="property-group" aria-label="Library">
      <h3>Library</h3>
      {linked && (
        <div className="property-library-link">
          <p className="property-note">
            {isOwnLink ? 'Saved as' : 'Part of saved'}{' '}
            <strong>{linked.item.name}</strong>
          </p>
          <span
            className={`library-sync-status${isSynced ? '' : ' is-unsynced'}`}
          >
            {isSynced ? 'Synced' : 'Unsynced changes'}
          </span>
        </div>
      )}
      <div className="property-library-actions">
        {linked && (
          <button
            className="toolbar-button"
            type="button"
            disabled={isSynced}
            title={
              isSynced
                ? 'The library already has this version'
                : 'Update the saved component to match the canvas'
            }
            onClick={() => sync(linked)}
          >
            {isOwnLink
              ? 'Sync to library'
              : `Sync ${typeLabels[linked.node.type].toLowerCase()}`}
          </button>
        )}
        <button
          className="toolbar-button"
          type="button"
          title="Keep a copy of this component in the library"
          onClick={() => saveNode(node, typeLabels[node.type])}
        >
          {isOwnLink ? 'Save as new' : 'Save to library'}
        </button>
      </div>
      {error !== null && (
        <p className="property-note library-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

export default LibraryActions

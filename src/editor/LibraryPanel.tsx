import { useLibraryStore } from '../store/libraryStore'
import type { LibraryItem } from '../store/libraryStore'
import { cloneNodeWithNewIds, useWebsiteStore } from '../store/websiteStore'
import { typeLabels } from './typeLabels'

interface LibraryPanelProps {
  /** Container that receives added components; null when none fits. */
  targetContainerId: string | null
  targetDescription: string
}

const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
})

/** Left panel "Saved" tab: components the user kept for reuse. */
function LibraryPanel({
  targetContainerId,
  targetDescription,
}: LibraryPanelProps) {
  const items = useLibraryStore((state) => state.items)
  const error = useLibraryStore((state) => state.error)
  const renameItem = useLibraryStore((state) => state.renameItem)
  const resetItemName = useLibraryStore((state) => state.resetItemName)
  const removeItem = useLibraryStore((state) => state.removeItem)
  const linkNode = useLibraryStore((state) => state.linkNode)
  const addNode = useWebsiteStore((state) => state.addNode)
  const selectNode = useWebsiteStore((state) => state.selectNode)

  function addToCanvas(item: LibraryItem) {
    if (targetContainerId === null) {
      throw new Error('Select a container before adding a component.')
    }
    // Fresh ids every time, so one item can be added many times.
    const node = cloneNodeWithNewIds(item.node)
    addNode(targetContainerId, node)
    linkNode(node.id, item.id)
    selectNode(node.id)
  }

  function remove(item: LibraryItem) {
    if (
      window.confirm(
        `Delete "${item.name}" from the library? This cannot be undone. Components already on the canvas stay.`,
      )
    ) {
      removeItem(item.id)
    }
  }

  if (items.length === 0) {
    return (
      <div className="library-panel">
        <p className="component-palette-status">
          No saved components yet. Select a component on the canvas and press
          “Save to library” in the Properties panel.
        </p>
        {error !== null && (
          <p className="component-palette-status library-error" role="alert">
            {error}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="library-panel">
      <ul className="library-list" aria-label="Saved components">
        {items.map((item) => (
          <li className="library-item" key={item.id}>
            <input
              className="library-item-name"
              aria-label="Saved component name"
              value={item.name}
              onClick={(event) => event.stopPropagation()}
              onChange={(event) => renameItem(item.id, event.target.value)}
              onBlur={(event) => {
                // An empty name goes back to the automatic one.
                if (event.target.value.trim() === '') {
                  resetItemName(item.id, typeLabels[item.node.type])
                }
              }}
            />
            <p className="library-item-meta">
              {typeLabels[item.node.type]} · {dateFormat.format(item.savedAt)}
            </p>
            <div className="library-item-actions">
              <button
                className="toolbar-button"
                type="button"
                disabled={targetContainerId === null}
                onClick={(event) => {
                  event.stopPropagation()
                  addToCanvas(item)
                }}
              >
                Add to canvas
              </button>
              <button
                className="toolbar-button library-delete-button"
                type="button"
                onClick={(event) => {
                  event.stopPropagation()
                  remove(item)
                }}
              >
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
      <p className="component-palette-status" aria-live="polite">
        {targetDescription}
      </p>
      {error !== null && (
        <p className="component-palette-status library-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

export default LibraryPanel

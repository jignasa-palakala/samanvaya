import { useMemo, useState } from 'react'
import type React from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { CATEGORIES, FURNITURE, type FurnitureDefinition } from '../../data/furniture'
import type { FurnitureCategory } from '../../types/venue'
import { FurniturePreview } from './FurniturePreview'

interface Props {
  onDragStart: (event: React.DragEvent, item: FurnitureDefinition) => void
  onClickAdd: (item: FurnitureDefinition) => void
}

export function FurnitureLibrary({ onDragStart, onClickAdd }: Props) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<Record<FurnitureCategory, boolean>>({
    Stage: true, Dining: true, Lounge: false, Decor: false, 'Food & service': false, Venue: true,
  })
  const filtered = useMemo(() => FURNITURE.filter((item) =>
    item.name.toLowerCase().includes(query.toLowerCase()),
  ), [query])

  return (
    <aside className="venue-library">
      <div className="venue-library-title">
        <span>Furniture library</span>
        <span>{FURNITURE.length} items</span>
      </div>
      <label className="venue-search">
        <Search size={15} />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search furniture" />
      </label>
      <div className="venue-library-scroll">
        {CATEGORIES.map((category) => {
          const items = filtered.filter((item) => item.category === category)
          if (!items.length) return null
          return (
            <section className="venue-category" key={category}>
              <button type="button" className="venue-category-header" onClick={() => setOpen((prev) => ({ ...prev, [category]: !prev[category] }))}>
                <span>{category}</span>
                <ChevronDown size={15} className={open[category] ? 'is-open' : ''} />
              </button>
              {(open[category] || query) && (
                <div className="venue-furniture-grid">
                  {items.map((item) => (
                    <button
                      type="button"
                      draggable
                      key={item.type}
                      className="venue-furniture-item"
                      onDragStart={(event) => onDragStart(event, item)}
                      onClick={() => onClickAdd(item)}
                      title={`Click or drag to add ${item.name}`}
                    >
                      <span className="venue-furniture-preview"><FurniturePreview item={item} /></span>
                      <strong>{item.name}</strong>
                      <small>{item.dimensions[0]} × {item.dimensions[1]} px</small>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )
        })}
      </div>
    </aside>
  )
}

// No 'use client' here: only imported from CageGrid (already a client
// component), so it runs on the client and can take function props.
import { useState } from 'react'
import { format } from 'date-fns'
import { nb } from 'date-fns/locale'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'

type Props = {
  value: Date
  onSelect: (month: Date) => void
  disabled?: boolean
  /** Months to mark with a dot, as 'YYYY-MM' */
  markedMonths?: Set<string>
}

export default function MonthPicker({
  value,
  onSelect,
  disabled,
  markedMonths,
}: Props) {
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState(value.getFullYear())
  const now = new Date()

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        // Always open on the year currently shown in the grid
        if (o) setYear(value.getFullYear())
      }}
    >
      <PopoverTrigger asChild>
        <button
          disabled={disabled}
          className="flex items-center gap-1 rounded-md border border-border/40 px-3 py-1.5 text-xs transition-colors hover:bg-muted/50 disabled:opacity-50"
        >
          <CalendarDays className="h-3.5 w-3.5" />
          Velg måned
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-3">
        <div className="mb-2 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setYear((y) => y - 1)}
            aria-label="Forrige år"
            className="rounded p-1 transition-colors hover:bg-muted/50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="text-sm font-medium">{year}</span>
          <button
            type="button"
            onClick={() => setYear((y) => y + 1)}
            aria-label="Neste år"
            className="rounded p-1 transition-colors hover:bg-muted/50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {Array.from({ length: 12 }, (_, m) => {
            const month = new Date(year, m, 1)
            const key = `${year}-${String(m + 1).padStart(2, '0')}`
            const isSelected =
              year === value.getFullYear() && m === value.getMonth()
            const isCurrent =
              year === now.getFullYear() && m === now.getMonth()
            return (
              <button
                key={m}
                type="button"
                onClick={() => {
                  onSelect(month)
                  setOpen(false)
                }}
                className={`relative rounded-md px-2 py-1.5 text-xs capitalize transition-colors ${
                  isSelected
                    ? 'bg-primary text-primary-foreground'
                    : isCurrent
                      ? 'border border-blue-300 text-blue-700 hover:bg-muted/50'
                      : 'hover:bg-muted/50'
                }`}
              >
                {format(month, 'LLLL', { locale: nb })}
                {markedMonths?.has(key) && (
                  <span
                    className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-500"
                    aria-label="Har ubehandlede bookinger"
                  />
                )}
              </button>
            )
          })}
        </div>
      </PopoverContent>
    </Popover>
  )
}

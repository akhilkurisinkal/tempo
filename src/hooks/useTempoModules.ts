import { useEffect, useState } from 'react'
import { getMeta, setMeta } from '../lib/db'
import { defaultTempoModuleState, type TempoModuleId, type TempoModuleState } from '../lib/modules'

const metaKey = 'tempo_modules'

export function useTempoModules() {
  const [enabled, setEnabled] = useState<TempoModuleState>(defaultTempoModuleState)

  useEffect(() => {
    void getMeta(metaKey).then((stored) => {
      if (!stored?.value) return
      try {
        setEnabled({ ...defaultTempoModuleState, ...JSON.parse(stored.value) as Partial<TempoModuleState> })
      } catch {
        setEnabled(defaultTempoModuleState)
      }
    })
  }, [])

  const toggle = (id: TempoModuleId) => {
    setEnabled((current) => {
      const next = { ...current, [id]: !current[id] }
      void setMeta(metaKey, JSON.stringify(next))
      return next
    })
  }

  return { enabled, toggle }
}

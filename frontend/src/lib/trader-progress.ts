'use client'

import { marketMakingId } from './quant-trader'
import { useLocalValue } from './storage'

export function useTraderProgress() {
  const [drills, setDrills] = useLocalValue('quant-trader:drills', '')
  const [simulator, setSimulator] = useLocalValue('quant-trader:market-making:completed', '')
  const solved = new Set(drills.split(',').filter(Boolean))
  if (simulator === 'yes') solved.add(marketMakingId)

  return {
    solved,
    markDrillSolved: (id: string) => setDrills(previous => [...new Set(previous.split(',').filter(Boolean).concat(id))].join(',')),
    markMarketMakingComplete: () => setSimulator('yes'),
  }
}

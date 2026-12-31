export function questionNumber(track: 'development' | 'trading', position: number | undefined) {
  if (position === undefined || !Number.isSafeInteger(position) || position <= 0) return undefined
  return (track === 'development' ? 'D-' : 'T-') + String(position).padStart(3, '0')
}

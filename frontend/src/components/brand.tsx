import Link from 'next/link'
import Image from 'next/image'
import mark from '@/app/icon.svg'

export function Brand() {
  return <Link className="inline-flex items-center gap-2 text-[21px] font-semibold tracking-[-.045em] text-white" href="/" aria-label="QuantRounds home">
    <Image src={mark} width="33" height="33" alt="" unoptimized />
    QuantRounds
  </Link>
}

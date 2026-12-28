import type { ComponentProps } from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const variants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-[#8bffdb] font-semibold',
        outline: 'border border-[#34393f] bg-[#101419] text-foreground hover:bg-[#1b2127] hover:border-[#495059]',
        ghost: 'text-muted-foreground hover:text-foreground hover:bg-white/6',
      },
      size: {
        default: 'h-10 px-4 text-sm',
        lg: 'h-12 px-5 text-[15px] gap-2.5',
        sm: 'h-9 px-3 text-[13px]',
        icon: 'size-9',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  }
)

export function Button({ className, variant, size, asChild, ...props }:
  ComponentProps<'button'> & VariantProps<typeof variants> & { asChild?: boolean }) {
  const Component = asChild ? Slot : 'button'
  return <Component data-slot="button" className={cn(variants({ variant, size }), className)} {...props} />
}

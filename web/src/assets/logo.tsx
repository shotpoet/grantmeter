import { type SVGProps } from 'react'
import { cn } from '@/lib/utils'

export function Logo({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox='0 0 24 24'
      xmlns='http://www.w3.org/2000/svg'
      fill='none'
      stroke='currentColor'
      strokeWidth='2'
      strokeLinecap='round'
      strokeLinejoin='round'
      className={cn('size-6', className)}
      {...props}
    >
      <title>grantmeter</title>
      <path d='M4 17a8 8 0 1 1 16 0' />
      <path d='M12 17l4-6' className='text-emerald-500' stroke='currentColor' />
      <circle cx='12' cy='17' r='1' fill='currentColor' />
    </svg>
  )
}

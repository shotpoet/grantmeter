import * as React from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from './ui/button'
import { Input } from './ui/input'

type SecretInputProps = Omit<React.ComponentProps<typeof Input>, 'type'>

/** 密钥输入框。用文本框加圆点遮挡，浏览器与密码管理器不会向其中自动填充 */
export function SecretInput({ className, ...props }: SecretInputProps) {
  const [visible, setVisible] = React.useState(false)

  return (
    <div className='relative'>
      <Input
        {...props}
        type='text'
        autoComplete='off'
        autoCapitalize='off'
        spellCheck={false}
        data-1p-ignore
        data-lpignore='true'
        data-bwignore
        data-form-type='other'
        className={cn(
          'pe-10',
          !visible && '[-webkit-text-security:disc]',
          className
        )}
      />
      <Button
        type='button'
        size='icon'
        variant='ghost'
        className='absolute inset-e-1 top-1/2 h-6 w-6 -translate-y-1/2 rounded-md text-muted-foreground'
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? <Eye size={18} /> : <EyeOff size={18} />}
        <span className='sr-only'>{visible ? 'Hide key' : 'Show key'}</span>
      </Button>
    </div>
  )
}

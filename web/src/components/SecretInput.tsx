import { Input, type InputProps } from 'antd'
import { Eye, EyeOff } from 'lucide-react'
import { type KeyboardEvent, useState } from 'react'
import { useI18n } from '../lib/i18n.ts'

// 浏览器与密码管理器不向带有这些属性的输入框自动填充
const ignored = { 'data-1p-ignore': true, 'data-lpignore': 'true', 'data-bwignore': true, 'data-form-type': 'other' }

// 密钥输入框：用文本框加圆点遮挡，外观与密码输入框一致
export function SecretInput(props: Omit<InputProps, 'type' | 'suffix'>) {
  const { t } = useI18n()
  const [visible, setVisible] = useState(false)
  const toggle = () => setVisible(!visible)

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return

    event.preventDefault()
    if (!event.repeat) toggle()
  }

  return (
    <Input
      {...props}
      {...ignored}
      type="text"
      autoComplete="off"
      autoCapitalize="off"
      spellCheck={false}
      classNames={{ input: visible ? '' : 'admin-secret' }}
      suffix={
        <span
          role="button"
          tabIndex={0}
          className="ant-input-password-icon"
          aria-pressed={visible}
          aria-label={t(visible ? 'common.hideKey' : 'common.showKey')}
          onMouseDown={(event) => event.preventDefault()}
          onClick={toggle}
          onKeyDown={onKeyDown}
        >
          {visible ? <Eye size={16} /> : <EyeOff size={16} />}
        </span>
      }
    />
  )
}

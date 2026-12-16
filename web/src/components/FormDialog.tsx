import { Alert, Form, type FormInstance, type ModalProps } from 'antd'
import type { ReactNode } from 'react'
import { useI18n } from '../lib/i18n.ts'
import { DetailModal } from './DetailModal.tsx'

type FormDialogProps<Fields extends object> = Pick<ModalProps, 'open' | 'title' | 'okText' | 'width'> & {
  // 表单的标识，也是各字段标识的前缀
  name: string
  form: FormInstance<Fields>
  initialValues?: Partial<Fields>
  save: { isPending: boolean; error: Error | null; mutate: (fields: Fields) => void; reset: () => void }
  // 为 false 时不能提交
  ready?: boolean
  onClose: () => void
  children: ReactNode
}

// 表单弹窗：保存期间与点击遮罩时不关闭，失败原因显示在表单之前
export function FormDialog<Fields extends object>({ name, form, initialValues, save, ready = true, onClose, children, ...props }: FormDialogProps<Fields>) {
  const { t } = useI18n()
  const busy = save.isPending

  return (
    <DetailModal
      {...props}
      cancelText={t('common.cancel')}
      confirmLoading={busy}
      okButtonProps={{ htmlType: 'submit', form: name, disabled: !ready }}
      cancelButtonProps={{ disabled: busy }}
      closable={!busy}
      keyboard={!busy}
      mask={{ closable: false }}
      onCancel={onClose}
      afterClose={save.reset}
      destroyOnHidden
    >
      {save.error && <Alert type="error" showIcon className="mb-4" title={save.error.message} />}
      <Form<Fields>
        name={name}
        form={form}
        layout="vertical"
        requiredMark={false}
        disabled={busy}
        preserve={false}
        initialValues={initialValues}
        onFinish={(fields) => {
          if (!busy) save.mutate(fields)
        }}
      >
        {children}
      </Form>
    </DetailModal>
  )
}

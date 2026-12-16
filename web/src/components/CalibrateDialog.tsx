import { useMutation, useQueryClient } from '@tanstack/react-query'
import { App, Form, Typography } from 'antd'
import { type Account, api, type SyncResult } from '../lib/api.ts'
import { formatMoneyExact } from '../lib/format.ts'
import { useI18n } from '../lib/i18n.ts'
import { CalibrationField } from './CalibrationField.tsx'
import { FormDialog } from './FormDialog.tsx'

type Fields = { response?: string }

// 用粘贴的 Credit grants 响应校准账户
export function CalibrateDialog({ open, account, onClose }: { open: boolean; account: Account; onClose: () => void }) {
  const { t } = useI18n()
  const { message } = App.useApp()
  const [form] = Form.useForm<Fields>()
  const response = Form.useWatch('response', form)
  const client = useQueryClient()

  const calibrate = useMutation({
    mutationFn: (fields: Fields) => api<SyncResult>(`/accounts/${encodeURIComponent(account.id)}/sync`, { method: 'POST', body: fields }),
    onSuccess: async (result) => {
      await client.invalidateQueries({ queryKey: ['accounts'] })
      message.success(t('calibrate.done', { name: account.name, page: formatMoneyExact(result.page_used), computed: formatMoneyExact(result.account.used) }), 5)
      onClose()
    },
  })

  return (
    <FormDialog<Fields>
      name="calibration"
      form={form}
      open={open}
      title={t('calibrate.title', { name: account.name })}
      okText={t('calibrate.submit')}
      width={600}
      save={calibrate}
      ready={!!response?.trim()}
      onClose={onClose}
    >
      <Typography.Paragraph type="secondary">{t('calibrate.description')}</Typography.Paragraph>
      <CalibrationField label={t('calibrate.response')} />
    </FormDialog>
  )
}

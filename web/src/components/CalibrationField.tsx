import { Button, Form, Input } from 'antd'
import { ExternalLink } from 'lucide-react'
import { useI18n } from '../lib/i18n.ts'

const creditGrantsURL = 'https://platform.openai.com/settings/organization/billing/credit-grants'

const steps = ['calibrate.step1', 'calibrate.step2', 'calibrate.step3'] as const

// 取得 Credit grants 响应的步骤与粘贴框，粘贴的内容保存在表单的 `response` 字段
export function CalibrationField({ label }: { label: string }) {
  const { t } = useI18n()

  return (
    <>
      <ol className="m-0 grid list-decimal gap-1.5 ps-5 text-[13px] text-muted-foreground">
        {steps.map((step) => (
          <li key={step}>{t(step)}</li>
        ))}
      </ol>
      <Button size="small" className="my-4" href={creditGrantsURL} target="_blank" rel="noreferrer" icon={<ExternalLink size={14} />}>
        {t('calibrate.open')}
      </Button>
      <Form.Item name="response" label={label} className="mb-0">
        <Input.TextArea rows={7} spellCheck={false} placeholder='{ "object": "credit_summary", ... }' className="resize-none font-mono text-xs" />
      </Form.Item>
    </>
  )
}

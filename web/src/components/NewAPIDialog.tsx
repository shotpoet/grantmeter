import { Button, Form, Input, Typography } from 'antd'
import { useState } from 'react'
import type { Account } from '../lib/api.ts'
import { useI18n } from '../lib/i18n.ts'
import { CodeBlock, CopyFields } from './CopyFields.tsx'
import { DetailModal } from './DetailModal.tsx'

const addressKey = 'grantmeter-api-address'
const balancePath = '/v1/dashboard/billing/credit_grants'
const organizationHeader = 'OpenAI-Organization'

// 给出在 NewAPI 的「余额查询」路由里要填的值，余额接口的地址可按实际部署修改，修改后记在本机
export function NewAPIDialog({ open, account, onClose }: { open: boolean; account: Account; onClose: () => void }) {
  const { t } = useI18n()
  const [address, setAddress] = useState(() => localStorage.getItem(addressKey) ?? 'http://grantmeter:2920')

  const upstream = `${address.replace(/\/+$/, '')}${balancePath}`
  const route = {
    incoming_path: balancePath,
    upstream_path: upstream,
    converter: 'none',
    auth: { type: 'header', name: organizationHeader, value: account.organization_id },
  }

  return (
    <DetailModal
      open={open}
      title={t('newapi.title', { name: account.name })}
      width={600}
      onCancel={onClose}
      footer={<Button onClick={onClose}>{t('common.close')}</Button>}
      destroyOnHidden
    >
      <Typography.Paragraph type="secondary">{t('newapi.description')}</Typography.Paragraph>
      <Form layout="vertical">
        <Form.Item label={t('newapi.address')} htmlFor="newapi-address">
          <Input
            id="newapi-address"
            value={address}
            spellCheck={false}
            onChange={(event) => {
              setAddress(event.target.value)
              localStorage.setItem(addressKey, event.target.value)
            }}
          />
        </Form.Item>
      </Form>
      <CopyFields
        items={[
          { label: t('newapi.upstream'), value: upstream },
          { label: t('newapi.auth'), value: t('newapi.authValue'), plain: true },
          { label: t('newapi.headerName'), value: organizationHeader },
          { label: t('newapi.headerValue'), value: account.organization_id },
        ]}
      />
      <CodeBlock label={t('newapi.json')} code={JSON.stringify(route, null, 2)} />
    </DetailModal>
  )
}

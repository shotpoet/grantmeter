import { Button, Form, Input, Segmented, Typography } from 'antd'
import { useState } from 'react'
import { basePath } from '../lib/api.ts'
import { useI18n } from '../lib/i18n.ts'
import { CodeBlock, CopyFields } from './CopyFields.tsx'
import { DetailModal } from './DetailModal.tsx'

const networks = ['internal', 'external'] as const

type Network = (typeof networks)[number]

// 余额查询接口的请求地址、请求头与 curl 示例，可以切换内网与外网地址；`apiKey` 是刚生成的完整密钥，没有时使用占位文字
export function APIUsageDialog({ open, apiKey, onClose }: { open: boolean; apiKey?: string; onClose: () => void }) {
  const { t } = useI18n()
  const [network, setNetwork] = useState<Network>('internal')
  // 内网地址是 Docker Compose 网络里后台的访问地址
  const [addresses, setAddresses] = useState<Record<Network, string>>({
    internal: `http://grantmeter:2921${basePath}`,
    external: `${location.origin}${basePath}`,
  })

  const address = addresses[network]
  const url = `${address.replace(/\/+$/, '')}/api/balances`
  const authorization = `Bearer ${apiKey ?? '<Admin API Key>'}`

  return (
    <DetailModal open={open} title={t('apiKey.usageTitle')} width={600} onCancel={onClose} footer={<Button onClick={onClose}>{t('common.close')}</Button>}>
      <Typography.Paragraph type="secondary">{t('apiKey.usageDescription')}</Typography.Paragraph>
      <Segmented<Network> className="mb-4" value={network} onChange={setNetwork} options={networks.map((value) => ({ value, label: t(`apiKey.${value}`) }))} />
      <Form layout="vertical">
        <Form.Item label={t('apiKey.address')} htmlFor="balances-address">
          <Input id="balances-address" value={address} spellCheck={false} onChange={(event) => setAddresses({ ...addresses, [network]: event.target.value })} />
        </Form.Item>
      </Form>
      <CopyFields
        items={[
          { label: t('apiKey.url'), value: url },
          { label: t('newapi.auth'), value: t('newapi.authValue'), plain: true },
          { label: t('newapi.headerName'), value: 'Authorization' },
          { label: t('newapi.headerValue'), value: authorization },
        ]}
      />
      <CodeBlock label={t('apiKey.example')} code={`curl -H 'Authorization: ${authorization}' ${url}`} />
    </DetailModal>
  )
}

import { Modal, type ModalProps } from 'antd'

export function DetailModal({ rootClassName = '', ...props }: ModalProps) {
  return <Modal centered {...props} rootClassName={`admin-detail-modal ${rootClassName}`} />
}

import { toast } from 'sonner'
import { errorMessage } from '@/lib/api'

export function handleServerError(error: unknown) {
  toast.error(errorMessage(error))
}

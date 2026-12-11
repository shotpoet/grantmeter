import { useEffect } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { type Session, api } from '@/lib/api'
import { useI18n } from '@/context/i18n-provider'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/password-input'

type EmailDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** 修改管理员登录邮箱，须核对当前密码 */
export function EmailDialog({ open, onOpenChange }: EmailDialogProps) {
  const { t } = useI18n()
  const session = useAuthStore((state) => state.session)
  const setSession = useAuthStore((state) => state.setSession)

  const formSchema = z.object({
    email: z.email(t('settings.emailInvalid')),
    current_password: z.string().min(1, t('settings.currentRequired')),
  })

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: session?.email ?? '',
      current_password: '',
    },
  })

  useEffect(() => {
    if (open) {
      form.reset({
        email: session?.email ?? '',
        current_password: '',
      })
    }
  }, [open, session?.email, form])

  const save = useMutation({
    mutationFn: async (values: z.infer<typeof formSchema>) =>
      (
        await api.put<Session>('/profile', {
          email: values.email,
          current_password: values.current_password,
          new_password: '',
        })
      ).data,
    onSuccess: (updated) => {
      setSession(updated)
      toast.success(t('settings.emailDone'))
      onOpenChange(false)
    },
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader className='text-start'>
          <DialogTitle>{t('settings.emailTitle')}</DialogTitle>
          <DialogDescription>
            {t('settings.emailDescription')}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            id='email-form'
            onSubmit={form.handleSubmit((values) => save.mutate(values))}
            className='grid gap-4'
          >
            <FormField
              control={form.control}
              name='email'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('settings.email')}</FormLabel>
                  <FormControl>
                    <Input type='email' autoComplete='username' {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='current_password'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('settings.current')}</FormLabel>
                  <FormControl>
                    <PasswordInput autoComplete='current-password' {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </form>
        </Form>
        <DialogFooter>
          <Button variant='outline' onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type='submit' form='email-form' disabled={save.isPending}>
            {save.isPending && <Loader2 className='animate-spin' />}
            {t('settings.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

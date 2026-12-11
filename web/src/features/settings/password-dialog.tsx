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
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { PasswordInput } from '@/components/password-input'

type PasswordDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** 修改管理员登录密码，须核对当前密码 */
export function PasswordDialog({ open, onOpenChange }: PasswordDialogProps) {
  const { t } = useI18n()
  const session = useAuthStore((state) => state.session)
  const setSession = useAuthStore((state) => state.setSession)

  const formSchema = z
    .object({
      current_password: z.string().min(1, t('settings.currentRequired')),
      new_password: z.string().min(8, t('settings.newShort')),
      confirm_password: z.string(),
    })
    .refine((values) => values.new_password === values.confirm_password, {
      message: t('settings.mismatch'),
      path: ['confirm_password'],
    })

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      current_password: '',
      new_password: '',
      confirm_password: '',
    },
  })

  useEffect(() => {
    if (open) {
      form.reset({
        current_password: '',
        new_password: '',
        confirm_password: '',
      })
    }
  }, [open, form])

  const save = useMutation({
    mutationFn: async (values: z.infer<typeof formSchema>) =>
      (
        await api.put<Session>('/profile', {
          email: session?.email ?? '',
          current_password: values.current_password,
          new_password: values.new_password,
        })
      ).data,
    onSuccess: (updated) => {
      setSession(updated)
      toast.success(t('settings.passwordDone'))
      onOpenChange(false)
    },
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader className='text-start'>
          <DialogTitle>{t('settings.passwordTitle')}</DialogTitle>
          <DialogDescription>
            {t('settings.passwordDescription')}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            id='password-form'
            onSubmit={form.handleSubmit((values) => save.mutate(values))}
            className='grid gap-4'
          >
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
            <FormField
              control={form.control}
              name='new_password'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('settings.new')}</FormLabel>
                  <FormControl>
                    <PasswordInput autoComplete='new-password' {...field} />
                  </FormControl>
                  <FormDescription>{t('settings.newHint')}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='confirm_password'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('settings.confirm')}</FormLabel>
                  <FormControl>
                    <PasswordInput autoComplete='new-password' {...field} />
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
          <Button type='submit' form='password-form' disabled={save.isPending}>
            {save.isPending && <Loader2 className='animate-spin' />}
            {t('settings.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

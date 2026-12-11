import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { type Account, api } from '@/lib/api'
import { cn } from '@/lib/utils'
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
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/password-input'
import { CalibrationInput } from './calibration-input'

const ADMIN_KEYS_URL =
  'https://platform.openai.com/settings/organization/admin-keys'

type AccountFormDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 有值时编辑该账户，否则添加新账户 */
  account?: Account
}

export function AccountFormDialog({
  open,
  onOpenChange,
  account,
}: AccountFormDialogProps) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const editing = account !== undefined

  const formSchema = z.object({
    name: z.string().trim().min(1, t('add.nameRequired')),
    monthly_amount: z
      .string()
      .refine((value) => Number(value) > 0, t('add.monthlyInvalid')),
    admin_key: editing ? z.string() : z.string().min(1, t('add.keyRequired')),
    response: z.string(),
  })

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    values: {
      name: account?.name ?? '',
      monthly_amount: account ? String(account.monthly_amount) : '',
      admin_key: '',
      response: '',
    },
  })

  const save = useMutation({
    mutationFn: async (values: z.infer<typeof formSchema>) => {
      const body = {
        name: values.name,
        monthly_amount: Number(values.monthly_amount),
        admin_key: values.admin_key.trim(),
      }
      return editing
        ? api.put(`/accounts/${encodeURIComponent(account.id)}`, body)
        : api.post('/accounts', { ...body, response: values.response.trim() })
    },
    onSuccess: async (_, values) => {
      await queryClient.invalidateQueries({ queryKey: ['accounts'] })
      toast.success(
        t(editing ? 'edit.done' : 'add.done', { name: values.name })
      )
      form.reset()
      onOpenChange(false)
    },
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          'max-h-[calc(100svh-2rem)] overflow-y-auto',
          editing ? 'sm:max-w-md' : 'sm:max-w-xl'
        )}
      >
        <DialogHeader className='text-start'>
          <DialogTitle>
            {editing ? t('edit.title', { name: account.name }) : t('add.title')}
          </DialogTitle>
          <DialogDescription>
            {editing ? t('edit.description') : t('add.description')}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            id='account-form'
            onSubmit={form.handleSubmit((values) => save.mutate(values))}
            className='grid gap-4'
          >
            <FormField
              control={form.control}
              name='name'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('add.name')}</FormLabel>
                  <FormControl>
                    <Input placeholder='main' autoComplete='off' {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='monthly_amount'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('add.monthly')}</FormLabel>
                  <FormControl>
                    <Input
                      type='number'
                      min='0'
                      step='any'
                      placeholder='200'
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>{t('add.monthlyHint')}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='admin_key'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {editing ? t('edit.key') : t('add.key')}
                  </FormLabel>
                  <FormControl>
                    <PasswordInput
                      placeholder='sk-admin-...'
                      autoComplete='off'
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    {editing ? t('edit.keyHint') : t('add.keyHint')}{' '}
                    {!editing && (
                      <a
                        href={ADMIN_KEYS_URL}
                        target='_blank'
                        rel='noreferrer'
                        className='inline-flex items-center gap-1 underline underline-offset-4 hover:text-primary'
                      >
                        {t('add.keyLink')}
                        <ExternalLink className='size-3' />
                      </a>
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            {!editing && (
              <FormField
                control={form.control}
                name='response'
                render={({ field }) => (
                  <div className='border-t pt-4'>
                    <CalibrationInput
                      label={t('add.response')}
                      value={field.value}
                      onChange={field.onChange}
                    />
                  </div>
                )}
              />
            )}
          </form>
        </Form>
        <DialogFooter>
          <Button variant='outline' onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type='submit' form='account-form' disabled={save.isPending}>
            {save.isPending && <Loader2 className='animate-spin' />}
            {editing ? t('edit.submit') : t('add.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

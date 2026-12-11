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
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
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
import { Main } from '@/components/layout/main'
import { PageHeader } from '@/components/layout/page-header'
import { PasswordInput } from '@/components/password-input'
import { APIKeyCard } from './api-key-card'

export function Settings() {
  const { t } = useI18n()
  const session = useAuthStore((state) => state.session)
  const setSession = useAuthStore((state) => state.setSession)

  const formSchema = z
    .object({
      email: z.email(t('settings.emailInvalid')),
      current_password: z.string().min(1, t('settings.currentRequired')),
      new_password: z
        .string()
        .refine((value) => value === '' || value.length >= 8, {
          message: t('settings.newShort'),
        }),
      confirm_password: z.string(),
    })
    .refine((values) => values.new_password === values.confirm_password, {
      message: t('settings.mismatch'),
      path: ['confirm_password'],
    })

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: session?.email ?? '',
      current_password: '',
      new_password: '',
      confirm_password: '',
    },
  })

  const save = useMutation({
    mutationFn: async (values: z.infer<typeof formSchema>) =>
      (
        await api.put<Session>('/profile', {
          email: values.email,
          current_password: values.current_password,
          new_password: values.new_password,
        })
      ).data,
    onSuccess: (updated) => {
      setSession(updated)
      form.reset({
        email: updated.email,
        current_password: '',
        new_password: '',
        confirm_password: '',
      })
      toast.success(t('settings.done'))
    },
  })

  return (
    <>
      <PageHeader />
      <Main>
        <div className='mb-6'>
          <h1 className='text-2xl font-bold tracking-tight'>
            {t('settings.title')}
          </h1>
          <p className='text-muted-foreground'>{t('settings.description')}</p>
        </div>
        <Card className='mb-6 max-w-xl'>
          <CardHeader>
            <CardTitle>{t('settings.card')}</CardTitle>
            <CardDescription>{session?.email}</CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form
                onSubmit={form.handleSubmit((values) => save.mutate(values))}
                className='grid gap-5'
              >
                <FormField
                  control={form.control}
                  name='email'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('settings.email')}</FormLabel>
                      <FormControl>
                        <Input
                          type='email'
                          autoComplete='username'
                          {...field}
                        />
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
                        <PasswordInput
                          autoComplete='current-password'
                          {...field}
                        />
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
                <div>
                  <Button disabled={save.isPending}>
                    {save.isPending && <Loader2 className='animate-spin' />}
                    {t('settings.submit')}
                  </Button>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
        <APIKeyCard />
      </Main>
    </>
  )
}

export type Language = 'en' | 'zh'

const en = {
  'nav.group': 'General',
  'nav.accounts': 'Accounts',
  'nav.settings': 'Settings',
  'nav.signOut': 'Sign out',
  'app.tagline': 'OpenAI grant balances',

  'common.cancel': 'Cancel',
  'common.close': 'Close',
  'common.copy': 'Copy',
  'common.copied': 'Copied',
  'common.refresh': 'Refresh',
  'common.language': 'Language',

  'theme.toggle': 'Toggle theme',
  'theme.light': 'Light',
  'theme.dark': 'Dark',
  'theme.system': 'System',

  'signIn.title': 'Sign in',
  'signIn.description': 'Enter the administrator email and password.',
  'signIn.email': 'Email',
  'signIn.password': 'Password',
  'signIn.submit': 'Sign in',
  'signIn.emailRequired': 'Enter your email.',
  'signIn.passwordRequired': 'Enter your password.',

  'signOut.title': 'Sign out',
  'signOut.description': 'You will need to sign in again to manage accounts.',
  'session.expired': 'Session expired, sign in again.',

  'accounts.title': 'Accounts',
  'accounts.description':
    'OpenAI accounts and what is left of their subscription API credit grants.',
  'accounts.add': 'Add account',
  'accounts.emptyTitle': 'No accounts yet',
  'accounts.emptyDescription':
    'Add an OpenAI account with its Admin Key to start tracking its grant.',

  'summary.remaining': 'Remaining',
  'summary.remainingHint': 'Across {count} calibrated account(s)',
  'summary.granted': 'Granted this cycle',
  'summary.grantedHint': '{count} account(s) in total',
  'summary.used': 'Used this cycle',
  'summary.usedHint': '{percent}% of the grants',
  'summary.next': 'Next grant',
  'summary.nextHint': '{account}, {amount}',

  'card.remaining': 'remaining of {amount}',
  'card.used': 'Used',
  'card.granted': 'Granted',
  'card.nextGrant': 'Next grant',
  'card.nextAmount': 'Next amount',
  'card.in': 'in {time}',
  'card.overage': 'Overage',
  'card.organization': 'Organization',
  'card.key': 'Admin Key ending in {hint}',
  'card.actions': 'Actions',

  'badge.calibrated': 'Calibrated',
  'badge.estimated': 'Estimated',
  'badge.notCalibrated': 'Not calibrated',
  'badge.error': 'Error',
  'badge.exhausted': 'Exhausted',

  'note.estimated':
    'This cycle is extrapolated from the last calibration. Calibrate again for exact values.',
  'note.notCalibrated':
    'Calibrate this account with the Credit grants response to see its balance.',

  'menu.calibrate': 'Calibrate',
  'menu.edit': 'Edit',
  'menu.newapi': 'NewAPI setup',
  'menu.delete': 'Delete',

  'add.title': 'Add account',
  'add.description':
    'The Admin Key is checked with OpenAI and stored on the server.',
  'add.name': 'Name',
  'add.nameRequired': 'Enter a name.',
  'add.key': 'Admin Key',
  'add.keyHint': 'Starts with sk-admin-. Create one on the platform:',
  'add.keyRequired': 'Paste the Admin Key.',
  'add.keyLink': 'Admin keys',
  'add.response': 'Credit grants response JSON (optional)',
  'add.submit': 'Add account',
  'add.done': 'Added {name}',

  'edit.title': 'Edit {name}',
  'edit.description': 'Change the name or replace the Admin Key.',
  'edit.key': 'New Admin Key',
  'edit.keyHint': 'Leave empty to keep the current key.',
  'edit.submit': 'Save changes',
  'edit.done': 'Saved {name}',

  'calibrate.title': 'Calibrate {name}',
  'calibrate.description':
    'Paste the response of the credit_grants request made by the Credit grants page of the platform.',
  'calibrate.step1':
    'Open the Credit grants page with the Network panel of the developer tools open.',
  'calibrate.step2':
    'Filter by credit_grants and select the request to api.openai.com.',
  'calibrate.step3':
    'Copy the whole JSON from its Response tab and paste it below.',
  'calibrate.open': 'Open Credit grants',
  'calibrate.response': 'Response JSON',
  'calibrate.submit': 'Calibrate',
  'calibrate.done':
    'Calibrated {name}. Page used {page}, computed from Costs {computed}.',

  'newapi.title': 'NewAPI setup for {name}',
  'newapi.description':
    'In the Advanced Custom routes of the channel, open the Balance Query tab and fill in these values.',
  'newapi.address': 'grantmeter address as NewAPI reaches it',
  'newapi.upstream': 'Upstream path',
  'newapi.auth': 'Authentication',
  'newapi.authValue': 'Request header',
  'newapi.headerName': 'Header name',
  'newapi.headerValue': 'Header value',
  'newapi.json': 'Route JSON',

  'delete.title': 'Delete {name}?',
  'delete.description':
    'The account, its Admin Key and its calibration data are removed from the server.',
  'delete.confirm': 'Delete',
  'delete.done': 'Deleted {name}',

  'settings.title': 'Settings',
  'settings.description': 'Administrator sign-in and API access.',
  'settings.card': 'Administrator',
  'settings.email': 'Email',
  'settings.emailInvalid': 'Enter a valid email address.',
  'settings.current': 'Current password',
  'settings.currentRequired': 'Enter your current password.',
  'settings.new': 'New password',
  'settings.newHint':
    'Leave empty to keep the current password. At least 8 characters.',
  'settings.newShort': 'At least 8 characters.',
  'settings.confirm': 'Confirm new password',
  'settings.mismatch': 'The two passwords do not match.',
  'settings.submit': 'Save changes',
  'settings.done': 'Saved',

  'apiKey.title': 'Admin API Key',
  'apiKey.description':
    'Grants read access to the balances of all accounts. It cannot change anything.',
  'apiKey.current': 'Key ending in {hint}, created {time}',
  'apiKey.once': 'Copy the key now. It is not shown again.',
  'apiKey.generate': 'Generate key',
  'apiKey.regenerate': 'Regenerate',
  'apiKey.regenerateTitle': 'Regenerate the Admin API Key?',
  'apiKey.revoke': 'Revoke',
  'apiKey.revokeTitle': 'Revoke the Admin API Key?',
  'apiKey.invalidate': 'The current key stops working immediately.',
  'apiKey.revoked': 'Key revoked',
  'apiKey.address': 'grantmeter address as the caller reaches it',
  'apiKey.url': 'Request URL (GET)',
  'apiKey.internal': 'Docker Compose',
  'apiKey.external': 'Public',
  'apiKey.example': 'Example request',

  'error.notFoundTitle': 'Page not found',
  'error.notFoundDescription': 'The page does not exist or has been moved.',
  'error.title': 'Something went wrong',
  'error.description': 'Try again in a moment.',
  'error.back': 'Go back',
  'error.home': 'Back to accounts',
}

export type MessageKey = keyof typeof en

const zh: Record<MessageKey, string> = {
  'nav.group': '管理',
  'nav.accounts': '账户',
  'nav.settings': '设置',
  'nav.signOut': '退出登录',
  'app.tagline': 'OpenAI 赠金额度',

  'common.cancel': '取消',
  'common.close': '关闭',
  'common.copy': '复制',
  'common.copied': '已复制',
  'common.refresh': '刷新',
  'common.language': '语言',

  'theme.toggle': '切换主题',
  'theme.light': '浅色',
  'theme.dark': '深色',
  'theme.system': '跟随系统',

  'signIn.title': '登录',
  'signIn.description': '输入管理员的邮箱与密码。',
  'signIn.email': '邮箱',
  'signIn.password': '密码',
  'signIn.submit': '登录',
  'signIn.emailRequired': '请输入邮箱。',
  'signIn.passwordRequired': '请输入密码。',

  'signOut.title': '退出登录',
  'signOut.description': '退出后需要重新登录才能管理账户。',
  'session.expired': '登录已过期，请重新登录。',

  'accounts.title': '账户',
  'accounts.description': '各 OpenAI 账户订阅赠金的剩余额度。',
  'accounts.add': '添加账户',
  'accounts.emptyTitle': '还没有账户',
  'accounts.emptyDescription':
    '添加一个 OpenAI 账户及其 Admin Key，开始统计它的赠金。',

  'summary.remaining': '剩余额度',
  'summary.remainingHint': '{count} 个已校准的账户合计',
  'summary.granted': '本期赠金',
  'summary.grantedHint': '共 {count} 个账户',
  'summary.used': '本期消耗',
  'summary.usedHint': '占赠金的 {percent}%',
  'summary.next': '下次发放',
  'summary.nextHint': '{account}，{amount}',

  'card.remaining': '剩余，本期共 {amount}',
  'card.used': '已消耗',
  'card.granted': '发放时间',
  'card.nextGrant': '下次发放',
  'card.nextAmount': '下次金额',
  'card.in': '{time}后',
  'card.overage': '超出赠金',
  'card.organization': '组织',
  'card.key': 'Admin Key 末四位 {hint}',
  'card.actions': '操作',

  'badge.calibrated': '已校准',
  'badge.estimated': '推算',
  'badge.notCalibrated': '未校准',
  'badge.error': '出错',
  'badge.exhausted': '已用完',

  'note.estimated': '本期由上次校准按月推算，重新校准后换成精确值。',
  'note.notCalibrated': '用 Credit grants 的响应校准后显示余额。',

  'menu.calibrate': '校准',
  'menu.edit': '编辑',
  'menu.newapi': 'NewAPI 配置',
  'menu.delete': '删除',

  'add.title': '添加账户',
  'add.description': 'Admin Key 经 OpenAI 校验后保存在服务器上。',
  'add.name': '名称',
  'add.nameRequired': '请输入名称。',
  'add.key': 'Admin Key',
  'add.keyHint': '以 sk-admin- 开头，在平台创建：',
  'add.keyRequired': '请粘贴 Admin Key。',
  'add.keyLink': 'Admin keys',
  'add.response': 'Credit grants 响应 JSON（选填）',
  'add.submit': '添加账户',
  'add.done': '已添加 {name}',

  'edit.title': '编辑 {name}',
  'edit.description': '修改名称，或更换 Admin Key。',
  'edit.key': '新的 Admin Key',
  'edit.keyHint': '留空则保留现有密钥。',
  'edit.submit': '保存',
  'edit.done': '已保存 {name}',

  'calibrate.title': '校准 {name}',
  'calibrate.description':
    '粘贴平台 Credit grants 页面发出的 credit_grants 请求的响应。',
  'calibrate.step1':
    '打开开发者工具的 Network 面板，再打开 Credit grants 页面。',
  'calibrate.step2': '筛选 credit_grants，选中发往 api.openai.com 的请求。',
  'calibrate.step3': '在 Response 里复制完整的 JSON，粘贴到下面。',
  'calibrate.open': '打开 Credit grants',
  'calibrate.response': '响应 JSON',
  'calibrate.submit': '校准',
  'calibrate.done':
    '已校准 {name}。页面已用 {page}，按 Costs 计算 {computed}。',

  'newapi.title': '{name} 的 NewAPI 配置',
  'newapi.description':
    '在渠道的「高级自定义路由」里打开「余额查询」页签，按下面的值填写。',
  'newapi.address': 'NewAPI 访问 grantmeter 的地址',
  'newapi.upstream': '上游路径',
  'newapi.auth': '认证',
  'newapi.authValue': '请求头',
  'newapi.headerName': '认证名称',
  'newapi.headerValue': '认证值',
  'newapi.json': '路由 JSON',

  'delete.title': '删除 {name}？',
  'delete.description': '该账户及其 Admin Key、校准数据会从服务器上删除。',
  'delete.confirm': '删除',
  'delete.done': '已删除 {name}',

  'settings.title': '设置',
  'settings.description': '管理员登录信息与接口访问。',
  'settings.card': '管理员',
  'settings.email': '邮箱',
  'settings.emailInvalid': '请输入有效的邮箱。',
  'settings.current': '当前密码',
  'settings.currentRequired': '请输入当前密码。',
  'settings.new': '新密码',
  'settings.newHint': '留空则不修改密码。至少 8 个字符。',
  'settings.newShort': '至少 8 个字符。',
  'settings.confirm': '确认新密码',
  'settings.mismatch': '两次输入的密码不一致。',
  'settings.submit': '保存',
  'settings.done': '已保存',

  'apiKey.title': 'Admin API Key',
  'apiKey.description': '用于读取全部账户的余额，不能做任何修改。',
  'apiKey.current': '末四位 {hint}，生成于 {time}',
  'apiKey.once': '请现在复制密钥，之后不再显示。',
  'apiKey.generate': '生成密钥',
  'apiKey.regenerate': '重新生成',
  'apiKey.regenerateTitle': '重新生成 Admin API Key？',
  'apiKey.revoke': '吊销',
  'apiKey.revokeTitle': '吊销 Admin API Key？',
  'apiKey.invalidate': '现有密钥立即失效。',
  'apiKey.revoked': '已吊销',
  'apiKey.address': '调用方访问 grantmeter 的地址',
  'apiKey.url': '请求地址（GET）',
  'apiKey.internal': '内网',
  'apiKey.external': '外网',
  'apiKey.example': '请求示例',

  'error.notFoundTitle': '页面不存在',
  'error.notFoundDescription': '该页面不存在或已被移动。',
  'error.title': '出错了',
  'error.description': '请稍后再试。',
  'error.back': '返回',
  'error.home': '回到账户',
}

export const messages: Record<Language, Record<MessageKey, string>> = { en, zh }

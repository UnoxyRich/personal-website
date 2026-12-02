export interface Contact {
  label: string
  value: string
  href?: string
}

export const contacts: Contact[] = [
  { label: 'Discord', value: 'unoxyrich' },
  { label: 'WeChat', value: 'unoxyrich' },
  { label: 'WeChat Channels', value: 'metalpipe' },
  { label: 'Email', value: 'unoxyrich@qq.com', href: 'mailto:unoxyrich@qq.com' },
]

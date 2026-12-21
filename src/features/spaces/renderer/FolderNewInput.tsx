import { t } from '@/shared/renderer/i18n'

interface Props {
  value: string
  onChange: (value: string) => void
  onCancel: () => void
  onSubmit: (name: string) => void
}

export function FolderNewInput({ value, onChange, onCancel, onSubmit }: Props) {
  return (
    <input
      className="inline-input folder-new-input"
      autoFocus
      placeholder={t('Folder name')}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onCancel}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          onSubmit(value.trim())
        } else if (event.key === 'Escape') {
          onCancel()
        }
      }}
    />
  )
}

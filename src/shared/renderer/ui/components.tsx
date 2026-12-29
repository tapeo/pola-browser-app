import { useEffect, useId, useRef, useState } from 'react'
import type {
  ButtonHTMLAttributes,
  ChangeEvent,
  InputHTMLAttributes,
  KeyboardEvent,
  ReactNode,
  Ref,
  SelectHTMLAttributes,
  TextareaHTMLAttributes
} from 'react'
import { toSingleEmoji } from '@/shared/common/emoji'
import { translate } from '@/shared/common/i18n'
import { currentLocale, t } from '@/shared/renderer/i18n'
import { invokeOrThrow } from '@/shared/renderer/pola'
import { Icon, type IconName } from '@/shared/renderer/ui/Icon'
import { playClickBounce } from '@/shared/renderer/ui/clickBounce'

interface IconButtonProps {
  icon: IconName
  label: string
  title?: string
  onClick?: () => void
  disabled?: boolean
  active?: boolean
  small?: boolean
  className?: string
  ref?: Ref<HTMLButtonElement>
  expanded?: boolean
  hasPopup?: 'menu'
  controls?: string
  children?: ReactNode
}

export function IconButton({ icon, label, title, onClick, disabled, active, small, className, ref, expanded, hasPopup, controls, children }: IconButtonProps) {
  let classes = 'ui-icon-button'
  if (small) {
    classes += ' ui-icon-button-sm'
  }
  if (active) {
    classes += ' active'
  }
  if (className) {
    classes += ` ${className}`
  }
  let activeValue = 'false'
  if (active) {
    activeValue = 'true'
  }
  return (
    <button
      ref={ref}
      type="button"
      className={classes}
      data-part="icon-button"
      data-active={activeValue}
      aria-label={label}
      title={title ?? label}
      aria-expanded={expanded}
      aria-haspopup={hasPopup}
      aria-controls={controls}
      disabled={disabled}
      onClick={(event) => {
        playClickBounce(event.currentTarget)
        onClick?.()
      }}
    >
      {children ?? <Icon name={icon} size={small ? 14 : 16} />}
    </button>
  )
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'normal' | 'primary' | 'plain'
  small?: boolean
  children?: ReactNode
}

export function Button({ variant = 'normal', small, className, children, onClick, ...rest }: ButtonProps) {
  let classes = 'ui-button'
  if (variant === 'primary') {
    classes += ' ui-button-primary'
  } else if (variant === 'plain') {
    classes += ' ui-button-plain'
  }
  if (small) {
    classes += ' ui-button-sm'
  }
  if (className) {
    classes += ` ${className}`
  }
  return (
    <button
      type="button"
      className={classes}
      data-part="button"
      data-variant={variant}
      {...rest}
      onClick={(event) => {
        playClickBounce(event.currentTarget)
        onClick?.(event)
      }}
    >
      {children}
    </button>
  )
}

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  wide?: boolean
}

export function TextField({ className, wide, ...rest }: TextFieldProps) {
  let classes = 'ui-text-field'
  if (wide) {
    classes += ' wide'
  }
  if (className) {
    classes += ` ${className}`
  }
  return <input className={classes} data-part="text-field" {...rest} />
}

export function TextArea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>): ReactNode {
  let classes = 'ui-text-field'
  if (className) {
    classes += ` ${className}`
  }
  return <textarea className={classes} data-part="text-field" {...rest} />
}

interface SwitchProps {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
}

export function Switch({ checked, onChange, label, disabled }: SwitchProps) {
  let checkedValue = 'false'
  if (checked) {
    checkedValue = 'true'
  }
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-part="switch"
      data-checked={checkedValue}
      className={'ui-switch' + (checked ? ' on' : '')}
      disabled={disabled}
      onClick={() => {
        if (!disabled) {
          onChange(!checked)
        }
      }}
    >
      <span className="ui-switch-knob" />
    </button>
  )
}

interface PopUpButtonProps extends SelectHTMLAttributes<HTMLSelectElement> {
  children?: ReactNode
}

export function PopUpButton({ className, children, ...rest }: PopUpButtonProps) {
  let classes = 'ui-popup'
  if (className) {
    classes += ` ${className}`
  }
  return (
    <span className={classes}>
      <select className="ui-popup-select" data-part="select" {...rest}>
        {children}
      </select>
      <span className="ui-popup-icon">
        <Icon name="chevronDown" size={12} />
      </span>
    </span>
  )
}

interface ChipProps {
  children: ReactNode
  onClick?: () => void
  title?: string
}

export function Chip({ children, onClick, title }: ChipProps) {
  return (
    <button
      type="button"
      className="ui-chip"
      data-part="chip"
      title={title}
      onClick={(event) => {
        playClickBounce(event.currentTarget)
        onClick?.()
      }}
    >
      {children}
    </button>
  )
}

export function SectionHeader({ children }: { children: ReactNode }) {
  return <div className="ui-section-header">{children}</div>
}

export function FormGroup({ children }: { children: ReactNode }) {
  return <div className="ui-form-group" data-part="form-group">{children}</div>
}

export function FormRow({ label, children, sub }: { label: ReactNode; children?: ReactNode; sub?: string }) {
  return (
    <div className="ui-form-row">
      <div className="ui-form-row-label">
        <span>{label}</span>
        {sub ? <span className="ui-form-row-sub">{sub}</span> : null}
      </div>
      {children ? <div className="ui-form-row-control">{children}</div> : null}
    </div>
  )
}

interface ProgressBarProps {
  percent: number
  paused?: boolean
  indeterminate?: boolean
  label?: string
}

export function ProgressBar({ percent, paused, indeterminate, label }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, percent))
  let classes = 'ui-progress-bar'
  if (paused) {
    classes += ' paused'
  }
  if (indeterminate) {
    classes += ' indeterminate'
  }
  return (
    <div
      className={classes}
      data-part="progress-bar"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : Math.round(clamped)}
      aria-label={label}
    >
      <div className="ui-progress-bar-fill" style={indeterminate ? undefined : { transform: `translateX(${clamped - 100}%)` }} />
    </div>
  )
}

export function ProgressRing({ percent, size = 28 }: { percent: number; size?: number }) {
  const radius = (size - 4) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(100, percent))
  const offset = circumference - (clamped / 100) * circumference
  return (
    <svg className="ui-progress-ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--fill-2)" strokeWidth="2" />
      <circle
        className="ui-progress-ring-fill"
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
      />
    </svg>
  )
}

export function Keycap({ children }: { children: ReactNode }) {
  return <span className="ui-keycap" data-part="keycap">{children}</span>
}

export interface EmojiOption {
  emoji: string
  name: string
}

interface EmojiPickerProps {
  value: string
  options: readonly EmojiOption[]
  onChange: (emoji: string) => void
  label: string
  allowCustom: boolean
  onShowAll: () => Promise<boolean>
}

export async function showEmojiPanel(): Promise<boolean> {
  const result = (await invokeOrThrow('profiles.showEmojiPanel')) as { shown?: boolean }
  return Boolean(result?.shown)
}

const EMOJI_COLUMNS = 8

export function EmojiPicker({ value, options, onChange, label, allowCustom, onShowAll }: EmojiPickerProps) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [position, setPosition] = useState({ top: 0, left: 0 })
  const [customValue, setCustomValue] = useState('')
  const [error, setError] = useState('')
  const rootRef = useRef<HTMLDivElement | null>(null)
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([])
  const customInputRef = useRef<HTMLInputElement | null>(null)
  const showAllButtonRef = useRef<HTMLButtonElement | null>(null)
  const suggestedLabelId = useId()

  useEffect(() => {
    if (!open) {
      return
    }
    const cell = cellRefs.current[activeIndex]
    if (cell) {
      cell.focus()
    }
  }, [open, activeIndex])

  useEffect(() => {
    if (!open) {
      return
    }
    const handleMouseDown = (event: MouseEvent) => {
      const root = rootRef.current
      if (root && root.contains(event.target as Node)) {
        return
      }
      setOpen(false)
    }
    window.addEventListener('mousedown', handleMouseDown)
    return () => {
      window.removeEventListener('mousedown', handleMouseDown)
    }
  }, [open])

  const closeAndFocus = () => {
    setOpen(false)
    buttonRef.current?.focus()
  }

  const openPicker = () => {
    const rect = buttonRef.current?.getBoundingClientRect()
    if (!rect) {
      return
    }
    setPosition({ top: rect.bottom + 4, left: rect.left })
    let selectedIndex = options.findIndex((option) => option.emoji === value)
    if (selectedIndex < 0) {
      selectedIndex = 0
    }
    setActiveIndex(selectedIndex)
    setCustomValue('')
    setError('')
    setOpen(true)
  }

  const toggle = () => {
    if (open) {
      setOpen(false)
      return
    }
    openPicker()
  }

  const select = (emoji: string) => {
    onChange(emoji)
    setCustomValue('')
    setError('')
    closeAndFocus()
  }

  const moveFocus = (next: number) => {
    let index = next
    if (index < 0) {
      index = 0
    }
    if (index >= options.length) {
      index = options.length - 1
    }
    setActiveIndex(index)
  }

  const handleCellKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      moveFocus(index + 1)
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      moveFocus(index - 1)
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      moveFocus(index + EMOJI_COLUMNS)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      moveFocus(index - EMOJI_COLUMNS)
    } else if (event.key === 'Home') {
      event.preventDefault()
      moveFocus(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      moveFocus(options.length - 1)
    }
  }

  const handleDialogKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      closeAndFocus()
      return
    }
    if (event.key !== 'Tab') {
      return
    }
    const focusable: (HTMLButtonElement | HTMLInputElement)[] = []
    const activeCell = cellRefs.current[activeIndex]
    if (activeCell) {
      focusable.push(activeCell)
    }
    if (customInputRef.current) {
      focusable.push(customInputRef.current)
    }
    if (showAllButtonRef.current) {
      focusable.push(showAllButtonRef.current)
    }
    if (focusable.length === 0) {
      return
    }
    const currentIndex = focusable.indexOf(document.activeElement as HTMLButtonElement | HTMLInputElement)
    if (event.shiftKey && currentIndex <= 0) {
      event.preventDefault()
      focusable[focusable.length - 1].focus()
      return
    }
    if (!event.shiftKey && currentIndex === focusable.length - 1) {
      event.preventDefault()
      focusable[0].focus()
    }
  }

  const handleCustomChange = (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.value
    setCustomValue(next)
    const nativeEvent = event.nativeEvent as InputEvent
    if (nativeEvent.isComposing) {
      return
    }
    if (!next) {
      setError('')
      return
    }
    const emoji = toSingleEmoji(next)
    if (!emoji) {
      setError(t('Choose a single emoji.'))
      event.target.select()
      return
    }
    select(emoji)
  }

  const handleCustomKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') {
      return
    }
    event.preventDefault()
    const emoji = toSingleEmoji(customValue)
    if (!emoji) {
      setError(t('Choose a single emoji.'))
      return
    }
    select(emoji)
  }

  const showAll = async () => {
    setError('')
    customInputRef.current?.focus()
    let shown = false
    try {
      shown = await onShowAll()
    } catch {
      shown = false
    }
    if (!shown) {
      customInputRef.current?.focus()
      setError(t('Emoji picker is not available. Type or paste an emoji.'))
    }
  }

  let customFooter: ReactNode = null
  if (allowCustom) {
    customFooter = (
      <div className="ui-emoji-footer">
        <div className="ui-emoji-custom">
          <input
            ref={customInputRef}
            type="text"
            className="ui-emoji-input"
            aria-label={t('Custom emoji')}
            placeholder={t('Type an emoji')}
            value={customValue}
            onChange={handleCustomChange}
            onKeyDown={handleCustomKeyDown}
          />
          <button
            ref={showAllButtonRef}
            type="button"
            className="ui-emoji-show-all"
            title={t('Open Emoji & Symbols')}
            onClick={() => void showAll()}
          >
            {t('Show all emoji')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="ui-emoji" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="ui-emoji-button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        title={t('Choose emoji')}
        onClick={toggle}
      >
        <span aria-hidden="true">{value}</span>
      </button>
      {open ? (
        <div
          className="ui-emoji-popover"
          style={{ top: position.top, left: position.left }}
          role="dialog"
          aria-label={t('Choose an emoji')}
          onKeyDown={handleDialogKeyDown}
        >
          <span className="ui-emoji-label" id={suggestedLabelId}>
            {t('Suggested')}
          </span>
          <div className="ui-emoji-grid" role="radiogroup" aria-labelledby={suggestedLabelId}>
            {options.map((option, index) => {
              let className = 'ui-emoji-cell'
              if (option.emoji === value) {
                className += ' selected'
              }
              let tabIndex = -1
              if (index === activeIndex) {
                tabIndex = 0
              }
              return (
                <button
                  key={option.emoji}
                  ref={(node) => {
                    cellRefs.current[index] = node
                  }}
                  type="button"
                  role="radio"
                  aria-checked={option.emoji === value}
                  aria-label={translate(currentLocale(), option.name)}
                  tabIndex={tabIndex}
                  className={className}
                  onClick={() => select(option.emoji)}
                  onKeyDown={(event) => handleCellKeyDown(event, index)}
                >
                  {option.emoji}
                </button>
              )
            })}
          </div>
          {customFooter}
          <div className="ui-emoji-error" aria-live="polite">
            {error}
          </div>
        </div>
      ) : null}
    </div>
  )
}

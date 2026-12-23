import { useSyncExternalStore } from 'react'
import {
  X,
  CircleX,
  CircleCheck,
  CircleAlert,
  Check,
  Plus,
  Minus,
  CirclePlus,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  ArrowLeftRight,
  ArrowUpRight,
  RotateCw,
  RotateCcw,
  RefreshCw,
  Home,
  House,
  Globe,
  Compass,
  Search,
  Folder,
  FolderOpen,
  FolderSearch,
  Settings,
  SlidersHorizontal,
  Download,
  Upload,
  CloudDownload,
  Puzzle,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  PictureInPicture2,
  PanelRight,
  PanelLeft,
  PanelLeftClose,
  PanelRightClose,
  PanelLeftOpen,
  PanelRightOpen,
  Sidebar,
  TriangleAlert,
  CircleHelp,
  Info,
  File,
  Star,
  Pin,
  PinOff,
  Bookmark,
  BookOpen,
  Copy,
  Clipboard,
  Trash2,
  Pencil,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Sun,
  Moon,
  Monitor,
  Clock,
  History,
  List,
  Grid2x2,
  LogIn,
  LogOut,
  ExternalLink,
  Link,
  Share,
  Bell,
  BellOff,
  User,
  Users,
  Image,
  Music,
  Video,
  Camera,
  Ellipsis,
  EllipsisVertical,
  Maximize2,
  Minimize2,
  Square,
  Circle,
  Dot,
  Keyboard,
  Shield,
  ShieldCheck,
  Key,
  Tag,
  Layers,
  Boxes,
  Box,
  Archive,
  Inbox,
  Mail,
  MessageSquare,
  Smile
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { DEFAULT_ICONS, ICON_COMPONENTS, type IconKey } from '@/shared/common/icons'

const COMPONENTS: Record<string, LucideIcon> = {
  X,
  CircleX,
  CircleCheck,
  CircleAlert,
  Check,
  Plus,
  Minus,
  CirclePlus,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  ArrowLeftRight,
  ArrowUpRight,
  RotateCw,
  RotateCcw,
  RefreshCw,
  Home,
  House,
  Globe,
  Compass,
  Search,
  Folder,
  FolderOpen,
  FolderSearch,
  Settings,
  SlidersHorizontal,
  Download,
  Upload,
  CloudDownload,
  Puzzle,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  PictureInPicture2,
  PanelRight,
  PanelLeft,
  PanelLeftClose,
  PanelRightClose,
  PanelLeftOpen,
  PanelRightOpen,
  Sidebar,
  TriangleAlert,
  CircleHelp,
  Info,
  File,
  Star,
  Pin,
  PinOff,
  Bookmark,
  BookOpen,
  Copy,
  Clipboard,
  Trash2,
  Pencil,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Sun,
  Moon,
  Monitor,
  Clock,
  History,
  List,
  Grid2x2,
  LogIn,
  LogOut,
  ExternalLink,
  Link,
  Share,
  Bell,
  BellOff,
  User,
  Users,
  Image,
  Music,
  Video,
  Camera,
  Ellipsis,
  EllipsisVertical,
  Maximize2,
  Minimize2,
  Square,
  Circle,
  Dot,
  Keyboard,
  Shield,
  ShieldCheck,
  Key,
  Tag,
  Layers,
  Boxes,
  Box,
  Archive,
  Inbox,
  Mail,
  MessageSquare,
  Smile,
}

const ICONS_BY_ID: Record<string, LucideIcon> = {}
for (const [id, componentName] of Object.entries(ICON_COMPONENTS)) {
  ICONS_BY_ID[id] = COMPONENTS[componentName]
}

let overrides: Record<string, string> = {}
let snapshot = 0
const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): number {
  return snapshot
}

export function setThemeIcons(next: Record<string, string>): void {
  const keys = Object.keys(next)
  const sameKeys = keys.length === Object.keys(overrides).length
  if (sameKeys && keys.every((key) => overrides[key] === next[key])) {
    return
  }
  overrides = { ...next }
  snapshot += 1
  for (const listener of [...listeners]) {
    listener()
  }
}

export type IconName = IconKey

interface Props {
  name: IconName
  size?: number
  className?: string
}

function resolveIcon(name: IconName): LucideIcon {
  const override = overrides[name]
  if (override !== undefined) {
    const found = ICONS_BY_ID[override]
    if (found) {
      return found
    }
  }
  const fallback = ICONS_BY_ID[DEFAULT_ICONS[name]]
  if (fallback) {
    return fallback
  }
  return COMPONENTS.X
}

export function Icon({ name, size = 16, className }: Props) {
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const Component = resolveIcon(name)
  return (
    <Component
      size={size}
      strokeWidth={1.75}
      style={{ strokeWidth: 'var(--icon-stroke-width)' }}
      className={className}
      aria-hidden="true"
    />
  )
}

import { Anchor, Cat, Clapperboard, Flame, Ghost, Leaf, Moon, Rocket, type LucideIcon } from 'lucide-react'

export const AVATARS: Record<string, { label: string; icon: LucideIcon; color: string }> = {
  ember: { label: 'Flame', icon: Flame, color: '#a8323a' },
  tide: { label: 'Anchor', icon: Anchor, color: '#24607a' },
  moss: { label: 'Leaf', icon: Leaf, color: '#47693b' },
  dusk: { label: 'Moon', icon: Moon, color: '#584a86' },
  amber: { label: 'Cat', icon: Cat, color: '#99611d' },
  slate: { label: 'Ghost', icon: Ghost, color: '#50555f' },
  orbit: { label: 'Rocket', icon: Rocket, color: '#345096' },
  reel: { label: 'Clapperboard', icon: Clapperboard, color: '#8a3d67' },
}

/** Decorative: the profile name always appears next to it or as the control's label. */
export function Avatar({ avatar, className = 'size-9' }: { avatar: string; className?: string }) {
  const { icon: Icon, color } = AVATARS[avatar] ?? AVATARS.ember
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-md ${className}`}
      style={{ backgroundColor: color }}
    >
      <Icon className="size-1/2" strokeWidth={1.75} />
    </span>
  )
}

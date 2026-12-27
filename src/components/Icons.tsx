interface P {
  className?: string
}

function Svg({ className, children }: P & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ?? 'h-4 w-4'}
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

export const IconCheck = (p: P) => (
  <Svg {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
)
export const IconArrowRight = (p: P) => (
  <Svg {...p}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Svg>
)
export const IconInbox = (p: P) => (
  <Svg {...p}>
    <path d="M4 13l2-7h12l2 7M4 13v5h16v-5M4 13h5l1 2h4l1-2h5" />
  </Svg>
)
export const IconX = (p: P) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
)
export const IconFlag = (p: P) => (
  <Svg {...p}>
    <path d="M6 21V4M6 4.5c4-2.5 8 2.5 12.5 0v9c-4.5 2.5-8.5-2.5-12.5 0" />
  </Svg>
)
export const IconChevronLeft = (p: P) => (
  <Svg {...p}>
    <path d="M15 6l-6 6 6 6" />
  </Svg>
)
export const IconChevronRight = (p: P) => (
  <Svg {...p}>
    <path d="M9 6l6 6-6 6" />
  </Svg>
)
export const IconFlame = (p: P) => (
  <svg viewBox="0 0 24 24" className={p.className ?? 'h-5 w-5'} aria-hidden="true">
    <path
      d="M12 2c1 3.5-1 5-2.5 7C8 11 7 12.5 7 15a5 5 0 0010 0c0-2-1-3.3-2-4.5.2 1.5-.3 2.5-1.2 3 .5-3-.3-6.5-1.8-11.5z"
      fill="currentColor"
    />
  </svg>
)
/** 안쪽이 밝은 불꽃. 연속 출석을 눈에 띄게 보여 줄 때 쓴다 */
export const IconBlaze = ({ className, core }: P & { core: string }) => (
  <svg viewBox="4 1 16 21" className={className} aria-hidden="true">
    <path
      d="M12.600 1.500c.9 3.700-1.300 5.300-3 7.700C8 11.300 5 13 5 16a7 6.200 0 0014 0c0-3-1.600-5-3.300-6.800.2 1.700-.2 2.700-1.100 3.300.3-3.800.2-7.700-2-11z"
      fill="currentColor"
    />
    <path
      d="M12 12.500c.4 1.700-2.900 2.900-2.900 5.500a2.900 2.900 0 005.800 0c0-2.400-1.900-3.300-2.900-5.500z"
      fill={core}
    />
  </svg>
)
export const IconRepeat = (p: P) => (
  <Svg {...p}>
    <path d="M17 3l3.5 3.5L17 10M20 6.500H8a4 4 0 00-4 4v1M7 21l-3.500-3.500L7 14M4 17.500h12a4 4 0 004-4v-1" />
  </Svg>
)
export const IconShield = (p: P) => (
  <svg viewBox="0 0 24 24" className={p.className ?? 'h-4 w-4'} aria-hidden="true">
    <path d="M12 2.500l8 3v6c0 5-3.400 8.500-8 10-4.600-1.500-8-5-8-10v-6z" fill="currentColor" />
  </svg>
)
export const IconStar = ({ className, hollow }: P & { hollow?: boolean }) => (
  <svg viewBox="0 0 24 24" className={className ?? 'h-4 w-4'} aria-hidden="true">
    <path
      d="M12 3.200l2.700 5.600 6.100.8-4.500 4.200 1.100 6.100L12 16.900l-5.400 3 1.100-6.100-4.500-4.200 6.100-.8z"
      fill={hollow ? 'none' : 'currentColor'}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
  </svg>
)
export const IconPlus = (p: P) => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
)
export const IconCalendar = (p: P) => (
  <Svg {...p}>
    <path d="M4 6h16v14H4zM4 10.500h16M8 3v4M16 3v4" />
  </Svg>
)
export const IconTrash = (p: P) => (
  <Svg {...p}>
    <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
  </Svg>
)
export const IconChevronDown = (p: P) => (
  <Svg {...p}>
    <path d="M6 9l6 6 6-6" />
  </Svg>
)
export const IconTarget = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="12" cy="12" r="0.5" />
  </Svg>
)

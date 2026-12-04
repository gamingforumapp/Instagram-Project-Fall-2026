const SIZES = {
  sm: 'h-6 w-6 text-[10px]',
  md: 'h-8 w-8 text-xs',
} as const

/**
 * A profile picture, or the first letter of the name when there is none.
 * The name is always shown next to it, so the image has no alt text.
 */
export function Avatar({
  url,
  name,
  size = 'sm',
}: {
  url: string | null | undefined
  name: string
  size?: keyof typeof SIZES
}) {
  const className = `${SIZES[size]} shrink-0 rounded-full`

  if (url) {
    // A full URL: an OAuth picture or an uploaded avatar. next/image would
    // need every host added to next.config.ts.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className={`${className} object-cover`} />
  }

  return (
    <span
      aria-hidden="true"
      className={`${className} flex items-center justify-center bg-[#211b12] font-semibold text-[#e9c980]`}
    >
      {(name.replace(/^@/, '')[0] ?? '?').toUpperCase()}
    </span>
  )
}

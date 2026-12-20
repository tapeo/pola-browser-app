export interface EssentialsOverflow {
  left: boolean
  right: boolean
}

export function essentialsOverflow(scrollLeft: number, clientWidth: number, scrollWidth: number): EssentialsOverflow {
  if (scrollWidth <= clientWidth + 1) {
    return { left: false, right: false }
  }
  const max = scrollWidth - clientWidth
  return {
    left: scrollLeft > 1,
    right: scrollLeft < max - 1
  }
}

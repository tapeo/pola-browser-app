import { randomInt } from 'node:crypto'

const LOWER = 'abcdefghijkmnopqrstuvwxyz'
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const DIGITS = '23456789'
const SYMBOLS = '!@#$%^&*-_=+'
const ALL = LOWER + UPPER + DIGITS + SYMBOLS

function pick(chars: string): string {
  return chars[randomInt(0, chars.length)]
}

export function generatePassword(length = 20): string {
  const size = Math.max(12, Math.floor(length))
  const result: string[] = [pick(LOWER), pick(UPPER), pick(DIGITS), pick(SYMBOLS)]
  while (result.length < size) {
    result.push(pick(ALL))
  }
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = randomInt(0, index + 1)
    const current = result[index]
    result[index] = result[swap]
    result[swap] = current
  }
  return result.join('')
}

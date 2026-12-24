export interface PasswordCandidate {
  value: string
  autocomplete: string
}

export function passwordToSave<T extends PasswordCandidate>(inputs: readonly T[]): T | null {
  const filled = inputs.filter((input) => input.value.length > 0)
  const chosen = filled.find((input) => input.autocomplete.toLowerCase().includes('new-password'))
  return chosen ?? filled[filled.length - 1] ?? null
}

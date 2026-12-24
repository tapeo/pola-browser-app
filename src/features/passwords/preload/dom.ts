let cachedInputs: HTMLInputElement[] | null = null

function collectInputs(root: ParentNode, found: HTMLInputElement[]): void {
  for (const element of Array.from(root.querySelectorAll('*'))) {
    if (element instanceof HTMLInputElement) {
      found.push(element)
    }
    if (element.shadowRoot) {
      collectInputs(element.shadowRoot, found)
    }
  }
}

export function forgetInputs(): void {
  cachedInputs = null
}

export function allInputs(): HTMLInputElement[] {
  if (cachedInputs) {
    return cachedInputs
  }
  const found: HTMLInputElement[] = []
  collectInputs(document, found)
  cachedInputs = found
  queueMicrotask(forgetInputs)
  return found
}

export function closestForm(element: Element): HTMLFormElement | null {
  let current: Element | null = element
  while (current) {
    const form: HTMLFormElement | null = current.closest('form')
    if (form) {
      return form
    }
    const root = current.getRootNode()
    if (!(root instanceof ShadowRoot)) {
      return null
    }
    current = root.host
  }
  return null
}

export function inputsIn(form: HTMLFormElement | null): HTMLInputElement[] {
  if (!form) {
    return allInputs()
  }
  return allInputs().filter((input) => closestForm(input) === form)
}

export function comesBefore(first: HTMLInputElement, second: HTMLInputElement): boolean {
  const inputs = allInputs()
  return inputs.indexOf(first) < inputs.indexOf(second)
}

export function deepActiveElement(): Element | null {
  let active = document.activeElement
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement
  }
  return active
}

export function eventOrigin(event: Event): EventTarget | null {
  return event.composedPath()[0] ?? null
}

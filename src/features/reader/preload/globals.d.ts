declare module '@mozilla/readability/Readability-readerable.js' {
  const isProbablyReaderable: typeof import('@mozilla/readability').isProbablyReaderable
  export default isProbablyReaderable
}

declare module '@mozilla/readability/Readability.js' {
  const Readability: typeof import('@mozilla/readability').Readability
  export default Readability
}

interface Window {
  polaReader?: import('../shared/types').ReaderViewApi
}

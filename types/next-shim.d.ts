declare module 'next/server' {
  export { NextRequest } from 'next/dist/server/web/spec-extension/request'
  export { NextResponse } from 'next/dist/server/web/spec-extension/response'
}

declare module 'next/server.js' {
  export { NextRequest } from 'next/dist/server/web/spec-extension/request'
  export { NextResponse } from 'next/dist/server/web/spec-extension/response'
}

declare module 'next' {
  import type { Metadata as NextMetadata, Viewport as NextViewport } from 'next/types'
  export type Metadata = NextMetadata | any
  export type Viewport = NextViewport | any
}

declare module 'next/types.js' {
  export type ResolvingMetadata = any
  export type ResolvingViewport = any
}

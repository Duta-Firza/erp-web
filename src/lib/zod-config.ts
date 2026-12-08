import { z } from 'zod'

/*
 * zod's JIT compiles object parsers with `new Function`, after probing whether `eval` is allowed.
 * The CSP (`script-src 'self'`, OPS-05) forbids it, and the browser reports even the caught probe as
 * a violation. jitless mode skips both: parsing stays correct, just a little slower, which forms do
 * not notice. Imported first in `main.tsx`, before any schema parses.
 */
z.config({ jitless: true })

import { renderToString } from 'react-dom/server'
import { expect, test } from 'vitest'
import { App } from './App'

test('megjelenik a cím és a verziószám', () => {
  const html = renderToString(<App />)
  expect(html).toContain('Edzésnapló')
  expect(html).toContain(__APP_VERSION__)
})

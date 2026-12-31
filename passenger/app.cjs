// Passenger handles routing. Keep credentials outside the application root.
const path = require('node:path')
process.loadEnvFile(path.join(__dirname, '..', '.env'))
import('../hosted.mjs').catch(() => {
  console.error('RalphX startup failed. Check gateway dependencies and private configuration.')
  process.exit(1)
})

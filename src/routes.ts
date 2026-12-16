// GitHub Pages normalizes directory requests to trailing slashes. Vite's
// development server also accepts the slashless path and explicit index.
const dashboardRoute = /\/dashboard(?:\/index\.html|\/)?$/

export function gameLink(path: string) {
  return dashboardRoute.test(path) ? path.replace(dashboardRoute, '/play/') : '#'
}

export function isDashboard(path: string, hash: string) {
  return dashboardRoute.test(path) || hash === '#dashboard'
}

const DEFAULT_FP_SIGNALS = {
  ip:          true,
  browser:     true,
  os:          true,
  deviceType:  true,
  screen:      true,
  timezone:    true,
  language:    true,
  hardware:    false,
  connection:  false,
  canvas:      true,
  webgl:       false,
  cookies:     false,
  doNotTrack:  false,
  userAgent:   false,
}

/** Column headers for CSV fingerprint fields (`{ key, label }[]`). */
export function fpColumns(signals = DEFAULT_FP_SIGNALS) {
  const cols = []
  const add  = (key, label) => cols.push({ key, label: `FP: ${label}` })

  if (signals.ip) {
    add('ip',          'IP Address')
    add('city',        'City')
    add('region',      'Region')
    add('country',     'Country')
    add('countryCode', 'Country Code')
    add('isp',         'ISP / Org')
    add('latitude',    'Latitude')
    add('longitude',   'Longitude')
  }
  if (signals.browser) {
    add('browserName',    'Browser')
    add('browserVersion', 'Browser Version')
  }
  if (signals.os)          add('os',           'Operating System')
  if (signals.deviceType)  add('deviceType',   'Device Type')
  if (signals.screen) {
    add('screenW',    'Screen Width')
    add('screenH',    'Screen Height')
    add('colorDepth', 'Color Depth')
    add('viewportW',  'Viewport Width')
    add('viewportH',  'Viewport Height')
  }
  if (signals.timezone)    add('timezone',      'Timezone')
  if (signals.language)    add('language',      'Language')
  if (signals.hardware) {
    add('cpuCores',    'CPU Cores')
    add('deviceMemGB', 'Device Memory (GB)')
    add('touchPoints', 'Touch Points')
  }
  if (signals.connection) {
    add('connType',     'Connection Type')
    add('connDownlink', 'Downlink (Mbps)')
  }
  if (signals.canvas)      add('canvasHash',    'Canvas Fingerprint Hash')
  if (signals.webgl) {
    add('webglRenderer', 'WebGL Renderer')
    add('webglVendor',   'WebGL Vendor')
  }
  if (signals.cookies)     add('cookiesEnabled','Cookies Enabled')
  if (signals.doNotTrack)  add('doNotTrack',    'Do Not Track')
  if (signals.userAgent)   add('userAgent',     'User Agent String')

  add('fpCollectedAt', 'FP Collected At')

  return cols
}

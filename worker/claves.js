// Crea la clave para firmar los avisos y la guarda en .dev.vars (no se sube a git).
// Si se cambia la clave, todos los usuarios tienen que volver a activar los avisos.
import { writeFileSync } from 'node:fs'

const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign'])
const { x, y, d } = await crypto.subtle.exportKey('jwk', par.privateKey)
// wx: si ya hay una clave, da error en vez de machacarla
writeFileSync('.dev.vars', `VAPID=${x}.${y}.${d}\n`, { flag: 'wx' })
console.log('Clave guardada en .dev.vars')

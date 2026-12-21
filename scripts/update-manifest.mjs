#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const ENVELOPE_FORMAT = 'pola-update-envelope-v1'
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex')
const ED25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex')
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function fail(message) {
  console.error(`update-manifest: ${message}`)
  process.exit(1)
}

function parseArgs(argv) {
  const options = {}
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index]
    if (!token.startsWith('--')) {
      fail(`unexpected argument: ${token}`)
    }
    const equals = token.indexOf('=')
    if (equals > 2) {
      options[token.slice(2, equals)] = token.slice(equals + 1)
      continue
    }
    const name = token.slice(2)
    const next = argv[index + 1]
    if (next === undefined || next.startsWith('--')) {
      options[name] = true
      continue
    }
    options[name] = next
    index += 1
  }
  return options
}

function readValue(value, envName) {
  const raw = value ?? process.env[envName]
  if (!raw || raw === true) {
    return ''
  }
  const text = String(raw).trim()
  if (text.includes('-----BEGIN')) {
    return text
  }
  try {
    if (fs.existsSync(text) && fs.statSync(text).isFile()) {
      return fs.readFileSync(text, 'utf8').trim()
    }
  } catch {
    // treat as inline value
  }
  return text
}

function loadPublicKey(raw) {
  const text = readValue(raw, 'POLA_UPDATE_PUBLIC_KEY')
  if (!text) {
    fail('missing public key (--public-key or POLA_UPDATE_PUBLIC_KEY)')
  }
  if (text.includes('-----BEGIN')) {
    return createPublicKey(text)
  }
  const der = Buffer.from(text, 'base64')
  if (der.length === 32) {
    return createPublicKey({ key: Buffer.concat([ED25519_SPKI_PREFIX, der]), format: 'der', type: 'spki' })
  }
  return createPublicKey(text)
}

function loadPrivateKey(raw) {
  const text = readValue(raw, 'POLA_UPDATE_SIGNING_KEY')
  if (!text) {
    fail('missing private key (--key or POLA_UPDATE_SIGNING_KEY)')
  }
  if (text.includes('-----BEGIN')) {
    return createPrivateKey(text)
  }
  const der = Buffer.from(text, 'base64')
  if (der.length === 32) {
    return createPrivateKey({ key: Buffer.concat([ED25519_PKCS8_PREFIX, der]), format: 'der', type: 'pkcs8' })
  }
  return createPrivateKey(text)
}

function rawPublicKeyBase64(keyObject) {
  const der = keyObject.export({ format: 'der', type: 'spki' })
  return Buffer.from(der).subarray(-32).toString('base64')
}

function sha256File(filePath) {
  const hash = createHash('sha256')
  const bytes = fs.readFileSync(filePath)
  hash.update(bytes)
  return { sha256: hash.digest('hex'), size: bytes.length }
}

function commandKeygen(options) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const privatePem = privateKey.export({ format: 'pem', type: 'pkcs8' })
  const publicRaw = rawPublicKeyBase64(publicKey)
  if (typeof options.out === 'string') {
    const outDir = path.resolve(options.out)
    fs.mkdirSync(outDir, { recursive: true })
    const privatePath = path.join(outDir, 'update-private.pem')
    const publicPath = path.join(outDir, 'update-public.key')
    fs.writeFileSync(privatePath, privatePem, { mode: 0o600 })
    fs.writeFileSync(publicPath, `${publicRaw}\n`, 'utf8')
    console.log(`private key: ${privatePath}`)
    console.log(`public key: ${publicPath}`)
  }
  console.log(`POLA_UPDATE_PUBLIC_KEY=${publicRaw}`)
}

function commandSign(options) {
  if (typeof options.input !== 'string') {
    fail('missing --input <payload.json>')
  }
  const inputPath = path.resolve(options.input)
  let payload
  try {
    payload = JSON.parse(fs.readFileSync(inputPath, 'utf8'))
  } catch (error) {
    fail(`cannot read payload: ${error instanceof Error ? error.message : String(error)}`)
  }
  const artifactOption = typeof options.artifact === 'string' ? options.artifact : options.zip
  if (typeof artifactOption === 'string') {
    const artifactPath = path.resolve(artifactOption)
    if (!fs.existsSync(artifactPath)) {
      fail(`artifact not found: ${artifactPath}`)
    }
    const artifact = payload.artifact && typeof payload.artifact === 'object' ? payload.artifact : {}
    const { sha256, size } = sha256File(artifactPath)
    artifact.sha256 = sha256
    artifact.size = size
    if (typeof options.url === 'string') {
      artifact.url = options.url
    }
    payload.artifact = artifact
  }
  if (typeof options.url === 'string' && payload.artifact) {
    payload.artifact.url = options.url
  }
  if (typeof options.dmg === 'string') {
    const dmgPath = path.resolve(options.dmg)
    if (!fs.existsSync(dmgPath)) {
      fail(`dmg not found: ${dmgPath}`)
    }
    const { sha256, size } = sha256File(dmgPath)
    payload.dmg = {
      ...(payload.dmg && typeof payload.dmg === 'object' ? payload.dmg : {}),
      sha256,
      size
    }
    if (typeof options['dmg-url'] === 'string') {
      payload.dmg.url = options['dmg-url']
    }
  } else if (typeof options['dmg-url'] === 'string' && payload.dmg) {
    payload.dmg.url = options['dmg-url']
  }
  if (payload.dmg && (!payload.dmg.url || !payload.dmg.sha256 || !payload.dmg.size)) {
    fail('payload.dmg needs url, sha256 and size (pass --dmg and --dmg-url or fill the input file)')
  }
  if (!payload.artifact || !payload.artifact.url || !payload.artifact.sha256 || !payload.artifact.size) {
    fail('payload.artifact needs url, sha256 and size (pass --artifact/--zip and --url or fill the input file)')
  }
  const privateKey = loadPrivateKey(options.key)
  const payloadBytes = Buffer.from(`${JSON.stringify(payload, null, 2)}\n`, 'utf8')
  const signature = sign(null, payloadBytes, privateKey).toString('base64')
  const envelope = {
    format: ENVELOPE_FORMAT,
    payload: payloadBytes.toString('base64'),
    signature
  }
  const outPath = path.resolve(typeof options.out === 'string' ? options.out : path.join(ROOT, 'latest.json'))
  fs.writeFileSync(outPath, `${JSON.stringify(envelope, null, 2)}\n`, 'utf8')
  console.log(`wrote ${outPath} for Pola ${payload.version}`)
}

function commandVerify(options) {
  if (typeof options.input !== 'string') {
    fail('missing --input <latest.json>')
  }
  const inputPath = path.resolve(options.input)
  let envelope
  try {
    envelope = JSON.parse(fs.readFileSync(inputPath, 'utf8'))
  } catch (error) {
    fail(`cannot read envelope: ${error instanceof Error ? error.message : String(error)}`)
  }
  if (!envelope || envelope.format !== ENVELOPE_FORMAT || typeof envelope.payload !== 'string' || typeof envelope.signature !== 'string') {
    fail('not a Pola update envelope')
  }
  const payloadBytes = Buffer.from(envelope.payload, 'base64')
  const signatureBytes = Buffer.from(envelope.signature, 'base64')
  const publicKey = loadPublicKey(options['public-key'])
  if (!verify(null, payloadBytes, publicKey, signatureBytes)) {
    fail('signature is not valid')
  }
  let payload
  try {
    payload = JSON.parse(payloadBytes.toString('utf8'))
  } catch {
    fail('payload is not valid JSON')
  }
  console.log(`ok: Pola ${payload.version} (build ${payload.buildVersion})`)
  if (payload.artifact) {
    console.log(`artifact: ${payload.artifact.url}`)
    console.log(`sha256: ${payload.artifact.sha256} (${payload.artifact.size} bytes)`)
  }
}

const [command, ...rest] = process.argv.slice(2)
const options = parseArgs(rest)

if (command === 'keygen') {
  commandKeygen(options)
} else if (command === 'sign') {
  commandSign(options)
} else if (command === 'verify') {
  commandVerify(options)
} else {
  console.log(`Usage:
  node scripts/update-manifest.mjs keygen [--out <dir>]
  node scripts/update-manifest.mjs sign --input <payload.json> [--artifact <file>|--zip <zip>] [--url <artifactUrl>] [--dmg <dmg>] [--dmg-url <dmgUrl>] [--key <private.pem|base64>] [--out <latest.json>]
  node scripts/update-manifest.mjs verify --input <latest.json> [--public-key <public.key|base64>]`)
  if (command && command !== '--help' && command !== 'help') {
    process.exit(1)
  }
}

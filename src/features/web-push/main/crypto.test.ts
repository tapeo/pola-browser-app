import { describe, expect, it } from 'vitest'
import {
  decryptAes128gcm,
  decryptPushData,
  encryptAes128gcm,
  fromBase64Url,
  generatePushKeys,
  toBase64Url,
  type PushKeys
} from './crypto'

// RFC 8291, appendix A.
const RFC = {
  plaintext: 'When I grow up, I want to be a watermelon',
  authSecret: 'BTBZMqHH6r4Tts7J_aSIgg',
  uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  message:
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN'
}

function rfcKeys(): PushKeys {
  return {
    privateKey: fromBase64Url(RFC.uaPrivate),
    publicKey: fromBase64Url(RFC.uaPublic),
    auth: fromBase64Url(RFC.authSecret)
  }
}

describe('web push crypto', () => {
  it('decrypts the RFC 8291 example message', () => {
    expect(decryptAes128gcm(fromBase64Url(RFC.message), rfcKeys()).toString('utf8')).toBe(RFC.plaintext)
  })

  it('encrypts to the RFC 8291 example message', () => {
    const encrypted = encryptAes128gcm(Buffer.from(RFC.plaintext), fromBase64Url(RFC.uaPublic), fromBase64Url(RFC.authSecret), {
      salt: fromBase64Url(RFC.salt),
      senderPrivateKey: fromBase64Url(RFC.asPrivate)
    })
    expect(toBase64Url(encrypted)).toBe(RFC.message)
  })

  it('round trips random keys, binary data and several records', () => {
    const keys = generatePushKeys()
    for (const size of [0, 1, 100, 4079, 4080, 10000]) {
      const data = Buffer.alloc(size)
      for (let index = 0; index < size; index += 1) {
        data[index] = (index * 31 + 7) & 0xff
      }
      const message = encryptAes128gcm(data, keys.publicKey, keys.auth, { recordSize: 4096 })
      expect(decryptPushData(toBase64Url(message), { encoding: 'aes128gcm' }, keys).equals(data)).toBe(true)
    }
  })

  it('rejects tampered messages and wrong keys', () => {
    const keys = generatePushKeys()
    const message = encryptAes128gcm(Buffer.from('hello'), keys.publicKey, keys.auth)
    message[message.length - 1] ^= 1
    expect(() => decryptAes128gcm(message, keys)).toThrow()
    const other = generatePushKeys()
    const good = encryptAes128gcm(Buffer.from('hello'), keys.publicKey, keys.auth)
    expect(() => decryptAes128gcm(good, other)).toThrow()
    expect(() => decryptAes128gcm(Buffer.alloc(10), keys)).toThrow()
  })

  it('rejects unsupported encodings', () => {
    expect(() => decryptPushData('AAAA', { encoding: 'other' }, generatePushKeys())).toThrow()
    expect(() => decryptPushData('AAAA', { encoding: 'aesgcm' }, generatePushKeys())).toThrow()
  })
})

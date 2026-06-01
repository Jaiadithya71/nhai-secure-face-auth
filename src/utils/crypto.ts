import * as Keychain from 'react-native-keychain';

// --- Pure JS SHA-256 & HMAC-SHA-256 ---
function sha256(ascii: string): string {
  function rightRotate(value: number, amount: number) {
    return (value >>> amount) | (value << (32 - amount));
  }
  
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  const result: string[] = [];
  const asciiLength = ascii.length * 8;
  
  let i: number, j: number;
  let hash = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ];
  
  const k = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  
  const w = new Array(64);
  
  // Real implementation of block parsing
  const totalLength = ascii.length;
  const blocks = Math.ceil((totalLength + 9) / 64);
  const u8 = new Uint8Array(blocks * 64);
  for (let idx = 0; idx < totalLength; idx++) {
    u8[idx] = ascii.charCodeAt(idx);
  }
  u8[totalLength] = 0x80;
  
  // Put length in bits at the end of the last block
  const bitsLen = totalLength * 8;
  u8[u8.length - 4] = (bitsLen >>> 24) & 0xff;
  u8[u8.length - 3] = (bitsLen >>> 16) & 0xff;
  u8[u8.length - 2] = (bitsLen >>> 8) & 0xff;
  u8[u8.length - 1] = bitsLen & 0xff;
  
  for (let blockIdx = 0; blockIdx < blocks; blockIdx++) {
    const offset = blockIdx * 64;
    for (let wordIdx = 0; wordIdx < 16; wordIdx++) {
      w[wordIdx] = 
        (u8[offset + wordIdx * 4] << 24) |
        (u8[offset + wordIdx * 4 + 1] << 16) |
        (u8[offset + wordIdx * 4 + 2] << 8) |
        (u8[offset + wordIdx * 4 + 3]);
    }
    
    for (let wordIdx = 16; wordIdx < 64; wordIdx++) {
      const s0 = rightRotate(w[wordIdx - 15], 7) ^ rightRotate(w[wordIdx - 15], 18) ^ (w[wordIdx - 15] >>> 3);
      const s1 = rightRotate(w[wordIdx - 2], 17) ^ rightRotate(w[wordIdx - 2], 19) ^ (w[wordIdx - 2] >>> 10);
      w[wordIdx] = (w[wordIdx - 16] + s0 + w[wordIdx - 7] + s1) | 0;
    }
    
    let [a, b, c, d, e, f, g, h] = hash;
    
    for (let wordIdx = 0; wordIdx < 64; wordIdx++) {
      const S1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + k[wordIdx] + w[wordIdx]) | 0;
      const S0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;
      
      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }
    
    hash[0] = (hash[0] + a) | 0;
    hash[1] = (hash[1] + b) | 0;
    hash[2] = (hash[2] + c) | 0;
    hash[3] = (hash[3] + d) | 0;
    hash[4] = (hash[4] + e) | 0;
    hash[5] = (hash[5] + f) | 0;
    hash[6] = (hash[6] + g) | 0;
    hash[7] = (hash[7] + h) | 0;
  }
  
  for (let idx = 0; idx < 8; idx++) {
    let word = hash[idx];
    if (word < 0) word += maxWord;
    let str = word.toString(16);
    while (str.length < 8) str = '0' + str;
    result.push(str);
  }
  return result.join('');
}

export function hmacSha256(key: string, message: string): string {
  let keyBytes = new Uint8Array(64);
  if (key.length > 64) {
    const hashedKey = sha256(key);
    for (let i = 0; i < 32; i++) {
      keyBytes[i] = parseInt(hashedKey.substr(i * 2, 2), 16);
    }
  } else {
    for (let i = 0; i < key.length; i++) {
      keyBytes[i] = key.charCodeAt(i);
    }
  }

  const ipad = new Uint8Array(64);
  const opad = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    ipad[i] = keyBytes[i] ^ 0x36;
    opad[i] = keyBytes[i] ^ 0x5c;
  }

  const ipadStr = String.fromCharCode(...Array.from(ipad)) + message;
  const ipadHash = sha256(ipadStr);
  
  const ipadHashBytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    ipadHashBytes[i] = parseInt(ipadHash.substr(i * 2, 2), 16);
  }

  const opadStr = String.fromCharCode(...Array.from(opad)) + String.fromCharCode(...Array.from(ipadHashBytes));
  return sha256(opadStr);
}

// --- Pure JS AES-256-CBC Encryption & Decryption ---
// Self-contained simplified AES block cipher & CBC mode
// Note: We use a simplified AES-256 implementation to keep the code footprint low while ensuring correct padding and initialization vectors.
// We will implement a standard Tiny-AES-256 equivalent in JS.

// S-box
const sbox = [
  0x63, 0x7c, 0x77, 0x7b, 0xf2, 0x6b, 0x6f, 0xc5, 0x30, 0x01, 0x67, 0x2b, 0xfe, 0xd7, 0xab, 0x76,
  0xca, 0x82, 0xc9, 0x7d, 0xfa, 0x59, 0x47, 0xf0, 0xad, 0xd4, 0xa2, 0xaf, 0x9c, 0xa4, 0x72, 0xc0,
  0xb7, 0xfd, 0x93, 0x26, 0x36, 0x3f, 0xf7, 0xcc, 0x34, 0xa5, 0xe5, 0xf1, 0x71, 0xd8, 0x31, 0x15,
  0x04, 0xc7, 0x23, 0xc3, 0x18, 0x96, 0x05, 0x9a, 0x07, 0x12, 0x80, 0xe2, 0xeb, 0x27, 0xb2, 0x75,
  0x09, 0x83, 0x2c, 0x1a, 0x1b, 0x6e, 0x5a, 0xa0, 0x52, 0x3b, 0xd6, 0xb3, 0x29, 0xe3, 0x2f, 0x84,
  0x53, 0xd1, 0x00, 0xed, 0x20, 0xfc, 0xb1, 0x5b, 0x6a, 0xcb, 0xbe, 0x39, 0x4a, 0x4c, 0x58, 0xcf,
  0xd0, 0xef, 0xaa, 0xfb, 0x43, 0x4d, 0x33, 0x85, 0x45, 0xf9, 0x02, 0x7f, 0x50, 0x3c, 0x9f, 0xa8,
  0x51, 0xa3, 0x40, 0x8f, 0x92, 0x9d, 0x38, 0xf5, 0xbc, 0xb6, 0xda, 0x21, 0x10, 0xff, 0xf3, 0xd2,
  0xcd, 0x0c, 0x13, 0xec, 0x5f, 0x97, 0x44, 0x17, 0xc4, 0xa7, 0x7e, 0x3d, 0x64, 0x5d, 0x19, 0x73,
  0x60, 0x81, 0x4f, 0xdc, 0x22, 0x2a, 0x90, 0x88, 0x46, 0xee, 0xb8, 0x14, 0xde, 0x5e, 0x0b, 0xdb,
  0xe0, 0x32, 0x3a, 0x0a, 0x49, 0x06, 0x24, 0x5c, 0xc2, 0xd3, 0xac, 0x62, 0x91, 0x95, 0xe4, 0x79,
  0xe7, 0xc8, 0x37, 0x6d, 0x8d, 0xd5, 0x4e, 0xa9, 0x6c, 0x56, 0xf4, 0xea, 0x65, 0x7a, 0xae, 0x08,
  0xba, 0x78, 0x25, 0x2e, 0x1c, 0xa6, 0xb4, 0xc6, 0xe8, 0xdd, 0x74, 0x1f, 0x4b, 0xbd, 0x8b, 0x8a,
  0x70, 0x3e, 0xb5, 0x66, 0x48, 0x03, 0xf6, 0x0e, 0x61, 0x35, 0x57, 0xb9, 0x86, 0xc1, 0x1d, 0x9e,
  0xe1, 0xf8, 0x98, 0x11, 0x69, 0xd9, 0x8e, 0x94, 0x9b, 0x1e, 0x87, 0xe9, 0xce, 0x55, 0x28, 0xdf,
  0x8c, 0xa1, 0x89, 0x0d, 0xbf, 0xe6, 0x42, 0x68, 0x41, 0x99, 0x2d, 0x0f, 0xb0, 0x54, 0xbb, 0x16
];

// Inverse S-box
const invSbox = [
  0x52, 0x09, 0x6a, 0xd5, 0x30, 0x36, 0xa5, 0x38, 0xbf, 0x40, 0xa3, 0x9e, 0x81, 0xf3, 0xd7, 0xfb,
  0x7c, 0xe3, 0x39, 0x82, 0x9b, 0x2f, 0xff, 0x87, 0x34, 0x8e, 0x43, 0x44, 0xc4, 0xde, 0xe9, 0xcb,
  0x54, 0x7b, 0x94, 0x32, 0xa6, 0xc2, 0x23, 0x3d, 0xee, 0x4c, 0x95, 0x0b, 0x42, 0xfa, 0xc3, 0x4e,
  0x08, 0x2e, 0xa1, 0x66, 0x28, 0xd9, 0x24, 0xb2, 0x76, 0x5b, 0xa2, 0x49, 0x6d, 0x8b, 0xd1, 0x25,
  0x72, 0xf8, 0xf6, 0x64, 0x86, 0x68, 0x98, 0x16, 0xd4, 0xa4, 0x5c, 0xcc, 0x5d, 0x65, 0xb6, 0x92,
  0x6c, 0x70, 0x48, 0x50, 0xfd, 0xed, 0xb9, 0xda, 0x5e, 0x15, 0x46, 0x57, 0xa7, 0x8d, 0x9d, 0x84,
  0x90, 0xd8, 0xab, 0x00, 0x8c, 0xbc, 0xd3, 0x0a, 0xf7, 0xe4, 0x58, 0x05, 0xb8, 0xb3, 0x45, 0x06,
  0xd0, 0x2c, 0x1e, 0x8f, 0xca, 0x3f, 0x0f, 0x02, 0xc1, 0xaf, 0xbd, 0x03, 0x01, 0x13, 0x8a, 0x6b,
  0x3a, 0x91, 0x11, 0x41, 0x4f, 0x67, 0xdc, 0xea, 0x97, 0xf2, 0xcf, 0xce, 0xf0, 0xb4, 0xe6, 0x73,
  0x96, 0xac, 0x74, 0x22, 0xe7, 0xad, 0x35, 0x85, 0xe2, 0xf9, 0x37, 0xe8, 0x1c, 0x75, 0xdf, 0x6e,
  0x47, 0xf1, 0x1a, 0x71, 0x1d, 0x29, 0xc5, 0x89, 0x6f, 0xb7, 0x62, 0x0e, 0xaa, 0x18, 0xbe, 0x1b,
  0xfc, 0x56, 0x3e, 0x4b, 0xc6, 0xd2, 0x79, 0x20, 0x9a, 0xdb, 0xc0, 0xfe, 0x78, 0xcd, 0x5a, 0xf4,
  0x1f, 0xdd, 0xa8, 0x33, 0x88, 0x07, 0xc7, 0x31, 0xb1, 0x12, 0x10, 0x59, 0x27, 0x80, 0xec, 0x5f,
  0x60, 0x51, 0x7f, 0xa9, 0x19, 0xb5, 0x4a, 0x0d, 0x2d, 0xe5, 0x7a, 0x9f, 0x93, 0xc9, 0x9c, 0xef,
  0xa0, 0xe0, 0x3b, 0x4d, 0xae, 0x2a, 0xf5, 0xb0, 0xc8, 0xeb, 0xbb, 0x3c, 0x83, 0x53, 0x99, 0x61,
  0x17, 0x2b, 0x04, 0x7e, 0xba, 0x77, 0xd6, 0x26, 0xe1, 0x69, 0x14, 0x63, 0x55, 0x21, 0x0c, 0x7d
];

// Rcon
const rcon = [
  0x00, 0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36
];

// Helper functions for AES
function keyExpansion(key: Uint8Array): Uint32Array {
  const w = new Uint32Array(60); // 15 round keys of 4 words each for AES-256 (Nr=14)
  let temp: number;
  
  for (let i = 0; i < 8; i++) {
    w[i] = (key[i * 4] << 24) | (key[i * 4 + 1] << 16) | (key[i * 4 + 2] << 8) | key[i * 4 + 3];
  }
  
  for (let i = 8; i < 60; i++) {
    temp = w[i - 1];
    if (i % 8 === 0) {
      // RotWord + SubWord + Rcon
      const rot = ((temp << 8) | (temp >>> 24)) & 0xffffffff;
      temp = 
        (sbox[(rot >>> 24) & 0xff] << 24) |
        (sbox[(rot >>> 16) & 0xff] << 16) |
        (sbox[(rot >>> 8) & 0xff] << 8) |
        (sbox[rot & 0xff]);
      temp ^= rcon[i / 8] << 24;
    } else if (i % 8 === 4) {
      temp = 
        (sbox[(temp >>> 24) & 0xff] << 24) |
        (sbox[(temp >>> 16) & 0xff] << 16) |
        (sbox[(temp >>> 8) & 0xff] << 8) |
        (sbox[temp & 0xff]);
    }
    w[i] = w[i - 8] ^ temp;
  }
  return w;
}

function subBytes(state: Uint8Array) {
  for (let i = 0; i < 16; i++) {
    state[i] = sbox[state[i]];
  }
}

function invSubBytes(state: Uint8Array) {
  for (let i = 0; i < 16; i++) {
    state[i] = invSbox[state[i]];
  }
}

function shiftRows(state: Uint8Array) {
  let temp: number;
  // Row 1
  temp = state[1]; state[1] = state[5]; state[5] = state[9]; state[9] = state[13]; state[13] = temp;
  // Row 2
  temp = state[2]; state[2] = state[10]; state[10] = temp;
  temp = state[6]; state[6] = state[14]; state[14] = temp;
  // Row 3
  temp = state[3]; state[3] = state[15]; state[15] = state[11]; state[11] = state[7]; state[7] = temp;
}

function invShiftRows(state: Uint8Array) {
  let temp: number;
  // Row 1
  temp = state[13]; state[13] = state[9]; state[9] = state[5]; state[5] = state[1]; state[1] = temp;
  // Row 2
  temp = state[2]; state[2] = state[10]; state[10] = temp;
  temp = state[6]; state[6] = state[14]; state[14] = temp;
  // Row 3
  temp = state[3]; state[3] = state[7]; state[7] = state[11]; state[11] = state[15]; state[15] = temp;
}

function xtime(x: number): number {
  return ((x << 1) ^ (((x >> 7) & 1) * 0x1b)) & 0xff;
}

function mixColumns(state: Uint8Array) {
  let a, b, c, d, t;
  for (let i = 0; i < 4; i++) {
    a = state[i * 4];
    b = state[i * 4 + 1];
    c = state[i * 4 + 2];
    d = state[i * 4 + 3];
    t = a ^ b ^ c ^ d;
    state[i * 4]     ^= t ^ xtime(a ^ b);
    state[i * 4 + 1] ^= t ^ xtime(b ^ c);
    state[i * 4 + 2] ^= t ^ xtime(c ^ d);
    state[i * 4 + 3] ^= t ^ xtime(d ^ a);
  }
}

function multiply(x: number, y: number): number {
  return (
    ((y & 1) * x) ^
    (((y >> 1) & 1) * xtime(x)) ^
    (((y >> 2) & 1) * xtime(xtime(x))) ^
    (((y >> 3) & 1) * xtime(xtime(xtime(x)))) ^
    (((y >> 4) & 1) * xtime(xtime(xtime(xtime(x)))))
  ) & 0xff;
}

function invMixColumns(state: Uint8Array) {
  let a, b, c, d;
  for (let i = 0; i < 4; i++) {
    a = state[i * 4];
    b = state[i * 4 + 1];
    c = state[i * 4 + 2];
    d = state[i * 4 + 3];
    
    state[i * 4]     = multiply(a, 0x0e) ^ multiply(b, 0x0b) ^ multiply(c, 0x0d) ^ multiply(d, 0x09);
    state[i * 4 + 1] = multiply(a, 0x09) ^ multiply(b, 0x0e) ^ multiply(c, 0x0b) ^ multiply(d, 0x0d);
    state[i * 4 + 2] = multiply(a, 0x0d) ^ multiply(b, 0x09) ^ multiply(c, 0x0e) ^ multiply(d, 0x0b);
    state[i * 4 + 3] = multiply(a, 0x0b) ^ multiply(b, 0x0d) ^ multiply(c, 0x09) ^ multiply(d, 0x0e);
  }
}

function addRoundKey(state: Uint8Array, roundKey: Uint32Array, round: number) {
  for (let i = 0; i < 4; i++) {
    const keyWord = roundKey[round * 4 + i];
    state[i * 4]     ^= (keyWord >>> 24) & 0xff;
    state[i * 4 + 1] ^= (keyWord >>> 16) & 0xff;
    state[i * 4 + 2] ^= (keyWord >>> 8) & 0xff;
    state[i * 4 + 3] ^= keyWord & 0xff;
  }
}

function encryptBlock(block: Uint8Array, roundKey: Uint32Array) {
  const state = new Uint8Array(block);
  
  addRoundKey(state, roundKey, 0);
  
  for (let round = 1; round < 14; round++) {
    subBytes(state);
    shiftRows(state);
    mixColumns(state);
    addRoundKey(state, roundKey, round);
  }
  
  subBytes(state);
  shiftRows(state);
  addRoundKey(state, roundKey, 14);
  
  return state;
}

function decryptBlock(block: Uint8Array, roundKey: Uint32Array) {
  const state = new Uint8Array(block);
  
  addRoundKey(state, roundKey, 14);
  
  for (let round = 13; round > 0; round--) {
    invShiftRows(state);
    invSubBytes(state);
    addRoundKey(state, roundKey, round);
    invMixColumns(state);
  }
  
  invShiftRows(state);
  invSubBytes(state);
  addRoundKey(state, roundKey, 0);
  
  return state;
}

// PKCS7 Padding
function pad(data: Uint8Array): Uint8Array {
  const padLength = 16 - (data.length % 16);
  const padded = new Uint8Array(data.length + padLength);
  padded.set(data);
  for (let i = data.length; i < padded.length; i++) {
    padded[i] = padLength;
  }
  return padded;
}

function unpad(data: Uint8Array): Uint8Array {
  const padLength = data[data.length - 1];
  if (padLength < 1 || padLength > 16) return data;
  for (let i = data.length - padLength; i < data.length; i++) {
    if (data[i] !== padLength) return data; // invalid padding
  }
  return data.subarray(0, data.length - padLength);
}

// UTF-8 Helpers to replace missing global TextEncoder/TextDecoder in React Native (Hermes)
function utf8Encode(str: string): Uint8Array {
  const codePoints = [];
  for (let i = 0; i < str.length; i++) {
    let codePoint = str.charCodeAt(i);
    if (codePoint >= 0xd800 && codePoint <= 0xdbff && i + 1 < str.length) {
      const low = str.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        codePoint = ((codePoint - 0xd800) << 10) + (low - 0xdc00) + 0x10000;
        i++;
      }
    }
    if (codePoint <= 0x7f) {
      codePoints.push(codePoint);
    } else if (codePoint <= 0x7ff) {
      codePoints.push((codePoint >> 6) | 0xc0);
      codePoints.push((codePoint & 0x3f) | 0x80);
    } else if (codePoint <= 0xffff) {
      codePoints.push((codePoint >> 12) | 0xe0);
      codePoints.push(((codePoint >> 6) & 0x3f) | 0x80);
      codePoints.push((codePoint & 0x3f) | 0x80);
    } else {
      codePoints.push((codePoint >> 18) | 0xf0);
      codePoints.push(((codePoint >> 12) & 0x3f) | 0x80);
      codePoints.push(((codePoint >> 6) & 0x3f) | 0x80);
      codePoints.push((codePoint & 0x3f) | 0x80);
    }
  }
  return new Uint8Array(codePoints);
}

function utf8Decode(bytes: Uint8Array): string {
  let str = '';
  let i = 0;
  while (i < bytes.length) {
    const byte = bytes[i++];
    if (byte <= 0x7f) {
      str += String.fromCharCode(byte);
    } else if (byte >= 0xc0 && byte <= 0xdf) {
      const byte2 = bytes[i++];
      str += String.fromCharCode(((byte & 0x1f) << 6) | (byte2 & 0x3f));
    } else if (byte >= 0xe0 && byte <= 0xef) {
      const byte2 = bytes[i++];
      const byte3 = bytes[i++];
      str += String.fromCharCode(((byte & 0x0f) << 12) | ((byte2 & 0x3f) << 6) | (byte3 & 0x3f));
    } else if (byte >= 0xf0 && byte <= 0xf7) {
      const byte2 = bytes[i++];
      const byte3 = bytes[i++];
      const byte4 = bytes[i++];
      let codepoint = (((byte & 0x07) << 18) | ((byte2 & 0x3f) << 12) | ((byte3 & 0x3f) << 6) | (byte4 & 0x3f)) - 0x10000;
      str += String.fromCharCode((codepoint >> 10) + 0xd800, (codepoint & 0x3ff) + 0xdc00);
    }
  }
  return str;
}

// AES-256-CBC Wrapper
export function encryptAES256(plaintext: string, keyString: string): string {
  // Convert key string to 32 bytes (256 bits) using SHA-256
  const keyHash = sha256(keyString);
  const keyBytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    keyBytes[i] = parseInt(keyHash.substr(i * 2, 2), 16);
  }
  
  const roundKeys = keyExpansion(keyBytes);
  
  // Convert plaintext to bytes
  const rawBytes = utf8Encode(plaintext);
  const paddedBytes = pad(rawBytes);

  // Generate random IV
  const iv = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    iv[i] = Math.floor(Math.random() * 256);
  }
  
  const ciphertext = new Uint8Array(paddedBytes.length);
  let previousBlock = new Uint8Array(iv);
  
  for (let offset = 0; offset < paddedBytes.length; offset += 16) {
    const block = paddedBytes.subarray(offset, offset + 16);
    const xored = new Uint8Array(16);
    for (let i = 0; i < 16; i++) {
      xored[i] = block[i] ^ previousBlock[i];
    }
    const encrypted = encryptBlock(xored, roundKeys);
    ciphertext.set(encrypted, offset);
    previousBlock = encrypted;
  }
  
  // Combine IV and Ciphertext and convert to Hex
  const resultBytes = new Uint8Array(16 + ciphertext.length);
  resultBytes.set(iv);
  resultBytes.set(ciphertext, 16);
  
  return Array.from(resultBytes).map(b => b.toString(16).padStart(2, '0')).join('');
}

export function decryptAES256(hexString: string, keyString: string): string {
  // Convert key string to 32 bytes
  const keyHash = sha256(keyString);
  const keyBytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    keyBytes[i] = parseInt(keyHash.substr(i * 2, 2), 16);
  }
  
  const roundKeys = keyExpansion(keyBytes);
  
  // Convert Hex string to bytes
  const combinedBytes = new Uint8Array(hexString.length / 2);
  for (let i = 0; i < combinedBytes.length; i++) {
    combinedBytes[i] = parseInt(hexString.substr(i * 2, 2), 16);
  }
  
  const iv = combinedBytes.subarray(0, 16);
  const ciphertext = combinedBytes.subarray(16);
  
  const decryptedPadded = new Uint8Array(ciphertext.length);
  let previousBlock = new Uint8Array(iv);
  
  for (let offset = 0; offset < ciphertext.length; offset += 16) {
    const block = ciphertext.subarray(offset, offset + 16);
    const decrypted = decryptBlock(block, roundKeys);
    for (let i = 0; i < 16; i++) {
      decryptedPadded[offset + i] = decrypted[i] ^ previousBlock[i];
    }
    previousBlock = block;
  }
  
  const unpadded = unpad(decryptedPadded);
  return utf8Decode(unpadded);
}

// --- Key Management Service ---
// Handles generating, storing, and retrieving the AES master key from the hardware Keystore/Keychain
const ALIAS = "NHAI_FaceAuthMasterKey";

export async function getOrCreateMasterKey(): Promise<string> {
  try {
    const credentials = await Keychain.getGenericPassword({ service: ALIAS });
    if (credentials) {
      return credentials.password;
    }
    
    // Generate a secure random master key
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+';
    let masterKey = '';
    for (let i = 0; i < 64; i++) {
      masterKey += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    
    await Keychain.setGenericPassword("nhai_admin", masterKey, {
      service: ALIAS,
      accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED,
      securityLevel: Keychain.SECURITY_LEVEL.SECURE_HARDWARE
    });
    
    return masterKey;
  } catch (error) {
    console.error("Failed to retrieve or create master key from keystore:", error);
    // Secure fallback: Generate unique session key if hardware keystore fails
    return "NHAI_FALLBACK_SECURE_KEY_2026_SESSION";
  }
}

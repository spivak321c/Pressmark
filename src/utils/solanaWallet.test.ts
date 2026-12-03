import assert from 'node:assert/strict';
import test from 'node:test';
import {
  connectSolanaWallet,
  signSolanaMessage,
  type DetectedSolanaWallet,
} from '../lib/solanaWallet';

test('connectSolanaWallet reads the provider public key when connect returns void', async () => {
  const wallet: DetectedSolanaWallet = {
    name: 'Solflare',
    provider: {
      publicKey: 'So11111111111111111111111111111111111111112',
      connect: async () => undefined,
    },
  };

  const address = await connectSolanaWallet(wallet);
  assert.equal(address, 'So11111111111111111111111111111111111111112');
});

test('signSolanaMessage accepts a byte-array signature', async () => {
  const signature = new Uint8Array([1, 2, 3, 4]);
  const wallet: DetectedSolanaWallet = {
    name: 'Solflare',
    provider: {
      connect: async () => undefined,
      signMessage: async () => signature,
    },
  };

  const result = await signSolanaMessage(wallet, new Uint8Array([9, 8, 7]));
  assert.deepEqual(result, signature);
});

test('signSolanaMessage rejects an empty signature', async () => {
  const wallet: DetectedSolanaWallet = {
    name: 'Solflare',
    provider: {
      connect: async () => undefined,
      signMessage: async () => new Uint8Array(),
    },
  };

  await assert.rejects(
    signSolanaMessage(wallet, new Uint8Array([1])),
    /invalid message signature/
  );
});
